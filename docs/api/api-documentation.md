# API Documentation

> **Base URL:** `/api/v1` · **Content-Type:** `application/json` (except `multipart/form-data` uploads)
> **Conventions:** Standard envelope `{ success, data, meta }` and `{ success: false, error: { code, message, details, requestId } }`, HTTP status mappings, pagination (`?page=1&limit=20&sort=-createdAt`), and the full URL inventory are defined in [system-architecture.md §3 & §5](../architecture/system-architecture.md).
> **Money:** All monetary fields are integer piasters (`100 EGP = 10000`) in `EGP`. Clients **never** submit fee amounts.

---

## 1. Authentication & Session Endpoints (`/api/v1/auth`)

### 1.1 `POST /auth/citizen/register`
- **Purpose:** Self-register an Egyptian citizen account (creates or links `people` + creates `citizen` `users` record in transaction T11).
- **Required Role:** `PUBLIC` (Rate limit: 5/hr/IP).
- **Validation Rules:**
  - `nationalId`: 14 digits, valid century (`2`/`3`), real DOB matching `dateOfBirth`, valid governorate code, gender digit matching `gender`.
  - `name`: `{ first, second, third, last }` **Arabic or English (Latin) letters** (no digits or symbols), 2–50 chars each.
  - `phone`: valid Egyptian mobile (`010/011/012/015`), normalized to `+201XXXXXXXXX`.
  - `email`: valid email, unique among citizens; `password`: ≥ 8 chars, letter + digit, not containing `nationalId`.
- **Request Body:**
```json
{
  "nationalId": "29805140101234",
  "name": { "first": "أحمد", "second": "محمد", "third": "حسن", "last": "علي" },
  "dateOfBirth": "1998-05-14",
  "gender": "male",
  "address": { "governorateCode": "01", "city": "مدينة نصر", "line": "12 شارع عباس العقاد" },
  "phone": "01012345678",
  "email": "ahmed.ali@example.com",
  "password": "SafePass99"
}
```
- **Response (`201 Created`):** Sets `dvld_rt_c` `httpOnly` cookie and returns:
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJhbGciOiJIUzI1Ni...",
    "user": {
      "id": "665f1a...",
      "accountType": "citizen",
      "email": "ahmed.ali@example.com",
      "identityVerification": { "status": "unverified" },
      "preferences": { "language": "ar", "theme": "light" },
      "person": { "id": "665f19...", "personNumber": 1042, "fullNameAr": "أحمد محمد حسن علي", "nationalId": "29805140101234" }
    }
  }
}
```
- **Errors:** `400 VALIDATION_ERROR` · `422 NATIONAL_ID_INVALID` / `PHONE_INVALID` · `409 NATIONAL_ID_ACCOUNT_EXISTS` / `EMAIL_EXISTS`.

### 1.2 `POST /auth/citizen/login` & `POST /auth/staff/login`
- **Purpose:** Authenticate citizen (`nationalId` + `password`) or staff (`username` + `password`).
- **Required Role:** `PUBLIC` (Rate limit: 5/min/IP + 5-attempt account lockout).
- **Request Body (Citizen / Staff):**
```json
// Citizen: POST /auth/citizen/login
{ "nationalId": "29805140101234", "password": "SafePass99" }

// Staff: POST /auth/staff/login
{ "username": "m.tarek", "password": "AdminStrong#2026" }
```
- **Response (`200 OK`):** Returns `accessToken` + `user` (for staff, includes resolved `roles[]` and `permissions[]`, plus `mustChangePassword` flag) + sets audience-specific refresh cookie (`dvld_rt_c` or `dvld_rt_s`).
- **Errors:** `401 INVALID_CREDENTIALS` · `403 ACCOUNT_INACTIVE` / `ACCOUNT_LOCKED` · `429 RATE_LIMITED`.

### 1.3 Other Auth Endpoints
| Method & URL | Purpose | Role | Notes / Errors |
|---|---|---|---|
| `POST /auth/refresh` | Rotate refresh cookie and issue new `accessToken` | Cookie + `X-Requested-With` | `401 REFRESH_EXPIRED` / `TOKEN_REUSE_DETECTED` |
| `POST /auth/logout` | Revoke current refresh family & clear cookie | Cookie | `204 No Content` |
| `POST /auth/logout-all` | Increment `tokenVersion` & revoke all sessions | Any authenticated | `204 No Content` |
| `GET /auth/me` | Return current user profile + resolved permissions | Any authenticated | `401 UNAUTHENTICATED` |
| `PATCH /auth/me/preferences` | Update `{ language: 'ar'|'en', theme: 'light'|'dark'|'system' }` | Any authenticated | `200 OK` |
| `POST /auth/password/change` | Verify `currentPassword`, set `newPassword`, bump `tokenVersion` | Any authenticated | `400 INVALID_CURRENT_PASSWORD` |
| `POST /auth/password/forgot` | Send reset token to citizen email | `PUBLIC` | Always returns `200` (prevents email enumeration) |
| `POST /auth/password/reset` | Consume reset token & set new password | `PUBLIC` | `400 RESET_TOKEN_INVALID` |

---

## 2. Public Endpoints (`/api/v1/public`)

| Method & URL | Purpose | Query / Params | Response Data |
|---|---|---|---|
| `GET /public/news` | Published homepage/news list (`status='published'`, `publishedAt<=now`) | `?page=1&limit=6&pinnedOnly=false` | Array of `{ id, slug, title:{ar,en}, summary:{ar,en}, coverImageUrl, publishedAt, isPinned }` + `meta` |
| `GET /public/news/:slug` | Single published article | `:slug` | Full `{ ..., content:{ar,en} }` (`404 NOT_FOUND` if draft/unpublished) |
| `GET /public/services` | Public catalog of the 7 DVLD services & fees | — | `applicationTypes[]` (`code`, `title`, `description`, `feePiasters`, `isOnlineEnabled`, `requiredDocuments`) |
| `GET /public/license-classes` | All 7 license classes (ages, validities, fees) | — | `licenseClasses[]` (`code`, `name`, `description`, `minimumAge`, `validityYears`, `feePiasters`) |
| `GET /public/test-types` | Vision, Written, Practical info & fees | — | `testTypes[]` (`code`, `sequence`, `title`, `feePiasters`, `requiresScore`) |
| `GET /public/countries` & `/governorates` | Reference lists for registration forms | — | `{ code, name:{ar,en} }[]` |

---

## 3. Citizen Self-Service Endpoints (`/api/v1/me`)

> **Security Rule:** Every `/me/*` handler requires `aud === 'citizen'` and scopes all database queries by `req.auth.personId`.

### 3.1 `POST /me/eligibility`
- **Purpose:** Pre-check whether the logged-in citizen qualifies for a given service before filling out forms.
- **Request Body:**
```json
{
  "type": "NEW_LOCAL_LICENSE",
  "licenseClassId": "665f1003..."
}
```
- **Response (`200 OK`):**
```json
{
  "success": true,
  "data": {
    "eligible": false,
    "reasons": [
      { "code": "AGE_BELOW_MINIMUM", "meta": { "applicantAge": 19, "minimumAge": 21 } }
    ],
    "estimatedFees": {
      "applicationFeePiasters": 25000,
      "classFeePiasters": 150000,
      "currency": "EGP"
    }
  }
}
```

### 3.2 `POST /me/applications`
- **Purpose:** Submit a citizen application for Services 1, 3, 4, 5, 6, or 7 (Retake Service 2 is created automatically when booking a retake appointment via `POST /me/appointments`).
- **Headers:** `Idempotency-Key: <uuid>` (required).
- **Request Body (Discriminated Union by `type`):**
```json
// Example A: First-time license
{
  "type": "NEW_LOCAL_LICENSE",
  "licenseClassId": "665f1003...",
  "documentIds": ["665fa1...", "665fa2..."]
}

// Example B: Renewal / Lost / Damaged / International
{
  "type": "RENEW_LICENSE",
  "sourceLicenseId": "665fc0..."
}

// Example C: Release Detained License
{
  "type": "RELEASE_DETAINED_LICENSE",
  "detentionId": "665fd0..."
}
```
- **Response (`201 Created`):**
```json
{
  "success": true,
  "data": {
    "application": {
      "id": "665fe1...",
      "applicationNumber": 20260048,
      "type": "NEW_LOCAL_LICENSE",
      "status": "pending_payment",
      "fees": { "applicationFeePiasters": 25000, "paidApplicationFeePiasters": 0 },
      "createdAt": "2026-12-01T10:15:00.000Z"
    },
    "pendingPaymentId": "665fe2..."
  }
}
```
- **Errors:** `409 DUPLICATE_OPEN_APPLICATION` · `422 AGE_BELOW_MINIMUM` / `LICENSE_CLASS_ALREADY_HELD` / `LICENSE_DETAINED` / `LICENSE_NOT_EXPIRED` / `DOCUMENTS_MISSING`.

### 3.3 `POST /me/appointments`
- **Purpose:** Book an eligible test slot (or book a **Retake** if the latest attempt for that test type failed — automatically creating the linked `RETAKE_TEST` application in transaction T3).
- **Headers:** `Idempotency-Key: <uuid>`.
- **Request Body:**
```json
{
  "applicationId": "665fe1...",
  "testTypeId": "665f1101...",
  "slotId": "665ff009..."
}
```
- **Response (`201 Created`):** Returns `{ appointment, retakeApplication (if retake), pendingPayment }` with `holdExpiresAt` (+15 min).
- **Errors:** `409 SLOT_FULL` / `APPOINTMENT_ALREADY_OPEN` · `422 TEST_SEQUENCE_VIOLATION` / `APPLICATION_NOT_IN_PROGRESS` / `CITIZEN_BOOKING_DISABLED_FOR_TEST`.

### 3.4 `POST /me/payments` & `POST /me/payments/:id/simulate`
- **Purpose:** Initiate online checkout for an unpaid application fee, appointment fee, license class fee, or detention fine.
- **Request Body (`POST /me/payments`):** `{ "applicationId": "665fe1...", "purpose": "application_fee" }` (amount is computed server-side).
- **Response (`201 Created`):**
```json
{
  "success": true,
  "data": {
    "paymentId": "665fe2...",
    "paymentNumber": 900142,
    "amountPiasters": 25000,
    "currency": "EGP",
    "items": [{ "purpose": "application_fee", "amountPiasters": 25000, "description": { "ar": "رسوم طلب رخصة أول مرة", "en": "First-time license application fee" } }],
    "status": "pending",
    "provider": "simulated",
    "checkoutUrl": "/payments/665fe2.../checkout"
  }
}
```
- **Errors:** `409 ALREADY_PAID` · `422 NOTHING_PAYABLE`.

### 3.5 Remaining `/me` Endpoints Summary
- `GET /me/overview` — Active applications count, upcoming appointment, active licenses count, detention alert, unread notifications.
- `GET /me/profile` · `PATCH /me/profile` (allows updating `phone`, `email`, `address`, `nameEn` — never `nationalId`/`dateOfBirth`) · `PUT /me/profile/photo` (multipart).
- `GET /me/applications` (`?status=&type=&page=`) · `GET /me/applications/:id` (includes `statusHistory`, tests summary, payments, required actions) · `POST /me/applications/:id/cancel` · `GET /me/applications/:id/booking-options`.
- `GET /me/appointments` · `POST /me/appointments/:id/reschedule` (`{ slotId }`) · `POST /me/appointments/:id/cancel`.
- `GET /me/tests` · `GET /me/licenses` · `GET /me/licenses/:id` · `GET /me/international-licenses` · `GET /me/detentions`.
- `GET /me/documents` · `POST /me/documents` (multipart: `file` + `type` + optional `applicationId`) · `DELETE /me/documents/:id` (only while `pending_review`).
- `GET /me/notifications` · `GET /me/notifications/unread-count` · `PATCH /me/notifications/:id/read` · `POST /me/notifications/read-all`.

---

## 4. Staff & Admin Endpoints (`/api/v1/*`)

> **Security Rule:** Every endpoint below requires `aud === 'staff'` plus the specified RBAC permission key.

### 4.1 People Management (`/people`)
| Method & URL | Permission | Request / Query | Key Validation & Errors |
|---|---|---|---|
| `GET /people` | `people.view` | `?q=&nationalId=&personNumber=&phone=&page=&limit=` | Masks NID/phone unless caller also has `people.view_sensitive` |
| `GET /people/lookup` | `people.view` | `?nationalId=29805140101234` | Exact 14-digit lookup used during counter intake (OR-02); `404 NOT_FOUND` |
| `POST /people` | `people.create` | Full Person payload (same validation as citizen registration) | `409 NATIONAL_ID_EXISTS`, `422 NATIONAL_ID_INVALID` |
| `PATCH /people/:id` | `people.update` | Contact, address, `nameEn`, nationality | Rejects NID/DOB/gender edits (use `/identity`) |
| `PATCH /people/:id/identity` | `people.update_identity` | `{ nationalId, name, dateOfBirth, gender, reason }` | Logged with high-severity audit entry |
| `POST /people/:id/verify-identity` | `people.update_identity` | `{ documentTypeChecked: "national_id_card", notes }` | Marks citizen `identityVerification.status = 'verified'` |
| `DELETE /people/:id` | `people.archive` | — | Soft-archives (`isArchived=true`) if linked to any user/application/driver |

### 4.2 Applications & Licensing Workflows (`/applications`)

#### `POST /applications` (Counter Walk-in Intake — OR-02)
- **Permission:** `applications.create` (+ `payments.collect_cash` if `collectCashNow: true`).
- **Request Body:** `{ "applicantPersonId": "665f19...", "type": "NEW_LOCAL_LICENSE", "licenseClassId": "665f1003...", "collectCashNow": true }`.
- **Response (`201`):** Creates application with `channel: 'counter'` and (if cash collected) transitions directly to `submitted`.

#### `POST /applications/retake` (Retake by Previous Test Number — OR-20)
- **Permission:** `applications.create`
- **Request Body:** `{ "previousTestNumber": 4019, "slotId": "665ff009...", "appointmentDate": "2026-12-10T09:00:00Z", "collectCashNow": true }`
- **Validation:** Verifies test `4019` has `result === 'fail'`, is the latest attempt, and has no open appointment. Creates `RETAKE_TEST` application + `testAppointment` + 2-item payment atomically.

#### `POST /applications/:id/approve` & `POST /applications/:id/reject`
- **Permission:** `applications.review` (Self-processing guard enforced: reviewer cannot be applicant).
- **Body (`reject`):** `{ "reason": "صورة شهادة التدريب غير واضحة / منتهية" }` (min 5 chars, required).
- **Effect:** `approve` moves `submitted → in_progress` (if service requires tests) or `submitted → ready_for_issuance` (lost/damaged/international/release).

#### `GET /applications/:id/issuance-check`
- **Permission:** `applications.view`
- **Purpose:** Returns live pass/fail checklist of every condition required before clicking "Issue License":
```json
{
  "success": true,
  "data": {
    "canIssue": true,
    "checks": [
      { "key": "STATUS_READY", "passed": true },
      { "key": "IDENTITY_VERIFIED", "passed": true },
      { "key": "DOCUMENTS_ACCEPTED", "passed": true },
      { "key": "ALL_TESTS_PASSED", "passed": true },
      { "key": "ALL_FEES_PAID", "passed": true },
      { "key": "NO_ACTIVE_SAME_CLASS", "passed": true },
      { "key": "PHOTO_PRESENT", "passed": true }
    ]
  }
}
```

#### `POST /applications/:id/issue-license`
- **Permission:** `licenses.issue` (first-time) · `licenses.renew` (renewal) · `licenses.replace` (lost/damaged).
- **Headers:** `Idempotency-Key: <uuid>`.
- **Request Body:**
```json
{
  "notes": "يلتزم بارتداء النظارة الطبية أثناء القيادة",
  "oldLicenseSurrendered": true,
  "collectClassFeeCash": false
}
```
- **Validation & Business Guards:**
  - Re-runs full issuance checklist inside transaction T6/T7.
  - For `RENEW_LICENSE` (expired/old card, OR-21) and `REPLACE_DAMAGED_LICENSE` (damaged card, OR-23), requires `oldLicenseSurrendered === true` (`422 DAMAGED_LICENSE_NOT_SURRENDERED` / `EXPIRED_LICENSE_NOT_SURRENDERED`). For `REPLACE_LOST_LICENSE`, `oldLicenseSurrendered` is **not** required (a lost card cannot be surrendered).
  - For `REPLACE_LOST_LICENSE` and `REPLACE_DAMAGED_LICENSE`, sets `expirationDate = sourceLicense.expirationDate` (retains original expiry, D-11). For `NEW_LOCAL_LICENSE` and `RENEW_LICENSE`, sets `expirationDate = issueDate + class.validityYears`.
  - Creates `drivers` record if applicant's first license (OR-19), deactivates replaced/renewed license, creates new `licenses` document, marks application `completed`.
- **Response (`201 Created`):** Full issued `license` + `driverNumber`.

#### `POST /applications/:id/issue-international-license`
- **Permission:** `international_licenses.issue`
- **Guards:** Source license must be Class 3, `isActive`, non-expired, non-detained; person must have `nameEn` populated; fees paid. Sets `expirationDate = min(issueDate + settings.internationalLicense.validityYears, sourceLicense.expirationDate)` (default 1 year, never exceeding local Class 3 license expiry, D-12). Supersedes any existing active international license in transaction T10 (OR-25).

#### `POST /applications/:id/release-detention`
- **Permission:** `detentions.release`
- **Guards:** Verifies detention is open and both release application fee + detention fine are `paid`; sets `isReleased=true`, `releaseDate=now`, `licenses.isDetained=false`, application `completed` (T9).

### 4.3 Scheduling & Test Results (`/test-slots`, `/appointments`, `/tests`)

#### `POST /tests` (Record Test Result — OR-13..OR-15)
- **Permission:** `tests.record`
- **Request Body:**
```json
{
  "appointmentId": "665ff120...",
  "result": "pass",
  "score": 88,
  "notes": "إلمام ممتاز بقواعد الأولوية"
}
```
- **Validation:**
  - Appointment must be `scheduled`, `!isLocked`, and `appointmentDate <= now`.
  - `score` (`0..100` integer) is **required** when `testType.code === 'WRITTEN'` and forbidden/optional otherwise; if `passingScore` is configured (D-17), `result` must match `score >= passingScore`.
- **Effect (T5):** Creates immutable `tests` record with `testNumber`, sets `appointment.isLocked = true` & `status = 'completed'`, unsets `isOpen`, completes any linked `RETAKE_TEST` application, and promotes owner application to `ready_for_issuance` if final required test passed.

### 4.4 Licenses, Drivers & Detentions (`/licenses`, `/drivers`, `/detentions`)
| Method & URL | Permission | Purpose & Key Payload |
|---|---|---|
| `GET /licenses` | `licenses.view` | Inquiry by `?licenseNumber=10045` or `?nationalId=29805140101234` (OR-18), plus filters `?classId=&status=` |
| `GET /licenses/:id/history` | `licenses.view` | Full replacement/renewal chain + detention history for a license |
| `GET /drivers` & `GET /drivers/:id` | `drivers.view` | Driver registry with all local & international licenses held |
| `POST /detentions` | `detentions.create` | `{ "licenseNumber": 10045, "fineFeesPiasters": 50000, "reason": "تجاوز السرعة المقررة رادار", "detainDate": "2026-12-01" }` — `409 LICENSE_ALREADY_DETAINED` |
| `GET /detentions` | `detentions.view` | Filter `?isReleased=false&licenseNumber=&nationalId=` |

### 4.5 Payments, Users, Roles, Configuration, News & Audit
| Module | Key Endpoints | Validation & Notes |
|---|---|---|
| **Payments** | `POST /payments/cash` (`payments.collect_cash`), `POST /payments/:id/refund` (`payments.refund`), `GET /payments` | Cash body: `{ applicationId, purpose, targetId }`; server calculates exact EGP piaster amount |
| **Users & Roles** | `POST /users` (`{ personId, username, temporaryPassword, roleIds }`), `POST /users/:id/deactivate`, `PATCH /roles/:id` | Prevents deactivating/demoting last `system_admin` or self |
| **Config (OR-29, OR-30)** | `PATCH /license-classes/:id` (`{ minimumAge, validityYears, feePiasters }`), `PATCH /test-types/:id` (`{ feePiasters }`), `PATCH /application-types/:id` (`{ feePiasters, isOnlineEnabled }`), `PATCH /settings/:key` | Rejects attempts to delete fixed classes/test types/application types |
| **News CMS** | `POST /news`, `PATCH /news/:id`, `PUT /news/:id/cover`, `POST /news/:id/publish`, `POST /news/:id/unpublish`, `DELETE /news/:id` | Requires `title.ar`, `summary.ar`, `content.ar`; sanitizes HTML via allow-list |
| **Audit & Stats** | `GET /audit-logs?actorUserId=&entityType=&action=&from=&to=`, `GET /dashboard/stats`, `GET /dashboard/queues` | Read-only; PII fields masked in `changes` |
