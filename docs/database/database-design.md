# Database Design — MongoDB / Mongoose

> Read with [erd-analysis.md](./erd-analysis.md). Decision IDs (D-xx) are explained in [architecture-review.md](../architecture/architecture-review.md).
> **Implementation Status:** **Completed & Verified** — All Mongoose models, discriminators, partial-unique indexes, and ACID transactions (`T1`–`T11`) are implemented under `backend/src/`.

---

## 1. Design principles

1. **The relational integrity of the original ERD is kept.** Entities with their own lifecycle, identity or high cardinality stay as **separate collections linked by `ObjectId` references**. Embedding is only used for data that is owned, bounded and always read together with its parent.
2. **Database-level invariants, not just code checks.** Every rule that could be broken by a race condition (duplicate NID, duplicate active application, two open appointments for one test, two active licences of one class, two active international licences, a double detention) is backed by a **unique or partial-unique index**, not only by service-layer checks.
3. **Multi-document transactions** (MongoDB replica set) wrap every operation that changes more than one document in a business-critical way (§7).
4. **Snapshots for money and history.** Fees are copied into the paying document at payment time (as in the ERD `PaidFees`). Licences and tests are never physically deleted.
5. **Human-readable sequence numbers** (`applicationNumber`, `licenseNumber`, `testNumber` …) sit next to `_id`. Citizens and employees use these numbers (OR-18, OR-20, OR-28), and the ERD used integer IDs for the same purpose.
6. **Money is stored as integer piasters** (1 EGP = 100 piasters, قرش) in fields ending in `Piasters`, plus a fixed currency `EGP`. This avoids floating-point errors. `Decimal128` was considered and rejected because it is harder to aggregate and serialise.
7. **Dates are stored in UTC** and presented in `Africa/Cairo`. Calendar-only values (DOB, licence issue and expiry dates) are stored as UTC midnight dates.
8. **Every document carries audit fields** `createdBy`, `updatedBy`, `createdAt`, `updatedAt` through a shared Mongoose plugin (OR-32). Business events are also written to `activityLogs`.

> [!IMPORTANT]
> MongoDB transactions need a **replica set**. That means a single-node replica set in development (or MongoDB Atlas) and a 3-node replica set in production. This is a hard infrastructure requirement.

---

## 2. Entity categories

| Cat. | Meaning | Collections |
|---|---|---|
| **A** | In the original ERD | `people`, `countries`, `users`, `drivers`, `applicationTypes`, `applications` (+ `LocalDrivingLicenseApplication` discriminator), `licenseClasses`, `testTypes`, `testAppointments`, `tests`, `licenses`, `detainedLicenses` |
| **A′** | Required by the original PDF but **missing from the ERD** | `internationalLicenses` (G-1), plus missing fields: `detainedLicenses.reason`, `tests.score`, user permissions → `roles` |
| **B** | New, introduced by the web application | `roles`, `refreshTokens`, `payments`, `testSlots`, `documents`, `files`, `notifications`, `news`, `activityLogs`, `counters`, `settings` |

### Mapping of the 13 ERD tables

| ERD table | MongoDB target | Strategy | Why |
|---|---|---|---|
| People | `people` | Collection | Core identity with its own lifecycle, referenced by many collections |
| Countries | `countries` | Collection (small lookup) | Editable reference data. Could be a static enum, but it stays a collection for admin edits and i18n names |
| Users | `users` | Collection | Auth identity. **Extended** to cover citizen accounts too (`accountType`) |
| Drivers | `drivers` | Collection | OR-19 requires a stable driver number. It is referenced by licences and international licences |
| ApplicationTypes | `applicationTypes` | Collection | Admin-editable fees. Logic keys off a stable `code` |
| Applications | `applications` | Collection (base, **Mongoose discriminators**) | Shared header for all 7 services |
| LocalDrivingLicenseApplications | `applications` discriminator `NEW_LOCAL_LICENSE` | **Merged 1:1 into the same collection as a discriminator** | A strict 1:1 extension with no independent lifecycle, always read with its header. The entity is kept **conceptually** (its own Mongoose discriminator model, fields, validation), but one physical document avoids a 1:1 join and keeps status + class atomic |
| LicenseClasses | `licenseClasses` | Collection | Admin-editable age / validity / fee |
| TestTypes | `testTypes` | Collection | Admin-editable fees |
| TestAppointments | `testAppointments` | Collection | High cardinality (retakes), own lifecycle, concurrency constraints |
| Tests | `tests` | Collection | Immutable result record with its own number (OR-20). Kept separate so results stay append-only and auditable |
| Licenses | `licenses` | Collection | Core legal record. Never deleted |
| DetainedLicenses | `detainedLicenses` | Collection | A history of events per licence (unbounded) |

**Why not embed appointments/tests into applications?** Appointments grow without limit through retakes. Tests have their own lookup number (OR-20). Both need indexes for scheduling and per-day examiner queues. Embedding would also turn concurrent booking into contention on one large document.

**Why not embed licences into drivers?** Licences are queried on their own (lookup by licence number, detention, international eligibility), have a full history, and are legal records.

---

## 3. Collections — schemas, fields, references

Type shorthand: `OID` = ObjectId, `ref→x` = reference to collection x, `int` = integer Number, `str` = String, `bool`, `date`, `{ar,en}` = localized sub-document `{ ar: str, en: str }`.
Every collection also has: `createdBy: OID ref→users`, `updatedBy: OID ref→users`, `createdAt`, `updatedAt` (Mongoose timestamps plugin), unless noted.

### 3.1 `countries` (A)
| Field | Type | Rules |
|---|---|---|
| `code` | str | ISO 3166-1 alpha-2, **unique**, uppercase |
| `name` | {ar,en} | required |
| `isActive` | bool | default true |

Seed: all countries, with Egypt (`EG`) as the default nationality.

### 3.2 `people` (A)
| Field | Type | Rules |
|---|---|---|
| `personNumber` | int | sequence, **unique** (display ID) |
| `nationalId` | str(14) | **unique**, digits only, Egyptian NID structure (§6). Immutable after creation except through the `people.update_identity` permission |
| `name.first / second / third / last` | str (≤ 50 each) | required. 4-part name (OR-06) accepting **Arabic or English (Latin) letters**, spaces, and hyphens (no digits or symbols) |
| `nameEn.first … last` | str | optional. Latin transliteration (if `name` was already entered in English, auto-usable for the international licence; otherwise requested when applying for Service 7) |
| `searchName` | str | **derived**: normalized full name (Arabic alef/hamza/taa marbuta/yaa unified + diacritics stripped + lowercase Latin) used for bilingual search |
| `dateOfBirth` | date | required. Must equal the date encoded in the NID |
| `gender` | enum `male`/`female` | required. Must match NID digit 13 (odd = male) |
| `address` | { `governorateCode`: str(2), `city`: str, `line`: str(≤ 300) } | `governorateCode` from the approved mapping |
| `phone` | str | stored normalized **E.164** `+201XXXXXXXXX` (§6.2) |
| `email` | str | optional, lowercase, RFC-valid |
| `nationalityCountryId` | OID ref→countries | required (default EG) |
| `photoFileId` | OID ref→files | optional, required before licence issuance |
| `isArchived` | bool | soft-delete (D-13) |

Indexes: `{nationalId:1}` unique · `{personNumber:1}` unique · `{phone:1}` · `{searchName:1}` · `{email:1}` sparse.

### 3.3 `users` (A, extended)
One collection for **staff and citizen accounts**, separated by `accountType`. The same Person may have at most one account of each type.

| Field | Type | Rules |
|---|---|---|
| `personId` | OID ref→people | required (OR-26) |
| `accountType` | enum `citizen` / `staff` | required, immutable |
| `username` | str | **staff only**, 4–30 chars `[a-z0-9._]`, lowercase. Unique among staff |
| `email` | str | citizen: required (password reset), unique among citizens. Staff: optional |
| `passwordHash` | str | Argon2id. Never selected by default (`select:false`) |
| `roles` | [OID ref→roles] | staff: ≥ 1. Citizen: empty (the implicit `citizen` role) |
| `isActive` | bool | "freeze account" (OR-26) |
| `identityVerification` | { `status`: `unverified`/`verified`, `verifiedBy`: OID, `verifiedAt`: date, `method`: `counter_document_check` } | citizens (D-14) |
| `emailVerifiedAt` | date | |
| `security` | { `failedLoginCount`: int, `lockedUntil`: date, `passwordChangedAt`: date, `tokenVersion`: int, `lastLoginAt`: date, `mustChangePassword`: bool } | |
| `preferences` | { `language`: `ar`/`en` (default `ar`), `theme`: `light`/`dark`/`system` } | |
| `isArchived` | bool | soft-delete (D-13) |

Indexes: `{personId:1, accountType:1}` unique · `{username:1}` unique partial `{accountType:'staff'}` · `{email:1}` unique partial `{accountType:'citizen'}`.
Citizens log in with **National ID + password** (the NID is resolved through `people` → `users`).

### 3.4 `roles` (A′/B — fills gap G-4)
| Field | Type | Rules |
|---|---|---|
| `code` | str | unique, e.g. `system_admin` |
| `name`, `description` | {ar,en} | |
| `permissions` | [str] | values from the **permission catalog defined in code** (see [security-and-permissions.md](../architecture/security-and-permissions.md)) |
| `isSystem` | bool | system roles can't be deleted. `system_admin` can't lose `users.manage` / `roles.manage` |

The permission catalog lives in code, not in a collection: permissions only mean something together with code that enforces them.

### 3.5 `drivers` (A)
| Field | Type | Rules |
|---|---|---|
| `driverNumber` | int | sequence, unique |
| `personId` | OID ref→people | **unique** (OR-19, G-7) |
| `createdBy`, `createdAt` | | the ERD's CreatedByUserID / CreatedDate |

Created **only** inside the licence-issuance transaction (§7 T6), never by hand.

### 3.6 `applicationTypes` (A)
| Field | Type | Rules |
|---|---|---|
| `code` | enum (stable) | **unique**: `NEW_LOCAL_LICENSE`, `RETAKE_TEST`, `RENEW_LICENSE`, `REPLACE_LOST_LICENSE`, `REPLACE_DAMAGED_LICENSE`, `RELEASE_DETAINED_LICENSE`, `NEW_INTERNATIONAL_LICENSE` |
| `title`, `description` | {ar,en} | editable |
| `feePiasters` | int ≥ 0 | editable via Admin Dashboard (D-01/D-02 approved demo seeds in §8; no automatic currency conversion) |
| `isOnlineEnabled` | bool | whether citizens can start it on the portal |
| `requiredDocuments` | [enum document type] | e.g. `NEW_LOCAL_LICENSE` → `national_id_copy`, `training_certificate` |

Fixed set (seeded). No create/delete API, because business logic depends on the codes.

### 3.7 `licenseClasses` (A)
| Field | Type | Rules |
|---|---|---|
| `code` | int 1–7 | unique, fixed |
| `name`, `description` | {ar,en} | |
| `minimumAge` | int 16–80 | editable (OR-30) |
| `validityYears` | int 1–20 | editable (OR-30) |
| `feePiasters` | int ≥ 0 | editable (OR-30) |
| `isInternationalEligible` | bool | `true` only for class 3 (OR-25). Not editable through the API |
| `displayOrder` | int | |

Approved **development/demonstration EGP seed values** (derived via `×50` from the PDF's base numbers — **not official Egyptian government fees**; fully editable in Admin Dashboard; zero runtime currency conversion):

| code | Name (AR) | Min age | Validity | Demo Seed Fee (EGP) | Stored `feePiasters` |
|---|---|---|---|---|---|
| 1 | رخصة دراجة نارية صغيرة | 18 | 5 | 750 EGP | `75000` |
| 2 | رخصة دراجة نارية ثقيلة | 21 | 5 | 1,500 EGP | `150000` |
| 3 | رخصة قيادة عادية (سيارة) | 18 | 10 | 1,000 EGP | `100000` |
| 4 | رخصة قيادة تجارية (تاكسي/ليموزين) | 21 | 10 | 10,000 EGP | `1000000` |
| 5 | رخصة مركبات زراعية | 21 | 10 | 2,500 EGP | `250000` |
| 6 | رخصة حافلات صغيرة ومتوسطة | 21 | 10 | 12,500 EGP | `1250000` |
| 7 | رخصة شاحنات ومركبات ثقيلة | 21 | 10 | 15,000 EGP | `1500000` |

### 3.8 `testTypes` (A)
| Field | Type | Rules |
|---|---|---|
| `code` | enum `VISION` / `WRITTEN` / `PRACTICAL` | unique |
| `sequence` | int 1/2/3 | enforced order (OR-13) |
| `title`, `description` | {ar,en} | |
| `feePiasters` | int | editable (OR-29). Approved demo seeds (D-01/D-03): `VISION = 50000` (500 EGP), `WRITTEN = 100000` (1,000 EGP), `PRACTICAL = 150000` (1,500 EGP) |
| `feeOverrides` | [{ `licenseClassId`: OID, `feePiasters`: int }] | optional per-class override array (empty `[]` by default per approved D-07) |
| `requiresScore` | bool | `true` for WRITTEN (OR-14) |
| `passingScore` | int 0–100 | WRITTEN only, configurable operational default `70` (documented assumption, editable in Admin) |

### 3.9 `applications` (A — base + discriminators)
Base fields (all types), the equivalent of ERD `Applications`:

| Field | Type | Rules |
|---|---|---|
| `applicationNumber` | int | sequence, unique (OR-02, OR-28) |
| `type` | enum application-type code | **discriminator key** |
| `applicationTypeId` | OID ref→applicationTypes | |
| `applicantPersonId` | OID ref→people | required (OR-05) |
| `applicationDate` | date | |
| `status` | enum (see below) | |
| `lastStatusDate` | date | |
| `statusHistory` | [{ `from`, `to`, `at`, `by`: OID, `reason`: str }] | embedded, bounded (< 20 entries) |
| `channel` | enum `portal` / `counter` | portal = citizen self-service, counter = employee intake |
| `fees` | { `applicationFeePiasters`: int, `paidApplicationFeePiasters`: int } | snapshot (ERD `PaidFees`) |
| `activeKey` | str \| absent | **uniqueness guard** (§5.2). Set while the application is open, `$unset` when it reaches a final status |
| `reviewedBy`, `reviewedAt` | OID, date | employee review (AR-11) |
| `rejectionReason`, `cancellationReason` | str | |
| `documentIds` | [OID ref→documents] | |
| `notes` | str | internal, staff only |

**Status enum (D-04):** `pending_payment` → `submitted` → `in_progress` → `ready_for_issuance` → `completed`; plus the final states `cancelled` and `rejected`.
Mapping to the original 3-state model: **New** = {`pending_payment`, `submitted`, `in_progress`, `ready_for_issuance`}, **Cancelled** = `cancelled`, **Completed** = `completed`. `rejected` is new (it is a form of cancellation, initiated by staff with a reason).

Discriminator-specific fields:

| Discriminator (`type`) | Extra fields | ERD equivalent |
|---|---|---|
| `NEW_LOCAL_LICENSE` | `licenseClassId` OID ref→licenseClasses (required) | **LocalDrivingLicenseApplications** |
| `RETAKE_TEST` | `originalApplicationId` OID ref→applications (the test-owning application), `failedTestId` OID ref→tests, `testTypeId` | `TestAppointments.RetakeTestApplicationID` + OR-20 "linked to original" |
| `RENEW_LICENSE` | `sourceLicenseId` OID ref→licenses, `licenseClassId` (copied) | — (owns the vision test, G-5) |
| `REPLACE_LOST_LICENSE` | `sourceLicenseId` | — |
| `REPLACE_DAMAGED_LICENSE` | `sourceLicenseId` | — |
| `RELEASE_DETAINED_LICENSE` | `detentionId` OID ref→detainedLicenses, `sourceLicenseId` | `DetainedLicenses.ReleaseApplicationID` (reverse link) |
| `NEW_INTERNATIONAL_LICENSE` | `sourceLicenseId` (class 3 licence) | — |

Indexes: `{applicationNumber:1}` unique · `{activeKey:1}` **unique partial** `{activeKey:{$exists:true}}` · `{applicantPersonId:1, createdAt:-1}` · `{status:1, type:1, createdAt:-1}` (employee queues and filters, OR-28) · `{sourceLicenseId:1}` sparse · `{originalApplicationId:1}` sparse.

### 3.10 `testSlots` (B — self-service booking, D-06)
| Field | Type | Rules |
|---|---|---|
| `testTypeId` | OID ref→testTypes | |
| `startsAt`, `endsAt` | date | Cairo-local slot, stored UTC |
| `location` | str | single centre assumed (D-26) |
| `capacity` | int ≥ 1 | number of applicants per slot |
| `bookedCount` | int ≥ 0 | maintained atomically. `bookedCount ≤ capacity` |
| `isActive` | bool | staff can close a slot |
| `allowCitizenBooking` | bool | per D-06 (for example false for PRACTICAL) |

Indexes: `{testTypeId:1, startsAt:1, location:1}` unique · `{testTypeId:1, startsAt:1, isActive:1}`.

### 3.11 `testAppointments` (A)
| Field | Type | Rules |
|---|---|---|
| `appointmentNumber` | int | sequence, unique |
| `applicationId` | OID ref→applications | **test-owning application** (`NEW_LOCAL_LICENSE` or `RENEW_LICENSE`). Generalises ERD `LocalDrivingLicenseApplicationID` (G-5) |
| `personId` | OID ref→people | denormalised for "my appointments" and examiner views |
| `testTypeId` | OID ref→testTypes | |
| `slotId` | OID ref→testSlots | optional (null if staff booked a free-form time, D-06) |
| `appointmentDate` | date | |
| `status` | enum `pending_payment` / `scheduled` / `completed` / `cancelled` / `expired` / `no_show` | |
| `isOpen` | bool \| absent | `true` while `pending_payment` or `scheduled`, otherwise unset. **Uniqueness guard** |
| `isLocked` | bool | ERD `IsLocked`. `true` once a result is recorded. Immutable afterwards |
| `paidFeesPiasters` | int | ERD `PaidFees` snapshot |
| `paymentId` | OID ref→payments | |
| `retakeApplicationId` | OID ref→applications | ERD `RetakeTestApplicationID` (null for the first attempt) |
| `attemptNumber` | int ≥ 1 | per (application, testType) |
| `holdExpiresAt` | date | for `pending_payment` online bookings (D-05/D-06) |
| `bookedByAccountType` | enum `citizen` / `staff` | |
| `cancellation` | { `by`, `at`, `reason` } | |
| `rescheduleHistory` | [{ `fromDate`, `toDate`, `by`, `at` }] | bounded |

Indexes: `{appointmentNumber:1}` unique · **`{applicationId:1, testTypeId:1, isOpen:1}` unique partial `{isOpen:true}`** ("two appointments for the same test are not allowed", OR-20) · `{appointmentDate:1, testTypeId:1, status:1}` (examiner day list) · `{personId:1, appointmentDate:-1}` · `{status:1, holdExpiresAt:1}` (expiry job).

### 3.12 `tests` (A)
| Field | Type | Rules |
|---|---|---|
| `testNumber` | int | sequence, unique (used by the retake service, OR-20) |
| `appointmentId` | OID ref→testAppointments | **unique** (1:1) |
| `applicationId`, `personId`, `testTypeId` | OID | denormalised from the appointment for queries |
| `result` | enum `pass` / `fail` | ERD `TestResult` |
| `score` | int 0–100 | **required when testType.requiresScore** (G-3) |
| `notes` | str ≤ 500 | |
| `conductedAt` | date | |
| `recordedBy` | OID ref→users | ERD `CreatedByUserID` |
| `correction` | { `previousResult`, `previousScore`, `by`, `at`, `reason` } | only through the `tests.correct` permission. Audited |

Indexes: `{testNumber:1}` unique · `{appointmentId:1}` unique · `{applicationId:1, testTypeId:1, result:1}` (eligibility checks).

### 3.13 `licenses` (A)
| Field | Type | Rules |
|---|---|---|
| `licenseNumber` | int | sequence, unique (OR-17, OR-18) |
| `applicationId` | OID ref→applications | **unique**. The application that produced it |
| `driverId` | OID ref→drivers | |
| `personId` | OID ref→people | denormalised (lookup by NID → person → licences) |
| `licenseClassId` | OID ref→licenseClasses | |
| `issueDate`, `expirationDate` | date | |
| `notes` | str ≤ 500 | conditions (e.g. "must wear glasses") |
| `paidFeesPiasters` | int | ERD `PaidFees` (class fee snapshot) |
| `isActive` | bool | |
| `isDetained` | bool | **denormalised** from `detainedLicenses`, kept in the same transaction. Avoids a lookup on every eligibility check |
| `issueReason` | enum `first_time` / `renewal` / `lost_replacement` / `damaged_replacement` | ERD `IssueReason` |
| `replacesLicenseId`, `replacedByLicenseId` | OID ref→licenses | chain (G-11) |
| `deactivation` | { `at`, `by`, `reason`: `renewed` / `replaced_lost` / `replaced_damaged` / `administrative` } | |
| `oldLicenseSurrendered` | { `confirmedBy`, `confirmedAt` } | required on `RENEW_LICENSE` (expired/old card, OR-21) and `REPLACE_DAMAGED_LICENSE` (damaged card, OR-23); **never** required on `REPLACE_LOST_LICENSE` (lost card cannot be surrendered) |

Indexes: `{licenseNumber:1}` unique · `{applicationId:1}` unique · **`{driverId:1, licenseClassId:1}` unique partial `{isActive:true}`** (at most one active licence per class per driver) · `{personId:1, licenseClassId:1}` · `{expirationDate:1, isActive:1}` (dashboard "expiring soon").

Derived (API-only) status: `active` · `expired` (`expirationDate < today`) · `detained` · `inactive` (replaced or renewed).

### 3.14 `internationalLicenses` (A′ — G-1)
| Field | Type | Rules |
|---|---|---|
| `internationalLicenseNumber` | int | sequence, unique |
| `applicationId` | OID ref→applications | unique |
| `driverId`, `personId` | OID | |
| `issuedUsingLocalLicenseId` | OID ref→licenses | must be class 3, active, not expired, not detained |
| `issueDate`, `expirationDate` | date | default validity = 1 year from `settings.internationalLicense.validityYears` (OR-25), **capped so `expirationDate <= localClass3License.expirationDate`** (approved D-12) |
| `isActive` | bool | |
| `deactivation` | { `at`, `by`, `reason`: `superseded` / `local_license_invalidated` / `administrative` } | |

Indexes: `{internationalLicenseNumber:1}` unique · **`{driverId:1}` unique partial `{isActive:true}`** (never two active, OR-25).

### 3.15 `detainedLicenses` (A)
| Field | Type | Rules |
|---|---|---|
| `detentionNumber` | int | sequence, unique |
| `licenseId` | OID ref→licenses | |
| `personId` | OID | denormalised |
| `detainDate` | date | |
| `fineFeesPiasters` | int > 0 | ERD `FineFees` |
| `reason` | str (required) + `reasonCode` enum (optional) | **G-2** (OR-31) |
| `isReleased` | bool | |
| `releaseDate`, `releasedBy` | date, OID | |
| `releaseApplicationId` | OID ref→applications | |
| `finePaymentId` | OID ref→payments | |

Indexes: `{detentionNumber:1}` unique · **`{licenseId:1}` unique partial `{isReleased:false}`** (a licence can't be detained twice at once).

### 3.16 `payments` (B)
| Field | Type | Rules |
|---|---|---|
| `paymentNumber` | int | sequence, unique (receipt no.) |
| `payerPersonId` | OID ref→people | |
| `applicationId` | OID ref→applications | every payment belongs to an application |
| `items` | [{ `purpose`: enum `application_fee` / `test_fee` / `license_fee` / `detention_fine`, `target`: { `kind`: `application` / `testAppointment` / `license` / `detention`, `id`: OID }, `amountPiasters`: int > 0, `description`: {ar,en} }] | 1–3 items. Embedded and bounded, because a retake = application fee + test fee and a release = application fee + fine |
| `amountPiasters` | int > 0 | sum of the items. Computed **server-side** from configured fees. Never accepted from the client |
| `currency` | str | always `EGP` |
| `method` | enum `cash` / `online` | |
| `provider` | enum `counter` / `simulated` / (`paymob` / `fawry` later, D-05) | |
| `providerReference` | str | gateway transaction ID |
| `status` | enum `pending` / `paid` / `failed` / `cancelled` / `expired` / `refunded` | |
| `idempotencyKey` | str | **unique**. Stops double charges on retries |
| `paidAt`, `expiresAt` | date | |
| `receivedBy` | OID ref→users | staff who collected cash |
| `refund` | { `at`, `by`, `reason`, `providerReference` } | |

Indexes: `{paymentNumber:1}` unique · `{idempotencyKey:1}` unique · `{providerReference:1}` unique sparse · `{applicationId:1}` · `{"items.target.id":1, status:1}` · `{status:1, expiresAt:1}`.
State machine: `pending → paid | failed | cancelled | expired`; `paid → refunded`. No other transitions. A `paid` payment is immutable apart from `refund`.

### 3.17 `files` (B)
Metadata for every uploaded binary (person photos, documents, news covers).
`storageProvider` (`local` / `cloudinary`), `storageKey` (UUID path or Cloudinary public ID), `externalUrl` (HTTPS Cloudinary URL when cloud-stored), `originalName`, `mimeType` (sniffed), `sizeBytes`, `sha256`, `visibility` (`private` / `public`), `ownerPersonId`, `uploadedBy`, `purpose` (`person_photo` / `document` / `news_cover`). Binaries live **outside the web root** behind a storage adapter (local disk in dev/tests, Cloudinary signed cloud storage in production, streamed via Express RBAC).

### 3.18 `documents` (B — OR-11, OR-12)
`personId`, `applicationId` (optional), `type` enum (`national_id_copy`, `training_certificate`, `medical_report`, `damaged_license_photo`, `police_report`), `fileId` ref→files, `status` (`pending_review` / `accepted` / `rejected`), `reviewedBy`, `reviewedAt`, `rejectionReason`.
Indexes: `{personId:1, type:1}` · `{applicationId:1}`.

### 3.19 `notifications` (B)
`recipientUserId` ref→users, `templateKey` (e.g. `application.approved`), `params` (object, rendered client-side in the user's language), `link` (route), `isRead`, `readAt`, `createdAt`.
Indexes: `{recipientUserId:1, isRead:1, createdAt:-1}` · TTL on `createdAt` (365 days, D-21).

### 3.20 `news` (B)
| Field | Type | Rules |
|---|---|---|
| `slug` | str | unique, generated from the title |
| `title`, `summary` | {ar,en} | **Arabic required**. English optional (fallback rules in frontend-architecture.md) |
| `content` | {ar,en} | sanitised HTML (allow-list) |
| `coverImage` | { `fileId`: OID ref→files, `alt`: {ar,en} } | |
| `status` | enum `draft` / `published` / `unpublished` | |
| `publishedAt` | date | set on first publish. Can be scheduled for the future |
| `isPinned` | bool | featured on the homepage |
| `isDeleted` | bool | soft-delete, so links don't 404 abruptly in the CMS |

Index: `{status:1, publishedAt:-1}` · `{slug:1}` unique.
Public query: `status = 'published' AND publishedAt <= now AND isDeleted = false`.

### 3.21 `activityLogs` (B — OR-32, AR-13)
Append-only. `actorUserId`, `actorAccountType`, `action` (e.g. `license.issued`), `entityType`, `entityId`, `summary` {ar,en} or template key + params, `changes` (before/after diff with PII masked), `ip`, `userAgent`, `requestId`, `at`.
Indexes: `{entityType:1, entityId:1, at:-1}` · `{actorUserId:1, at:-1}` · `{action:1, at:-1}` · `{at:-1}`. No update or delete API. Retention pending D-28.

### 3.22 `refreshTokens` (B)
`userId`, `tokenHash` (SHA-256, never the raw token), `familyId` (rotation chain), `accountType`, `expiresAt` (**TTL index**), `revokedAt`, `replacedByTokenId`, `ip`, `userAgent`.
Indexes: `{tokenHash:1}` unique · `{userId:1}` · `{expiresAt:1}` TTL 0.

### 3.23 `counters` (B)
`{ _id: 'application' | 'license' | 'test' | 'appointment' | 'payment' | 'person' | 'driver' | 'detention' | 'internationalLicense', seq: int }`. Incremented with `findOneAndUpdate({_id},{ $inc:{seq:1}},{upsert:true, new:true})` inside the business transaction. A rolled-back transaction leaves no gap; gaps can still appear from aborted non-transactional calls, which is acceptable.

### 3.24 `settings` (B)
Key/value documents with schema validation per key, for example:
`internationalLicense.validityYears` (OR-25, default 1, D-12) · `renewal.earlyWindowDays` (D-09) · `booking.holdMinutes` (default 15) · `booking.minLeadHours` · `booking.maxDaysAhead` · `booking.rescheduleCutoffHours` · `booking.citizenSelfBookingTestTypes` (D-06) · `applications.unpaidExpiryDays` (default 7) · `payments.onlineEnabled` · `payments.pendingExpiryMinutes`.

---

## 4. Relationship diagram (target model)

```mermaid
erDiagram
    countries ||--o{ people : nationality
    people ||--o{ users : "has account (≤1 per type)"
    roles }o--o{ users : "assigned (staff)"
    people ||--o| drivers : becomes
    people ||--o{ applications : applies
    applicationTypes ||--o{ applications : "type"
    licenseClasses ||--o{ applications : "NEW_LOCAL_LICENSE.licenseClassId"
    applications ||--o{ testAppointments : "owns tests (local/renewal)"
    applications ||--o{ testAppointments : "retakeApplicationId"
    testTypes ||--o{ testAppointments : "type"
    testSlots ||--o{ testAppointments : "booked in"
    testAppointments ||--o| tests : result
    drivers ||--o{ licenses : holds
    licenseClasses ||--o{ licenses : class
    applications ||--o| licenses : produces
    licenses ||--o| licenses : "replacesLicenseId"
    licenses ||--o{ detainedLicenses : detentions
    applications ||--o| detainedLicenses : "release application"
    drivers ||--o{ internationalLicenses : holds
    licenses ||--o{ internationalLicenses : "issued using"
    applications ||--o| internationalLicenses : produces
    applications ||--o{ payments : "paid for"
    people ||--o{ documents : uploads
    files ||--o| documents : binary
    users ||--o{ notifications : receives
    users ||--o{ activityLogs : performs
    files ||--o| news : cover
```

---

## 5. Duplicate prevention & integrity guarantees

### 5.1 Index-backed invariants
| Invariant | Mechanism |
|---|---|
| No duplicate National ID | `people.nationalId` unique |
| One driver per person | `drivers.personId` unique |
| One staff and one citizen account per person, unique usernames and emails | `users` compound and partial unique indexes |
| No two open applications of the same "kind" per person | `applications.activeKey` partial unique (§5.2) |
| No two open appointments for the same test of the same application | `testAppointments {applicationId, testTypeId, isOpen}` partial unique |
| One result per appointment | `tests.appointmentId` unique |
| One licence per application | `licenses.applicationId` unique |
| At most one **active** licence per driver per class | `licenses {driverId, licenseClassId}` partial unique on `isActive:true` |
| At most one **active** international licence per driver | `internationalLicenses.driverId` partial unique on `isActive:true` |
| A licence can't be detained twice at once | `detainedLicenses.licenseId` partial unique on `isReleased:false` |
| No double charge | `payments.idempotencyKey` unique |
| Slot never overbooked | conditional update `{_id, bookedCount: {$lt: capacity}, isActive:true}` + `$inc` |

### 5.2 `activeKey` construction (Approved D-08)
Set on creation and `$unset` on `completed` / `cancelled` / `rejected`:

| Type | activeKey |
|---|---|
| `NEW_LOCAL_LICENSE` | `NLL:{personId}:{licenseClassId}` (allows concurrent unfinished applications for different classes, blocks duplicates for the same person + class) |
| `RETAKE_TEST` | `RT:{originalApplicationId}:{testTypeId}` |
| `RENEW_LICENSE` / `REPLACE_LOST_LICENSE` / `REPLACE_DAMAGED_LICENSE` | `LIC:{sourceLicenseId}` (one open service per licence at a time, so a licence can't be renewed and replaced at once) |
| `RELEASE_DETAINED_LICENSE` | `REL:{detentionId}` |
| `NEW_INTERNATIONAL_LICENSE` | `NIL:{personId}` |

### 5.3 Consistency rules handled in services (inside transactions)
- **Eligibility re-check at every state change.** For example, the licence must still be "not detained" at the moment of issuance, not only when the application was submitted.
- **Optimistic concurrency** (`versionKey` / `__v` with `optimisticConcurrency: true`) on `applications`, `licenses` and `testSlots`.
- **Fees are computed server-side** from current configuration and snapshotted into `payments`, `applications.fees`, `testAppointments.paidFeesPiasters` and `licenses.paidFeesPiasters`.
- **No cascading deletes.** Licences, tests, payments and activity logs are never deleted. People and users are archived when they have dependants (D-13).

---

## 6. Validation rules (shared by backend Zod schemas and frontend forms)

### 6.1 Egyptian National ID (14 digits) — structural validation only
Structure: `C YYMMDD GG SSS G K`

| Position | Meaning | Local check |
|---|---|---|
| 1 | Century: `2` = 1900–1999, `3` = 2000–2099 | must be 2 or 3 |
| 2–7 | Birth date YYMMDD | must be a real calendar date, not in the future, and must **equal** `dateOfBirth` |
| 8–9 | Governorate code | must be in the approved map: 01 Cairo, 02 Alexandria, 03 Port Said, 04 Suez, 11 Damietta, 12 Dakahlia, 13 Sharqia, 14 Qalyubia, 15 Kafr El-Sheikh, 16 Gharbia, 17 Monufia, 18 Beheira, 19 Ismailia, 21 Giza, 22 Beni Suef, 23 Fayoum, 24 Minya, 25 Assiut, 26 Sohag, 27 Qena, 28 Aswan, 29 Luxor, 31 Red Sea, 32 New Valley, 33 Matrouh, 34 North Sinai, 35 South Sinai, 88 Born abroad |
| 10–12 | Sequence | digits |
| 13 | Gender (odd = male, even = female) | must match `gender` |
| 14 | Check digit | **not validated**. The algorithm isn't officially published, so validating it could reject real IDs |

Also: exactly 14 ASCII digits after converting Arabic-Indic digits (٠-٩) to Latin, and a uniqueness check in the DB.
> [!WARNING]
> Passing these checks only proves the number is **well-formed**. It does **not** prove that the person exists or that the applicant owns the ID. That needs official integration (for example a Civil Status Organization / Digital Egypt identity service), which is out of scope. The interim control is a **document check at the counter** (D-14).

### 6.2 Egyptian mobile numbers
- Accepted input forms: `01XXXXXXXXX`, `+201XXXXXXXXX`, `00201XXXXXXXXX`, `201XXXXXXXXX`, with spaces and dashes ignored and Arabic-Indic digits converted.
- After stripping the country code the local form must match `^01[0125]\d{8}$` (010 Vodafone, 011 Etisalat/e&, 012 Orange, 015 WE). That is 11 digits.
- **Stored as E.164** `+201XXXXXXXXX`. **Displayed** in local form `010 1234 5678`, always with LTR isolation inside RTL text.
- Landlines are rejected for the mobile field.

### 6.3 Other rules
- Names (`name.first`..`last`): **Arabic or English (Latin) letters**, spaces, apostrophes, and hyphens (`2–50` chars per part; digits and special symbols rejected). `nameEn` uses Latin letters only (auto-populated if `name` is already Latin).
- Age check: `ageAt(today, dateOfBirth) ≥ licenseClass.minimumAge`, evaluated at **submission and again at issuance** (D-32).
- Money: integer piasters ≥ 0. Fines > 0.
- Dates: appointments must fall inside an active slot (citizen) or in the future (staff). Never in the past.
- Strings are trimmed. HTML is only allowed in `news.content`, and it is sanitised.

---

## 7. Transaction requirements

| # | Operation | Documents touched atomically |
|---|---|---|
| T1 | Submit application | counter → `applications` (+activeKey) → `payments` (pending, portal) or (paid, counter cash) → `activityLogs` |
| T2 | Confirm payment (webhook, simulator or cash) | `payments` paid → target transition (application `pending_payment→submitted`, appointment `pending_payment→scheduled`, detention fine settled) → `notifications` → `activityLogs` |
| T3 | Book appointment | `testSlots` conditional `$inc` → (`applications` RETAKE_TEST created if it's a retake) → `testAppointments` (isOpen) → `payments` → `activityLogs` |
| T4 | Cancel / expire appointment | `testAppointments` → `testSlots` `$inc -1` → `payments` cancel or refund flag |
| T5 | Record test result | `tests` → `testAppointments` (isLocked, completed, isOpen unset) → retake application `completed` → owner application → `ready_for_issuance` if every required test has passed → `notifications` |
| T6 | Issue first-time licence | eligibility re-check → `payments` (licence fee paid) → `drivers` (upsert by personId) → `licenses` → `applications` completed (+unset activeKey) |
| T7 | Renewal / lost / damaged replacement | old `licenses` deactivate (+replacedBy) → new `licenses` → `applications` completed |
| T8 | Detain licence | `detainedLicenses` insert → `licenses.isDetained=true` |
| T9 | Release licence | `payments` (fine + application fee) → `detainedLicenses` released → `licenses.isDetained=false` → `applications` completed |
| T10 | Issue international licence | previous active `internationalLicenses` deactivate (superseded) → insert new → `applications` completed |
| T11 | Citizen registration | `people` (if new) → `users` |

Every transaction uses `session.withTransaction()` (automatic retry on `TransientTransactionError`) with `readConcern: 'snapshot'` and `writeConcern: 'majority'`. The audit log is written in the same session.

---

## 8. Approved Development & Demo Seed Data (`EGP` Only)

> **Important Disclaimer:** The monetary values below use the approved `×50` multiplier solely as **development and academic demonstration seed data**. They are **not** official Egyptian government statutory tariffs. All fees are stored directly as integer piasters in `EGP` (no automatic currency conversion exists anywhere in the codebase) and remain 100% configurable via the Admin Dashboard.

| Application Type Code | Arabic Title | Demo Seed Fee (EGP) | Stored `feePiasters` |
|---|---|---|---|
| `NEW_LOCAL_LICENSE` | إصدار رخصة قيادة لأول مرة | 250 EGP | `25000` |
| `RETAKE_TEST` | إعادة فحص | 250 EGP | `25000` |
| `RENEW_LICENSE` | تجديد رخصة قيادة | 500 EGP | `50000` |
| `REPLACE_LOST_LICENSE` | إصدار بدل فاقد لرخصة قيادة | 1,000 EGP | `100000` |
| `REPLACE_DAMAGED_LICENSE` | إصدار بدل تالف لرخصة قيادة | 1,000 EGP | `100000` |
| `RELEASE_DETAINED_LICENSE` | فك حجز رخصة قيادة | 250 EGP | `25000` |
| `NEW_INTERNATIONAL_LICENSE` | إصدار رخصة قيادة دولية | 1,000 EGP | `100000` |

Also seeded idempotently on first boot: Countries (`EG` default) · 7 Licence Classes (§3.7) · 3 Test Types (§3.8: Vision `500 EGP`, Written `1,000 EGP`, Practical `1,500 EGP`) · Default RBAC Roles · Initial `system_admin` (credentials from `.env`, `mustChangePassword=true`) · Default `settings` (`internationalLicense.validityYears = 1`, `renewal.earlyWindowDays = 30`, `booking.citizenSelfBookingTestTypes = ['VISION', 'WRITTEN']`, `booking.holdMinutes = 15`).
