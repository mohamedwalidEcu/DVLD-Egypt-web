# System Architecture

> Overall architecture, how the frontend and backend talk, modules, technology decisions and shared API conventions.
> This file is the **source of truth for API conventions and the endpoint catalogue**. [api-documentation.md](../api/api-documentation.md) adds request/response detail.

---

## 1. Architecture at a glance

```mermaid
flowchart LR
    subgraph Browser
        SPA["React SPA (Vite · Vercel)\ndvld-egypt-web.vercel.app\nPublic + Citizen Portal + Admin Dashboard"]
    end
    subgraph Server["Node.js / Express API (Vercel Serverless · dvld-egypt-api.vercel.app)"]
        MW["Middleware chain\nhelmet · cors · requestId · rate-limit · auth · validate"]
        MOD["Feature modules\ncontroller → service → model · /api/health · /api/docs"]
        JOBS["Scheduled jobs (node-cron in persistent mode)\n(expiry, reminders, reconciliation)"]
        STORE["Storage adapter\n(Cloudinary HTTPS in prod · local disk in dev)"]
        PAY["Payment adapter\n(counter · simulated · paymob-ready)"]
    end
    DB[("MongoDB Atlas M0 Replica Set\nMongoose 8 ODM · ACID")]
    FS[("Cloudinary / Private File Storage")]
    SPA -- "HTTPS JSON /api/v1\nBearer access token" --> MW
    SPA -- "httpOnly refresh cookie\n/api/v1/auth/*" --> MW
    MW --> MOD
    MOD --> DB
    JOBS --> DB
    MOD --> STORE --> FS
    MOD --> PAY
    PAY -. "signed webhook" .-> MW
```

**Style:** a **modular monolith**. One backend deployable, organised into **feature modules** with clear boundaries (each module owns its models and services, and other modules go through its service API). One frontend SPA with three code-split route trees.
**Why not microservices:** one team, one database and strong transactional coupling between applications, tests, payments and licences. Microservices would add distributed transactions and operational cost with no benefit here.

## 2. Technology decisions

| Concern | Choice | Reason / rejected alternatives |
|---|---|---|
| Frontend language | **JavaScript (ES2023 + JSX)** (Approved, D-19) | Clean, standard React JSX (`"type": "module"`). Easy to read, maintain, and explain during a university project defense while keeping strict runtime validation via Zod. Zero TypeScript/TSX files or configs |
| Backend language | **JavaScript (ES Modules, `"type": "module"`) on Node.js 20 LTS** (Approved, D-19) | Consistent `import`/`export` syntax matching the React frontend (one module system across the whole stack). Runtime input/env contracts are strictly enforced by Zod + Mongoose |
| Build tool | **Vite** | Fast dev server and native ESM + JSX support. CRA is deprecated. Next.js was rejected: SSR isn't needed for an authenticated app, and the requirement is a separate Express backend |
| Routing | **React Router v6.4+ (data router)** | Required by the brief. Nested layouts, lazy routes, route-level guards |
| Server state | **TanStack Query** | Caching, refetching, mutation invalidation, retries. Removes most global state |
| Client state | **Zustand** (small stores: session, preferences) | Tiny, no boilerplate. Redux was rejected as overkill once TanStack Query handles server state |
| Forms & validation | **React Hook Form + Zod** | Performant forms. Zod schemas validate inputs at runtime and mirror backend schemas |
| Styling | **Tailwind CSS** with **CSS-variable design tokens** + logical properties (`ms-`, `pe-`, `start-`) | Gives a distinctive custom design system (not a stock template look) and first-class RTL through logical utilities. MUI/AntD were rejected because they look generic and their RTL support is heavier |
| UI primitives | **Radix UI** primitives (dialog, dropdown, popover, tabs, toast, select) — styled in-house | Accessible, unstyled, RTL-aware (`DirectionProvider`) |
| Tables | **TanStack Table** | Headless, server-side pagination/sort/filter |
| i18n | **i18next + react-i18next** (+ ICU plural support) | Namespaced JSON per language, lazy loading, interpolation, RTL switching |
| Charts | **Recharts** (admin dashboard only, lazy-loaded) | Simple, SVG, supports RTL mirroring through props |
| Rich text (news) | **Tiptap** (restricted toolbar) → HTML sanitised server-side | A controlled schema means no arbitrary HTML |
| Icons | **Lucide** | Consistent stroke icons. Directional icons are mirrored in RTL |
| Backend framework | **Express 4/5** | Required |
| ODM | **Mongoose 8** | Required. Discriminators, middleware, transactions |
| Validation | **Zod** (request schemas) + Mongoose schema validation (last line of defence) | One validation library on both sides |
| Auth | `jsonwebtoken` + `argon2` | See the security doc |
| Logging | **pino** + `pino-http` (JSON logs, request IDs, redaction) | Fast, structured |
| Uploads | `multer` + `file-type` + `sharp` | See the security doc §7 |
| Jobs | `node-cron` in-process, with a Mongo-based lock (`jobLocks`, or an atomic flag in `settings`) | No Redis/queue needed at this scale. Can be swapped for BullMQ later |
| Testing | Vitest (unit & integration, both sides), Supertest + isolated `mongod` **replica set** (`mongoReplicaTestHarness.js` locally / `supercharge/mongodb-github-action` in CI), Playwright (E2E, AR/EN × light/dark) | |
| Tooling & Deployment | ESLint, GitHub Actions CI/CD (`.github/workflows/ci.yml`), Vercel (Frontend SPA + Express Serverless Backend), MongoDB Atlas M0, Cloudinary, Swagger UI (`/api/docs`) | |

**Deliberately excluded:** Redis, message brokers, GraphQL, SSR, microservices, Docker orchestration in development (a single `docker compose` for MongoDB is optional).

## 3. Frontend ↔ backend communication

### 3.1 Transport
- REST over HTTPS, JSON, base path **`/api/v1`**. The frontend reads its base URL from `VITE_API_BASE_URL`.
- `Authorization: Bearer <accessToken>` for every authenticated call. The refresh token is a cookie limited to `/api/v1/auth`.
- `Accept-Language: ar|en` is sent on every request. The backend uses it only for server-rendered content (emails, receipts). **UI text is translated on the client from error and status codes.**
- `Idempotency-Key: <uuid>` is **required** on: application submission, payment initiation, appointment booking, cash payment, licence issuance.
- `X-Request-Id` is generated by the server (or accepted from the client) and echoed back for support and log correlation.

### 3.2 Response envelope
```json
// success
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 134, "totalPages": 7 } }

// error
{ "success": false,
  "error": { "code": "ISSUANCE_CONDITIONS_NOT_MET",
             "message": "License cannot be issued: conditions not met",   // English developer fallback
             "details": [ { "field": "tests.PRACTICAL", "code": "TEST_NOT_PASSED" } ],
             "requestId": "01HZX…" } }
```
- The frontend maps `error.code` (and `details[].code`) to translation keys `errors:<CODE>`, so messages always appear in the user's language.
- Money is always `{ "amountPiasters": 15000, "currency": "EGP" }` or `xxxPiasters` fields. The frontend formats it.
- Dates are ISO 8601 UTC strings. Date-only fields are `YYYY-MM-DD`.
- Localised content (news, class names) is returned as `{ ar, en }`, and the client chooses which to show.

### 3.3 Pagination, sorting, filtering
`?page=1&limit=20` (max 100) · `?sort=-createdAt` · filters as named query params (`status`, `type`, `nationalId`, `from`, `to`, `q`). List responses always include `meta`.

### 3.4 HTTP status usage
| Code | Meaning |
|---|---|
| 200 / 201 / 204 | OK / created / no content |
| 400 `VALIDATION_ERROR` | Schema validation failed (`details[]` per field) |
| 401 `UNAUTHENTICATED` / `TOKEN_EXPIRED` | Missing or invalid token. The SPA refreshes once on `TOKEN_EXPIRED` |
| 403 `FORBIDDEN` / `SELF_PROCESSING_FORBIDDEN` / `PASSWORD_CHANGE_REQUIRED` | Authenticated but not allowed |
| 404 `NOT_FOUND` | Missing **or not owned** (citizen scope) |
| 409 | State or uniqueness conflicts: `NATIONAL_ID_EXISTS`, `DUPLICATE_OPEN_APPLICATION`, `APPOINTMENT_ALREADY_OPEN`, `SLOT_FULL`, `INVALID_STATUS_TRANSITION`, `CONCURRENT_MODIFICATION`, `IDEMPOTENCY_CONFLICT` |
| 422 | Business-rule violations: `NOT_ELIGIBLE` (+details), `AGE_BELOW_MINIMUM`, `LICENSE_CLASS_ALREADY_HELD`, `TEST_SEQUENCE_VIOLATION`, `LICENSE_DETAINED`, `LICENSE_EXPIRED`, `LICENSE_NOT_EXPIRED`, `PAYMENT_REQUIRED`, `ISSUANCE_CONDITIONS_NOT_MET`, `DAMAGED_LICENSE_NOT_SURRENDERED`, `IDENTITY_NOT_VERIFIED`, `DOCUMENTS_NOT_ACCEPTED`, `NATIONAL_ID_INVALID`, `PHONE_INVALID` |
| 429 `RATE_LIMITED` | |
| 500 `INTERNAL_ERROR` | Generic. Details only in logs |

The complete error-code catalogue lives in `backend/src/shared/errors/errorCodes.js`, with matching `frontend/src/i18n/locales/{ar,en}/errors.json`. A CI test checks that every backend code has a translation in both languages.

## 4. Module map

| Module (backend `src/modules/*`) | Responsibility | Key collections | Frontend feature(s) |
|---|---|---|---|
| `auth` | Register, login, refresh, logout, password flows, `me` | users, refreshTokens | `auth` |
| `users` | Staff account management, activation | users | `admin/users` |
| `roles` | Roles CRUD, permission catalogue | roles | `admin/roles` |
| `people` | Person registry, NID/phone validation, identity verification | people | `admin/people`, `citizen/profile` |
| `reference` | Countries, governorates, licence classes, test types, application types, settings | countries, licenseClasses, testTypes, applicationTypes, settings | `admin/settings`, public lookups |
| `applications` | Application lifecycle, state machine, eligibility engine, per-type handlers | applications | `citizen/applications`, `admin/applications` |
| `scheduling` | Test slots, appointments, booking guard | testSlots, testAppointments | `citizen/appointments`, `admin/appointments` |
| `tests` | Result recording, corrections | tests | `admin/tests` |
| `licensing` | Drivers, local licences, issuance/renewal/replacement services, international licences | drivers, licenses, internationalLicenses | `citizen/licenses`, `admin/licenses`, `admin/drivers` |
| `detentions` | Detain and release | detainedLicenses | `admin/detentions` |
| `payments` | Payment creation, providers, webhooks, cash, refunds, reconciliation | payments | `citizen/payments`, `admin/payments` |
| `documents` & `files` | Upload, secure serving, document review | documents, files | shared uploader |
| `notifications` | Create + list + read | notifications | bell / notifications page |
| `news` | CMS | news | `home`, `news`, `admin/news` |
| `audit` | Activity log writer + viewer | activityLogs | `admin/audit-logs` |
| `dashboard` | Aggregated statistics and work queues | (aggregations) | `admin/dashboard` |

**Cross-module rule:** services can call other modules' **services**, never their models directly. For example, `licensing.issueFirstTimeLicense` calls `applications.service.assertTransition` and `payments.service.assertPaid`.

## 5. Endpoint catalogue (URL level)

Permissions refer to [security-and-permissions.md](./security-and-permissions.md). `PUBLIC` = no auth, `CITIZEN` = citizen audience (own data), others = staff permission keys.

### 5.1 Auth — `/api/v1/auth`
| Method | Path | Access |
|---|---|---|
| POST | `/auth/citizen/register` | PUBLIC |
| POST | `/auth/citizen/login` | PUBLIC |
| POST | `/auth/staff/login` | PUBLIC |
| POST | `/auth/refresh` | refresh cookie |
| POST | `/auth/logout` | refresh cookie |
| POST | `/auth/logout-all` | any authenticated |
| GET | `/auth/me` | any authenticated |
| PATCH | `/auth/me/preferences` | any authenticated |
| POST | `/auth/password/change` | any authenticated |
| POST | `/auth/password/forgot` | PUBLIC (citizen) |
| POST | `/auth/password/reset` | PUBLIC (token) |

### 5.2 Public — `/api/v1/public`
`GET /public/news` · `GET /public/news/:slug` · `GET /public/services` · `GET /public/license-classes` · `GET /public/test-types` · `GET /public/countries` · `GET /public/governorates` · `GET /public/files/:id` (public files only) · `GET /health`

### 5.3 Citizen self-service — `/api/v1/me` (CITIZEN)
| Area | Endpoints |
|---|---|
| Profile | `GET /me/profile` · `PATCH /me/profile` · `PUT /me/profile/photo` |
| Overview | `GET /me/overview` |
| Eligibility | `POST /me/eligibility` |
| Applications | `GET /me/applications` · `POST /me/applications` · `GET /me/applications/:id` · `POST /me/applications/:id/cancel` · `GET /me/applications/:id/booking-options` |
| Appointments | `GET /me/appointments` · `POST /me/appointments` · `POST /me/appointments/:id/reschedule` · `POST /me/appointments/:id/cancel` |
| Tests | `GET /me/tests` |
| Licences | `GET /me/licenses` · `GET /me/licenses/:id` · `GET /me/international-licenses` · `GET /me/detentions` |
| Payments | `GET /me/payments` · `GET /me/payments/:id` · `POST /me/payments` · `POST /me/payments/:id/simulate` (non-production only) |
| Documents | `GET /me/documents` · `POST /me/documents` · `DELETE /me/documents/:id` |
| Notifications | `GET /me/notifications` · `GET /me/notifications/unread-count` · `PATCH /me/notifications/:id/read` · `POST /me/notifications/read-all` |

### 5.4 Staff — `/api/v1/*`
| Area | Endpoints | Permission |
|---|---|---|
| Dashboard | `GET /dashboard/stats` · `GET /dashboard/queues` | `dashboard.view` |
| People | `GET /people` · `GET /people/lookup?nationalId=` · `GET /people/:id` · `GET /people/:id/summary` | `people.view` |
| | `POST /people` · `PATCH /people/:id` · `PUT /people/:id/photo` | `people.create` / `people.update` |
| | `PATCH /people/:id/identity` · `POST /people/:id/verify-identity` | `people.update_identity` |
| | `DELETE /people/:id` (archive or delete) | `people.archive` |
| Users | `GET /users` · `GET /users/:id` | `users.view` |
| | `POST /users` · `PATCH /users/:id` · `POST /users/:id/activate` · `POST /users/:id/deactivate` · `POST /users/:id/reset-password` · `DELETE /users/:id` | `users.manage` |
| Roles | `GET /permissions` · `GET /roles` · `GET /roles/:id` · `POST /roles` · `PATCH /roles/:id` · `DELETE /roles/:id` | `roles.manage` (`GET /roles` also `users.view`) |
| Applications | `GET /applications` · `GET /applications/:id` · `GET /applications/:id/eligibility` · `GET /applications/:id/issuance-check` | `applications.view` |
| | `POST /applications` (counter intake, any type) · `POST /applications/retake` (by test number, OR-20) | `applications.create` |
| | `PATCH /applications/:id` | `applications.update` |
| | `POST /applications/:id/approve` · `POST /applications/:id/reject` | `applications.review` |
| | `POST /applications/:id/cancel` | `applications.cancel` |
| | `POST /applications/:id/issue-license` (first-time, renewal, lost, damaged; the handler is picked by type) | `licenses.issue` / `licenses.renew` / `licenses.replace` |
| | `POST /applications/:id/issue-international-license` | `international_licenses.issue` |
| | `POST /applications/:id/release-detention` | `detentions.release` |
| Documents | `GET /documents` · `POST /documents` · `POST /documents/:id/accept` · `POST /documents/:id/reject` | `applications.view` / `documents.review` |
| Payments | `GET /payments` · `GET /payments/:id` | `payments.view` |
| | `POST /payments/cash` | `payments.collect_cash` |
| | `POST /payments/:id/refund` | `payments.refund` |
| | `POST /payments/webhooks/:provider` | PUBLIC + signature |
| Slots | `GET /test-slots` | `appointments.view` |
| | `POST /test-slots` · `POST /test-slots/bulk` · `PATCH /test-slots/:id` · `DELETE /test-slots/:id` | `slots.manage` |
| Appointments | `GET /appointments` · `GET /appointments/:id` | `appointments.view` |
| | `POST /appointments` · `POST /appointments/:id/reschedule` · `POST /appointments/:id/cancel` · `POST /appointments/:id/no-show` | `appointments.manage` |
| Tests | `GET /tests` · `GET /tests/:id` · `GET /tests/by-number/:testNumber` | `appointments.view` |
| | `POST /tests` | `tests.record` |
| | `POST /tests/:id/correct` | `tests.correct` |
| Drivers | `GET /drivers` · `GET /drivers/:id` | `drivers.view` |
| Licences | `GET /licenses` (`?nationalId` / `?licenseNumber` inquiry, OR-18) · `GET /licenses/:id` · `GET /licenses/:id/history` | `licenses.view` |
| | `POST /licenses/:id/deactivate` | `licenses.deactivate` |
| International | `GET /international-licenses` · `GET /international-licenses/:id` | `international_licenses.view` |
| Detentions | `GET /detentions` · `GET /detentions/:id` | `detentions.view` |
| | `POST /detentions` | `detentions.create` |
| Configuration | `GET /license-classes` · `PATCH /license-classes/:id` | view: any staff · `license_classes.update` |
| | `GET /test-types` · `PATCH /test-types/:id` | view: any staff · `test_types.update` |
| | `GET /application-types` · `PATCH /application-types/:id` | view: any staff · `application_types.update` |
| | `GET /settings` · `PATCH /settings/:key` | `settings.manage` |
| News | `GET /news` · `GET /news/:id` · `POST /news` · `PATCH /news/:id` · `PUT /news/:id/cover` · `DELETE /news/:id` | `news.manage` |
| | `POST /news/:id/publish` · `POST /news/:id/unpublish` | `news.publish` |
| Files | `GET /files/:id` | owner or related permission |
| Notifications | `GET /notifications` · `GET /notifications/unread-count` · `PATCH /notifications/:id/read` · `POST /notifications/read-all` | any staff (own) |
| Audit | `GET /audit-logs` · `GET /audit-logs/:id` | `audit.view` |

## 6. Cross-cutting concerns
| Concern | Approach |
|---|---|
| Localisation | Client-side i18n by code. Server stores bilingual reference data `{ar,en}`. See frontend-architecture.md §6 |
| Time zone | Server in UTC. Business rules ("today", slot times, age) are calculated in `Africa/Cairo` (DST-aware) through a shared `clock` utility, which can be mocked in tests |
| Configuration | `.env` validated by Zod at boot (the app refuses to start if invalid): `MONGODB_URI`, `JWT_ACCESS_SECRET`, `CORS_ORIGINS`, `PAYMENT_PROVIDER`, `STORAGE_DRIVER`, `UPLOAD_DIR`, … |
| Observability | pino JSON logs, request IDs, `/health` (DB ping), basic metrics (request duration) in logs |
| Background jobs | Expire payment holds (every minute) · auto-cancel unpaid applications (daily) · appointment reminders (hourly) · licence-expiring notifications (daily) · payment reconciliation (every 5 min) · mark past `scheduled` appointments for review (daily). All idempotent, guarded by a DB lock |
| Environments | `development` (single-node replica set, simulated payments, local storage) · `staging` · `production` (3-node replica set or Atlas, real gateway, object storage, HTTPS) |

## 7. Final repository structure (top level)

```
DVLD web/                      ← repository root ("DVLD/")
├── frontend/                  React + JavaScript (JSX, ESM) SPA (see frontend-architecture.md §2)
├── backend/                   Node.js + Express + JavaScript (ESM) API (see backend-architecture.md §2)
├── docs/
│   ├── README.md              documentation index
│   ├── DVLD_Egypt_Final_Architectural_Report.pdf  final capstone report PDF
│   ├── srs/                   Software Requirements Specification (SRS)
│   ├── reference/             shared validation test vectors
│   ├── architecture/          overview, system architecture, frontend, backend, security, traceability, review
│   ├── database/              ERD analysis, MongoDB design
│   ├── api/                   OpenAPI 3.0.3 (openapi.yaml) + API documentation
│   ├── workflows/             business workflows
│   ├── design/                sitemap, UI/UX guidelines
│   └── planning/              implementation roadmap
├── .github/workflows/ci.yml   CI/CD pipeline (ESLint, Vitest + Replica Set, Vite build)
├── .editorconfig
├── .gitignore
└── README.md
```
Frontend and backend have **separate `package.json` files, dependencies, env files and CI jobs**. They share **no code**. Contracts are kept in sync through this documentation, the error-code translation check, and shared **test vectors** for the NID and phone validators (`docs/reference/validation-test-vectors.md`, created during implementation) that both test suites run.
