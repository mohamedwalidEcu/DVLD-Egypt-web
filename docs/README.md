# DVLD Web Application — Technical Documentation Index

Welcome to the software architecture, requirements, database, API, and UI/UX documentation for the **Egyptian Driving & Vehicle License Department (DVLD) Web Platform**.

> **Current Project Status:** **Implementation & Cloud Deployment Complete (Phases 1–7 Delivered & Verified).**
> Full-stack React + Node.js/Express + MongoDB Atlas implementation (`frontend/` and `backend/`) is live on **Vercel** (`https://dvld-egypt-web.vercel.app` & `https://dvld-egypt-api.vercel.app`) with **Cloudinary** media storage, interactive **Swagger UI** (`/api/docs`), `/api/health`, **GitHub Actions CI/CD**, and **39 passing automated tests** (`31` backend + `8` frontend) plus Playwright E2E specs.

---

## Documentation Map

### 1. Software Requirements, Architecture & Final Report (`docs/`)
- **[DVLD_Egypt_Final_Architectural_Report.pdf](./DVLD_Egypt_Final_Architectural_Report.pdf)** — Complete Capstone Final Architectural Report PDF (Cover, Executive Summary, SRS, System Architecture, Relational ERD, Workflows/Flowchart, API/Swagger, RBAC Matrix, Live Screenshots, QA & Trade-offs).
- **[software-requirements-specification.md](./srs/software-requirements-specification.md)** — Formal Software Requirements Specification (SRS): actors, functional requirements (`FR-01`..`FR-08`), non-functional requirements, and acceptance criteria.
- **[project-overview.md](./architecture/project-overview.md)** — Vision, scope, user actors & roles, and functional/non-functional summary.
- **[traceability-matrix.md](./architecture/traceability-matrix.md)** — Full traceability mapping of Original DVLD Requirements (`OR-01`..`OR-33`), Web Enhancements (`AR-01`..`AR-19`), and Conflict Resolution (`CR-01`..`CR-09`).
- **[system-architecture.md](./architecture/system-architecture.md)** — Modular monolith architecture, technology stack justification, REST envelope, error codes, and module boundaries.
- **[frontend-architecture.md](./architecture/frontend-architecture.md)** — React 18 + JavaScript (JSX) + Vite SPA structure, 3-shell layout system, state management, silent token refresh, Arabic-default RTL/LTR i18n, and Light/Dark theming.
- **[backend-architecture.md](./architecture/backend-architecture.md)** — Node.js >= 20 + Express + JavaScript (ES Modules) modular monolith + Vercel Serverless adapter (`api/index.js`), middleware pipeline, Swagger UI (`/api/docs`), `/api/health`, Cloudinary + local storage, and 5 background cron jobs.
- **[security-and-permissions.md](./architecture/security-and-permissions.md)** — Citizen vs. Staff JWT + refresh rotation, Argon2 hashing, 7-role RBAC permissions matrix, PII masking, rate limiting, and XSS protections.
- **[architecture-review.md](./architecture/architecture-review.md)** — Architecture audit, domain defect resolutions, operational defaults, and **Design Decisions Log (`D-01`..`D-33`)**.

### 2. Database & ERD Analysis (`docs/database/`)
- **[database-design.md](./database/database-design.md)** — MongoDB / Mongoose collections, application discriminators, partial unique indexes, Egyptian NID & `+20` mobile validation rules, integer piaster EGP model, and ACID transactions (`T1`–`T11`).
- **[erd-analysis.md](./database/erd-analysis.md)** — Analysis of the legacy 13-table SQL schema, identified ERD gaps (`G-1`..`G-12`), and normalized MongoDB mapping.

### 3. Business Workflows (`docs/workflows/`)
- **[business-workflows.md](./workflows/business-workflows.md)** — End-to-end specifications for all **7 core services**, the application lifecycle state machine, EGP payment flows, hybrid slot-based booking + FIFO auto-assignment, 3-strike no-show rules, and notifications.

### 4. API Specifications (`docs/api/`)
- **[openapi.yaml](./api/openapi.yaml)** — Formal **OpenAPI 3.0.3 (Swagger)** specification covering all Public, Citizen (`/me`), and Staff endpoints, authentication schemes, and standard envelopes.
- **[api-documentation.md](./api/api-documentation.md)** — Detailed endpoint guide, validation rules, RBAC permissions, idempotency requirements, and domain error codes.

### 5. Sitemap, UI/UX & Delivery Record (`docs/design/` & `docs/planning/`)
- **[sitemap.md](./design/sitemap.md)** — Complete navigation hierarchy and page-by-page specifications across Public, Citizen Portal, and Admin Console.
- **[ui-ux-guidelines.md](./design/ui-ux-guidelines.md)** — Visual design system, semantic Light & Dark palettes, `IBM Plex Sans Arabic` / `Inter` typography, logical RTL/LTR styling rules, and responsive viewports.
- **[implementation-roadmap.md](./planning/implementation-roadmap.md)** — Completed 7-phase implementation breakdown and testing verification strategy.
