# Excel Import Summary (Verified Post-Migration)

**Import Execution Status:** **COMPLETED & VERIFIED** (Idempotent migration executed and re-verified against live PostgreSQL store).

| Metric | Count / Value |
|---|---:|
| Total Excel rows analyzed | 575 |
| Total existing customers matched & reused (`reusedCustomers` rows) | 221 |
| Total new customers created (`createdCustomers`) | 354 |
| Total customers in ERP database after import | 399 (45 pre-existing + 354 new) |
| Total existing sites reused (`reusedSites`) | 140 |
| Total new sites created (`createdSites`) | 435 |
| Total sites in ERP database after import | 481 (46 pre-existing + 435 new) |
| Total existing projects matched | 0 |
| Total new projects imported | 575 |
| Total active projects (`ACTIVE_RENTAL` — White + No Colour) | 50 |
| Total completed projects (`CLOSED` — Green + Blue) | 522 |
| Total dismantled projects (`RETURNED_RECONCILIATION` — Red) | 3 |
| Total Green rows (`#92D050`) | 500 |
| Total Blue rows (`#4A86E8`) | 22 |
| Total White rows (`#FFFFFF`) | 2 |
| Total Red rows (`#FF0000`) | 3 |
| Total rows without colour fill (`none`) | 48 |
| Total financial discrepancies flagged (in `notes` & report) | 16 |
| Total unresolved / review records flagged (in `notes` & report) | 309 |
| Total records imported | 575 |
| Total records skipped on idempotent re-run | 575 (0 duplicates created) |
| Total errors | 0 |

## Verified Live Database Financial Totals (575 Imported Projects)
- **Total Agreed Amount (`totalAmount`):** `₹90,88,570` (`9,088,570`)
- **Total Cumulative Opening Received (`paymentReceived`):** `₹86,46,489` (`8,646,489`)
- **Total Outstanding Balance (`balanceAmount`):** `₹4,42,081` (`442,081`)
- **Fake Payment Transactions Created:** `0`
- **Migration Audit Events Recorded (`EXCEL_MIGRATION_IMPORTED`):** `575`
