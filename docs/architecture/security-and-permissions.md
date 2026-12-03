# Security & Permissions

> Covers authentication, authorization (RBAC + ownership), the permissions matrix, data protection and failure handling.
> **Core rule: the backend is the only security boundary.** Frontend role checks only hide UI and are never trusted.

---

## 1. Identity model

| Account type | Who | How created | Login |
|---|---|---|---|
| `citizen` | Egyptian citizens using the portal | Self-registration (`POST /auth/citizen/register`) | **National ID + password** at `/login` |
| `staff` | Employees and admins | Only by a user with `users.manage` (OR-26). Always linked to an existing Person | **Username + password** at `/admin/login` |

- Both live in the `users` collection, linked to `people` (see database-design §3.3). A person may hold one citizen account and one staff account. Staff who renew their own licence do it through their citizen account, which keeps duties separate.
- Tokens carry an **audience** (`aud: "citizen"` or `aud: "staff"`). Citizen tokens are rejected on every staff route and the other way round, **even when the same person owns both accounts**.

## 2. Authentication

### 2.1 Passwords
- Hashing: **Argon2id** (memory 19 MiB, iterations 2, parallelism 1, which is the OWASP baseline). Raw passwords are never logged or returned.
- Policy: citizens need ≥ 8 characters including a letter and a digit. Staff need ≥ 12 characters. Both are checked against a bundled common-password list. A password can't contain the NID or the username.
- Staff accounts start with a temporary password and `mustChangePassword = true`. Every other staff route is blocked until the password is changed.

### 2.2 Tokens
| Token | Format | Lifetime | Storage (browser) | Storage (server) |
|---|---|---|---|---|
| Access token | JWT (HS256, secret ≥ 256 bit, from env). Claims: `sub`, `aud`, `tv` (tokenVersion), `jti`, `iat`, `exp` | **15 min** citizen / **10 min** staff | **In memory only** (JS variable). Never in localStorage | none (stateless) |
| Refresh token | Opaque 256-bit random value | citizen **7 days** (sliding) / staff **12 h** (one shift, absolute) | `httpOnly; Path=/api/v1/auth` cookie (`SameSite=Strict` locally; `SameSite=None; Secure` in cross-origin prod/staging). Name `dvld_rt_c` or `dvld_rt_s` | SHA-256 hash in `refreshTokens` (TTL) |

- **Rotation:** every `/auth/refresh` call issues a new refresh token and revokes the old one (`replacedByTokenId`).
- **Reuse detection:** if an already-rotated token is presented, the whole `familyId` is revoked (a theft signal), the user is notified and the event is logged.
- **Session restore:** on app load, protected routes (and public routes carrying the non-sensitive `dvld_session_hint` flag) call `POST /auth/refresh` silently so nothing sensitive is persisted in `localStorage`.
- **CSRF:** the refresh cookie is only sent to `/api/v1/auth/*` (Path), and those endpoints require the `X-Requested-With: dvld-web` header plus a strict Origin allow-list check. All other APIs use the `Authorization: Bearer` header, so they aren't CSRF-prone.

### 2.3 Per-request verification (`authenticate` middleware)
1. Verify the JWT signature, `exp` and `aud` (the expected audience is set per router).
2. Load the user by `sub` (lean query, cached in-process for 30 s). Reject if `!isActive`, `isArchived`, `tokenVersion ≠ tv`, or the account is locked.
3. Resolve permissions: the union of `roles[].permissions` (staff). Citizens get the implicit citizen scope.
4. Attach `req.auth = { userId, personId, accountType, permissions:Set }`.

This trades one small DB read per request for **immediate** effect of deactivation, role changes and logout-all.

### 2.4 Account lifecycle
| Action | Effect |
|---|---|
| Register (citizen) | Creates the Person (if the NID isn't registered yet) and the User. `identityVerification.status = unverified` (D-14) |
| Email verification | Optional, depends on D-21 (email provider) |
| Identity verification | A staff member with `people.update_identity` verifies the original ID card at the counter. Required before any licence is **issued** to the citizen |
| Deactivate / freeze (OR-26) | `isActive=false`, `tokenVersion++`, all refresh tokens revoked. Takes effect on the next request |
| Reactivate | `isActive=true`. The user must log in again |
| Delete (OR-26) | **Archive** if the user has authored any records (they all do, through `createdBy`). Hard delete only for accounts that never acted (D-13) |
| Lockout | 5 failed logins → locked for 15 min (per account), plus IP rate limiting |
| Logout | Revoke the current refresh-token family and clear the cookie |
| Logout all devices | Revoke every refresh token and `tokenVersion++` |
| Password change / reset | `tokenVersion++` and every other session revoked. The reset token is single-use, 30 min, stored hashed |

## 3. Authorization

### 3.1 Two layers
1. **RBAC (staff):** `authorize('licenses.issue')` middleware checks `req.auth.permissions`.
2. **Ownership / policy (citizens and object-level checks):** citizen routes live under `/api/v1/me/*`, and **every query is scoped by `req.auth.personId` on the server**. Citizens can never send an ID that reaches someone else's data. A request for another person's resource returns **404** (not 403) so that existence isn't leaked.
3. **Business guards:** services enforce state rules regardless of permission. For example, a user with `licenses.issue` still can't issue a licence unless the application is `ready_for_issuance`.

### 3.2 Permission catalog (defined in backend code; roles store keys)
| Group | Keys |
|---|---|
| Dashboard | `dashboard.view` |
| People | `people.view`, `people.view_sensitive` (unmasked NID/phone/email), `people.create`, `people.update`, `people.update_identity` (NID/DOB/gender changes, identity verification), `people.archive` |
| Users & roles | `users.view`, `users.manage`, `roles.manage` |
| Applications | `applications.view`, `applications.create` (counter intake), `applications.update`, `applications.review` (approve/reject), `applications.cancel` |
| Documents | `documents.review` |
| Payments | `payments.view`, `payments.collect_cash`, `payments.refund` |
| Scheduling | `slots.manage`, `appointments.view`, `appointments.manage` |
| Tests | `tests.record`, `tests.correct` |
| Drivers & licences | `drivers.view`, `licenses.view`, `licenses.issue`, `licenses.renew`, `licenses.replace`, `licenses.deactivate` |
| International | `international_licenses.view`, `international_licenses.issue` |
| Detentions | `detentions.view`, `detentions.create`, `detentions.release` |
| Configuration | `license_classes.update`, `test_types.update`, `application_types.update`, `settings.manage` |
| News | `news.manage` (create/edit/delete drafts), `news.publish` (publish/unpublish) |
| Audit | `audit.view` |

### 3.3 Default roles (seeded, editable; custom roles allowed through `roles.manage`)
| Code | Arabic name | Intent |
|---|---|---|
| `system_admin` | مدير النظام | Everything |
| `branch_manager` | مدير الوحدة | Supervision, corrections, refunds, audit, scheduling |
| `licensing_officer` | موظف الترخيص | Review applications, issue/renew/replace licences, international licences, releases |
| `counter_clerk` | موظف الشباك | Counter intake, people records, cash payments, booking |
| `examiner` | ممتحن | Record test results |
| `traffic_officer` | ضابط مرور | Detain licences |
| `content_editor` | محرر الأخبار | News |
| *(implicit)* `citizen` | مواطن | Own data through `/me/*` only |

## 4. Permissions matrix

✅ = allowed · 🔸 = own records only · — = denied

| Action | Citizen | Clerk | Examiner | Lic. Officer | Traffic Off. | Content Ed. | Branch Mgr | Sys Admin |
|---|---|---|---|---|---|---|---|---|
| View dashboard statistics | — | ✅ | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| Search/view people (masked) | 🔸 | ✅ | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| View unmasked NID/phone | 🔸 | ✅ | — | ✅ | — | — | ✅ | ✅ |
| Create / edit person | 🔸 profile (contact fields only) | ✅ | — | ✅ | — | — | ✅ | ✅ |
| Change NID/DOB/gender, verify identity | — | — | — | ✅ | — | — | ✅ | ✅ |
| Archive/delete person | — | — | — | — | — | — | ✅ | ✅ |
| Submit application | 🔸 portal | ✅ counter | — | ✅ | — | — | ✅ | ✅ |
| View applications | 🔸 | ✅ | ✅ (tests context) | ✅ | ✅ (release) | — | ✅ | ✅ |
| Approve / reject application | — | — | — | ✅ | — | — | ✅ | ✅ |
| Cancel application | 🔸 (before tests/payment rules) | ✅ | — | ✅ | — | — | ✅ | ✅ |
| Review documents | — | ✅ | — | ✅ | — | — | ✅ | ✅ |
| Pay online | 🔸 | — | — | — | — | — | — | — |
| Collect cash payment | — | ✅ | — | ✅ | — | — | ✅ | ✅ |
| Refund payment | — | — | — | — | — | — | ✅ | ✅ |
| Manage test slots | — | — | — | — | — | — | ✅ | ✅ |
| Book / reschedule / cancel appointment | 🔸 (D-06 rules) | ✅ | — | ✅ | — | — | ✅ | ✅ |
| Record test result | — | — | ✅ | — | — | — | ✅ | ✅ |
| Correct a recorded result | — | — | — | — | — | — | ✅ | ✅ |
| View drivers / licences | 🔸 | ✅ | ✅ | ✅ | ✅ | — | ✅ | ✅ |
| Issue first-time licence | — | — | — | ✅ | — | — | ✅ | ✅ |
| Renew / replace licence | — | — | — | ✅ | — | — | ✅ | ✅ |
| Issue international licence | — | — | — | ✅ | — | — | ✅ | ✅ |
| Administratively deactivate licence | — | — | — | — | — | — | ✅ | ✅ |
| Detain licence | — | — | — | — | ✅ | — | ✅ | ✅ |
| Release detained licence | 🔸 request | — | — | ✅ | — | — | ✅ | ✅ |
| Edit licence classes / test fees / application fees | — | — | — | — | — | — | — | ✅ |
| System settings | — | — | — | — | — | — | — | ✅ |
| Manage users / roles | — | — | — | — | — | — | — | ✅ |
| Create/edit news | — | — | — | — | — | ✅ | — | ✅ |
| Publish/unpublish news | — | — | — | — | — | ✅ | ✅ | ✅ |
| View activity logs | — | — | — | — | — | — | ✅ | ✅ |

**Separation-of-duties guards (enforced in services, not by roles):**
- A staff member can't approve, issue or record tests for an application where they are the applicant (`req.auth.personId === application.applicantPersonId` → 403 `SELF_PROCESSING_FORBIDDEN`).
- A staff member can't edit their own roles or deactivate themselves.
- The last active `system_admin` can't be deactivated or demoted.

## 5. Data protection
- **Transport:** HTTPS only, HSTS, secure cookies.
- **PII minimisation and masking:** list endpoints return a masked NID (`2990101*****12`) and phone (`+20101****678`) unless the caller has `people.view_sensitive`. Citizen endpoints return only the caller's own data.
- **Logs:** a pino redaction list (`password`, `passwordHash`, `token`, `authorization`, `cookie`, `nationalId`, `phone`). Activity-log diffs mask the same fields.
- **At rest:** MongoDB storage encryption (Atlas or encrypted volume) and encrypted backups. Field-level encryption of the NID was considered and deferred: it conflicts with unique indexing and search unless Queryable Encryption is adopted later.
- **Legal:** design for Egypt's **Personal Data Protection Law No. 151/2020**: purpose limitation, access logging, retention policy (D-28). Formal compliance review is out of scope.
- **Least privilege:** the application DB user can only reach the `dvld` database. Separate credentials for each environment. Secrets come from environment variables and are never committed.

## 6. API hardening
| Control | Implementation |
|---|---|
| Security headers | `helmet` (CSP: self + font/image origins, `frame-ancestors 'none'`) |
| CORS | Allow-list of frontend origin(s), `credentials: true` |
| Input validation | Zod schema for every body, query and params. Unknown keys are stripped. `express-mongo-sanitize`-equivalent protection against `$`/`.` operator injection |
| Body limits | JSON 100 KB. Multipart limits per route |
| Rate limiting (`express-rate-limit`) | login 5/min/IP + per-identifier lockout · register 5/h/IP · password reset 3/h/IP · payment initiation 10/10 min/user · uploads 20/h/user · public news 120/min/IP · default 300/15 min/user. Memory store for a single instance, MongoDB store once horizontally scaled (no Redis needed yet) |
| Mass assignment | Services only copy allow-listed fields. `createdBy`, `status`, fees and `isActive` are never taken from the body |
| Error leakage | Stack traces only in development. Clients get `{ code, message, requestId }` |
| IDs | ObjectId params are validated. Lookups by number use dedicated query params |

## 7. Secure file uploads
- `multer` with **memory storage + size limits** (photo 2 MB, document 5 MB, news cover 3 MB).
- **Magic-byte sniffing** (`file-type`). Allow-list: JPEG, PNG, WebP, PDF (documents only). The client MIME type and extension are ignored.
- Images are **re-encoded with `sharp`** (strips EXIF/GPS, neutralises polyglot payloads, normalises size). PDFs are stored as-is and served with `Content-Disposition: attachment`.
- Random storage keys outside the web root. SHA-256 is recorded.
- **Private files** (photos, documents) are only served through `GET /api/v1/files/:id`, with ownership or permission checks and `Cache-Control: private, no-store`. **Public files** (news covers) go through a public route.
- Optional virus-scanning hook (ClamAV) is left as an extension point and isn't part of phase 1.

## 8. Audit logging (OR-32, AR-13)
- Every mutating service call writes an `activityLogs` entry **inside the same transaction**: actor, action, entity, masked diff, IP, user agent, `requestId`.
- Security events are logged too: login success/failure, lockout, token reuse, permission denied, role change, account freeze.
- There is no API to edit or delete logs. Only users with `audit.view` can read them.

## 9. Threats & failure scenarios

| Scenario | Prevention / handling |
|---|---|
| Citizen tampers with IDs to read others' data | `/me/*` scoping by `personId`. 404 on foreign IDs |
| Employee calls an admin endpoint by hand | Permission middleware → 403 `FORBIDDEN`, logged |
| Duplicate NID through concurrent registrations | Unique index → 409 `NATIONAL_ID_EXISTS` |
| Double-submitted application (double click or two tabs) | `activeKey` partial unique → 409 `DUPLICATE_OPEN_APPLICATION`. The client also sends an `Idempotency-Key` |
| Payment amount manipulated client-side | Amount is always computed server-side |
| Payment webhook spoofed | HMAC signature verification (real gateways). The simulator is disabled when `NODE_ENV=production` |
| Webhook delivered twice | Idempotent on `providerReference` + state machine (`paid` can't become `paid` again) |
| Paid, but the server crashed before the status changed | T2 is one transaction. A reconciliation job re-applies side effects for `paid` payments whose target is still `pending_payment` |
| Two citizens book the last seat in a slot | Conditional `$inc` with `bookedCount < capacity`. The loser gets 409 `SLOT_FULL` |
| Two open appointments for the same test | Partial unique index → 409 `APPOINTMENT_ALREADY_OPEN` |
| Booking the written test before passing vision | Test-sequence guard in the scheduling service → 422 `TEST_SEQUENCE_VIOLATION` |
| Issuing a licence without all tests passed / unpaid / detained / underage | Issuance guard re-evaluates every condition inside T6 → 422 `ISSUANCE_CONDITIONS_NOT_MET` with a list of failed checks |
| Two officers issue at the same moment | `licenses.applicationId` unique + active-per-class partial unique. The second one fails, and the transaction rolls back |
| Stolen refresh token | Rotation + reuse detection revokes the family |
| Malicious file upload | Magic-byte allow-list, re-encode, private storage, size limits |
| Brute-force login | Rate limit + lockout + generic error message `INVALID_CREDENTIALS` |
| Staff processing their own application | Self-processing guard (§4) |
