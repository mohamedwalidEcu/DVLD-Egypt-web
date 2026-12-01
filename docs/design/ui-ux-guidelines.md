# UI/UX Design Guidelines

> **Purpose:** Visual identity, color system (Light & Dark), Arabic/English typography, spacing & layout grid, component styling rules, status semantics, and responsive behavior for the Egyptian DVLD platform.
> **Anti-Generic Mandate:** Avoids neon gradients, glassmorphism gimmicks, stock AI card walls, pure `#000000` dark mode, and cluttered dashboards.

---

## 1. Visual Identity & Design Direction

### Aesthetic Concept: *"Modern Egyptian Civic Authority"*
The platform should feel like an official, dependable national public utility — calm, authoritative, structured, and effortless to read for both a 60-year-old citizen renewing a license on a phone and a licensing clerk processing 150 applications per shift.

- **Brand Inspiration:** Deep **Nile Navy** (trust, authority, clarity) paired with subtle **Egyptian Gold / Warm Sand** accents (civic emblem warmth, used sparingly for highlights and official seals) over crisp warm-neutral paper surfaces in Light Mode and deep slate-navy surfaces in Dark Mode.
- **citizen Portal vs. Admin Dashboard Personality:**
  - **Public & Citizen Portal:** Generous whitespace, single-column guided wizards, large touch targets, plain-language eligibility explanations, and clear step-by-step progress timelines.
  - **Admin / Employee Dashboard:** Focused operational density — tabular alignment, fast keyboard-friendly search bars (`/` to focus NID/License lookup), sticky action headers, clear status badges, and split-pane review drawers rather than endless card grids.
- **Motion Restraint:** No decorative bouncing or parallax. Transitions are strictly functional (150–200ms ease-out on drawers, modals, focus rings, and skeleton shimmer; respects `prefers-reduced-motion`).

---

## 2. Color System (Semantic Tokens — Light & Dark)

Dark mode is crafted with **layered deep slate-navy surfaces** (`#0B1220` → `#111C2E` → `#18263E`), never harsh `#000000`, maintaining WCAG AA contrast (≥ 4.5:1 body text, ≥ 3:1 UI borders/icons).

| Semantic Token | Purpose | Light Mode Hex | Dark Mode Hex |
|---|---|---|---|
| `--bg-canvas` | Page background | `#F6F8FA` (Cool Ivory-Slate) | `#0B1220` (Deep Midnight Slate) |
| `--bg-surface` | Primary cards, tables, sidebar | `#FFFFFF` | `#111C2E` (Elevated Navy-Slate) |
| `--bg-surface-subtle` | Table headers, secondary panels, hover rows | `#EEF2F6` | `#18263E` |
| `--bg-surface-overlay` | Modals, dropdowns, drawers | `#FFFFFF` | `#1D2D49` |
| `--border-subtle` | Dividers, table borders | `#D8E0EA` | `#263854` |
| `--border-strong` | Input borders, focused containers | `#B0BFCE` | `#3B5275` |
| `--fg-primary` | Headings, primary data, table values | `#0F1D2E` | `#F1F5F9` |
| `--fg-secondary` | Body copy, form labels | `#3E5066` | `#B8C7D9` |
| `--fg-muted` | Captions, placeholders, metadata | `#64748B` | `#8499B3` |
| `--brand-primary` | Primary CTAs, active nav indicator, links | `#0F4C81` (Nile Civic Blue) | `#3B82F6` (Luminous Civic Blue) |
| `--brand-primary-hover` | Primary button hover | `#0B3961` | `#60A5FA` |
| `--brand-accent` | Official emblem trim, featured news pin, focus highlight | `#B8860B` (Civic Brass/Gold) | `#E0A82E` (Warm Gold) |
| `--status-success-bg / fg` | Completed, Active license, Passed test, Paid | `#ECFDF3` / `#067647` | `#092E20` / `#4ADE80` |
| `--status-warning-bg / fg` | Pending payment, Expiring soon, In review | `#FFFAEB` / `#B54708` | `#332107` / `#FBBF24` |
| `--status-danger-bg / fg` | Detained, Rejected, Failed test, Expired | `#FEF3F2` / `#B42318` | `#351316` / `#F87171` |
| `--status-info-bg / fg` | In progress, Scheduled appointment | `#EFF8FF` / `#175CD3` | `#102847` / `#60A5FA` |
| `--status-neutral-bg / fg` | Cancelled, Inactive/Superseded license, Draft | `#F2F4F7` / `#344054` | `#1F2937` / `#CBD5E1` |

---

## 3. Typography & Bilingual Pairing

Arabic script requires slightly taller line-height and zero positive letter-spacing (positive `letter-spacing` breaks Arabic cursive ligatures and is globally forced to `0` under `[dir="rtl"]`).

| Role | Arabic (`[lang="ar"]`) | English (`[lang="en"]`) | Weights |
|---|---|---|---|
| **Headings & UI** | **`IBM Plex Sans Arabic`** (primary) / **`Cairo`** fallback — crisp modern technical-civic legibility | **`Plus Jakarta Sans`** / **`Inter`** | `500`, `600`, `700` |
| **Body & Tables** | **`IBM Plex Sans Arabic`** (`line-height: 1.7`) | **`Inter`** (`line-height: 1.55`) | `400`, `500` |
| **Codes, NIDs, Phones, Money** | **`IBM Plex Mono`** or `font-variant-numeric: tabular-nums` (`dir="ltr"`) | Same | `500`, `600` |

### Type Scale
- **Display / Hero (`h1`):** `2.25rem` (36px desktop) / `1.75rem` (28px mobile), bold.
- **Page Title (`h1` internal):** `1.5rem` (24px), semibold.
- **Section Heading (`h2`):** `1.125rem` (18px), semibold.
- **Body / Inputs:** `1rem` (16px — prevents iOS Safari zoom on input focus).
- **Table Cells & Secondary UI:** `0.875rem` (14px).
- **Badges & Metadata:** `0.75rem` (12px), medium.

---

## 4. Spacing, Grid & RTL/LTR Rules

- **Base Unit:** `4px` (`0.25rem`) scale (`4, 8, 12, 16, 24, 32, 48, 64px`).
- **Containers:**
  - Public pages: `max-w-7xl` (`1280px`) centered with `px-4 sm:px-6 lg:px-8`.
  - Citizen Portal wizards: `max-w-3xl` (`768px`) single-column focus container so forms never stretch awkwardly across widescreen monitors.
  - Admin Dashboard: Fluid width up to `1600px` alongside a `260px` (`72px` collapsed) sidebar.
- **Strict Bidirectional Rules:**
  1. **Logical CSS Properties Only:** Use `ms-*`/`me-*`, `ps-*`/`pe-*`, `border-s`/`border-e`, `rounded-s`/`rounded-e`, `text-start`/`text-end`. Physical `left`/`right` utilities are banned except inside explicitly isolated `dir="ltr"` widgets.
  2. **Directional Icon Mirroring:** Chevrons, "Next/Back" arrows, and logout/progress icons carry `.rtl: -scale-x-100`. Non-directional icons (checkmarks, clocks, shields, search magnifiers) **never** flip.
  3. **LTR Islands inside RTL:** 14-digit National IDs, `+20` mobile numbers, license numbers, receipt numbers, and email inputs always render `dir="ltr"` aligned to `text-start` so characters enter left-to-right while staying aligned to the right edge of an Arabic form.

---

## 5. Core Component Guidelines

- **Buttons:** 4 hierarchy levels — `Primary` (solid brand blue, max **one** primary action per view/section), `Secondary` (subtle surface + strong border), `Ghost` (toolbar actions), and `Destructive` (danger red, used only for Reject, Cancel, Detain, Deactivate, always paired with a confirmation dialog). Minimum height `40px` (`44px` on mobile).
- **Inputs & Forms:** Top-aligned visible labels (never placeholder-only labels), optional helper hint below label, explicit inline error text with icon below field (`aria-invalid`, `aria-describedby`), required fields marked clearly.
- **Tables (Admin & Citizen History):** Replaces repetitive card walls for operational lists. Sticky header, zebra-free clean horizontal hairlines, right-aligned numbers/amounts (`tabular-nums`), sticky row-action menu at inline-end, integrated filter bar above table, and responsive horizontal scroll or summary-row collapse on mobile.
- **Cards (Used Purposefully):** Reserved for distinct bounded objects — Homepage Service highlights, News articles, Digital Driving License cards, and KPI summary strips — never nested cards-inside-cards-inside-cards.
- **Modals & Slide-Over Drawers:**
  - **Confirmation Modals** (`max-w-md`): Reject application, Detain license, Cancel appointment.
  - **Slide-Over Drawers** (`inline-end`, `max-w-xl`): Create/Edit Person, Record Test Result, Issue License, Audit JSON Diff — preserves table scroll context behind the drawer.
- **Status Indicators:** Every status badge combines **color + icon + text label** (never color-only dots) for color-blind accessibility:
  - `Active` / `Completed` / `Passed` → Green check icon.
  - `Pending Payment` / `Submitted` → Amber clock icon.
  - `In Progress` / `Scheduled` → Blue progress/calendar icon.
  - `Detained` / `Rejected` / `Failed` / `Expired` → Red alert/shield-x icon.

---

## 6. Responsive Breakpoints & Print Behavior

| Breakpoint | Target | Layout Adaptation |
|---|---|---|
| `< 640px` (`sm` — Mobile) | Citizens on smartphones | Single-column forms; bottom sticky primary CTA in wizards; Topbar collapses into RTL/LTR slide-out menu; wide admin tables enable horizontal scroll with pinned identifier column. |
| `640px – 1024px` (`md`/`lg` — Tablet) | Counter/Examiner tablets | Admin sidebar collapses to icon rail (`72px`) or off-canvas drawer; 2-column form grids; large touch buttons for examiners recording test scores outdoors/in vehicles. |
| `> 1024px` (`xl` — Desktop) | Licensing officers & Admins | Full persistent sidebar + split-view Application Review & Document Viewer side-by-side. |
| `@media print` | Receipts & License Summaries | Hides sidebars/navbars/buttons, forces high-contrast Light theme on white paper, prints official header, Application/License number, EGP receipt breakdown, and timestamp. |
