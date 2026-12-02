# DVLD Egypt — Driving & Vehicle License Department Web Platform

A bilingual (**Arabic RTL default** / **English LTR**), full-stack digital government platform for Egyptian citizens and traffic licensing department staff. Built with **React 18 + Vite + Tailwind CSS v4** on the frontend and **Node.js 20 + Express + MongoDB (Mongoose Replica Set ACID Transactions)** on the backend using pure **JavaScript (ES Modules & JSX)**.

---

## Live Production URLs

| Component | Environment | URL |
|---|---|---|
| **Frontend Web App (HTTPS)** | Production (Vercel) | [https://dvld-egypt-web.vercel.app](https://dvld-egypt-web.vercel.app) |
| **Backend REST API (HTTPS)** | Production (Vercel) | [https://dvld-egypt-api.vercel.app/api/v1](https://dvld-egypt-api.vercel.app/api/v1) |
| **Health Check Endpoint** | Production (Vercel) | [https://dvld-egypt-api.vercel.app/api/health](https://dvld-egypt-api.vercel.app/api/health) |
| **Interactive Swagger UI** | Production (Vercel) | [https://dvld-egypt-api.vercel.app/api/docs](https://dvld-egypt-api.vercel.app/api/docs) (spec: [`docs/api/openapi.yaml`](./docs/api/openapi.yaml)) |

---

## Demo Test Credentials (All User Roles)

> Run `npm --prefix backend run seed:demo` (or set `SEED_DEMO_ACCOUNTS=true`) to initialize these clean demo accounts with zero prior applications or licenses:

| Role | Audience | Username / Identifier | Password | Notes |
|---|---|---|---|---|
| **System Administrator (`system_admin`)** | Staff Portal (`/admin/login`) | `admin` | `AdminChangeMe123!` | Full RBAC permissions across users, roles, system settings, and audit logs |
| **Operations / Licensing Staff (`branch_manager`)** | Staff Portal (`/admin/login`) | `staff_demo` | `DvldStaff#2026` | Handles counter intake, identity verification, document review, cash collection, exam grading, and license issuance |
| **Citizen (`Standard User`)** | Citizen Portal (`/login`) | `citizen.demo@dvld.gov.eg` *(or NID `30106150101215`)* | `DvldCitizen#2026` | Online service wizard, EGP payments, self-bookable exam slots, digital license & IDP preview |

---

## System Architecture

```mermaid
flowchart TB
    Citizen["Citizen Browser\n(Arabic RTL / English LTR · Light & Dark)"]
    Staff["Staff & Examiner Browser\n(Admin Dashboard & Queues)"]

    subgraph Frontend["Frontend SPA (React 18 + Vite + Tailwind v4)"]
        Router["Protected Route Guards\n(RequireCitizen / RequireStaff / RequirePermission)"]
        State["Zustand Auth/UI + TanStack Query + i18next"]
    end

    subgraph Backend["Backend Modular Monolith (Node.js 20 + Express ESM /api/v1)"]
        MW["Helmet · CORS · Rate Limiters · Sanitizer · Auth & RBAC · Zod Validate"]
        Modules["Modules: Auth · People · Applications (7 Services) · Payments · Testing · Licensing · News · Notifications · Audit · Dashboard"]
        Cron["Background Cron Jobs (node-cron)\nHold Expiry · Unpaid Expiry · 24h Reminders · Expiry Alerts · Reconciliation"]
    end

    DB[("MongoDB Atlas\nReplica Set · ACID Transactions")]
    Files[("Secure File Storage\nMagic-Byte Validation + Sharp")]

    Citizen -->|HTTPS JSON| Frontend
    Staff -->|HTTPS JSON| Frontend
    Frontend -->|REST + JWT + Refresh Cookies| MW
    MW --> Modules
    Modules --> DB
    Modules --> Files
    Cron --> DB
```

---

## Core Capabilities & Implemented Features

- **7 Driving License Services Engine**:
  1. `NEW_LOCAL_LICENSE` — First-Time Local Driving License (across 7 official license classes)
  2. `RETAKE_TEST` — Failed Test Retake Application (linked to parent application & failed attempt)
  3. `RENEW_LICENSE` — License Renewal (requires expired/expiring window + Vision exam + card surrender)
  4. `REPLACE_LOST_LICENSE` — Lost License Replacement
  5. `REPLACE_DAMAGED_LICENSE` — Damaged License Replacement (requires physical card surrender)
  6. `RELEASE_DETAINED_LICENSE` — Detained License Release (pays accumulated detention fine + release fee atomically)
  7. `NEW_INTERNATIONAL_LICENSE` — International Driving Permit (validates Class-3 eligibility, active non-detained license, and 4-part Latin name)
- **Sequential Testing, 3-Strike Policy & FIFO Auto-Assignment**:
  - Enforces strict sequence (`Vision → Written (0–100 score) → Practical`).
  - Per-exam 3-strike no-show tracking (`1st` free rebook, `2nd` paid rebook, `3rd` automatic application cancellation; resets to `0` on passing to the next exam).
  - Automatic FIFO slot assignment for non-self-bookable / cash-at-unit exams (`allowCitizenBooking: false`) with counter-staff cash collection, cancel, and atomic reschedule+pay actions.
- **EGP Financial Engine & Multi-Channel Payments**: All fees computed server-side in integer piasters (`1 EGP = 100 piasters`), supporting simulated online EGP checkout and counter cash collection with `Idempotency-Key` protection.
- **Security & RBAC**: Argon2 password hashing, dual-audience JWT (`citizen` vs `staff`) with HTTP-only refresh token rotation and reuse detection, 7 granular system staff roles, separation-of-duties self-processing guards, XSS HTML sanitization, rate limiting, and immutable audit logs.
- **Bilingual CMS, Digital License Cards & Analytics Dashboard**: Public News CMS with rich-text sanitization, interactive EGP Fee Simulator, print-ready Local & International Digital License cards, and Recharts KPI dashboard with server-side pagination and multi-criteria filtering.
- **5 Background Cron Jobs**: Hold expiry, unpaid application expiry, 24h test reminders, 30-day license expiry alerts, and payment reconciliation.

---

## Repository Structure

```text
DVLD web/
├── frontend/                  # React 18 + JavaScript (JSX, ESM) + Vite SPA
│   ├── public/                # Static images, logo.png & favicon.png
│   ├── src/
│   │   ├── app/               # Router, Auth/Locale/Theme providers, Route guards
│   │   ├── components/        # Reusable UI primitives, layout chrome, media viewers
│   │   ├── features/          # Domain modules (public, auth, portal, testing, licensing, admin)
│   │   ├── i18n/locales/      # 1:1 parity Arabic (ar) & English (en) translation catalogs
│   │   ├── lib/               # API client, Cairo date/currency formatters, Zod validators
│   │   └── stores/            # Zustand auth & UI state stores
│   └── tests/                 # Frontend unit & i18n contract tests (Vitest)
├── backend/                   # Node.js + Express + Mongoose REST API (ES Modules)
│   ├── src/
│   │   ├── config/            # Env validation, CORS, database, logger, frozen constants
│   │   ├── jobs/              # 5 scheduled node-cron jobs with distributed JobLock
│   │   ├── modules/           # Domain modules (auth, people, applications, payments, testing, licensing, news, etc.)
│   │   ├── seeds/             # Idempotent seeders (countries, classes, tests, roles, admin, news)
│   │   └── shared/            # Middleware (auth, RBAC, rate limit, sanitize, upload), storage, transaction helper
│   └── tests/                 # Unit & API integration tests (Vitest + Supertest + Replica Set)
├── docs/                      # Complete Architecture, SRS, MongoDB ERD, OpenAPI Spec, Workflows & UI Specs
└── README.md
```

---

## Local Setup & Development

### Prerequisites
- **Node.js `>= 20.0.0`** and **npm**
- **MongoDB** running in Replica Set mode (or **MongoDB Atlas**) for multi-document ACID transactions.

### 1. Backend Setup
```bash
cd backend
cp .env.example .env
# Edit backend/.env with your MONGODB_URI, JWT_ACCESS_SECRET, and CORS_ORIGINS
npm install
npm run db:reset-demo   # Or `npm run seed && npm run seed:demo`
npm run dev
```
Backend runs by default on `http://localhost:5000` (API base: `http://localhost:5000/api/v1`).

### 2. Frontend Setup
```bash
cd frontend
cp .env.example .env
# Ensure VITE_API_BASE_URL=http://localhost:5000/api/v1
npm install
npm run dev
```
Frontend runs by default on `http://localhost:5173`.

---

## Automated Testing & Code Quality

The project includes **39 automated tests** (plus Playwright E2E journeys) covering unit validators, bilingual i18n parity, RBAC isolation, parallel booking concurrency, sequential testing, 3-strike no-show rules, `/api/health`, Swagger UI, and full licensing workflows:

```bash
# Backend Lint + 31 Unit & Integration Tests (12 files)
npm --prefix backend run lint
npm --prefix backend test

# Frontend Lint + 8 Unit & Contract Tests (3 files) + Production Build
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
```

---

## Architecture & Engineering Documentation

Start at **[`docs/README.md`](./docs/README.md)** for the complete technical documentation suite:
- **[Software Requirements Specification (SRS)](./docs/srs/software-requirements-specification.md)**
- **[OpenAPI 3.0 Specification](./docs/api/openapi.yaml)** & **[REST API Documentation](./docs/api/api-documentation.md)**
- **[System Architecture](./docs/architecture/system-architecture.md)** & **[Database Design (MongoDB ERD)](./docs/database/database-design.md)**
- **[Business Workflows](./docs/workflows/business-workflows.md)** & **[Security & RBAC](./docs/architecture/security-and-permissions.md)**
