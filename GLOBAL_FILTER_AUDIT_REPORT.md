# Global Filter Audit Report – ALOKHANDWALA ERP

**Date:** 2026-12-02  
**Reusable Component:** `src/components/ui/MultiSelectFilter.tsx`  
**Shared Filter Helpers:** `src/lib/filter-utils.ts` (`parseMultiParam`, `matchesMultiFilter`)

---

## 1. Summary of Filter Audit & Multi-Select Implementation

| Module | Page / Component | Existing Filter | Previous Behaviour | Multi-Select Applicable? | Files Changed | Status |
|---|---|---|---|---|---|---|
| **Projects Directory** | `src/app/(dashboard)/projects/page.tsx` | Project Status | Single-select dropdown (`currentTab`) | **Yes** | `projects/page.tsx`, `api/projects/route.ts` | **Implemented & Verified** |
| **Projects Directory** | `src/app/(dashboard)/projects/page.tsx` | Customer | Single `<select>` (`customerFilter`) | **Yes** | `projects/page.tsx`, `api/projects/route.ts` | **Implemented & Verified** |
| **Projects Directory** | `src/app/(dashboard)/projects/page.tsx` | Site | Single `<select>` (`siteFilter`) | **Yes** | `projects/page.tsx` | **Implemented & Verified** |
| **Projects Directory** | `src/app/(dashboard)/projects/page.tsx` | Supervisor | Single `<select>` (`supervisorFilter`) | **Yes** | `projects/page.tsx`, `api/projects/route.ts` | **Implemented & Verified** |
| **Projects Directory** | `src/app/(dashboard)/projects/page.tsx` | Installation Date | Single date picker (`input[type=date]`) | No (Date filter) | — | Preserved |
| **Projects Directory** | `src/app/(dashboard)/projects/page.tsx` | Sort By / Search | Single sort `<select>` / text search | No (Sort / Search) | — | Preserved |
| **Customers** | `src/app/(dashboard)/customers/page.tsx` | Account Filter (`ACTIVE_RENTALS`, `OUTSTANDING`, `GST`) | Single-select pill tabs (`filterTab`) | **Yes** | `customers/page.tsx` | **Implemented & Verified** |
| **Customers** | `src/app/(dashboard)/customers/page.tsx` | Sort By / Search | Single sort `<select>` / text search | No (Sort / Search) | — | Preserved |
| **Customer Receivables** | `src/app/(dashboard)/customers/receivables/page.tsx` | Project Status | Single `<select>` (`statusFilter`) | **Yes** | `customers/receivables/page.tsx` | **Implemented & Verified** |
| **Customer Receivables** | `src/app/(dashboard)/customers/receivables/page.tsx` | Customer | Single `<select>` (`customerFilter`) | **Yes** | `customers/receivables/page.tsx` | **Implemented & Verified** |
| **Challan Directory** | `src/app/(dashboard)/challans/page.tsx` | Customer | Single `<select>` (`customerFilter`) | **Yes** | `challans/page.tsx`, `api/challans/route.ts` | **Implemented & Verified** |
| **Challan Directory** | `src/app/(dashboard)/challans/page.tsx` | Site | Single `<select>` (`siteFilter`) | **Yes** | `challans/page.tsx`, `api/challans/route.ts` | **Implemented & Verified** |
| **Challan Directory** | `src/app/(dashboard)/challans/page.tsx` | Challan Status (`UNCLOSED`, `CLOSED`) | Single `<select>` (`statusFilter`) | **Yes** | `challans/page.tsx`, `api/challans/route.ts` | **Implemented & Verified** |
| **Challan Directory** | `src/app/(dashboard)/challans/page.tsx` | Issue Date / Search | Date input / text search | No (Date / Search) | — | Preserved |
| **Inventory** | `src/app/(dashboard)/inventory/page.tsx` | Inventory Category | Single `<select>` (`selectedCategory`) | **Yes** | `inventory/page.tsx`, `api/inventory/route.ts` | **Implemented & Verified** |
| **Inventory** | `src/app/(dashboard)/inventory/page.tsx` | Stock Card Quick Filter (`usable`, `reserved`, etc.) | KPI card click filter | No (KPI card toggle) | — | Preserved |
| **Inventory Movements** | `src/app/(dashboard)/inventory/movements/page.tsx` | Movement Type | Single `<select>` (`selectedType`) | **Yes** | `inventory/movements/page.tsx` | **Implemented & Verified** |
| **Billing & Outstanding** | `src/app/(dashboard)/billing/outstanding/page.tsx` | Customer | Single `<select>` (`selectedCustomerId`) | **Yes** | `billing/outstanding/page.tsx`, `api/billing/invoices/route.ts` | **Implemented & Verified** |
| **Billing & Outstanding** | `src/app/(dashboard)/billing/outstanding/page.tsx` | Project | Single `<select>` (`selectedProjectId`) | **Yes** | `billing/outstanding/page.tsx`, `api/billing/invoices/route.ts` | **Implemented & Verified** |
| **Billing & Outstanding** | `src/app/(dashboard)/billing/outstanding/page.tsx` | Payment Status (`OVERDUE`, `UNPAID`, `PARTIALLY_PAID`, `PAID`) | Single `<select>` (`selectedStatusFilter`) | **Yes** | `billing/outstanding/page.tsx`, `api/billing/invoices/route.ts` | **Implemented & Verified** |
| **Billing & Outstanding** | `src/app/(dashboard)/billing/outstanding/page.tsx` | Due Date Range (`fromDate` / `toDate`) | Date range inputs | No (Date range) | — | Preserved |
| **Accounts – Vendor Bills** | `src/app/(dashboard)/accounts/bills/page.tsx` | Payment Status (`POSTED`, `PARTIALLY_PAID`, `PAID`, `CANCELLED`) | Single `<select>` (`statusFilter`) | **Yes** | `accounts/bills/page.tsx` | **Implemented & Verified** |
| **Accounts – Ledger** | `src/app/(dashboard)/accounts/ledger/page.tsx` | Journal Type (`GENERAL`, `OPENING`, `CONTRA`, etc.) | Single `<select>` (`kindFilter`) | **Yes** | `accounts/ledger/page.tsx`, `api/accounts/journals/route.ts` | **Implemented & Verified** |
| **Project Details – Audit** | `src/components/projects/ProjectAuditTimeline.tsx` | Audit Category (`PROJECT`, `PAYMENT`, `BUFFER_PERIOD`, etc.) | Single-select pills (`category`) | **Yes** | `ProjectAuditTimeline.tsx`, `api/projects/[id]/audit/route.ts` | **Implemented & Verified** |
| **Project Details – Audit** | `src/components/projects/ProjectAuditTimeline.tsx` | Date Range / Sort / Search | Date range, sort, search | No (Date / Sort / Search) | — | Preserved |
| **Notifications** | `src/app/(dashboard)/notifications/page.tsx` | Notification Filter (`UNREAD`, `READ`, `CRITICAL`, `WARNINGS`) | Single-select tabs (`activeTab`) | **Yes** | `notifications/page.tsx` | **Implemented & Verified** |
| **Dashboard** | `src/app/(dashboard)/page.tsx` | Financial Modal Search | Text search in modal | No (Text search) | — | Preserved |
| **Reports & Analytics** | `src/app/(dashboard)/reports/page.tsx` | Report Selector (`PROJECT_STATUS`, `ACTIVE_RENTALS`, etc.) | Single-choice report view switcher | No (View switcher) | — | Preserved |
| **Audit Logs** | `src/app/(dashboard)/audit-logs/page.tsx` | Search | Text search | No (Text search) | — | Preserved |
| **Quotations API** | `src/app/api/quotations/route.ts` | `projectId`, `customerId`, `status` | Single query param | **Yes (API)** | `api/quotations/route.ts` | **Implemented & Verified** |
| **HR APIs** | `src/app/api/hr/employees/route.ts`, `leaves/route.ts` | `departmentId`, `employeeId`, `status` | Single query param | **Yes (API)** | `api/hr/employees/route.ts`, `api/hr/leaves/route.ts` | **Implemented & Verified** |
| **Modals / Forms** | `ProjectFormModal`, `ChallanForm`, `ScaffoldingRentalActionModal`, `ScaffoldingDismantleModal`, `HRPage` | Form field `<select>`s (payment mode, department, material, reopen target status) | Single-value form inputs | No (Data entry fields) | — | Preserved |

---

## 2. Multi-Select Behaviour & Filtering Logic Guarantees
- **OR within each filter:** Selecting `Active Rental` + `Completed` matches projects where `status` is `Active Rental` OR `Completed`.
- **AND across filters:** Selecting `Status` AND `Supervisor` AND `Customer` requires the record to match all active filter categories simultaneously.
- **Empty selection = No restriction:** Clearing a filter (`selectedValues = []`) removes restriction for that filter without affecting other filters on the page.
- **Select All:** Selects all currently available dynamic options for that filter.
- **Pagination:** Resets to page `1` whenever any filter selection changes.
- **Accessibility & UX:** Closes on outside click or `Escape`; stays open while toggling checkboxes; includes inline option search for lists with `>= 7` items.
