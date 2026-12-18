# PROJECTS DATA BASE.xlsx – Post-Migration Import Report

## 1. Migration Execution Summary
- **Source Workbook:** `PROJECTS DATA BASE.xlsx` (Sheet: `WORK DATA`)
- **Target Database:** Live Neon PostgreSQL (`erp_state_sync` transactional slices: `customers`, `sites`, `projects`, `auditLogs`)
- **Idempotency:** Verified by re-running the migration script; second execution created `0` customers, `0` sites, `0` projects, and skipped all `609` existing records (`projectsSkippedExisting: 609`).
- **Preserved Master/System Data:** Existing `users`, `companySettings`, `warehouses`, `categories`, `materials`, `chartOfAccounts`, `accountingPeriods`, `costCenters`, and `departments` were not deleted or overwritten.

## 2. Import Counts
| Metric | Count |
|---|---:|
| Total Excel Sheet Rows (`WORK DATA`) | 1,045 |
| Skipped Rows (Blank / Z-only / Summary Total Row 278 / Non-Project Note Rows 839, 840, 843, 845) | 435 |
| Valid Excel Project Records Processed | 609 |
| Customers Created | 436 |
| Sites Created | 511 |
| Projects Created | 609 |
| Duplicate Project Candidates (exact customer + site + dates + amount) | 0 |
| Duplicate `Z` Reference IDs (disambiguated via row-keyed ID `proj-workdata-r<row>`) | 14 |
| Incomplete Records (missing mobile/dates/amount, preserved without inventing values) | 255 |
| Financial Mismatches / Non-Numeric Cells Flagged | 3 |
| Records Flagged for Manual Status Verification | 26 |

## 3. Project Colour Distribution
| ERP Colour | Meaning | ERP Status | Imported Count |
|---|---|---|---:|
| **GREEN** | Completed (scaffolding removed & full payment received) | `CLOSED` | 538 |
| **BLUE** | Removal / Payment Pending | `REMOVAL_PENDING` | 20 |
| **RED** | Attention Required (missing material / payment issue) | `ACTIVE_RENTAL` | 6 |
| **WHITE** | Currently Working (active rental, includes 7 Yellow + 1 Purple flagged for manual verification) | `ACTIVE_RENTAL` | 45 |

## 4. UI & Schema Enhancements Implemented
- **`src/lib/schema.ts`:** Added `ProjectColor` (`'GREEN' | 'BLUE' | 'RED' | 'WHITE'`) and optional fields `projectColor`, `excelRefId`, `manualVerificationRequired`, `manualVerificationReason`, `contactNumber`, and `rentalDurationLabel` on `Project`.
- **`src/app/(dashboard)/projects/page.tsx`:**
  - Added Colour Filter Pills (`All Projects`, `Green – Completed`, `Blue – Removal / Payment Pending`, `Red – Attention Required`, `White – Currently Working`) with live counts.
  - Added `Outstanding Balance` filter (`All Balances`, `Outstanding (> ₹0)`, `Settled (₹0)`).
  - Expanded search to match customer mobile numbers (`customerPhone`, `contactNumber`) and Excel reference ID (`excelRefId`), in addition to project code, customer name, site, and staff.
  - Added row colour highlighting, Project Colour badge, and `Verify Status` badge for flagged records, plus `?customerId=` query parameter filtering.
- **`src/app/(dashboard)/customers/page.tsx`:**
  - Added **Site-Wise Project History** inside the Customer Profile modal showing every site and all projects (completed and active) with colour badge, rental duration, dates, staff, agreed amount, and balance/paid amount.

## 5. Detailed Preview & Audit Reference
See [PROJECTS_DATABASE_MIGRATION_PREVIEW.md](file:///d:/Downloads/Project/ALOKHANDWALA_ERP/PROJECTS_DATABASE_MIGRATION_PREVIEW.md) for the pre-import breakdown of financial mismatches, manual verification flags, staff distribution, and excluded non-project note rows.
