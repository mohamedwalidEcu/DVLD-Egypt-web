# Sitemap & Page Specifications

> **Purpose:** Complete route hierarchy and page-by-page specification for Public Views, the Citizen Self-Service Portal, and the Admin / Employee Dashboard.
> **Design Consolidation Rule:** Redundant single-action screens (such as separate "Issue License" or "Test Results" standalone pages detached from context) are consolidated into contextual drawers/modals or unified dynamic views where appropriate, while preserving dedicated routes for primary operational queues.

---

## 1. Navigation Hierarchy Diagram

```mermaid
flowchart TD
    ROOT["DVLD Web Application"]
    ROOT --> PUB["Public Shell (/)"]
    ROOT --> CIT["Citizen Portal Shell (/portal/*)"]
    ROOT --> ADM["Staff & Admin Shell (/admin/*)"]

    PUB --> P_HOME["/ — Homepage (Hero, Services, Classes, Steps, Latest News, FAQ)"]
    PUB --> P_NEWS["/news & /news/:slug — Official News"]
    PUB --> P_SERV["/services — Services & Fees Guide"]
    PUB --> P_AUTH["/login · /register · /forgot-password · /reset-password"]

    CIT --> C_DASH["/portal — Citizen Overview"]
    CIT --> C_APPLY["/portal/apply/:serviceCode — Dynamic Service Application Wizard"]
    CIT --> C_APPS["/portal/applications & /portal/applications/:id"]
    CIT --> C_APPT["/portal/appointments — My Test Appointments & Slot Booking"]
    CIT --> C_LIC["/portal/licenses — My Local & International Licenses + Detentions"]
    CIT --> C_PAY["/portal/payments & /portal/payments/:id/checkout"]
    CIT --> C_PROF["/portal/profile — Personal Info & Documents"]
    CIT --> C_NOTIF["/portal/notifications — Notification Center"]

    ADM --> A_LOGIN["/admin/login — Staff Sign-In"]
    ADM --> A_DASH["/admin — Analytics & Role Work Queues"]
    ADM --> A_PPL["/admin/people & /admin/people/:id"]
    ADM --> A_APPS["/admin/applications · /admin/applications/new · /admin/applications/:id"]
    ADM --> A_SCHED["/admin/appointments & /admin/test-slots"]
    ADM --> A_TESTS["/admin/tests — Examiner Daily Queue & Result Recording"]
    ADM --> A_LIC["/admin/licenses & /admin/drivers"]
    ADM --> A_DET["/admin/detentions — Detain & Release Registry"]
    ADM --> A_PAY["/admin/payments — Cash & Online Ledger"]
    ADM --> A_NEWS["/admin/news & /admin/news/:id/edit — News CMS"]
    ADM --> A_USERS["/admin/users & /admin/roles"]
    ADM --> A_CFG["/admin/configuration — Classes, Test Fees, Service Fees, Settings"]
    ADM --> A_AUDIT["/admin/audit-logs — Immutable Activity Logs"]
```

---

## 2. Public Interface & Authentication Pages

| Route | Page Name | Purpose | Main Components | Required Data & APIs | Available Actions | Permissions |
|---|---|---|---|---|---|---|
| `/` | **Homepage** | Official public entry point & service guide | Navbar (Lang + Theme toggles), Hero Banner, 7 Services Grid, License Classes Accordion, How-It-Works Stepper, **Latest News Section**, FAQ Accordion, Official Footer | `GET /public/services`, `GET /public/license-classes`, `GET /public/news?limit=3` | Switch AR/EN, toggle Dark/Light, explore services, click "Apply Now" (routes to `/portal/apply/:code` or `/login`), read news | `PUBLIC` |
| `/services` | **Services & Requirements Directory** | Transparent fee & eligibility reference before login | Service Tabs, Fee Breakdown Table (EGP), Required Documents Checklist, Class Age/Validity Comparison Table | `GET /public/services`, `/public/license-classes`, `/public/test-types` | Filter by category, start application | `PUBLIC` |
| `/news` & `/news/:slug` | **Latest News & Article Reader** | Browse all published department announcements | Featured Pinned Article Card, Paginated News Grid, Rich-Text Sanitized Reader, Share/Back links | `GET /public/news`, `GET /public/news/:slug` | Paginate articles, read localized AR/EN content (with fallback banner if EN translation absent) | `PUBLIC` |
| `/login` | **Citizen Login** | Authenticate citizen accounts | National ID (14-digit) Input, Password Input, Remember-session info, Link to `/register` & `/forgot-password` | `POST /auth/citizen/login` | Sign in, request password reset | `PUBLIC` (guest-only guard) |
| `/register` | **Citizen Registration** | Self-register citizen account | 2-Step Registration Form: (1) Egyptian NID + 4-part Name (Arabic or English) + auto-parsed DOB/Gender preview, (2) Governorate/Address + Egyptian Mobile + Email + Password | `GET /public/governorates`, `POST /auth/citizen/register` | Validate NID locally, register & auto-sign-in | `PUBLIC` (guest-only guard) |
| `/forgot-password` & `/reset-password` | **Password Recovery** | Recover citizen account via email token | Email Request Form, New Password + Confirm Form | `POST /auth/password/forgot`, `POST /auth/password/reset` | Request reset link, set new password | `PUBLIC` |

---

## 3. Citizen Portal Pages (`/portal/*` — Requires `aud: 'citizen'`)

> **Universal States Policy (applies to every Citizen & Admin page below):**
> - **Loading State:** Layout-matching directional skeletons (never full-screen blocking spinners for data reads).
> - **Empty State:** Illustrated icon + localized explanation + primary CTA button (e.g., *"لا توجد طلبات حالية — تصفح الخدمات لتقديم طلب جديد"*).
> - **Error State:** Structured alert displaying localized `errors:<CODE>` message + `requestId` copy chip + "Retry" button.

| Route | Page Name | Purpose | Main Components | APIs Used | Actions |
|---|---|---|---|---|---|
| `/portal` | **Citizen Overview** | At-a-glance status of active applications, upcoming test, and licenses | Identity Verification Banner (`unverified` notice), Detention Warning Alert (if any), Active Application Tracker Card, Next Appointment Card, Quick Service Shortcuts | `GET /me/overview` | Resume unpaid checkout, jump to application details, start new service |
| `/portal/apply/:serviceCode` | **Dynamic Service Application Wizard** | Single unified dynamic form engine handling Services 1, 3, 4, 5, 6, and 7 without duplicating 6 separate pages | Step 1: Live Eligibility Check Banner + Target Selector (License Class for First-Time, Owned License for Renew/Replace/Intl, Detention for Release); Step 2: Document Uploader (`NEW_LOCAL_LICENSE` / optional police or damaged photo); Step 3: EGP Fee Summary & Confirm | `POST /me/eligibility`, `GET /me/licenses`, `GET /me/detentions`, `POST /me/documents`, `POST /me/applications` | Verify eligibility live, upload required PDFs/images, submit application & redirect to checkout |
| `/portal/applications` | **My Applications** | Track all current and past applications | Status Filter Tabs (`All`, `Pending Payment`, `In Review`, `In Progress`, `Ready`, `Completed`, `Closed`), Application Cards/Table | `GET /me/applications` | Filter by status/type, open details, pay pending fee |
| `/portal/applications/:id` | **Application Details** | Complete lifecycle timeline, required next action, tests, documents, and payments | Vertical Status Stepper (`statusHistory`), Contextual Next-Action Banner ("Pay Fee" / "Book Vision Test" / "Visit Branch for Issuance"), Sequential Test Progress Cards (Vision → Written score → Practical), Uploaded Documents status list, Itemized Payments list | `GET /me/applications/:id`, `POST /me/applications/:id/cancel` | Pay fee, book/retake test, re-upload rejected document, cancel open application |
| `/portal/appointments` | **My Appointments & Booking** | View upcoming/past tests and self-schedule eligible slots | Upcoming Appointment Card (with countdown & reschedule cutoff info), **Slot Booking Modal** (Date Picker → Available Capacity Slots → Hold & Pay), Past Tests & Scores Table | `GET /me/appointments`, `GET /me/tests`, `GET /me/applications/:id/booking-options`, `POST /me/appointments`, `/reschedule`, `/cancel` | Book first-time or **Retake** appointment, reschedule before cutoff, cancel |
| `/portal/payments` & `/portal/payments/:id/checkout` | **Payments & EGP Checkout** | Complete online fee payments and download receipts | Itemized EGP Invoice Card, Simulated/Gateway Checkout Widget, Printable EGP Receipt View, Payment Ledger Table | `GET /me/payments`, `GET /me/payments/:id`, `POST /me/payments`, `POST /me/payments/:id/simulate` | Pay in EGP, confirm simulated payment (dev/MVP), print receipt |
| `/portal/licenses` | **My Licenses** | Digital wallet of local & international licenses + detention status | Local Licenses Cards (Status badge: `Active`, `Expired`, `Detained`, `Inactive`; Class, Issue/Expiry dates, Conditions notes), International License Card, Detention Details & "Request Release" CTA | `GET /me/licenses`, `GET /me/international-licenses`, `GET /me/detentions` | Inspect license details, trigger Renewal / Lost / Damaged / International / Release directly from a license card |
| `/portal/profile` | **My Profile** | View identity data & update contact/account settings | Read-only Civil Identity Card (NID, 4-part Arabic Name, DOB, Verification badge), Editable Contact Form (Mobile, Email, Address, Latin Name for Intl License), Profile Photo Uploader, Change Password Card, Preferences (Lang/Theme) | `GET /me/profile`, `PATCH /me/profile`, `PUT /me/profile/photo`, `POST /auth/password/change` | Update phone/email/address/Latin name, upload photo, change password |
| `/portal/notifications` | **Notifications** | Full history of system alerts | Filter (`All` / `Unread`), Notification Feed with deep links to target application/license | `GET /me/notifications`, `PATCH /me/notifications/:id/read`, `POST /me/notifications/read-all` | Mark single or all as read, navigate to linked record |

---

## 4. Admin / Employee Dashboard Pages (`/admin/*` — Requires `aud: 'staff'`)

> **Consolidation Decisions vs. Initial Prompt List:**
> - **Issue License** is embedded as a dedicated **Issuance Panel & Guarded Drawer inside `/admin/applications/:id`** (since issuance always requires reviewing the parent application's live checklist), plus quick links from the Ready-for-Issuance queue.
> - **License Classes, Test Types, and Fees Management** are grouped under a unified **`/admin/configuration`** hub with 4 clean tabs (`Application Fees`, `License Classes`, `Test Types`, `System Settings`) to prevent sidebar clutter while keeping distinct URLs (`/admin/configuration/license-classes`, etc.).

| Route | Page Name | Purpose | Main Components | Required Permissions | APIs Used | Actions |
|---|---|---|---|---|---|---|
| `/admin/login` | **Staff Sign-In** | Dedicated employee/admin login | Username + Password form, Forced Password-Change Step (when `mustChangePassword=true`) | `PUBLIC` | `POST /auth/staff/login`, `POST /auth/password/change` | Authenticate staff session |
| `/admin` | **Operational Dashboard** | Executive KPIs & role-specific action queues | KPI Metric Strip (New Apps, Today's Tests, Issued Licenses, Active Detentions, Today's EGP Revenue), Applications-by-Type & Pass-Rate Charts, Role Work Queues ("Awaiting Review", "Ready for Issuance", "Today's Scheduled Tests") | `dashboard.view` | `GET /dashboard/stats`, `GET /dashboard/queues` | Filter date range, click directly into pending queue items |
| `/admin/people` & `/admin/people/:id` | **People Registry & Person 360°** | Manage citizen/person master records (OR-27) | Search Bar (by 14-digit NID, Person No, Phone, Arabic Name), Server DataTable, **Create/Edit Person Drawer**, **Person 360° Page** (Identity status, Linked Accounts, Applications, Driver & Licenses tab) | `people.view` (+ `people.create`, `update`, `update_identity`, `archive`) | `GET /people`, `/people/lookup`, `POST /people`, `PATCH /people/:id`, `POST /people/:id/verify-identity` | Search by NID, add/edit person, verify physical ID card, reveal unmasked PII (`people.view_sensitive`), archive |
| `/admin/applications` & `/admin/applications/new` | **Applications Management & Counter Intake** | Search, filter, and create walk-in applications (OR-02, OR-28) | Multi-filter Toolbar (App No, NID, Service Type, Status, Channel), DataTable, **Counter Intake Wizard** (Step 1: NID Lookup or inline Add Person → Step 2: Select Service/Class or Retake by Test No → Step 3: Collect Cash in EGP) | `applications.view`, `applications.create` | `GET /applications`, `GET /people/lookup`, `POST /applications`, `POST /applications/retake` | Search/filter applications, register walk-in application, collect counter cash |
| `/admin/applications/:id` | **Application Review & Issuance Workspace** | End-to-end staff processing screen for any application | Applicant Summary + Identity Status, Document Review Viewer (Accept/Reject PDFs/images), Status Timeline, Test Progress & Appointments Panel, Payments Ledger + **Collect Cash Modal**, **Live Issuance Checklist & Issue License / Release Detention Drawer** | `applications.view` (+ action-specific `applications.review`, `documents.review`, `licenses.issue`/`renew`/`replace`, `international_licenses.issue`, `detentions.release`) | `GET /applications/:id`, `/issuance-check`, `POST /approve`, `/reject`, `/cancel`, `/issue-license`, `/issue-international-license`, `/release-detention` | Approve/reject with reason, review documents, confirm surrendered old/damaged license, issue local/international license, release detention |
| `/admin/appointments` & `/admin/test-slots` | **Test Appointments & Slot Capacity** | Manage test schedules and capacity slots | Appointments DataTable (filter by Date, Test Type, Status, App No), **Book/Reschedule Appointment Modal**, **Slot Generator & Capacity Manager** (single or bulk weekly slots, toggle `allowCitizenBooking`) | `appointments.view`, `appointments.manage`, `slots.manage` | `GET /appointments`, `POST /appointments`, `/reschedule`, `/cancel`, `/no-show`, `GET/POST/PATCH /test-slots` | Create/close capacity slots, book on behalf of citizen, reschedule, cancel, mark no-show |
| `/admin/tests` | **Examiner Test Queue & Results** | Examiner workspace to record Vision, Written, and Practical results | Today's Queue Tabs (`VISION`, `WRITTEN`, `PRACTICAL`), Search by Appointment/Test Number, **Record Result Modal** (Pass/Fail toggle, mandatory `0–100` Score input for `WRITTEN`, Notes, Lock warning), **Supervisor Result Correction Modal** | `appointments.view`, `tests.record`, `tests.correct` | `GET /appointments?status=scheduled`, `GET /tests`, `POST /tests`, `POST /tests/:id/correct` | Record test result (auto-locks appointment), view historical test by `testNumber`, correct result with audit reason |
| `/admin/drivers` | **Drivers Registry** | Browse official drivers created upon first license issuance (OR-19) | Search by Driver No / NID / Name, Drivers DataTable, Driver Detail Drawer listing all historical local & international licenses | `drivers.view` | `GET /drivers`, `GET /drivers/:id` | Search drivers, inspect complete license portfolio |
| `/admin/licenses` | **Licenses Inquiry & Management** | Official license lookup & lifecycle history (OR-18) | Fast Inquiry Bar (`License Number` or `National ID`), Tabs (`Local Licenses`, `International Licenses`), License Card Preview + Replacement/Renewal Chain Timeline + Detention History | `licenses.view`, `international_licenses.view`, `licenses.deactivate` | `GET /licenses`, `GET /licenses/:id/history`, `GET /international-licenses`, `POST /licenses/:id/deactivate` | Inquire license status (`Active`/`Expired`/`Detained`/`Inactive`), print summary, administratively deactivate (`branch_manager`), jump to Detain |
| `/admin/detentions` | **Detained Licenses Management** | Detain active licenses and track releases (OR-24, OR-31) | Filter (`Currently Detained` / `Released`), Detentions DataTable, **Detain License Modal** (lookup by License No → enter Fine in EGP + mandatory Reason + Date), Link to Release Application | `detentions.view`, `detentions.create`, `detentions.release` | `GET /detentions`, `POST /detentions` | Detain active license, inspect fine/release status, open release application |
| `/admin/payments` | **Payments & EGP Revenue Ledger** | Reconcile counter cash and online payments | Filter by Receipt No, App No, Method (`cash`/`online`), Status; Payments DataTable; Printable Receipt; **Refund Modal** | `payments.view`, `payments.collect_cash`, `payments.refund` | `GET /payments`, `POST /payments/cash`, `POST /payments/:id/refund` | Collect cash, view receipt, issue authorized refund |
| `/admin/users` & `/admin/roles` | **Users & RBAC Permissions** | Manage employee accounts and permission matrices (OR-26) | Users DataTable, **Create User Wizard** (Lookup/Select Person → Username + Temp Password + Roles), Activate/Freeze Toggle, **Roles & Permission Matrix Editor** | `users.view`, `users.manage`, `roles.manage` | `GET/POST/PATCH /users`, `/activate`, `/deactivate`, `/reset-password`, `GET /permissions`, `GET/POST/PATCH /roles` | Create staff user linked to Person, freeze/unfreeze account, reset password, edit custom roles |
| `/admin/configuration/*` | **Fees, Classes & System Settings** | Configure fixed system catalogs (OR-25, OR-29, OR-30) | Tab 1: **Application Types & Fees** (`feePiasters`, `isOnlineEnabled`); Tab 2: **License Classes** (`minimumAge`, `validityYears`, `feePiasters`); Tab 3: **Test Types** (`feePiasters`, `passingScore`); Tab 4: **System Settings** (International license validity years, booking windows) | `application_types.update`, `license_classes.update`, `test_types.update`, `settings.manage` | `GET/PATCH /application-types`, `/license-classes`, `/test-types`, `/settings` | Update EGP fees, minimum ages, and validity lengths with instant audit logging |
| `/admin/news` & `/admin/news/:id/edit` | **Homepage News CMS** | Dedicated module for managing public news | Filter (`All`, `Draft`, `Published`, `Unpublished`), News Table with Quick Publish/Unpublish & Pin toggles, **Bilingual Article Editor** (Side-by-side or tabbed AR [required] + EN, Cover Image Uploader, Tiptap Rich Text, Live Preview) | `news.manage`, `news.publish` | `GET/POST/PATCH/DELETE /news`, `PUT /news/:id/cover`, `POST /news/:id/publish`, `/unpublish` | Draft, edit, upload cover, publish, unpublish, pin, soft-delete articles |
| `/admin/audit-logs` | **Activity Logs** | Immutable compliance & security audit viewer (OR-32) | Filter by Actor, Action code, Entity Type/ID, Date Range, Request ID; Logs DataTable; **Before/After JSON Diff Drawer** (with PII masked) | `audit.view` | `GET /audit-logs`, `GET /audit-logs/:id` | Inspect operational and security audit trail |
