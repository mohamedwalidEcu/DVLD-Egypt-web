# DVLD Web Application — Architecture Documentation Index

Welcome to the complete software architecture and system specification for the **Egyptian Driving & Vehicle License Department (DVLD) Web Application**.

> **Current Project Phase:** **Architecture & Planning Complete — Awaiting Stakeholder Approval.**
> Zero application code (`frontend/` or `backend/`) has been initialized yet, in strict compliance with project governance rules.

---

## Documentation Map

### 1. Vision, System Architecture & Governance (`docs/architecture/`)
- **[project-overview.md](./architecture/project-overview.md)** — Vision, scope (in/out), actors & roles, functional requirements, and non-functional targets.
- **[traceability-matrix.md](./architecture/traceability-matrix.md)** — Full mapping of Original DVLD Requirements (`OR-01`..`OR-33`) + Web Enhancements (`AR-01`..`AR-19`) + Conflict Resolution (`CR-01`..`CR-09`).
- **[system-architecture.md](./architecture/system-architecture.md)** — Modular monolith architecture, technology stack justification, REST conventions, error envelope, module boundaries, and full endpoint catalog.
- **[frontend-architecture.md](./architecture/frontend-architecture.md)** — React + JavaScript (JSX) + Vite SPA structure, 3-shell layout system, state management, silent token refresh, Arabic-default RTL/LTR i18n, and theming.
- **[backend-architecture.md](./architecture/backend-architecture.md)** — Node.js + Express + JavaScript (ES Modules) modular structure, middleware pipeline, centralized error handling, payment adapters, secure file storage, and cron jobs.
- **[security-and-permissions.md](./architecture/security-and-permissions.md)** — Citizen vs. Staff authentication, JWT + Refresh rotation, Argon2id, full RBAC Permissions Matrix, PII protection, rate limiting, and failure scenarios.
- **[architecture-review.md](./architecture/architecture-review.md)** — Independent senior architecture audit, discovered problems in original specs, documented operational defaults, and **Approved Decisions Log (`D-01`..`D-19`)**.

### 2. Database & Original ERD Analysis (`docs/database/`)
- **[erd-analysis.md](./database/erd-analysis.md)** — Table-by-table analysis of the 13 original SQL tables, PKs/FKs, cardinalities, ERD gaps (`G-1`..`G-12`), and internal PDF contradictions (`P-1`..`P-16`).
- **[database-design.md](./database/database-design.md)** — Target 21-collection MongoDB / Mongoose design, discriminators, partial unique indexes, Egyptian NID & `+20` mobile validation rules, integer piaster EGP model, and ACID transactions (`T1`–`T11`).

### 3. Business Workflows (`docs/workflows/`)
- **[business-workflows.md](./workflows/business-workflows.md)** — End-to-end specifications for all **7 core services**, the 7-state application lifecycle, EGP payment flows, hybrid slot-based appointment booking, sequential testing, and notifications.

### 4. API Specification (`docs/api/`)
- **[api-documentation.md](./api/api-documentation.md)** — Detailed request/response payloads, validation rules, RBAC permissions, idempotency requirements, and domain error codes across Public, Citizen (`/me`), and Staff endpoints.

### 5. Sitemap & UI/UX Design System (`docs/design/`)
- **[sitemap.md](./design/sitemap.md)** — Complete navigation hierarchy and page-by-page specifications (purpose, components, APIs, actions, permissions, loading/empty/error states).
- **[ui-ux-guidelines.md](./design/ui-ux-guidelines.md)** — *"Modern Egyptian Civic Authority"* visual direction, semantic Light & Dark color palettes, `IBM Plex Sans Arabic` / `Inter` typography, logical RTL/LTR rules, and responsive behavior.

### 6. Delivery Planning (`docs/planning/`)
- **[implementation-roadmap.md](./planning/implementation-roadmap.md)** — 7-phase implementation sequence, module dependencies, and unit/integration/race-condition/Playwright E2E testing strategy.

### 7. Original Source Artifacts (`docs/reference/`)
- **[DVLD-Project-1-Requirements-v1.pdf](./reference/DVLD-Project-1-Requirements-v1.pdf)** — Original Arabic specification PDF.
- **[original-erd.webp](./reference/original-erd.webp)** — Original 13-table SQL Server ERD diagram.
- **[requirements-extracted-text.txt](./reference/requirements-extracted-text.txt)** — Extracted text reference for traceability.
