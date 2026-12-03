# Backend Architecture

> **Purpose:** Modular Node.js + Express + **JavaScript (ES Modules)** backend structure, layer responsibilities, middleware pipeline, service-layer rules, validation, error handling, file storage, background jobs, and logging.
> **Language & Module Standard:** Pure **JavaScript (ES2023)** using **Node.js ES Modules (`"type": "module"` in `package.json`, `import`/`export` syntax)**. No TypeScript, `.ts` files, or `tsconfig.json` anywhere. Code is structured with clear function/variable names and concise explanatory comments so every module is straightforward to understand, maintain, and defend in an academic review.
> **Related Documents:** [system-architecture.md](./system-architecture.md) · [api-documentation.md](../api/api-documentation.md) · [security-and-permissions.md](./security-and-permissions.md) · [database-design.md](../database/database-design.md)

---

## 1. Architectural Principles

1. **Strict Separation of Layers:**
   - **Routes (`*.routes.js`)** declare HTTP verbs, URL paths, rate limiters, authentication audience (`citizen` / `staff`), RBAC permissions, and Zod validation schemas.
   - **Controllers (`*.controller.js`)** are thin HTTP adapters (< 30 lines per handler): extract validated inputs + `req.auth`, call a **Service**, and format the standard `{ success, data, meta }` response. Zero business rules or Mongoose queries live in controllers.
   - **Services (`*.service.js`)** own all business rules, eligibility checks, state-machine transitions, fee calculations, MongoDB multi-document transactions (`session.withTransaction`), audit log entries, and notification triggers.
   - **Models (`*.model.js` — Mongoose)** own schema definitions, discriminators, indexes, optimistic concurrency, and universal audit timestamps (`createdBy`, `updatedBy`, `createdAt`, `updatedAt`).
2. **Consistent ES Modules (`"type": "module"`):** Choosing native ES Modules across the backend matches the React/Vite frontend (`import ... from './...'`), eliminating mental context-switching between `require()` and `import` while supporting top-level `await` cleanly in Node.js 20 LTS.
3. **Modular Monolith Boundaries:** Code is organized by **domain module** (`src/modules/<domain>`) rather than dumping 25 unrelated files into flat `controllers/` and `models/` folders, while keeping shared cross-cutting infrastructure in `src/shared/` and `src/config/`. Modules communicate **only via exported service functions**, never by importing another module's Mongoose model directly.
4. **Zero Trust Toward the Frontend:** Every fee amount, age check, test sequence check, ownership filter, and issuance condition is computed and enforced server-side.

---

## 2. Backend Folder Structure (`backend/`)

```text
backend/
├── api/
│   └── index.js                      # Vercel Serverless entrypoint re-exporting src/app.js handler
├── src/
│   ├── app.js                        # Express createApp(), /api/health, /api/docs, & default Vercel serverless handler
│   ├── server.js                     # Local/persistent HTTP entrypoint (DB + seeds + cron jobs + graceful shutdown)
│   │
│   ├── config/                       # Startup configuration & singletons
│   │   ├── env.js                    # Zod-validated environment variables (Cloudinary, cookies, demo seed flags)
│   │   ├── database.js               # Mongoose replica-set connection & pingDatabase() command
│   │   ├── cors.js                   # Allowed frontend origins & credential rules
│   │   ├── logger.js                 # Pino structured JSON logger with PII redaction paths
│   │   └── constants.js              # Frozen JS enums (Object.freeze), pagination limits, Cairo timezone ID, upload caps
│   │
│   ├── docs/                         # Bundled API documentation server
│   │   ├── openapi.yaml              # OpenAPI 3.0.3 contract synced from docs/api/openapi.yaml
│   │   └── swagger.js                # Serves /api/docs (Swagger UI) & /api/docs.json
│   │
│   ├── shared/                       # Cross-cutting infrastructure & reusable primitives
│   │   ├── errors/
│   │   │   ├── AppError.js           # Operational error class (statusCode, code, message, details)
│   │   │   └── errorCodes.js         # Canonical frozen catalog of all machine-readable error codes
│   │   ├── middleware/
│   │   │   ├── requestId.js          # Assigns/propagates X-Request-Id
│   │   │   ├── authenticate.js       # Verifies JWT signature, audience ('citizen'|'staff'), tokenVersion & active status
│   │   │   ├── authorize.js          # Enforces staff RBAC permission keys & mustChangePassword check
│   │   │   ├── validate.js           # Runs Zod schemas on req.body, req.query, req.params
│   │   │   ├── idempotency.js        # Enforces & caches Idempotency-Key headers on critical POSTs
│   │   │   ├── rateLimiter.js        # Tiered express-rate-limit policies (auth, payment, upload, default)
│   │   │   ├── upload.js             # Multer memory storage + magic-byte sniffer (file-type)
│   │   │   ├── sanitize.js           # Strips MongoDB operator keys ($ / .) & trims strings
│   │   │   └── errorHandler.js       # Centralized error mapper (AppError, ZodError, Mongo E11000, JWT)
│   │   ├── validators/
│   │   │   ├── egyptianNationalId.js # 14-digit NID parser & validator (century, DOB, governorate map, gender)
│   │   │   ├── egyptianPhone.js      # 010/011/012/015 validator & E.164 (+201...) normalizer
│   │   │   └── commonSchemas.js      # Reusable Zod primitives (objectId, pagination, localizedText, moneyPiasters)
│   │   ├── database/
│   │   │   ├── auditPlugin.js        # Mongoose plugin adding createdBy, updatedBy, timestamps
│   │   │   ├── transaction.js        # withTransaction(fn) wrapper (snapshot read, majority write)
│   │   │   └── counters.model.js     # Atomic sequence generator (applicationNumber, licenseNumber, etc.)
│   │   ├── storage/
│   │   │   ├── cloudinary.storage.js # Signed Cloudinary HTTPS upload/stream/delete adapter (production)
│   │   │   └── localDisk.storage.js  # Local disk storage fallback under UPLOAD_DIR (dev/tests)
│   │   └── utils/
│   │       ├── cairoClock.js         # Testable UTC <-> Africa/Cairo date/age/slot helpers
│   │       ├── arabicNormalize.js    # Normalizes Arabic letters & Indic digits for search/inputs
│   │       ├── htmlSanitizer.js      # Strict allow-list HTML sanitizer for News CMS rich text
│   │       ├── money.js              # Integer piaster arithmetic & EGP formatting helpers
│   │       └── response.js           # sendSuccess() / sendPaginated() helpers
│   │
│   ├── modules/                      # Feature / Domain Modules
│   │   ├── auth/                     # Citizen register/login, Staff login, refresh rotation, password flows
│   │   ├── users/                    # Staff user accounts, activation/freeze, preferences
│   │   ├── roles/                    # Role definitions & immutable permission catalog
│   │   ├── people/                   # Unified Person registry, NID lookup, identity verification, masking
│   │   ├── reference/                # Countries, LicenseClasses, TestTypes, ApplicationTypes, Settings
│   │   ├── applications/             # Base Application + 7 Mongoose discriminators, statusMachine, eligibilityEngine
│   │   ├── testing/                  # TestSlots, TestAppointments, FIFO auto-assignment, Tests grading & corrections
│   │   ├── licensing/                # Drivers, Local Licenses, International Licenses, DetainedLicenses & Releases
│   │   ├── me/                       # Citizen-scoped /api/v1/me/* routes
│   │   ├── public/                   # /health & /public/* catalogs, news & public file stream
│   │   ├── payments/                 # Server fee computation, Cash + SimulatedOnline + Paymob providers, refunds
│   │   ├── documents/                # Applicant document records & staff review (accept/reject)
│   │   ├── files/                    # File metadata model, sharp image re-encoder, authorized stream controller
│   │   ├── notifications/            # In-app notification templates & read-state management
│   │   ├── news/                     # Homepage News CMS + HTML sanitizer
│   │   ├── audit/                    # Immutable ActivityLogs writer & filtered admin reader
│   │   └── dashboard/                # Staff KPI aggregations & role-specific work queues
│   │
│   ├── jobs/                         # Scheduled in-process background tasks (node-cron + DB JobLock)
│   │   ├── index.js
│   │   ├── jobLock.model.js
│   │   ├── expireAppointmentHolds.job.js
│   │   ├── expireUnpaidApplications.job.js
│   │   ├── sendAppointmentReminders.job.js
│   │   ├── notifyExpiringLicenses.job.js
│   │   └── reconcilePayments.job.js
│   │
│   └── seeds/                        # Idempotent fast-skip bulkWrite seeders
│       ├── index.js
│       ├── countries.seed.js
│       ├── referenceTables.seed.js   # 7 LicenseClasses, 3 TestTypes, 7 ApplicationTypes, Settings
│       ├── rolesAndAdmin.seed.js     # 7 default RBAC roles + initial system_admin
│       ├── news.seed.js              # Initial bilingual published news articles
│       ├── demoAccounts.seed.js      # Ready-to-test admin, staff_demo, citizen.demo accounts
│       └── resetDemo.js              # Clean database wipe + fresh demo re-initialization
│
├── tests/
│   ├── helpers/mongoReplicaTestHarness.js # Spawns local rs0 or connects CI MONGODB_TEST_RS_URI
│   ├── unit/                         # 5 unit suites (18 tests)
│   ├── integration/                  # 7 replica-set API integration suites (13 tests)
│   └── e2e/startE2eServer.js         # Isolated replica-set API server for Playwright E2E
│
├── vercel.json                       # Serverless function routing & openapi.yaml bundling
├── .env.example
├── eslint.config.js
└── package.json                      # Includes "type": "module", engines: { node: ">=20.0.0" }
```

> **Note on Folder Responsibilities & Readability:** Grouping each feature's `*.model.js`, `*.validators.js`, `*.service.js`, `*.controller.js`, and `*.routes.js` inside `src/modules/<feature>/` keeps related logic side-by-side (easy to navigate and explain during a project presentation), while `shared/` and `config/` hold global middleware, validators, and utilities. Domain constants (`APPLICATION_STATUS`, `SERVICE_CODES`, `PERMISSIONS`) are exported as `Object.freeze({...})` objects in plain JavaScript to prevent accidental typos without needing TypeScript enums.

---

## 3. Request Lifecycle & Middleware Pipeline

Every incoming HTTP request passes through an ordered pipeline in `app.js`:

```mermaid
flowchart TD
    A["Incoming HTTP Request"] --> B["requestId (X-Request-Id) + pino-http"]
    B --> C["helmet + cors (allow-list, credentials:true)"]
    C --> D["cookie-parser + express.json (100KB) + sanitize ($/.)"]
    D --> E["rateLimiter (route-tier specific)"]
    E --> F{"Route Scope?"}
    F -- "/api/v1/public/*" --> I["validate(zodSchema)"]
    F -- "/api/v1/me/*" --> G1["authenticate('citizen')"]
    F -- "/api/v1/* (staff)" --> G2["authenticate('staff') → authorize(permission)"]
    G1 --> I
    G2 --> I
    I --> J["idempotency (on critical POSTs)"]
    J --> K["Controller → Service (withTransaction)"]
    K --> L["sendSuccess / Centralized errorHandler"]
```

---

## 4. Key Subsystems

### 4.1 Centralized Error Handling (`errorHandler.js`)
Services throw `new AppError(statusCode, errorCode, message, details)` instances. The global Express error middleware normalizes **all** failures into one consistent contract:
- `AppError` → mapped directly to its HTTP status and `errorCode`.
- `ZodError` → HTTP `400`, `code: 'VALIDATION_ERROR'`, `details: [{ field, code, params }]`.
- MongoDB Duplicate Key (`E11000`) → HTTP `409`, mapped by index name to domain codes (`NATIONAL_ID_EXISTS`, `DUPLICATE_OPEN_APPLICATION`, `APPOINTMENT_ALREADY_OPEN`, `LICENSE_ALREADY_ACTIVE`).
- Mongoose `VersionError` → HTTP `409`, `code: 'CONCURRENT_MODIFICATION'`.
- Unknown / unexpected errors → logged at `error` level with full stack + `requestId`, returned to client as HTTP `500` `INTERNAL_ERROR` with zero internal detail leaked.

### 4.2 Pluggable Payment Provider Strategy (`modules/payments/providers/`)
A clean JavaScript provider adapter (`createPaymentSession`, `confirmPayment`, `verifyWebhookSignature`) decouples checkout mechanics from licensing workflows:
- `counterCash.provider.js` — synchronous staff cash collection (`payments.collect_cash`).
- `simulatedOnline.provider.js` — active in development/demo (approved `D-05`); provides a realistic EGP checkout confirmation flow (`POST /me/payments/:id/simulate`) disabled when `NODE_ENV === 'production'`.
- `paymob.provider.js` / `fawry.provider.js` — plug-in stubs ready for future live gateway credentials without modifying application or licensing services.

### 4.3 File Upload & Serving Pipeline (`modules/files/`)
1. `multer` buffers upload in RAM up to route byte cap (2 MB photo, 5 MB document, 3 MB news cover).
2. `file-type` inspects magic bytes (rejecting spoofed extensions).
3. Images are decoded and re-encoded via `sharp` (auto-orient, strip EXIF/GPS metadata, bound max dimensions to 1600px for photos/covers).
4. Stored via `cloudinary.storage.js` (signed HTTPS upload when Cloudinary credentials are configured in production) or `localDisk.storage.js` under UUID key `YYYY/MM/<uuid>.<ext>` outside any static folder; metadata (`storageProvider`, `storageKey`, `externalUrl`) + SHA-256 saved in `files`.
5. Served exclusively through `GET /api/v1/files/:id` (streams/proxies file only after checking citizen ownership or staff permission) or `GET /api/v1/public/files/:id` (verifies `visibility === 'public'`).

### 4.4 Logging & Audit Separation
- **Operational Logs (`pino`):** Technical request latency, DB warnings, job runs, unhandled exceptions — streamed to stdout as structured JSON with automatic PII redaction.
- **Business Audit Logs (`activityLogs` collection):** Legal/administrative accountability required by OR-32 — written transactionally inside services whenever domain state changes.
