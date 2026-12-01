# Project Overview

> **Document Role:** High-level vision, project scope, system actors, functional requirements, and non-functional requirements for the Egyptian Driving & Vehicle License Department (DVLD) Web Application.
> **Related Documents:** [traceability-matrix.md](./traceability-matrix.md) · [system-architecture.md](./system-architecture.md) · [erd-analysis.md](../database/erd-analysis.md)

---

## 1. Project Vision

The **Egyptian Driving & Vehicle License Department (DVLD) Web Application** transforms a traditional desktop counter-only licensing system into a secure, bilingual (Arabic-first RTL / English LTR), modern digital government platform.

It serves two primary audiences over a unified backend and MongoDB database:
1. **Egyptian Citizens** — via a self-service **Citizen Portal** where citizens can register, check eligibility, submit driving license applications, upload required documents, pay fees in Egyptian Pounds (EGP), book eligible test appointments, track status, receive notifications, view issued licenses, and read official department news.
2. **Government Employees & Administrators** — via a role-protected **Admin & Employee Dashboard** where authorized staff process counter walk-ins and online applications, verify identities and documents, manage test slots and appointments, record vision/written/practical test results, issue/renew/replace local and international licenses, detain and release licenses, manage system fees and classes, publish homepage news, and audit system-wide activity.

---

## 2. Scope Definition

### 2.1 In Scope
- **Dual Web Interfaces:** Public Homepage & News, Citizen Self-Service Portal, and Staff/Admin Dashboard.
- **All 7 Core DVLD Services:**
  1. First-Time Local Driving License Issuance (across 7 license classes).
  2. Test Retake Service (linked to failed tests and original applications).
  3. Driving License Renewal (with mandatory Vision Test and old license surrender tracking).
  4. Replacement for Lost Driving License (with non-detention verification).
  5. Replacement for Damaged Driving License (with mandatory damaged card surrender confirmation).
  6. Detained License Release (with fine + release fee settlement and release tracking).
  7. International Driving License Issuance (for active, non-detained Class 3 holders, enforcing single active license).
- **Counter + Online Dual-Channel Intake:** Citizens apply online for themselves; employees can still register walk-in citizens by National ID and collect cash at the counter.
- **Sequential Testing Engine:** Strict enforcement of Vision → Written (with score out of 100) → Practical test ordering, appointment locking after result recording, and slot-based capacity management.
- **Driver & License Registry:** Automatic single-time Driver creation upon first license issuance, full historical license chain (`replacesLicenseId` / `replacedByLicenseId`), and inquiry by National ID or License Number.
- **Detention Management:** Detaining active licenses with fine amount, mandatory reason, and date; releasing after payment.
- **Egyptian Localization & Validation:**
  - Arabic (`ar-EG`, RTL) as default language; English (`en`, LTR) with complete translation coverage.
  - Structural validation of 14-digit Egyptian National IDs (century, DOB, governorate code, gender parity) and uniqueness enforcement.
  - Validation and E.164 normalization (`+201XXXXXXXXX`) of 11-digit Egyptian mobile numbers (`010`, `011`, `012`, `015`).
  - Exclusive use of **Egyptian Pounds (EGP / جنيه مصري)** stored as integer piasters.
- **Payments & Fee Snapshotting:** Server-computed fee amounts, online payment adapter (simulated in dev/MVP, ready for Paymob/Fawry) + counter cash collection, receipt generation, and historical fee snapshots.
- **Content Management (CMS):** Dedicated Homepage News module supporting bilingual articles, cover images, draft/published/unpublished states, and featured pinning.
- **Security, RBAC & Auditing:** Separate citizen/staff authentication audiences, Argon2id password hashing, JWT access + rotated httpOnly refresh tokens, fine-grained permissions, separation-of-duties guards, private document storage, and immutable activity logs.
- **Theming:** Accessible, high-contrast Light Mode and Dark Mode persisted across sessions.

### 2.2 Out of Scope (Phase 1)
- Vehicle registration, vehicle inspection, and traffic plate management (the original DVLD specification covers *driver* licensing only — "نظام رقم 1: نظام اصدار وادارة رخص السائقين").
- Live integration with the Egyptian Civil Status Organization (الأحوال المدنية) for real-time National ID biometric/ownership verification (replaced by counter physical ID verification before license issuance).
- Online/automated execution of the Written Exam (per OR-14, the exam is conducted outside the system and its score out of 100 is recorded by an examiner).
- Physical smart-card printer hardware integration (the system generates printable license summaries and tracks physical card surrender/handover).
- Native mobile apps (iOS/Android) — delivered as a fully responsive web application across mobile, tablet, and desktop.

---

## 3. System Actors & Roles

| Actor | Interface | Description & Key Responsibilities |
|---|---|---|
| **Visitor (Unauthenticated)** | Public Pages | Browse homepage, services catalog, license class requirements, FAQs, and published news; register or log in. |
| **Citizen (`citizen`)** | Citizen Portal | Manage contact profile, check service eligibility, submit applications, upload documents, pay fees online, book/reschedule eligible test slots, view test results, view local/international licenses and detentions, receive notifications. |
| **Counter Clerk (`counter_clerk`)** | Staff Dashboard | Look up/add People by National ID, submit walk-in counter applications, collect cash payments, review uploaded documents, book/manage test appointments. |
| **Examiner (`examiner`)** | Staff Dashboard | View daily scheduled test queues by test type, record Vision, Written (with 0–100 score), and Practical test results. |
| **Licensing Officer (`licensing_officer`)** | Staff Dashboard | Verify citizen physical identity, review/approve/reject applications, confirm physical surrender of expired/damaged cards, issue/renew/replace local licenses, issue international licenses, process detention releases. |
| **Traffic Officer (`traffic_officer`)** | Staff Dashboard | Inquiry licenses by National ID or License Number, record license detentions with fine fees and detention reasons. |
| **Content Editor (`content_editor`)** | Staff Dashboard | Draft, edit, translate (AR/EN), upload cover images, and publish/unpublish homepage news articles. |
| **Branch Manager (`branch_manager`)** | Staff Dashboard | View operational analytics, manage test appointment slot capacity, authorize test result corrections, process payment refunds, administratively deactivate licenses, inspect activity logs. |
| **System Administrator (`system_admin`)** | Staff Dashboard | Full administrative control: manage staff users and roles/permissions, update license class ages/validities/fees, update test fees and application fees, manage global settings, view audit logs. |

---

## 4. Functional Requirements Summary

### 4.1 Public & Content Module
- **FR-PUB-01:** Render a bilingual landing page (Hero, Services overview, License Classes & fees, How It Works, Latest Published News, FAQ, Footer) defaulting to Arabic RTL.
- **FR-PUB-02:** Display only `published` news articles (`publishedAt <= now`, `isDeleted = false`) with pagination and article detail view (`/news/:slug`).

### 4.2 Citizen Portal Module
- **FR-CIT-01:** Citizen self-registration using 14-digit Egyptian National ID, 4-part name (**Arabic or English letters**), DOB, gender, governorate/address, Egyptian mobile number, email, and password. Link automatically if Person record already exists without a citizen account (subject to verification rules).
- **FR-CIT-02:** Pre-submission interactive eligibility checker explaining exact pass/fail rules for any service or license class.
- **FR-CIT-03:** Guided application submission for all 7 services with document upload (National ID copy, driving training certificate, etc.).
- **FR-CIT-04:** Online fee payment in EGP with itemized breakdown, idempotency protection, and downloadable payment receipt.
- **FR-CIT-05:** Self-service booking, rescheduling, and cancellation of eligible test appointments within active capacity slots.
- **FR-CIT-06:** Real-time application status timeline, test appointment history/scores, digital view of issued local/international licenses, detention alerts, and in-app notifications.

### 4.3 Staff & Admin Operations Module
- **FR-ADM-01 (Dashboard):** Display KPIs (applications by status/type, daily test pass rates, issued licenses, active detentions, revenue in EGP) and actionable staff work queues.
- **FR-ADM-02 (People Registry):** Search by National ID, Person Number, phone, or normalized Arabic name; create/edit People; enforce unique National ID; verify physical identity; archive records safely without breaking historical references.
- **FR-ADM-03 (Application Processing):** Filter/search applications by Application Number, National ID, type, and status; counter walk-in intake; review documents; approve or reject with mandatory reason.
- **FR-ADM-04 (Scheduling & Tests):** Configure test slot schedules and capacities; book/reschedule/cancel/mark no-show; record test results in strict order (Vision → Written with score → Practical) and lock appointments immediately upon recording.
- **FR-ADM-05 (Drivers & Licensing):** Auto-create Driver record on first license issuance; issue first-time, renewed, lost-replacement, damaged-replacement, and international licenses only when all server-side guards pass; inquire by National ID or License Number.
- **FR-ADM-06 (Detentions):** Detain active licenses with reason and fine in EGP; process release applications after fine + application fee payment.
- **FR-ADM-07 (Users, Roles & Config):** Link staff users to People; activate/freeze accounts; assign granular RBAC roles; configure application fees, test fees, license class rules (age, validity, fees), and international license validity.
- **FR-ADM-08 (News CMS):** Create, edit, soft-delete, pin, publish, and unpublish bilingual news articles with sanitized rich text and cover images.
- **FR-ADM-09 (Audit Trail):** Record actor, timestamp, IP, entity, action, and PII-masked before/after diffs on every mutation.

---

## 5. Non-Functional Requirements (NFRs)

| Category | Requirement | Target / Mechanism |
|---|---|---|
| **Localization & Directionality** | Native Arabic (`ar-EG`, RTL) default + complete English (`en`, LTR) | Zero hardcoded UI strings; CSS logical properties; locale-aware date/number/EGP formatting; instant `<html dir lang>` switching. |
| **Security** | Defense-in-depth authentication, RBAC, and PII protection | Argon2id hashing, short-lived JWT + rotated `httpOnly` refresh cookies, audience isolation (`citizen` vs `staff`), strict Zod validation, rate limiting, magic-byte upload checks. |
| **Data Integrity & Concurrency** | Zero duplicate licenses, appointments, or National IDs under concurrent load | MongoDB replica-set multi-document ACID transactions + partial unique indexes + optimistic concurrency (`__v`) + `Idempotency-Key` headers. |
| **Performance** | Fast interactive workflows on Egyptian broadband and 4G networks | Route-level code splitting, initial JS bundle < 200 KB gzipped, indexed MongoDB queries (< 150 ms p95 API latency for standard reads). |
| **Accessibility & Theming** | Usable by citizens of all ages in bright daylight or low light | WCAG 2.1 AA contrast ratios (≥ 4.5:1) in both Light and Dark themes; keyboard navigation via Radix primitives; clear Arabic typography (`Cairo` / `IBM Plex Sans Arabic`). |
| **Maintainability & Readability** | Strict separation between Frontend and Backend; university-project clarity | Independent `frontend/` and `backend/` folders, clean **JavaScript (ES Modules + JSX)** throughout, thin controllers + domain service layer, clear naming/comments, automated ESLint + Vitest checks. |
| **Auditability & Legal Retention** | Permanent traceability of licensing decisions | No physical deletion of licenses, tests, payments, or audit logs; soft-archiving for People and Users; snapshot storage of paid fees. |
