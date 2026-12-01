# Business Workflows

> Covers the 7 licence services plus the cross-cutting application, payment, appointment and test workflows.
> Original requirement IDs (OR-xx) are defined in [erd-analysis.md](../database/erd-analysis.md). Open decisions (D-xx) are in [architecture-review.md](../architecture/architecture-review.md).
> 🆕 = **additional functionality** that the original document does not explicitly require.

---

## 0. Shared concepts

### 0.1 Channels
| Channel | Started by | Notes |
|---|---|---|
| `counter` (original behaviour) | Employee with `applications.create`. Looks up the person by NID first, creates the person if missing (OR-02) | Cash payment collected right away |
| `portal` 🆕 | Logged-in citizen, **for themselves only** | Online payment (D-05). An employee then reviews it |

Both channels produce **the same application documents** and go through **the same service-layer rules**.

### 0.2 Application status machine (D-04)

```mermaid
stateDiagram-v2
    [*] --> pending_payment: portal submit
    [*] --> submitted: counter submit + cash paid
    pending_payment --> submitted: application fee paid
    pending_payment --> cancelled: citizen cancels / unpaid expiry
    submitted --> in_progress: approved (services with tests or processing)
    submitted --> ready_for_issuance: approved (services without tests)
    submitted --> rejected: reviewer rejects (reason)
    submitted --> cancelled: applicant/staff cancels
    in_progress --> ready_for_issuance: all required tests passed (system)
    in_progress --> rejected: reviewer rejects (reason)
    in_progress --> cancelled: staff cancels
    ready_for_issuance --> completed: licence issued / detention released
    ready_for_issuance --> rejected: final check fails (reason)
    completed --> [*]
    cancelled --> [*]
    rejected --> [*]
```

| Status | Arabic label | Original-model equivalent |
|---|---|---|
| `pending_payment` 🆕 | بانتظار الدفع | New |
| `submitted` 🆕 | قيد المراجعة | New |
| `in_progress` 🆕 | قيد التنفيذ | New |
| `ready_for_issuance` 🆕 | جاهز للإصدار | New |
| `completed` | مكتمل | Completed |
| `cancelled` | ملغي | Cancelled |
| `rejected` 🆕 | مرفوض | (Cancelled by staff, with a reason) |

Rules:
- Every transition is done **only by the backend state machine** (`applications/domain/statusMachine`). Anything else returns 409 `INVALID_STATUS_TRANSITION`.
- Every transition appends to `statusHistory`, updates `lastStatusDate`, writes an activity log and triggers a notification to the applicant.
- Final states (`completed`, `cancelled`, `rejected`) `$unset` the `activeKey`, so the person can apply again.
- On `cancelled` / `rejected`, every open appointment is cancelled and its slot released (T4). Refunds follow D-31.
- Unpaid portal applications are auto-cancelled after `settings.applications.unpaidExpiryDays` (default 7, 🆕).

### 0.3 Common eligibility checks (every service)
1. The applicant Person exists, isn't archived, and has a valid NID structure.
2. The applicant has no open application with the same `activeKey` (OR-04, D-08).
3. The application type is active. On the portal it must also be `isOnlineEnabled`.
4. On the portal, the citizen can only apply for **themselves** (`applicantPersonId = req.auth.personId`).
5. Eligibility is checked **at submission (to fail fast)** and **checked again at every state change**, including issuance.

The portal exposes `POST /me/eligibility` 🆕 so the UI can show *why* a service isn't available before the citizen fills a form. It returns a list of failed checks with error codes.

### 0.4 Payment workflow 🆕 (D-05)

```mermaid
sequenceDiagram
    participant C as Citizen (SPA)
    participant API as Backend
    participant PG as Payment provider (simulated / gateway)
    C->>API: POST /me/payments {applicationId, items} + Idempotency-Key
    API->>API: compute amounts from configured fees (never from client)
    API->>API: create payment(status=pending, expiresAt)
    API-->>C: checkout URL / simulated checkout
    C->>PG: pays
    PG->>API: webhook (signed) / simulator confirm
    API->>API: T2 transaction: payment=paid → application/appointment transition → notification → audit
    API-->>C: status visible on polling GET /me/payments/:id
```

- A payment can contain several **items** (for example a retake: application fee + test fee; a release: application fee + fine), and every item is linked to its target.
- **Counter:** the clerk records a `cash` payment with `payments.collect_cash`, and it becomes `paid` immediately in the same transaction as the business action.
- The amount comes from the fee configuration **at payment time** and is snapshotted. Changing fees later doesn't affect paid items.
- An unpaid `pending` payment expires (`expiresAt`), which releases any held appointment slot.

### 0.5 Approved EGP Demo Fee Schedule (`D-01` / `D-02` / `D-03`)

> **Disclaimer:** The original PDF wrote fees in USD with internal conflicts (`5` on p.2 vs `10`/`20` on pp.6–7). Per approved `D-01`–`D-03`, the system seeds **development/demonstration EGP values** using the `×50` schedule (**not official Egyptian government tariffs**). Zero automatic currency conversion exists in code; every fee is stored directly as integer piasters in `EGP` and is editable in the Admin Dashboard.

| Service | Demo Application Fee (EGP) | Other Non-Duplicated Itemized Fees (EGP) |
|---|---|---|
| 1 First-time licence | **250 EGP** | + Vision Test (**500 EGP** at booking) + Written Test (**1,000 EGP** at booking) + Practical Test (**1,500 EGP** at booking) + Class Fee (**750 – 15,000 EGP** at issuance, once) |
| 2 Test retake | **250 EGP** | + Fee of the specific retaken test (**500 / 1,000 / 1,500 EGP**), paid together as 2 non-duplicated line items |
| 3 Renewal | **500 EGP** | + Vision Test (**500 EGP** at booking) + Licence Class Fee (**750 – 15,000 EGP** at issuance, once — **never duplicated**) |
| 4 Lost replacement | **1,000 EGP** | None (replacement keeps original expiry date; no class fee charged) |
| 5 Damaged replacement | **1,000 EGP** | None (replacement keeps original expiry date; no class fee charged) |
| 6 Release detained | **250 EGP** | + Specific Detention Fine in EGP (set when detained), paid together as 2 line items |
| 7 International | **1,000 EGP** | None |

---

## 1. First-Time Driving Licence (`NEW_LOCAL_LICENSE`)

| Aspect | Specification |
|---|---|
| **Starter** | Citizen (portal) 🆕 or counter clerk (original) |
| **Required information** | Applicant (NID lookup), licence class. Documents: national ID copy (OR-11) and driving-course certificate (OR-12). Photo on the person record |
| **Eligibility at submission** | (a) age ≥ `class.minimumAge` (OR-09); (b) the person has **never held** a licence of this class, active or not (OR-03, OR-10). If they have an expired one they must **renew** instead; (c) no open `NEW_LOCAL_LICENSE` for the same class (D-08); (d) identity not archived |
| **Payment** | Application fee at submission. Each test fee at booking (OR-16). **Class fee at issuance** (D-18) |
| **Employee actions** | Review (documents accepted, identity checked) → approve or reject · book or manage appointments · examiner records results · licensing officer issues |
| **Tests** | VISION → WRITTEN (score/100) → PRACTICAL, **strictly in order** (OR-13) |

### Step-by-step
1. The citizen registers or logs in (§ security doc). The identity starts as `unverified`.
2. The citizen opens *Services → First-time licence* and picks a class. `POST /me/eligibility` shows the age and class-ownership result straight away.
3. The citizen uploads the required documents and submits. The application is created with status `pending_payment` and `activeKey = NLL:{personId}:{classId}` (T1).
4. The citizen pays the application fee and the status becomes `submitted` (T2). Counter applications go straight to `submitted` with cash.
5. The application appears in the employee queue (`/admin/applications?status=submitted`).
6. The reviewer opens it, checks the documents (`documents.review`), and verifies the original ID at the counter if it isn't verified yet (D-14).
   - **Approve** → `in_progress`. **Reject** → `rejected` with a mandatory reason. The citizen is notified.
7. **Vision test:** an appointment is booked (citizen self-service or employee, see §8). The test fee is paid at booking and the appointment becomes `scheduled`.
8. The examiner records the result (`pass`/`fail` + notes) and the appointment is locked.
   - Fail → the system **blocks the next test**. The citizen is told to correct their vision (glasses or surgery) and book a retake (§2). Pass with conditions → the examiner adds a note (for example "glasses required"), which is copied into the licence notes at issuance.
9. **Written test:** it can only be booked after VISION is `pass`. The result needs a **score 0–100** (OR-14). Whether pass is derived from the score depends on D-17.
10. **Practical test:** it can only be booked after WRITTEN is `pass`. Whether it is booked by the employee only (original, OR-15) or by the citizen too depends on D-06.
11. When the PRACTICAL result is `pass`, the system automatically sets `ready_for_issuance` (T5) and notifies the citizen to pay the class fee and collect the licence.
12. The class fee is paid (online or cash).
13. The licensing officer clicks **Issue licence**. The **issuance guard** re-checks everything inside T6:
    - status = `ready_for_issuance`
    - the latest attempt of each required test type is `pass`, in sequence
    - application fee, test fees and class fee are all `paid`
    - age still ≥ minimum, and the person still holds no licence of this class (OR-10)
    - required documents `accepted`, identity `verified`, photo present
    - the issuer isn't the applicant and has `licenses.issue`
14. On success: a `drivers` record is created if missing (OR-19), then the licence is created (`issueReason=first_time`, `expirationDate = issueDate + class.validityYears`, notes, `paidFees`), and the application becomes `completed`.
15. The citizen sees the licence under **My Licences** and gets a notification. 🆕 Printing and handing over the physical card happens outside the system (D-22).

**Rejection:** final. A new application is needed. Fees follow D-31. Open appointments are cancelled.
**Test failure:** the application stays `in_progress`. It only continues through a **retake** (§2). There is no attempt limit in the original (assumption A-6).
**No-show:** the appointment becomes `no_show`, and the fee is forfeited (assumption A-7). Re-booking needs a new test fee but **not** a retake application, because the test wasn't failed.

---

## 2. Test Retake (`RETAKE_TEST`)

| Aspect | Specification |
|---|---|
| **Starter** | Employee, by entering the **previous test number** (OR-20). Citizen: a "Retake" button on a failed test 🆕 |
| **Required information** | `failedTestId` (test number), new slot/date |
| **Eligibility** | (a) the referenced test belongs to the applicant and its `result = fail`; (b) it is the **latest** attempt for that test type on the owner application (no pass after it, no open appointment); (c) the owner application (`NEW_LOCAL_LICENSE` or `RENEW_LICENSE`) is `in_progress`; (d) no open retake for the same owner + test type (`activeKey RT:{ownerAppId}:{testTypeId}`) |
| **Payment** | Retake application fee (5) **+** the test fee (OR-20), paid together as one payment with 2 items |
| **Employee actions** | None required on the portal (no review step, because eligibility is fully computable). The examiner records the result |
| **Status flow** | `pending_payment` → (paid) `in_progress` (appointment `scheduled`) → `completed` when the retake result is recorded (pass **or** fail). Cancelling the appointment cancels the retake application |

- The retake application gets its **own application number** and links to the original via `originalApplicationId`. The new appointment has `retakeApplicationId` set (ERD `RetakeTestApplicationID`).
- "Two appointments for the same test are not allowed" is enforced by the partial unique index `{applicationId, testTypeId, isOpen}`.
- A failed retake can be retaken again, as many times as needed (A-6).
- The retake booking itself is created inside T3 (application + appointment + payment atomically).

---

## 3. Licence Renewal (`RENEW_LICENSE`)

| Aspect | Specification |
|---|---|
| **Starter** | Citizen 🆕 or counter |
| **Required information** | Source licence (choose from own licences / licence number) |
| **Eligibility** | (a) the licence belongs to the applicant and `isActive`; (b) it is **expired**, or within `renewal.earlyWindowDays` (approved default **30 days**) before expiry (D-09); (c) **not detained** (detained licences must be released first); (d) no open service on that licence (`LIC:{licenseId}`) |
| **Payment** | Transparent non-duplicated fee stages: **Renewal Application Fee** (500 EGP demo, paid at submission) + **Vision Test Fee** (500 EGP demo, paid when booking Vision test, OR-21) + **Licence Class Fee** (paid once at new licence issuance, D-10) |
| **Tests** | **VISION only** (OR-21). The renewal application owns the appointment (G-5) |
| **Employee actions** | Review/approve → book vision → examiner result → licensing officer issues and **confirms the expired/old licence was surrendered** (OR-21) |
| **Status flow** | `pending_payment → submitted → in_progress → ready_for_issuance → completed` |

On issuance (T7): old licence `isActive=false`, `deactivation.reason=renewed`, `replacedByLicenseId`. New licence: same class and driver, `issueReason=renewal`, `issueDate=today`, `expirationDate = today + class.validityYears`, notes copied (editable), `replacesLicenseId`.
Vision fail → retake (§2) against the renewal application.

---

## 4. Lost Licence Replacement (`REPLACE_LOST_LICENSE`)

| Aspect | Specification |
|---|---|
| **Starter** | Citizen 🆕 or counter |
| **Required information** | Source licence. Optional police report (D-23) |
| **Eligibility** | (a) owned and `isActive`; (b) **not detained** (OR-22); (c) not expired (A-4: an expired licence must be renewed instead, D-33); (d) no open service on the licence |
| **Payment** | Lost Replacement Application Fee (**1,000 EGP** demo seed, D-02) |
| **Tests** | None |
| **Employee actions** | Review → approve (`ready_for_issuance`) → licensing officer issues (**no physical card surrender check**, because a lost licence cannot be surrendered) |
| **Status flow** | `pending_payment → submitted → ready_for_issuance → completed` |

On issuance (T7): old licence deactivated (`replaced_lost`). New licence: `issueReason=lost_replacement`, same class and notes, **retains the original licence's `expirationDate`** (approved D-11). The "surrender expired licence" sentence in the PDF under *Lost* is corrected as a copy-paste defect (P-5) and is never enforced on a lost licence.

---

## 5. Damaged Licence Replacement (`REPLACE_DAMAGED_LICENSE`)

| Aspect | Specification |
|---|---|
| **Starter** | Citizen 🆕 or counter |
| **Required information** | Source licence. Optional photo of the damaged card 🆕 |
| **Eligibility** | owned, `isActive`, not expired (D-33), **not detained** (A-3/D-30), no open service on the licence |
| **Payment** | Damaged Replacement Application Fee (**1,000 EGP** demo seed, D-02) |
| **Tests** | None |
| **Employee actions** | Review → approve → at issuance the officer **must confirm the damaged card was physically surrendered** (OR-23). Without that confirmation the issue action is rejected (`DAMAGED_LICENSE_NOT_SURRENDERED`) |
| **Status flow** | Same as lost |

On issuance: `issueReason=damaged_replacement`. Its `issueDate` *is* the "damaged-replacement issue date" OR-23 requires us to keep. Old licence deactivated (`replaced_damaged`). **Retains the original licence's `expirationDate`** (approved D-11).

---

## 6. Detained Licence Release (`RELEASE_DETAINED_LICENSE`)

### 6.1 Detention (precondition; staff only, original §6)
- The traffic officer (`detentions.create`) enters the licence number, fine (> 0), **reason** (G-2) and detain date (default today, never in the future).
- Guards: the licence exists and `isActive`, and has no open detention (partial unique index).
- T8: detention created and `licenses.isDetained = true`. The holder is notified.

### 6.2 Release
| Aspect | Specification |
|---|---|
| **Starter** | Citizen 🆕 (request) or counter (original) |
| **Required information** | Detention (licence number → open detention) |
| **Eligibility** | open detention (`isReleased=false`) on a licence owned by the applicant. No open release application for that detention (`REL:{detentionId}`) |
| **Payment** | Release application fee (5) **+ fine** (`fineFeesPiasters`) (OR-24), one payment with 2 items |
| **Employee actions** | Licensing officer (`detentions.release`) checks the payment and physically hands back the card, then clicks **Release** |
| **Status flow** | `pending_payment → submitted → ready_for_issuance` (after payment and review) `→ completed` on release |

T9: detention `isReleased=true`, `releaseDate=now`, `releasedBy`, `releaseApplicationId`, `finePaymentId` · `licenses.isDetained=false` · application `completed`.
A licence that expired while detained can be renewed once it's released.

---

## 7. International Driving Licence (`NEW_INTERNATIONAL_LICENSE`)

| Aspect | Specification |
|---|---|
| **Starter** | Citizen 🆕 or counter |
| **Required information** | Source local licence. Latin-script name on the person record (D-25) |
| **Eligibility** | (a) the source licence class has `isInternationalEligible` (class 3, OR-25); (b) owned, `isActive`, **not expired**, **not detained**; (c) the person is a driver; (d) no open international application (`NIL:{personId}`) |
| **Payment** | International Application Fee (**1,000 EGP** demo seed, D-02) |
| **Tests** | None |
| **Employee actions** | Review → approve → issue |
| **Status flow** | `pending_payment → submitted → ready_for_issuance → completed` |

On issuance (T10):
- If an **active** international licence exists, it is deactivated (`reason=superseded`) and the new one is issued in the same transaction. The UI warns the officer and the citizen first (OR-25, D-12). The partial unique index guarantees there are never two active ones.
- `expirationDate = min(issueDate + settings.internationalLicense.validityYears, localClass3License.expirationDate)` — default configurable validity is **1 year** and **cannot exceed the local Class 3 licence expiry date** (approved D-12).
- All previous international licences are kept (history).

---

## 8. Test Appointment Booking

### 8.1 Options analysed
| Option | Description | Pros | Cons |
|---|---|---|---|
| A. Employee-only (original) | Staff pick any date/time for the applicant | Matches OR-14/OR-15, simple | Citizen must visit or call. No capacity control |
| B. Free citizen self-booking | Citizen picks any date | Convenient | Overbooking, no capacity control |
| **C. Slot-based hybrid (recommended)** 🆕 | Staff publish **test slots** with capacity per test type. Citizens book **only from available slots** and only when eligible. Staff can book on behalf, reschedule, cancel, and (with `slots.manage`) override capacity | Capacity control, no double booking, enforces order, keeps employee authority | Needs slot management UI |

### 8.2 Recommended workflow (Option C)
1. A branch manager creates slots (single or recurring weekly patterns) per test type, with capacity.
2. The citizen opens **Book appointment** from the application page. The backend returns only **eligible test types** and **slots with free capacity** that fall within `minLeadHours`..`maxDaysAhead`.
3. The booking guard (inside T3) checks:
   - the owner application is `in_progress`, and the requester owns it (or is staff with `appointments.manage`)
   - the test type is the **next required** one: every lower-`sequence` required test has a `pass`, and this type has no `pass` yet
   - no open appointment for (application, testType) (index)
   - if a previous attempt `fail`ed → a retake application is created in the same transaction (§2)
   - required documents accepted (training certificate for `NEW_LOCAL_LICENSE`, OR-12)
   - the slot is active, in the future, `allowCitizenBooking` (for citizens), and has capacity (conditional `$inc`)
4. The appointment is created as `pending_payment` with `holdExpiresAt = now + booking.holdMinutes` (default 15). The seat is held.
5. Payment success → `scheduled` (T2). Expiry → `expired`, seat released (T4), payment `expired`.
6. Reschedule: citizens can reschedule up to `booking.rescheduleCutoffHours` before the appointment. Staff can always reschedule. The old slot is decremented and the new one incremented in the same transaction. **Locked appointments can't be changed.**
7. Cancel: frees the seat. Refund per D-31.
8. Staff (counter) booking: same guard, can pick a slot **or** enter a free-form time (no slot, original behaviour), and collects the fee in cash.

Practical test: per approved **D-06**, citizen self-booking is **enabled by default for Vision and Written** (`allowCitizenBooking=true`), while **Practical tests default to staff-booked** (`allowCitizenBooking=false`, honoring OR-15) with an Admin setting (`settings.booking.citizenSelfBookingTestTypes` + slot flag) to enable citizen Practical booking later without code changes.

### 8.3 Test-result recording
- The examiner sees **today's scheduled appointments** for their test type.
- Recording guard: the appointment is `scheduled`, not locked, the appointment date ≤ now (no recording in advance), and the examiner isn't the applicant.
- WRITTEN requires `score` (0–100). Notes are optional (≤ 500).
- T5 runs on save (§ database T5). Results are immutable. Corrections need `tests.correct`, a reason, and are audited.

---

## 9. Notifications triggered (🆕, AR-08)
| Event | Recipient | Template key |
|---|---|---|
| Application status change | applicant | `application.status_changed` |
| Payment confirmed / failed / expired | payer | `payment.paid` / `payment.failed` / `payment.expired` |
| Appointment booked / rescheduled / cancelled | applicant | `appointment.*` |
| Appointment reminder (24 h before) | applicant | `appointment.reminder` |
| Test result recorded | applicant | `test.result_recorded` |
| Licence issued | applicant | `license.issued` |
| Licence detained / released | holder | `license.detained` / `license.released` |
| Licence expiring in 30 days | holder | `license.expiring_soon` |
| Document rejected | applicant | `document.rejected` |
| Security: new login / token reuse | user | `security.*` |

---

## 10. Licence inquiry (OR-18)
- **Staff:** `GET /licenses?nationalId=` or `?licenseNumber=` returns licences and international licences with their derived status (active / expired / detained / inactive).
- **Citizen:** **My Licences**, own records only.
- **Public verification:** *not provided* (privacy). A future option is a QR verification token that shows minimal data (D-27).
