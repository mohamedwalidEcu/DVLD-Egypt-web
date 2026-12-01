# Implementation Roadmap

> **Purpose:** Phased delivery plan, module dependencies, testing strategy, and implementation order for building the DVLD Web Application **after** architectural approval.
> **Gate Rule:** Phase 1 begins **only** after the open decisions in [architecture-review.md](../architecture/architecture-review.md) are resolved and approved.

---

## 1. Phase Dependency Graph

```mermaid
flowchart LR
    P0["Gate 0\nArchitecture & Decisions Approval"] --> P1["Phase 1\nFoundation, DB, Auth, i18n & Theme"]
    P1 --> P2["Phase 2\nPeople, Reference Config & Uploads"]
    P2 --> P3["Phase 3\nApplications, Payments & First-Time License"]
    P3 --> P4["Phase 4\nScheduling, Sequential Tests & Retakes"]
    P4 --> P5["Phase 5\nRenewals, Replacements, Detentions & Intl"]
    P2 --> P6["Phase 6\nPublic Homepage & News CMS"]
    P5 --> P7["Phase 7\nDashboards, Notifications, Jobs & Hardening"]
    P6 --> P7
```

---

## 2. Development Phases & Deliverables

### Phase 1 — Foundation, Tooling, Auth, RBAC, i18n & Theme (`P0`)
- **Backend:** Initialize `backend/` (Node.js 20 + Express + **JavaScript ES Modules `"type": "module"`**, Zod env loader, MongoDB replica-set connector, `pino` logger, `AppError` + centralized error handler, `counters` + `auditPlugin` + `withTransaction`). Implement `roles`, `users`, `refreshTokens`, `auth` endpoints (Citizen & Staff login, refresh rotation, logout, password change), `authenticate` & `authorize` middlewares, and `audit` writer.
- **Frontend:** Initialize `frontend/` (Vite + React + **JavaScript JSX**, Tailwind + semantic Light/Dark CSS variables, `i18next` AR default RTL / EN LTR, Radix `DirectionProvider`, `httpClient.js` with 401 refresh queue, `PublicLayout` / `CitizenLayout` / `AdminLayout`, UI primitives, Language & Theme switchers). Build Citizen Login/Register, Admin Login, Users Management, and Roles Matrix UI.
- **Exit Criteria:** Arabic RTL & English LTR switch cleanly across Light/Dark modes; citizen & staff JWT/refresh flows pass integration tests; RBAC blocks unauthorized routes.

### Phase 2 — People Registry, Egyptian Validators, Reference Catalogs & File Storage (`P0`)
- **Backend:** Shared 14-digit Egyptian National ID validator + `+20` mobile normalizer (tested against shared vectors); `countries`, `licenseClasses`, `testTypes`, `applicationTypes`, `settings` models + idempotent seeders (`×50` EGP demo values, editable in Admin) + admin update endpoints; `files` (`multer` + `file-type` + `sharp` private/public storage) & `documents` module; `people` module (NID lookup, CRUD, masking, physical identity verification, soft-archiving).
- **Frontend:** `NationalIdInput`, `EgyptianPhoneInput`, `FileDropzone`, `DataTable`; Admin People Registry & Person 360°; Citizen Profile page; Admin Configuration tabs (Fees, License Classes, Test Types, Settings).
- **Exit Criteria:** Duplicate NIDs rejected at DB & API level; private photos/documents stream only to authorized callers; admin fee edits persist and log to `activityLogs`.

### Phase 3 — Generic Applications Engine, EGP Payments & First-Time Application Intake (`P1`)
- **Backend:** `applications` base model + 7 Mongoose discriminators + `activeKey` partial unique index + `statusMachine` + `/me/eligibility` engine; `payments` module (server-side EGP piaster fee calculation, `CounterCashProvider`, `SimulatedOnlineProvider`, idempotency, receipts); Citizen & Counter application submission (`NEW_LOCAL_LICENSE`), document review, and staff approve/reject endpoints.
- **Frontend:** Citizen Services overview, Dynamic Application Wizard (`/portal/apply/:serviceCode`), EGP Checkout & Receipt view, My Applications & Application Details timeline; Admin Applications Queue, Counter Walk-in Intake Wizard, and Application Review workspace.
- **Exit Criteria:** Citizens and counter clerks can submit First-Time License applications, pay in EGP, upload/review documents, and transition through `pending_payment → submitted → in_progress` or `rejected`.

### Phase 4 — Slot Scheduling, Sequential Tests, Retakes & First-Time License Issuance (`P1`)
- **Backend:** `testSlots` & `testAppointments` (atomic capacity `$inc`, partial unique `isOpen`, 15-min hold, sequence guard Vision → Written → Practical); `tests` result recording (score 0–100 on Written, appointment lock, auto-transition to `ready_for_issuance`); `RETAKE_TEST` atomic workflow (Service 2, both citizen button and staff lookup by `previousTestNumber`); `drivers` & `licenses` first-time issuance transaction (T6) with full server-side `issuance-check`.
- **Frontend:** Admin Slot Capacity Manager, Appointments list, Examiner Daily Test Queue & Result Modal; Citizen Slot Picker, My Appointments, Retake flow; Admin `IssuanceChecklistPanel` & Issue License drawer; Citizen My Licenses & `LicensePreviewCard`; Admin Licenses Inquiry & Drivers Registry.
- **Exit Criteria:** Full 14-step First-Time License lifecycle and Test Retake lifecycle pass end-to-end concurrency and sequence-violation tests; system refuses issuance if any test, fee, document, or identity check is incomplete.

### Phase 5 — Remaining Licensing Services: Renewal, Lost, Damaged, Detentions & International (`P1`)
- **Backend:**
  - **Service 3 (`RENEW_LICENSE`):** Eligibility guard, Vision-only test binding, surrendered card check, T7 atomic renewal.
  - **Service 4 (`REPLACE_LOST_LICENSE`) & Service 5 (`REPLACE_DAMAGED_LICENSE`):** Non-detained & active guards, damaged card surrender guard, T7 replacement chain (`replacesLicenseId` / `replacedByLicenseId`).
  - **Detentions & Service 6 (`RELEASE_DETAINED_LICENSE`):** `detainedLicenses` creation (T8) with fine + mandatory reason; release application + combined fine/fee payment + release transaction (T9).
  - **Service 7 (`NEW_INTERNATIONAL_LICENSE`):** `internationalLicenses` model, Class-3 active/non-detained + Latin-name guard, supersede prior active license in T10.
- **Frontend:** Complete wizard variants & license-card quick actions for Services 3–7; Admin Detain License modal & Detentions table; International Licenses tab.
- **Exit Criteria:** All 7 DVLD services operate end-to-end across both Citizen Portal and Counter channels with atomic history preservation.

### Phase 6 — Public Homepage & Bilingual News CMS (`P2`)
- **Backend:** `news` module (draft/publish/unpublish/pin/soft-delete, `sanitize-html` rich-text cleaning, public cover images, `/public/news` endpoints).
- **Frontend:** Complete Public Homepage (Hero, Services, License Classes, How It Works, Latest News, FAQ, Footer), Public News directory & article reader, and Admin News CMS with lazy-loaded bilingual Tiptap editor.
- **Exit Criteria:** Only published news appears publicly; unpublishing or soft-deleting removes articles immediately; AR/EN fallback works cleanly.

### Phase 7 — Operational Dashboard, Notifications, Background Jobs & Hardening (`P2`–`P3`)
- **Backend:** `notifications` endpoints + triggers across T2/T5/T6–T10; `dashboard` KPI & queue aggregations; `node-cron` jobs (hold expiry, unpaid app expiry, 24h reminders, 30-day license expiry alerts, payment reconciliation); Admin `audit-logs` viewer API; rate-limit tuning & security audit.
- **Frontend:** Admin KPI Dashboard & Recharts visualizations, Notification Bell & Center, Admin Activity Logs & JSON Diff Drawer, print stylesheets, accessibility/RTL polish, and full Playwright E2E suite.
- **Exit Criteria:** Zero critical accessibility/RTL defects; all unit, integration, and E2E suites green in CI.

---

## 3. Comprehensive Testing Strategy

| Test Layer | Tooling | Mandatory Coverage Targets |
|---|---|---|
| **Unit Tests** | `Vitest` (Frontend & Backend) | 100% branch coverage on: 14-digit Egyptian NID validator, Egyptian mobile normalizer, EGP piaster math, `statusMachine` transitions, age calculator in `Africa/Cairo`, and localized field fallback. |
| **API & Transaction Integration Tests** | `Vitest` + `Supertest` + `mongodb-memory-server` (**Replica Set mode**) | Every endpoint's RBAC matrix (`401`/`403`), citizen cross-tenant isolation (`404` on foreign IDs), all 7 service workflows, issuance guard rejections, and **parallel race-condition tests** (`Promise.all` testing double slot booking, duplicate NID registration, double license issuance, and double detention). |
| **Translation & Contract Parity Check** | Custom CI script (`.js`) | Fails build if `ar/*.json` and `en/*.json` keys diverge, if any backend `errorCodes.js` entry lacks AR/EN translations, if any `.ts`/`.tsx` file is accidentally introduced, or if `$` currency literals appear in UI templates. |
| **End-to-End (E2E) Browser Tests** | `Playwright` | Golden paths (Citizen register → First-time license → Counter ID verify → Vision/Written/Practical → Issue license; Detain → Citizen pay fine → Release; Admin publish News → Homepage verify) executed in **Arabic RTL (Light)** and **English LTR (Dark)** across Desktop and Mobile viewports. |
