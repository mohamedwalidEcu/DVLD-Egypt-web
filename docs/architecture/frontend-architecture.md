# Frontend Architecture

> **Purpose:** Complete React + **JavaScript (JSX)** SPA architecture, directory layout, three-shell layout system, routing & guards, state management, API client & token refresh interceptor, reusable component catalog, forms strategy, Arabic-first i18n/RTL architecture, and theme persistence.
> **Language Standard:** Pure **JavaScript (ES2023 + JSX)** built with Vite (`"type": "module"`). Zero TypeScript, `.ts`/`.tsx` files, type annotations, or `tsconfig.json`. Components, hooks, and utilities use descriptive names, clean modular files, and helpful comments suitable for a university graduation/course project defense.
> **Related Documents:** [sitemap.md](../design/sitemap.md) · [ui-ux-guidelines.md](../design/ui-ux-guidelines.md) · [system-architecture.md](./system-architecture.md)

---

## 1. Core Frontend Principles

1. **Zero Business Logic Duplication:** The frontend validates inputs for immediate UX feedback (using Zod schemas matching the backend) and hides unauthorized buttons, but **never** computes fees, decides final eligibility, or enforces security alone.
2. **Code-Split Multi-Shell SPA:** Public pages, the Citizen Portal, and the Admin Dashboard live in one Vite + React (JSX) repository for zero design-system duplication, and are **route-level lazy-loaded (`React.lazy`)** so citizens never download Admin tables, charts, or the Tiptap rich-text editor.
3. **Zero Hardcoded Strings:** Every label, placeholder, button, status badge, validation message, empty state, and API error code renders through `react-i18next` namespaces.
4. **Logical Layout Only:** Every margin, padding, border, alignment, and absolute offset uses CSS logical properties (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`) so switching `<html dir="rtl">` ↔ `<html dir="ltr">` flips the entire interface cleanly.

---

## 2. Frontend Folder Structure (`frontend/`)

```text
frontend/
├── index.html                        # Loads IBM Plex Sans Arabic + Inter fonts & inline zero-FOUC theme/dir boot script
├── public/
│   └── assets/                       # Official emblem SVG, favicons, fallback illustrations
├── src/
│   ├── main.jsx                      # React root mount
│   ├── App.jsx                       # Providers composition (QueryClient, I18n, Theme, Direction, Router, Toaster)
│   │
│   ├── app/                          # Application shell & routing orchestration
│   │   ├── router.jsx                # React Router v6.4+ createBrowserRouter with lazy route chunks
│   │   ├── guards/
│   │   │   ├── RequireCitizen.jsx    # Verifies citizen session; redirects to /login?redirect=...
│   │   │   ├── RequireStaff.jsx      # Verifies staff session & mustChangePassword check
│   │   │   ├── RequirePermission.jsx # Route/element guard checking staff permission key(s)
│   │   │   └── GuestOnly.jsx         # Redirects logged-in users away from /login & /register
│   │   └── providers/
│   │       ├── AuthProvider.jsx      # Non-blocking public render + silent /auth/refresh on protected routes or session hint
│   │       ├── ThemeProvider.jsx     # Manages 'light' | 'dark' | 'system' & <html class="dark">
│   │       └── LocaleProvider.jsx    # Syncs i18next language with <html lang dir> & Radix DirectionProvider
│   │
│   ├── layouts/                      # Three distinct visual shells sharing one design token system
│   │   ├── PublicLayout/             # Top Navbar (Services, News, Lang, Theme, Login/Register) + Footer
│   │   ├── CitizenLayout/            # Citizen Topbar (Notification Bell, Lang, Theme, Profile) + Responsive Nav
│   │   └── AdminLayout/              # Collapsible RTL/LTR Sidebar (filtered by RBAC) + Staff Header + Breadcrumbs
│   │
│   ├── components/                   # Shared, domain-agnostic UI building blocks (.jsx)
│   │   ├── ui/                       # Styled Radix + Tailwind primitives (Button, Input, Select, Dialog, Drawer, Tabs, Badge, Alert, Skeleton, Tooltip)
│   │   ├── data-display/             # DataTable (TanStack Table server pagination/sort/filter), StatCard, Timeline, KeyValueGrid, EmptyState, ErrorState
│   │   ├── forms/                    # FormField wrapper, NationalIdInput, EgyptianPhoneInput, ArabicFourPartNameInput, FileDropzone, MoneyDisplay
│   │   └── navigation/               # LanguageSwitcher, ThemeToggle, NotificationBell, PaginationBar
│   │
│   ├── features/                     # Domain-aligned feature modules (queries, forms, components, pages in .js/.jsx)
│   │   ├── public/                   # Homepage, Services directory, Public News list & reader
│   │   ├── auth/                     # Citizen Login/Register/Forgot, Staff Login & Force-Change-Password
│   │   ├── citizen-overview/         # /portal dashboard
│   │   ├── applications/             # Citizen Application Wizard & Details + Admin Queue, Counter Intake & Review
│   │   ├── scheduling/               # Citizen Slot Picker & My Appointments + Admin Slots & Appointments
│   │   ├── tests/                    # Admin Examiner Queue, Record Result Modal (score/100), Correction Modal
│   │   ├── licensing/                # Citizen My Licenses + Admin Issuance Drawer, Licenses Inquiry & Drivers
│   │   ├── detentions/               # Admin Detain Modal & Detentions Registry + Citizen Release trigger
│   │   ├── payments/                 # Citizen EGP Checkout & Receipts + Admin Cash Modal & Ledger
│   │   ├── people/                   # Admin People Registry, Person 360°, Identity Verification + Citizen Profile
│   │   ├── news-cms/                 # Admin News Table & Bilingual Tiptap Editor (lazy chunk)
│   │   ├── users-rbac/               # Admin Users Management & Role Permission Matrix Editor
│   │   ├── configuration/            # Admin Application Fees, License Classes, Test Fees & Settings
│   │   ├── notifications/            # Shared Notification Center page & query hooks
│   │   └── audit/                    # Admin Activity Logs table & JSON Diff Drawer
│   │
│   ├── lib/                          # Core technical utilities (.js)
│   │   ├── api/
│   │   │   ├── httpClient.js         # Fetch/Axios wrapper: Bearer header, Accept-Language, single-flight 401 refresh queue
│   │   │   ├── queryClient.js        # TanStack Query defaults & centralized mutation error toast mapper
│   │   │   └── endpoints.js          # Centralized API URL builders
│   │   ├── validators/               # Shared Zod schemas (egyptianNationalId.js, egyptianPhone.js) mirroring backend
│   │   └── formatters/
│   │       ├── currency.js           # formatEGP(amountPiasters, locale) -> "٢٥٠٫٠٠ ج.م." / "EGP 250.00"
│   │       ├── dates.js              # Intl.DateTimeFormat in 'Africa/Cairo' for ar-EG & en-GB
│   │       └── localizedField.js     # pickLocalized({ ar, en }, currentLang) with graceful fallback
│   │
│   ├── stores/                       # Minimal client-only Zustand stores (.js)
│   │   ├── auth.store.js             # In-memory accessToken, user, permissions Set (only non-sensitive dvld_session_hint in localStorage)
│   │   └── ui.store.js               # Sidebar collapsed state, active modals
│   │
│   ├── constants/                    # Frozen domain enums (statuses.js, serviceCodes.js, permissions.js)
│   │
│   ├── i18n/                         # Internationalization architecture
│   │   ├── index.js                  # i18next initialization (default 'ar', fallback 'ar')
│   │   └── locales/
│   │       ├── ar/                   # common.json, public.json, auth.json, services.json, portal.json, admin.json, validation.json, errors.json
│   │       └── en/                   # Exact 1:1 key mirror of ar/
│   │
│   └── styles/
│       ├── tokens.css                # Semantic Light & Dark CSS custom properties
│       └── globals.css               # Tailwind layers, font-family per [lang], print styles for receipts/licenses
│
├── tests/                            # Vitest unit/i18n contract tests (.test.js) + Playwright E2E specs (e2e/)
├── vercel.json                       # SPA fallback rewrite to /index.html
├── playwright.config.js
├── .env.example
├── eslint.config.js
├── package.json                      # "type": "module"
├── tailwind.config.js
└── vite.config.js
```

---

## 3. Layouts & Reusable Component Strategy

### 3.1 Three Distinct Layouts
1. **`PublicLayout`:** Spacious civic layout — sticky top navigation bar (Official Emblem, Home, Services, News, Language Switcher, Theme Toggle, Citizen Login/Register CTAs), full-width main content, and multi-column institutional footer.
2. **`CitizenLayout`:** Task-focused self-service layout — clean top header (My Overview, New Application, My Applications, Appointments, My Licenses, Payments + Notification Bell, Language, Theme, Profile menu) collapsing into a slide-over drawer on mobile.
3. **`AdminLayout`:** High-density operational workspace — persistent start-aligned sidebar (`inline-start`, automatically on the **right in Arabic RTL** and **left in English LTR**) grouped into *Operations* (Dashboard, Applications, Appointments, Tests, Licenses, Drivers, Detentions, People, Payments), *Content* (News), and *Administration* (Users & Roles, Configuration, Audit Logs). Sidebar items render **only if `hasPermission(...)` is true**.

### 3.2 High-Value Domain Components (Eliminating Duplication)
- **`NationalIdInput.jsx`:** 14-digit LTR-isolated numeric input (`dir="ltr"`) that auto-converts Arabic-Indic digits (`٠-٩` → `0-9`), validates Egyptian NID structure live, and previews extracted Date of Birth, Governorate, and Gender so clerks and citizens catch typos immediately.
- **`EgyptianPhoneInput.jsx`:** Displays fixed `+20` country prefix in LTR, accepts `010/011/012/015` local or pasted `+20` strings, formats visually as `010 1234 5678`, and outputs canonical `+201XXXXXXXXX`.
- **`StatusBadge.jsx`:** Single dictionary-driven component mapping Application statuses, License derived statuses (`active`, `expired`, `detained`, `inactive`), Payment statuses, and Test results to consistent semantic colors + icons + translated labels.
- **`IssuanceChecklistPanel.jsx`:** Renders live pass/fail items from `GET /applications/:id/issuance-check` and disables the primary "Issue License" button until `canIssue === true`.
- **`LicensePreviewCard.jsx`:** Authentic-feeling digital Egyptian driving license card component reused in Citizen *My Licenses* and Admin *Licenses Inquiry*.

---

## 4. State Management & API Integration Strategy

| State Category | Tool | Storage & Rules |
|---|---|---|
| **Server / Domain Data** (applications, people, slots, licenses, news, stats) | **TanStack Query** | Hierarchical query keys (`['applications', 'list', filters]`, `['applications', 'detail', id]`). Mutations invalidate affected keys automatically. |
| **Auth Session** (`accessToken`, `user`, `permissions`) | **Zustand (`auth.store.js`)** | **In-memory only.** Restored on tab refresh via silent `POST /auth/refresh` inside `AuthProvider` before protected routes render. |
| **UI Preferences** (`language`, `theme`, `sidebarCollapsed`) | **`LocaleProvider` / `ThemeProvider` + `localStorage`** | Cached in `localStorage` (`dvld_lang`, `dvld_theme`) for instant zero-flash startup and synced to `PATCH /auth/me/preferences` when logged in. |
| **Form State** | **React Hook Form + Zod** | Local to forms/wizards; multi-step wizards keep draft state in memory (not global store). |
| **URL / Filter State** (page, search, status tab, sort) | **`useSearchParams` (React Router)** | Every table filter, page number, and active tab lives in the URL so staff can bookmark or share filtered queues. |

### Single-Flight Token Refresh Interceptor (`httpClient.js`)
1. Every outgoing request attaches `Authorization: Bearer <accessToken>` (if present) and `Accept-Language: <ar|en>`.
2. Critical mutating calls attach `Idempotency-Key: crypto.randomUUID()` generated per user form submission (reused across network retries of that same click).
3. If an endpoint returns `401 TOKEN_EXPIRED`, `httpClient` pauses concurrent failed requests in a promise queue, executes **one** `POST /auth/refresh` (with `credentials: 'include'` and `X-Requested-With: dvld-web`), updates `auth.store`, and replays queued requests. If refresh fails, clears memory state and redirects to `/login` or `/admin/login`.

---

## 5. Localization (i18n) & RTL/LTR Strategy

1. **Default Language:** First-time visitors always start in **Arabic (`ar`, `dir="rtl"`)**.
2. **Instant Global Switching:** Clicking the Language Switcher in the Public Navbar, Citizen Topbar, or Admin Header updates `i18next`, sets `<html lang="ar" dir="rtl">` or `<html lang="en" dir="ltr">`, updates Radix `DirectionProvider`, persists `dvld_lang`, and re-renders every active view without reloading the page.
3. **Complete Translation Coverage:**
   - Static UI strings → `locales/{ar,en}/{common,public,auth,services,portal,admin}.json`.
   - Client Zod validation messages → Zod custom error map resolving `locales/{ar,en}/validation.json` dynamically on the active language.
   - Backend API errors → mapped by `error.code` via `locales/{ar,en}/errors.json`.
   - Reference database entities (`licenseClasses`, `applicationTypes`, `testTypes`, `countries`) → rendered via `pickLocalized(item.name, lang)`.
   - News CMS articles → rendered in active language; if an editor published an Arabic-only article and the user switches to English, the UI displays the Arabic article with a subtle localized notice (*"This announcement is currently available in Arabic only"*).
   - Notifications → stored as `{ templateKey, params }` in MongoDB and interpolated client-side in the active language, so switching AR ↔ EN translates historical notifications too.
4. **Locale-Aware Formatting (`Africa/Cairo`):**
   - **Currency:** Always `EGP` — e.g., `٢٥٠٫٠٠ ج.م.` in Arabic (`ar-EG`) and `EGP 250.00` in English (`en-EG`). Dollar signs (`$`) and automatic currency conversions are strictly forbidden anywhere in the codebase.
   - **Dates:** Formatted in `Africa/Cairo` timezone (`١٥ مايو ٢٠٢٦` vs `15 May 2026`).
   - **Bidirectional Numbers/Identifiers:** National IDs, phone numbers, license numbers, application numbers, and email addresses are wrapped in `<span dir="ltr" className="tabular-nums">` so digits never scramble inside Arabic RTL sentences.

---

## 6. Theme System Architecture (Light & Dark)

1. **Zero-Flash Boot:** A tiny inline script in `index.html` `<head>` reads `localStorage.getItem('dvld_theme')` (defaulting to `'light'` or OS preference if set to `'system'`) and toggles `<html class="dark">` *before* first paint.
2. **Token-Driven Styling:** Components never hardcode `bg-white` or `text-gray-900`; they reference semantic Tailwind tokens backed by CSS variables (`bg-surface`, `bg-surface-elevated`, `text-fg`, `text-fg-muted`, `border-subtle`, `bg-brand`). Full visual specifications are in [ui-ux-guidelines.md](../design/ui-ux-guidelines.md).
