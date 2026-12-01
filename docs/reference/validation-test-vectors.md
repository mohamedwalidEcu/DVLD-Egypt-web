# Shared Validation Test Vectors (Egyptian NID & Mobile)

Both `backend/tests/unit/` and `frontend/tests/` must stay consistent against these vectors.

## 1. Egyptian National ID (14 Digits)

| Input | Valid? | Expected Normalized | DOB (`YYYY-MM-DD`) | Gender | Governorate | Failure Code |
|---|---|---|---|---|---|---|
| `29805140101234` | ✅ | `29805140101234` | `1998-05-14` | `male` | `01` (Cairo) | — |
| `٣٠٢١١٠٥٠٢٠٠٤٢٧` | ✅ | `30211050200427` | `2002-11-05` | `female` | `02` (Alexandria) | — |
| `29001018800011` | ✅ | `29001018800011` | `1990-01-01` | `male` | `88` (Born Abroad) | — |
| `19805140101234` | ❌ | — | — | — | — | `NID_CENTURY_INVALID` |
| `29802300101234` | ❌ | — | — | — | — | `NID_BIRTHDATE_INVALID` |
| `29805149901234` | ❌ | — | — | — | — | `NID_GOVERNORATE_INVALID` |
| `2980514010123` | ❌ | — | — | — | — | `NID_FORMAT_INVALID` |

## 2. Egyptian Mobile Phone (`+20` E.164)

| Input | Valid? | Expected E.164 | Expected Display | Failure Code |
|---|---|---|---|---|
| `01012345678` | ✅ | `+201012345678` | `010 1234 5678` | — |
| `+20 111-234-5678` | ✅ | `+201112345678` | `011 1234 5678` | — |
| `00201212345678` | ✅ | `+201212345678` | `012 1234 5678` | — |
| `٠١٥١٢٣٤٥٦٧٨` | ✅ | `+201512345678` | `015 1234 5678` | — |
| `01312345678` | ❌ | — | — | `PHONE_INVALID` |
| `0223456789` | ❌ | — | — | `PHONE_INVALID` |
