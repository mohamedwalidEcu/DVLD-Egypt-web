# Software Requirements Specification (SRS)
## DVLD Egypt — Driving & Vehicle License Department Web Platform

**Version:** 1.0 (Production Baseline)  
**Document Status:** Completed & Verified against Implementation  

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the functional, non-functional, security, data integrity, and operational requirements for the **DVLD Egypt Web Platform**—a full-stack bilingual (Arabic RTL default / English LTR) web application digitizing driver licensing, sequential testing, payments, detentions, and administrative oversight for Egyptian traffic departments.

### 1.2 Scope
The system replaces single-desktop legacy licensing workflows with a dual-channel web architecture serving:
1. **Public Visitors**: Explore licensed services, license classes, bilingual department news, and an interactive EGP Fee Simulator.
2. **Citizens (Standard Users)**: Register using verified 14-digit Egyptian National IDs, manage profile/documents, submit online applications across 7 core licensing services, pay fees in Egyptian Pounds (EGP), book eligible test slots, view digital driving licenses and International Driving Permits, and track notifications.
3. **Department Employees & Administrators (7 Staff Roles)**: Process counter walk-ins, verify physical identities and uploaded documents, collect cash EGP payments, configure test slots, record exam grades and absences, issue/renew/replace licenses, record and release detentions, publish bilingual news, manage RBAC users/roles, and analyze KPI dashboards and immutable audit logs.

---

## 2. Actors & User Classes

| Actor / Role | Audience | Primary Responsibilities |
|---|---|---|
| **Public Guest** | Unauthenticated | View homepage, service catalog, fee simulator, license classes, and published news |
| **Citizen (`citizen`)** | `aud: citizen` | Self-registration, profile & 4-part Latin name management, document uploads, online applications, EGP payments, self-bookable exam scheduling, viewing issued licenses & detentions |
| **System Administrator (`system_admin`)** | `aud: staff` | Full platform governance: RBAC roles, staff users, system configuration, fees, dashboard, audit logs |
| **Branch Manager (`branch_manager`)** | `aud: staff` | Operational supervision, test slot capacity management, test score corrections, manual payment refunds, audit log inspection |
| **Licensing Officer (`licensing_officer`)** | `aud: staff` | Application review (approve/reject), identity verification, document acceptance/rejection, license issuance/renewal/replacement, detention release |
| **Counter Clerk (`counter_clerk`)** | `aud: staff` | Counter walk-in intake, citizen lookup/registration, cash collection, test appointment booking & rescheduling |
| **Examiner (`examiner`)** | `aud: staff` | Daily test queue review, grading Vision/Practical (Pass/Fail) and Written (0–100 score), marking no-shows |
| **Traffic Officer (`traffic_officer`)** | `aud: staff` | License inquiry, recording license detentions with EGP fines and mandatory reasons |
| **Content Editor (`content_editor`)** | `aud: staff` | Creating, editing, pinning, publishing, and unpublishing bilingual News CMS articles |

---

## 3. Functional Requirements

### FR-01: Identity, Authentication & Access Control
- **FR-01.1** Citizens register and authenticate via JWT Access Tokens + rotating HTTP-only Refresh Cookies (`dvld_rt_c`), scoped strictly to `aud: citizen` and `/api/v1/me/*`.
- **FR-01.2** Staff users authenticate separately (`aud: staff`, cookie `dvld_rt_s`) with mandatory initial password change (`mustChangePassword`) and strict server-side permission checks (`authorize(...)`) on every staff endpoint.
- **FR-01.3** Passwords are hashed using Argon2; refresh token reuse triggers full session family revocation (`logout-all`).
- **FR-01.4** Staff members are forbidden from reviewing, verifying, collecting cash on, grading, or issuing licenses for their own personal applications (`SELF_PROCESSING_FORBIDDEN`).

### FR-02: People Registry & Document Verification
- **FR-02.1** Every person record validates a 14-digit Egyptian National ID (century, birth date, governorate code `01`–`35`/`88`, gender parity) and normalizes Egyptian mobile numbers (`+20 1[0125]...`).
- **FR-02.2** Citizens upload required private documents (`national_id_copy`, `training_certificate`) and personal photos, validated server-side via MIME/magic-byte inspection (`file-type`) and re-encoded via `sharp` before storage outside web root.
- **FR-02.3** Staff review documents (`accept` / `reject` with mandatory reason) and mark physical National ID verification (`identityVerified`).

### FR-03: Seven Core Licensing Services & Application Engine
The system supports 7 distinct Mongoose application discriminator workflows with eligibility pre-checks and a 7-state lifecycle (`pending_payment`, `submitted`, `in_progress`, `ready_for_issuance`, `completed`, `rejected`, `cancelled`, `expired`):
1. **`NEW_LOCAL_LICENSE`**: Age check per license class (e.g., `18+` or `21+`), single open application per `(personId, licenseClassId)`, required documents check.
2. **`RETAKE_TEST`**: Linked to a failed latest attempt of a specific test type (`previousTestNumber`/`failedTestId`), bundling retake application fee + test fee.
3. **`RENEW_LICENSE`**: Verifies active/expired eligibility window, Vision-only test pass, and physical surrender of the existing license card.
4. **`REPLACE_LOST_LICENSE`**: Verifies active non-detained source license; transfers remaining validity without requiring card surrender.
5. **`REPLACE_DAMAGED_LICENSE`**: Verifies active non-detained source license; requires confirmation of damaged card surrender.
6. **`RELEASE_DETAINED_LICENSE`**: Verifies open detention record; settles detention fine + release fee atomically inside a transaction (`T9`).
7. **`NEW_INTERNATIONAL_LICENSE`**: Verifies active non-detained Class-3 local license, 4-part Latin name (`nameEn`), caps expiry at local license expiry (max 1 year), and supersedes prior active international permits (`T10`).

### FR-04: Sequential Testing, Slots, 3-Strike Policy & FIFO Auto-Assignment
- **FR-04.1** Tests execute strictly sequentially per license type: `VISION` → `WRITTEN` (integer `0–100` score against configurable passing threshold `70`) → `PRACTICAL`.
- **FR-04.2** Test slots use atomic conditional `$inc` increments to prevent overbooking under concurrent requests.
- **FR-04.3** Slots whose citizen self-booking is disabled (`allowCitizenBooking: false`) automatically pull eligible waiting `in_progress` applicants in FIFO order up to slot capacity with `isCashAtUnit: true` (`holdExpiresAt: null`), enabling counter staff to collect cash, cancel, or reschedule+collect cash atomically.
- **FR-04.4** Staff may delete unbooked slots (`bookedCount === 0`) and cannot record test results or mark no-shows before `appointmentDate` (`APPOINTMENT_TIME_NOT_REACHED`).
- **FR-04.5** A **3-Strike Per-Exam No-Show Policy** tracks absences per `(applicationId, testTypeId)`: `1st` no-show grants a free rebook, `2nd` requires paying a new test fee, and `3rd` automatically cancels the parent application; passing an exam resets the active absence counter to `0` for the next exam.

### FR-05: Financial Engine (EGP Piasters) & Payments
- **FR-05.1** All monetary amounts are stored and computed exclusively server-side in integer EGP piasters (`1 EGP = 100 piasters`).
- **FR-05.2** Payments support `Idempotency-Key` deduplication across citizen online checkout (`SimulatedOnlineProvider`) and branch counter cash receipts (`CounterCashProvider`), plus manager-authorized refunds with audit reasons.

### FR-06: License Issuance, Detentions & Inquiry
- **FR-06.1** Issuing any license executes an atomic transaction verifying every checklist rule (`issuance-check`: status, paid fees, passed tests, accepted docs, verified identity, personal photo, age/detention/surrender constraints).
- **FR-06.2** Citizens view printable Digital Local License and Digital International Driving Permit cards on the portal.

### FR-07: Bilingual News CMS
- Staff editors manage bilingual `{ar, en}` news articles with cover uploads, XSS-sanitized HTML body previews, pinning, publishing, unpublishing, and soft-deletion.

### FR-08: Notifications, Background Jobs, Audit Logs & Analytics Dashboard
- **FR-08.1** Five scheduled `node-cron` jobs execute idempotently with distributed locks (`JobLock`): expired appointment hold release, unpaid application expiration, 24h appointment reminders, 30-day license expiry alerts, and payment reconciliation.
- **FR-08.2** Admin dashboard delivers date-range KPIs, Recharts charts (applications by service, test pass rates, daily EGP revenue), live work queues, and masked immutable activity logs.

---

## 4. Non-Functional Requirements

| Category | Requirement Target |
|---|---|
| **Bilingual & Directionality** | Arabic (`ar-EG`, RTL) default with runtime switch to English (`en-US`, LTR); 1:1 i18n key parity verified in CI tests. |
| **Responsive & Accessible UI** | Full layout support across Desktop (`1440px`), Tablet (`768px`), and Mobile (`375px`), supporting Light & Dark themes with WCAG 2.1 AA contrast. |
| **Security & OWASP Top 10** | Strict CORS allowlists, Helmet HTTP headers, tiered rate limiting, NoSQL injection & XSS sanitization (`sanitize-html`), Zod request validation, zero secrets committed to Git. |
| **Data Integrity** | MongoDB Replica Set multi-document ACID transactions (`withTransaction`), partial unique indexes, soft-archiving instead of destructive deletion. |
| **Observability & Readiness** | Structured Pino request logging (`X-Request-Id`), centralized error codes (`errorCodes.js`), and `/api/health` + `/api/v1/health` readiness checks. |
| **Automated Verification** | 39 passing automated tests (31 backend unit + replica-set integration tests + 8 frontend validator/contract/i18n tests), plus Playwright E2E journeys. |
