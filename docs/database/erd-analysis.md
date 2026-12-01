# Original ERD & Requirements Analysis

> **Sources analysed**
> - Requirements: [DVLD-Project-1-Requirements-v1.pdf](../reference/DVLD-Project-1-Requirements-v1.pdf) (8 pages, Arabic). Extracted text: [requirements-extracted-text.txt](../reference/requirements-extracted-text.txt)
> - ERD: [original-erd.webp](../reference/original-erd.webp) (SQL Server diagram, 13 tables)
>
> This file is about the **original relational design**. How it maps to MongoDB is in [database-design.md](./database-design.md).

![Original ERD](../reference/original-erd.webp)

---

## 1. Original Requirement IDs (used for traceability across all docs)

| ID | Original requirement (summarised from the PDF) | PDF page |
|---|---|---|
| OR-01 | The system offers 7 services. Each one needs an application and an application fee | p.2 |
| OR-02 | Application data: number, date, applicant person (looked up by National No. If the person is missing, they must be added first), type, status (**New / Cancelled / Completed**), paid fees | p.2 |
| OR-03 | A new local licence application picks a licence class. The applicant must not already hold that class | p.2 |
| OR-04 | A person can't have an earlier **incomplete** application of the **same type** | p.2 |
| OR-05 | Each application belongs to one person. A person can have many applications | p.2 |
| OR-06 | Applicant data is stored once with no duplicates: National No, 4-part name, DOB, address, phone, email, nationality, photo | p.3 |
| OR-07 | 7 licence classes, each with a minimum age, fee and validity | p.3–4 |
| OR-08 | Licence class attributes: ID, Name, Description, MinimumAllowedAge, ValidityLength, ClassFees | p.4 |
| OR-09 | The applicant's age must meet the class minimum. Otherwise the system rejects the application | p.4 |
| OR-10 | The applicant must not have held the same class before. Holding several classes is allowed | p.4 |
| OR-11 | The applicant must provide a valid ID document (passport / national ID) | p.4 |
| OR-12 | A driving-course completion certificate is required before the applicant can take tests | p.4 |
| OR-13 | Tests are taken **in order**. 1) Vision/medical test (fee 10), with result and date. A fail blocks progress and the applicant re-books | p.5 |
| OR-14 | 2) Written/theory test (fee 20). Booked manually by the *user*. The paper exam happens outside the system; the system records pass/fail **and a score out of 100**. A fail means re-booking and paying again | p.5 |
| OR-15 | 3) Practical test. Booked manually by the *employee*. **The fee is not stated** | p.5 |
| OR-16 | Each test fee is paid when the appointment is booked. A retake means a new appointment and a new fee. "Test fees depend on the licence class" | p.5 |
| OR-17 | When all tests are passed, a licence is issued with the class validity. Fields: number, photo, National No, name, DOB, class, issue date, expiry date, conditions (notes), issue reason (**New, Lost replacement, Damaged replacement, Renewal**) | p.5 |
| OR-18 | Licence inquiry by National No or licence number | p.6 |
| OR-19 | The first issued licence makes the person a **driver**, created once. All later licences link to that driver | p.6 |
| OR-20 | Retake service: started from the previous test number. The applicant must have failed that test. Fee 5 + the test fee. Booked manually. Gets a **new application number linked to the original application**. Two appointments for the same test are not allowed | p.6 |
| OR-21 | Renewal: fee 10. A vision test (paid when booked) is required. The old/expired licence must be surrendered | p.6 |
| OR-22 | Lost replacement: the licence must not be detained. Fee 20 | p.6 |
| OR-23 | Damaged replacement: the damaged licence must be surrendered. Fee 20. The damaged-replacement issue date must be kept | p.6 |
| OR-24 | Release of a detained licence: pay the fine, return the licence, record the release date | p.6 |
| OR-25 | International licence: validity is configurable. Only for holders of **class 3** (ordinary car licence) that is not expired or detained. Fee 20. Two active international licences are not allowed (the previous active one is cancelled and a new one issued). History is kept | p.7 |
| OR-26 | User management: add (linked to a person), view, edit, delete, freeze, grant permissions. A user has a username and password | p.7 |
| OR-27 | People management: search by National No, view, add, edit, delete. No duplicate National No | p.8 |
| OR-28 | Applications management: search by application number or by National No, list, view (including fees), edit, filter by status | p.8 |
| OR-29 | Test types are fixed. Only their fees can be edited | p.8 |
| OR-30 | Licence classes are fixed. Only age, validity and fee can be edited | p.8 |
| OR-31 | Detain a licence: licence number, fine, **reason**, date | p.8 |
| OR-32 | Every transaction records the user who did it and the date | p.8 |
| OR-33 | Application types and their fees (from the ERD `ApplicationTypes`) | ERD |

---

## 2. Table-by-table analysis

Notation: **PK** primary key, **FK** foreign key, `→` references.

### 2.1 `People`
| Column | Type | Key | Notes |
|---|---|---|---|
| PersonID | int | PK | |
| NationalNo | nvarchar(20) | (should be UNIQUE) | The ERD shows no unique constraint, but OR-06/OR-27 require one |
| FirstName / SecondName / ThirdName / LastName | nvarchar(20) | | 4-part name (الاسم الرباعي). This fits Egyptian naming |
| DateOfBirth | datetime | | |
| Gendor (sic) | tinyint | | Not in the PDF. Kept, and can be derived from the Egyptian NID |
| Address | nvarchar(500) | | |
| Phone | nvarchar(20) | | |
| Email | nvarchar(50) | | |
| NationalityCountryID | int | FK → Countries | |
| ImagePath | nvarchar(250) | | Photo file path |

**Purpose:** the single identity registry. Applicants, drivers and system users are all People.

### 2.2 `Countries`
CountryID (PK), CountryName. Lookup for nationality. `People N → 1 Countries`.

### 2.3 `Users`
| Column | Type | Key | Notes |
|---|---|---|---|
| UserID | int | PK | |
| PersonID | int | FK → People | A user **is** a person (OR-26) |
| UserName | nvarchar(20) | (should be UNIQUE) | |
| Password | nvarchar(20) | | ⚠️ The length suggests **plaintext** storage. This is replaced by a hash |
| IsActive | bit | | "Freeze account" (OR-26) |

**Missing:** permissions. OR-26 says "grant permissions to users", but the ERD has no column or table for them.
`Users` is referenced by `CreatedByUserID` in almost every table (OR-32 audit).

### 2.4 `Drivers`
DriverID (PK), PersonID (FK → People, **should be UNIQUE**, OR-19), CreatedByUserID (FK → Users), CreatedDate.
Cardinality: `People 1 → 0..1 Drivers`; `Drivers 1 → 0..* Licenses`.

### 2.5 `ApplicationTypes`
ApplicationTypeID (PK), ApplicationTypeTitle nvarchar(150), ApplicationFees smallmoney.
Holds the 7 services from OR-01. The business logic depends on these rows existing with stable IDs.

### 2.6 `Applications` (base application)
| Column | Type | Key | Notes |
|---|---|---|---|
| ApplicationID | int | PK | "Application number" |
| ApplicantPersonID | int | FK → People | OR-05 |
| ApplicationDate | datetime | | |
| ApplicationTypeID | int | FK → ApplicationTypes | |
| ApplicationStatus | tinyint | | 1 New, 2 Cancelled, 3 Completed (OR-02) |
| LastStatusDate | datetime | | |
| PaidFees | smallmoney | | Snapshot of the application fee actually paid |
| CreatedByUserID | int | FK → Users | |

**Purpose:** the shared header for **every** service. Service-specific data sits in other tables (only one of those exists in the ERD).

### 2.7 `LicenseClasses`
LicenseClassID (PK), ClassName nvarchar(50), ClassDescription nvarchar(500), MinimumAllowedAge tinyint, DefaultValidityLength tinyint, ClassFees smallmoney. Holds the seven classes (OR-07).

### 2.8 `LocalDrivingLicenseApplications` (LDLA)
LocalDrivingLicenseApplicationID (PK), ApplicationID (FK → Applications, **1:1**), LicenseClassID (FK → LicenseClasses).
**Purpose:** a type-specific extension of `Applications` for the *first-time local licence* service. It is also the **owner of the test sequence**: `TestAppointments` reference it.

### 2.9 `TestTypes`
TestTypeID (PK), TestTypeTitle, TestTypeDescription, TestTypeFees. There are three fixed rows: Vision, Written, Practical (Street).

### 2.10 `TestAppointments`
| Column | Type | Key | Notes |
|---|---|---|---|
| TestAppointmentID | int | PK | |
| TestTypeID | int | FK → TestTypes | |
| LocalDrivingLicenseApplicationID | int | FK → LDLA | Tests can **only** belong to a local licence application |
| AppointmentDate | smalldatetime | | |
| PaidFees | smallmoney | | Test fee paid at booking (OR-16) |
| CreatedByUserID | int | FK → Users | |
| IsLocked | bit | | Locked once a test result is recorded (can't be edited or reused) |
| RetakeTestApplicationID | int | FK → Applications (nullable) | Links a retake appointment to its **Retake application** (OR-20) |

### 2.11 `Tests`
TestID (PK), TestAppointmentID (FK → TestAppointments, effectively **1:1**), TestResult bit (pass/fail), Notes nvarchar(500), CreatedByUserID (FK → Users).
**Missing:** the written-test **score out of 100** (OR-14). There is also no explicit test date; it is inferred from the appointment.

### 2.12 `Licenses`
| Column | Type | Key | Notes |
|---|---|---|---|
| LicenseID | int | PK | "Licence number" |
| ApplicationID | int | FK → Applications | The application that produced it (new / renew / replacement) |
| DriverID | int | FK → Drivers | OR-19 |
| LicenseClass | int | FK → LicenseClasses | |
| IssueDate / ExpirationDate | datetime | | |
| Notes | nvarchar(500) | | Licence conditions |
| PaidFees | smallmoney | | Class fee paid at issuance |
| IsActive | bit | | Deactivated when replaced or renewed |
| IssueReason | tinyint | | New / Renewal / Damaged replacement / Lost replacement |
| CreatedByUserID | int | FK → Users | |

**Missing:** a link from a replacement or renewal to the licence it replaces. History can only be rebuilt from driver + class + dates.

### 2.13 `DetainedLicenses`
| Column | Type | Key | Notes |
|---|---|---|---|
| DetainID | int | PK | |
| LicenseID | int | FK → Licenses | |
| DetainDate | smalldatetime | | |
| FineFees | smallmoney | | |
| CreatedByUserID | int | FK → Users | |
| IsReleased | bit | | |
| ReleaseDate | smalldatetime | | |
| ReleasedByUserID | int | FK → Users | |
| ReleaseApplicationID | int | FK → Applications | The "Release" application (OR-24) |

**Missing:** the **detention reason** that OR-31 explicitly requires.

---

## 3. Relationships & cardinalities

```mermaid
erDiagram
    Countries ||--o{ People : "nationality"
    People ||--o{ Users : "is (0..1 in practice)"
    People ||--o| Drivers : "becomes"
    People ||--o{ Applications : "applies"
    ApplicationTypes ||--o{ Applications : "typed as"
    Applications ||--o| LocalDrivingLicenseApplications : "extends (1:1)"
    LicenseClasses ||--o{ LocalDrivingLicenseApplications : "requested class"
    LocalDrivingLicenseApplications ||--o{ TestAppointments : "owns test sequence"
    TestTypes ||--o{ TestAppointments : "of type"
    Applications ||--o{ TestAppointments : "retake application (nullable)"
    TestAppointments ||--o| Tests : "result (1:1)"
    Drivers ||--o{ Licenses : "holds"
    LicenseClasses ||--o{ Licenses : "class"
    Applications ||--o| Licenses : "produces"
    Licenses ||--o{ DetainedLicenses : "detention history"
    Applications ||--o| DetainedLicenses : "release application"
    Users ||--o{ Applications : "CreatedBy"
```

`Users` is the `CreatedByUserID` target for Applications, Drivers, Licenses, TestAppointments, Tests and DetainedLicenses, plus `ReleasedByUserID`. These edges are left out of the diagram to keep it readable.

## 4. Business rules encoded (or implied) by the ERD

| # | Rule | Encoded by |
|---|---|---|
| BR-E1 | Every service starts from a generic application. Service-specific data extends it | `Applications` + `LDLA` 1:1 |
| BR-E2 | Tests belong to a specific local licence application and class | `TestAppointments.LDLA_ID` |
| BR-E3 | A test result is tied to exactly one appointment, and the appointment is then locked | `Tests.TestAppointmentID`, `IsLocked` |
| BR-E4 | A retake is a separate, paid application linked to the new appointment | `TestAppointments.RetakeTestApplicationID` |
| BR-E5 | A person becomes a driver once, and licences link to the driver | `Drivers.PersonID`, `Licenses.DriverID` |
| BR-E6 | Every licence comes from an application (traceability of fees and the actor) | `Licenses.ApplicationID` |
| BR-E7 | A replaced or renewed licence is deactivated rather than deleted | `Licenses.IsActive` |
| BR-E8 | A licence can be detained many times over its life. Each detention can be released once, through a release application | `DetainedLicenses` |
| BR-E9 | Fees are snapshotted at payment time (`PaidFees`), separately from the current configured fees | `PaidFees` columns |
| BR-E10 | Every record has an actor | `CreatedByUserID` everywhere |

## 5. Gaps between the ERD and the original PDF

| Gap | The PDF requires | Missing from the ERD | Resolution (see database-design.md) |
|---|---|---|---|
| G-1 | International licences (OR-25) | **There is no `InternationalLicenses` table** | New collection `internationalLicenses` (category **A′**) |
| G-2 | Detention reason (OR-31) | No `Reason` column | `detainedLicenses.reason` |
| G-3 | Written-test score /100 (OR-14) | No score column | `tests.score` |
| G-4 | User permissions (OR-26) | No permission storage | `roles` + `users.roles` |
| G-5 | Vision test for **renewal** (OR-21) | Appointments can only reference LDLA | Appointments reference the **test-owning application** (local *or* renewal) |
| G-6 | No duplicate National No (OR-06, OR-27) | No unique constraint shown | Unique index |
| G-7 | Driver created once (OR-19) | `Drivers.PersonID` not unique | Unique index |
| G-8 | Training certificate and ID documents (OR-11, OR-12) | No document storage | New `documents` + `files` collections |
| G-9 | Passwords | `Password nvarchar(20)` (plaintext) | `passwordHash` (Argon2id) |
| G-10 | Retake must start from the "previous test number" (OR-20) | `Tests` has no human-readable number beyond the PK | `tests.testNumber` (sequence) |
| G-11 | Replacement/renewal chain | No `ReplacedLicenseID` | `licenses.replacesLicenseId` / `replacedByLicenseId` |
| G-12 | Test fees "depend on licence class" (OR-16) | `TestTypes.TestTypeFees` is one fee per type | Decision D-07 |

## 6. Problems and contradictions inside the original PDF

| # | Problem | Detail | Approved Resolution |
|---|---|---|---|
| P-1 | **Conflicting application fees** | p.2 says *every* service costs **5**. The details say renewal **10** (p.6), lost **20** (p.6), damaged **20** (p.6), international **20** (p.7). The first-time (5), retake (5) and release (5) fees are only given on p.2 | **Approved (D-02):** Use the specific per-service base fees (5 / 5 / 10 / 20 / 20 / 5 / 20) rather than flat 5 |
| P-2 | **Currency** | All fees are in **dollars (دولار)**. The new scope requires **EGP**, and the PDF gives no conversion rule | **Approved (D-01):** Seed development/demo EGP values using the `×50` schedule (**demo values only, not official Egyptian government fees**, zero runtime currency conversion); all fees editable in Admin |
| P-3 | **Practical test fee is missing** | Vision is 10 and written is 20. No value is given for the practical test | **Approved (D-03):** Seed Practical test demo fee at **1,500 EGP** (`30 × 50`), editable in Admin |
| P-4 | **Test fee per class vs per type** | p.5 says test fees depend on licence class, but the ERD stores one fee per test type and only shows fees for vision and written | **Approved (D-07):** Flat fee per `TestType` by default, with optional `feeOverrides` array per class supported in schema |
| P-5 | **Copy-paste error in the lost-licence service** | "Must surrender the *expired* licence first to renew it" appears under **Lost** replacement (p.6), which is impossible for a lost licence. The same sentence is repeated under Damaged | **Approved Correction:** A lost licence **cannot** be surrendered because it is lost (no surrender check on `REPLACE_LOST_LICENSE`). Physical surrender is enforced on `REPLACE_DAMAGED_LICENSE` (damaged card) and `RENEW_LICENSE` (expired/old card, OR-21) |
| P-6 | **Contradictory international-licence sentence** | "Must not issue if an active one exists" is followed by "if an active one exists it is cancelled and a new one issued". We read this as: the system must never have two active ones at once | **Approved (D-12):** Warn user/staff, atomically supersede (`isActive=false`) any prior active international licence on issuance, keep full history, default validity = 1 year (configurable) capped at Class 3 local licence expiry |
| P-7 | **Ambiguous "user" in booking** | Written test: "booked manually by the *user*". Practical: "by the *employee*". In the original desktop system "user" = system user (employee). The citizen portal changes this | **Approved (D-06):** Citizen slot self-booking enabled by default for Vision & Written; Practical defaults to staff-booked (`allowCitizenBooking=false`, configurable in Admin) |
| P-8 | **"Same type" uniqueness is too broad** | OR-04 would stop a person applying for a car licence and a motorcycle licence at the same time, yet OR-10 allows holding both classes | **Approved (D-08):** Allow concurrent unfinished applications for **different** licence classes, while preventing duplicate unfinished applications for the **same `(personId, licenseClassId)`** |
| P-9 | **Hard delete of people and users** | OR-26/OR-27 allow *delete*, which breaks referential integrity and the audit requirement (OR-32) once records depend on them | **Approved (D-13):** Soft-archive (`isArchived=true`) whenever historical/dependent records exist |
| P-10 | **Section title mismatch** | p.8 §3 is titled "manage application *types*" but describes managing *applications* | Provide **both**: Applications Management queue + Application Types/Fees Management |
| P-11 | **Renewal timing** | It says the "expired licence" must be surrendered, but doesn't say whether renewal is allowed before expiry | **Approved (D-09):** Allow renewal up to **30 days before expiry** (configurable in `settings.renewal.earlyWindowDays`) |
| P-12 | **Renewal fees** | Not clear whether renewal charges the class fee again on top of the 10 application fee and the vision test fee | **Approved (D-10):** Transparent itemized non-duplicated fees: Renewal App Fee (at submission) + Vision Test Fee (at test booking) + Licence Class Fee (at new licence issuance) |
| P-13 | **Replacement expiry** | Not stated whether a replacement keeps the original expiry date or starts a new validity period | **Approved (D-11):** Lost and Damaged replacements **retain the original licence's `expirationDate`** |
| P-14 | **Licence classes vs Egyptian law** | The 7 generic classes (small motorcycle, heavy motorcycle, car, taxi/limo, agricultural, small/medium bus, heavy truck) don't directly match Egyptian traffic-law categories | **Approved:** Preserve all **7 original DVLD licence classes** verbatim with natural Arabic/English labels |
| P-15 | **Release application fee** | Only the p.2 value (5) exists. The fine is set per detention | **Approved (D-01/D-02):** Seed Release Application Fee at **250 EGP** (`5 × 50`, demo) + specific detention fine in EGP |
| P-16 | **Practical-test score** | Not mentioned. Pass/fail only is assumed | Documented assumption: Vision & Practical are `pass`/`fail` + notes; Written requires integer `score` (`0..100`) |

All approved decisions and remaining documented operational defaults are recorded in [architecture-review.md](../architecture/architecture-review.md).
