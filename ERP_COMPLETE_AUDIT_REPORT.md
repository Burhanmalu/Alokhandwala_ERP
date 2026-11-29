# ALOKHANDWALA ERP – COMPLETE CODEBASE AUDIT REPORT

**Date:** 2026-11-29  
**Workspace:** `d:\Downloads\Project\ALOKHANDWALA_ERP`  
**Scope:** Full-system audit of `src/` (148 source files), `tests/` (32 test files), TypeScript compilation, Next.js production build, and automated test suites.

---

## 1. Executive Summary

This audit evaluated the Alokhandwala ERP across AST-level conditional logic, UI interactivity, responsive layout structure, scaffolding-wise financial calculations, buffer/extra-rental/dismantling workflows, Challan & Inventory reconciliation, the PROJECT AUDIT timeline, database/API reliability, TypeScript/React code quality, security/authorization, and hardcoded/mock business data.

- **Conditional Statement Verification:** Independent TypeScript Compiler API (`typescript`) AST traversal across all **148** `.ts`, `.tsx`, `.js`, and `.jsx` files under `src/` confirmed the exact baseline counts (`1,971` `if` statements, `90` `else if` branches, `134` `else` branches, `1,590` ternary expressions, `12` `switch` statements, `96` `case` clauses, `3,657` total conditional branches). After applying targeted bug fixes during this session, the updated AST total is `3,662`.
- **Build & Type Checking:** `npx tsc --noEmit` and `npm run build` (Next.js `15.5.28`) both pass with zero errors. `npm run lint` could not execute because `eslint` is not installed in `node_modules` (marked **NOT VERIFIED**).
- **Automated Tests:** `npm run test` (`tests/run-all.ts`, 19 integrated suites) and `tests/dismantled-scaffolding-restrictions.test.ts` pass 100%. However, **12 of 31** existing test files in `tests/` are orphaned (not wired into `tests/run-all.ts`), and `tests/scaffolding-financial-system.test.ts` fails due to outdated `vehicleCharges` expectations.
- **Issues Identified:** **5 Critical**, **14 High**, **16 Medium**, and **6 Low** severity findings. **8 verified defects** (including 1 Critical and 6 High/Medium) were fixed and retested during this audit; security/infrastructure items (hardcoded Neon DB fallback credentials, missing server-side session/RBAC enforcement on API routes, local `fs.writeFileSync` uploads) remain **Unresolved** and require architectural/credential action.
- **Live Browser Testing:** Live multi-viewport interactive browser execution across all 14 modules at `1920×1080`, `1366×768`, `768×1024`, and `390×844` was **NOT VERIFIED** in this audit pass; UI and responsive findings below are based on static code inspection of all pages and components.

---

## 2. Source Files Scanned

- **Total source files under `src/`:** `148` (`.ts`, `.tsx`, `.js`, `.jsx`)
- **Test files under `tests/`:** `32` (`tests/run-all.ts` + 31 `.test.ts` files)
- **Key directories audited:** `src/app/**`, `src/app/api/**`, `src/components/**`, `src/lib/services/**`, `src/lib/db/**`, `src/lib/formatters.ts`, `src/lib/validations.ts`, `src/lib/schema.ts`, `src/instrumentation.ts`.

---

## 3. Conditional Statement Count Verification

An independent TypeScript Compiler API (`ts.createSourceFile` + AST visitor) scan was executed against all 148 files in `src/`:

### Baseline Verified Counts (Pre-Fix)

| Conditional Type | Reported Count | AST Verified Count | Match |
|---|---:|---:|---|
| Source files scanned (`src/`) | 148 | 148 | Exact |
| `if` statements (including `else if`) | 1,971 | 1,971 | Exact |
| `else if` branches (subset of `if`) | 90 | 90 | Exact |
| `else` branches | 134 | 134 | Exact |
| Ternary operators (`? :`) | 1,590 | 1,590 | Exact |
| `switch` statements | 12 | 12 | Exact |
| `switch` `case` clauses (excluding `default`) | 96 | 96 | Exact |
| `switch` `default` clauses (reported separately) | — | 10 | — |
| **Total conditional branches** (`If + Ternary + Case`) | **3,657** | **3,657** | **Exact** |

### Post-Fix Verified Counts (After Audit Fixes)

| Conditional Type | Post-Fix AST Count |
|---|---:|
| Source files scanned (`src/`) | 148 |
| `if` statements (including `else if`) | 1,974 |
| `else if` branches | 90 |
| `else` branches | 134 |
| Ternary operators (`? :`) | 1,592 |
| `switch` statements | 12 |
| `switch` `case` clauses (excluding `default`) | 96 |
| `switch` `default` clauses | 10 |
| **Total conditional branches** (`If + Ternary + Case`) | **3,662** |

---

## 4. Conditional Logic Defects

- **AUD-001 (Critical — Fixed):** `src/app/(dashboard)/projects/[id]/page.tsx` (`handleConfirmExtension`, lines 481–489) called `setExtendSubmitting(true)` before checking `if (hasScaffoldingItems && extendSelectedScaffoldingIds.length === 0) { return; }`, permanently locking the submit button on early return.
- **AUD-014 (Medium — Fixed):** `src/lib/services/challan-service.ts` (`resolveChallanStatus`, line 340) had a dead ternary `requestedStatus === 'UNCLOSED' ? 'CLOSED' : 'CLOSED'`. Simplified to `return 'CLOSED';`.
- **AUD-015 (Medium — Fixed):** `src/lib/services/rental-service.ts` (`applyBufferPeriod`, lines 627–708) used `paymentStatus` instead of `effectivePaymentStatus` when writing `rentalHistory`, `bufferRequests`, `activityEvents`, `auditLogs`, and `notifications`.
- **AUD-020 (Medium — Unresolved):** `src/lib/formatters.ts` (`calculateScaffoldingArea`, line 728) checks `width <= 0 || height <= 0 || depth <= 0` without `Number.isFinite(...)`, allowing `NaN`/`Infinity` to propagate.
- **AUD-036 (Low — Unresolved):** `src/lib/services/scaffolding-calculator.ts` (`buildPlan`, lines 384–386) has identical branches in `bayLengthFt >= 8 ? 'JALI-8FT-BASS' : 'JALI-8FT-BASS'` and `JALI-8FT-MS`.

---

## 5. UI Functionality Audit

- **No conditional React hooks** were detected in any audited component.
- **AUD-006 (High — Fixed):** `src/app/(dashboard)/challans/page.tsx` set `loadError` on fetch failure but never rendered it in JSX, showing an empty table instead of an error/retry banner.
- **AUD-007 (High — Fixed):** `src/app/(dashboard)/users/page.tsx` (`handleAddUser`) lacked a submitting state guard and `disabled` prop on the `"Save User"` button, allowing duplicate `POST /api/users` submissions.
- **AUD-008 (High — Fixed):** `src/components/ui/ImageUploaderWithLightbox.tsx` dropzone `onClick` handlers bypassed the `disabled` prop and silently swallowed upload/replace errors in `console.error`.
- **AUD-009 (High — Unresolved):** `projects/[id]/extend/page.tsx`, `projects/[id]/buffer/page.tsx`, `projects/[id]/dismantle/page.tsx`, `projects/[id]/install/page.tsx`, and `reports/page.tsx` fetch without `.catch()` and guard on `if (loading || !project)`, causing infinite loading states on API errors/404s.
- **AUD-010 (High — Unresolved):** Silent error swallowing in `settings/page.tsx`, `customers/page.tsx`, `inventory/page.tsx`, `ChallanForm.tsx`, `confirmation/page.tsx`, and `challans/[id]/page.tsx`.
- **AUD-021 (Medium — Unresolved):** `notifications/page.tsx` (`handleMarkAllRead`, `handleToggleRead`) lacks loading/disabled state and `try/catch` error feedback.
- **AUD-022 (Medium — Unresolved):** `customers/page.tsx`, `challans/page.tsx`, and `reports/page.tsx` CSV export uses `'data:text/csv;charset=utf-8,' + encodeURI(...)`, which truncates output if any field contains `#`.
- **AUD-023 (Medium — Unresolved):** Native `window.alert`/`confirm` used in `projects/[id]/page.tsx`, `settings/page.tsx`, `users/page.tsx`, and `quotation/page.tsx`.
- **AUD-024 (Medium — Unresolved):** `customers/page.tsx` (`handleCreateCustomer`, line 315) updates state with `[json.data, ...customers]` instead of functional updater `prev => [json.data, ...prev]`.

---

## 6. Responsive Design Audit

- **Dashboard Shell (`src/app/(dashboard)/layout.tsx`, `PageContainer.tsx`):** Properly uses `h-[100dvh] overflow-hidden`, `min-w-0`, and `overflow-y-auto` to prevent horizontal overflow and preserve sticky headers/mobile drawer scroll locking.
- **Rental Extension Details (`ScaffoldingRentalActionModal.tsx`, lines 694–717):** `Days` / `Months (28d)` selector uses `grid-cols-2 gap-1.5 p-1`, `min-h-[36px] py-1.5 px-3`, and `whitespace-nowrap`, preventing wrapping or distortion.
- **AUD-025 (Medium — Fixed):** `src/components/ui/ImageUploaderWithLightbox.tsx` (line 453) hid thumbnail Replace/Remove buttons behind `opacity-0 group-hover:opacity-100`, making them inaccessible on touch devices (`390px`/`768px`). Updated to `opacity-100 sm:opacity-0 sm:group-hover:opacity-100`.
- **Live Browser Verification Status:** Visual rendering and interactive behavior in a live browser at `1920×1080`, `1366×768`, `768×1024`, and `390×844` were **NOT VERIFIED** in this audit pass.

---

## 7. Business Logic Audit

- **Scaffolding-Wise Dismantling & Restrictions:** Verified that `InventoryService.dismantleScaffoldings()` dismantles only selected units, keeps the project open while any unit remains active, and recomputes `removalDate` from active units only. `RentalService.validateActiveScaffoldings()` and `ScaffoldingRentalActionModal.tsx` now enforce permanent Buffer/Extra Rental restrictions on dismantled units while preserving historical records.
- **AUD-011 (High — Unresolved):** `ProjectService.reopenProject()` (`src/lib/services/project-service.ts:563–602`) clears `project.dismantleStatus` without resetting `item.dismantleStatus` on `project.scaffoldingItems`, leaving reopened units blocked from buffer/rental actions.
- **AUD-012 (High — Unresolved):** `PATCH /api/projects/[id]` (`src/app/api/projects/[id]/route.ts`) previously stripped per-scaffolding buffer/rental/dismantle fields when saving `scaffoldingItems` and logged raw `body` totals instead of `finalTotal`/`finalReceived`/`finalBalance` (**Fixed**). However, initial `receivedAmount > 0` saved without a `ScaffoldingPaymentTransaction` can still be overwritten if `recomputeProjectScaffoldingTotals` runs later.
- **AUD-016 (Medium — Unresolved):** `RentalService` sets `project.removalDate` to the **MAX** `currentRemovalDate` after buffer/extend, whereas `getEffectiveRemovalDate()` and `dismantleScaffoldings()` use the **MIN** `currentRemovalDate` of active units.

---

## 8. Financial Calculation Audit

- **Vehicle Charges:** Confirmed excluded (`const vehicleCharges = 0;` in `src/lib/formatters.ts:73`).
- **AUD-002 (Critical — Unresolved):** `RentalService.applyBufferPeriod()` (line 419) and `extendRental()` (line 907) pass `chargeAmount: projectMaxCollectible` into `recordScaffoldingCategoryPayments()` for a single unit, allowing a unit's recorded category payment to exceed its own `maxBufCollectible` / `maxExtCollectible`. Additionally, `sharedAllocation` validates against `Base + Buffer + Extra` outstanding but records the entire payment under `BUFFER_PERIOD` or `EXTEND_RENTAL`.
- **AUD-013 (High — Unresolved):** `computeProjectFinancialSummary()` (`src/lib/formatters.ts:74–90, 135–162`) does not reconcile `buffer*`, `extension*`, or `otherAdditionalCharges` into `totalAgreedAmount`/`totalReceived` when `scaffoldingItems` is empty.
- **AUD-026 (Medium — Unresolved):** `computeProjectFinancialSummary()` clamps per-unit/category balances to `>= 0` individually, while `totalBalance` subtracts unclamped `totalReceived`, causing a discrepancy if any unit/category is overpaid.
- **AUD-027 (Medium — Unresolved):** `getProjectDismantleSummary()` (`formatters.ts:524–530`) falls back to `project.balanceAmount` when `scaffoldingItems` is empty instead of `computeProjectFinancialSummary(project).totalBalance`.
- **AUD-028 (Medium — Unresolved):** `calculateGST()` (`formatters.ts:1085–1121`) does not round `totalTax` / `totalAmount` (`halfTax * 2`), allowing floating-point drift, and `BillingService.recordPayment()` (`billing-service.ts:171–177`) lacks 2-decimal rounding.
- **AUD-029 (Medium — Unresolved):** `HRService.runMonthlyPayroll()` (`hr-service.ts:272–472`) can generate unbalanced GL journals if deductions precede earnings or multiple deductions exceed gross earnings, and lacks duplicate-run protection per `periodMonth`.

---

## 9. Challan and Inventory Audit

- **Challan Date & Image Persistence:** `createChallan()` and `updateChallan()` enforce `project.installationDate` constraints, and `addReturnEntries()` persists uploaded images to `challan.images`.
- **AUD-017 (High — Unresolved):** `ChallanService.addReturnEntries()` and `recordLostMaterials()` do not call `validateProjectMaterialDates()` and do not guard against `CLOSED`/`COMPLETED` projects.
- **AUD-018 (High — Unresolved):** `InventoryService.submitInstallation()` deducts `usableWarehouseQty` with `Math.max(0, ...)` without checking stock availability, and can double-deduct stock if `ChallanService` also issues materials for the same project.
- **AUD-030 (Medium — Unresolved):** `ChallanService.createChallan()` and `updateChallan()` do not strip transient `blob:` URLs from `data.images` (unlike `addReturnEntries()`).
- **AUD-019 (Medium — Fixed):** Removed duplicate `validateProjectMaterialDates()` call in `ChallanService.updateChallan()`.

---

## 10. Dismantling Workflow Audit

- **Verified Working:**
  - Two-step `ScaffoldingDismantleModal` (selection + per-unit settlement).
  - Partial dismantling keeps project open (`ACTIVE_RENTAL` / `EXTENDED` / `BUFFER_PERIOD`); full dismantling transitions project to `RETURNED_RECONCILIATION` or `CLOSED`.
  - `getEffectiveRemovalDate()` excludes `dismantleStatus === 'DISMANTLED'` units (`formatters.ts:1031`).
  - Dismantled units are permanently blocked from new Buffer Period and Extra Rental operations in both UI (`ScaffoldingRentalActionModal.tsx`) and backend (`RentalService.validateActiveScaffoldings()`).
- **Open Defect:** `getEffectiveRemovalDate()` (`formatters.ts:1036–1060`) omits `project.bufferEndDate` in the active-item fallback and returns unnormalized timestamps in all-dismantled/no-item branches.

---

## 11. PROJECT AUDIT Verification

- **AUD-005 (High — Fixed):** `ProjectAuditService.buildProjectTimeline()` (`src/lib/services/project-audit-service.ts`) had mismatched dedup keys (`BUFFER_PERIOD_APPLIED` vs emitted `BUFFER_APPROVED` and `BUFFER_PERIOD_ACTIVATED`), causing every buffer period to render 3 duplicate timeline entries. Added `'BUFFER_APPROVED'`, `'BUFFER_PERIOD_ACTIVATED'`, `'INSPECTION_SUBMITTED'`, and `'CREATE_PROJECT'` to the dedup sets.
- **AUD-031 (High — Unresolved):** Reversed allocations in a common payment (`buildProjectTimeline`, lines 160–226) still display the full `commonPaymentTotal` as received without flagging reversed allocations.
- **AUD-032 (Medium — Unresolved):** `PATCH /api/challans/[id]` (`src/app/api/challans/[id]/route.ts:123–137`) writes an `auditLogs` entry inside the `catch` block when a closed-project edit is blocked.

---

## 12. API and Database Audit

- **AUD-003 (Critical — Unresolved):** `src/lib/db/postgres.ts` (lines 4–9, 26–28) contains a hardcoded live Neon PostgreSQL connection string fallback and disables TLS verification (`rejectUnauthorized: false`).
- **AUD-033 (Medium — Unresolved):** Sequential IDs (`INV-`, `RCP-`, `TXN-`, `EXT-`, `JRN-`, `BILL-`, `EMP-`, `LV-`, `PAY-`, `CUST-`, `SITE-`) use `array.length + 1`, risking collisions after deletions.
- **AUD-034 (Medium — Unresolved):** Several API routes (`challans/**`, `inventory/**`, `billing/**`, `quotations/**`, `accounts/**`, `hr/**`, `settings`, `sites`, `dismantle`, `install`, `confirm`, `cancel`) omit `classifyDbError(error)`.

---

## 13. Performance Issues

- **AUD-035 (High — Unresolved):** `dbStore.transaction()` and `dbStore.ensureSynced()` are called without `targetSlices` / `requiredSlices` across almost all services and API routes (`src/lib/db/store.ts:355–358, 534–724`), acquiring a global `FOR UPDATE` lock and serializing/syncing all 32 state slices on every mutation (observed 1.3s–5.9s per transaction in tests).

---

## 14. TypeScript and React Code Quality

- **`npx tsc --noEmit`:** **Passed** (0 errors).
- **`npm run build`:** **Passed** (`next build`, 35 static/dynamic pages compiled cleanly).
- **`npm run lint`:** **NOT VERIFIED** (`eslint` package not installed in `node_modules`).
- **Date & Timezone Hygiene (High — Unresolved):** `toDateOnlyString()` (`formatters.ts:939–952`), `toUtcMidnightFromDateOnly()` (`formatters.ts:1383–1397`), and `getRemainingDaysInfo()` (`formatters.ts:1437`) mix local `Date` components with `.toISOString()` UTC slicing, risking 1-day off-by-one shifts around `00:00–05:30 IST`.
- **Zod Schema Gaps (High/Medium — Unresolved):** `bufferRequestSchema` lacks duration/config presence `.refine` and `balanceAmount >= 0`; `isValidGSTIN` is defined in `validations.ts` but unused; `addProjectSchema` rejects `totalAmount: 0` when `scaffoldingItems` carries item amounts.

---

## 15. Security and Authorization Findings

- **AUD-004 (Critical — Unresolved):** All API routes lack server-side session/JWT verification and trust `body.actorId` (defaulting to `'usr-admin-01'`), allowing unauthenticated callers to create `ADMIN` users, overwrite settings, reopen projects, or reverse payments.
- **AUD-005b (Critical — Unresolved):** `src/app/api/upload/route.ts` uses local `fs.writeFileSync` into `public/uploads` without MIME/extension allowlisting or file size limits (fails on read-only serverless filesystems and allows arbitrary file types).

---

## 16. Mock and Dummy Data Findings

- `src/app/(dashboard)/quotation/page.tsx` & `src/lib/services/quotation-service.ts`: Hardcoded fallback GSTIN `'23AABCA1234F1Z5'`, `ratePerSqFt = 22`, `extraJaliQuantity = 14`, `transportCharges = 4500`, `city: 'Indore'`, `state: 'Madhya Pradesh'`.
- `src/app/(dashboard)/confirmation/page.tsx`: Hardcoded fallback pricing (`22`, `4500`, `14`, magic check `12980`) and fallback supervisor `'Mustafa Alokhandwala'`.
- `src/components/projects/ProjectFormModal.tsx`: Hardcoded `ASSIGNED_SUPERVISOR_OPTIONS` instead of dynamic `/api/users` list.
- `src/app/(dashboard)/inventory/page.tsx`: Hardcoded `EXCLUDED_ITEM_CODES` and `'Indore Central Yard'` fallback.
- `src/lib/services/accounting-service.ts`: `createVendorBill()` hardcodes `{ companyName: 'Vendor / Contractor' }`.
- `src/lib/services/location-service.ts`: Static `INDORE_POIS` list overrides Nominatim reverse geocoding within 350m.

---

## 17. Automated Test Results

- `npm run test` (`tests/run-all.ts`): **Passed** (all 19 integrated test suites, 12/12 top-level test runner assertions passed, 0 failed).
- `npx tsx tests/dismantled-scaffolding-restrictions.test.ts`: **Passed** (100% — verifies dismantled scaffolding rejection for Buffer & Extra Rental, mixed Select All rejection, active unit continuation, and historical record preservation).
- `npx tsx tests/scaffolding-dismantle-workflow.test.ts`: **Passed** (100%).
- **Orphaned Tests:** 12 of 31 test files in `tests/` are not registered in `tests/run-all.ts`. `tests/scaffolding-financial-system.test.ts` fails due to outdated `vehicleCharges === 2000` assertion.

---

## 18. Critical Bugs

| ID | File | Problem Summary | Status |
|---|---|---|---|
| AUD-001 | `src/app/(dashboard)/projects/[id]/page.tsx` | `setExtendSubmitting(true)` called before early `return` on empty scaffolding selection | **Fixed & Retested** |
| AUD-002 | `src/lib/services/rental-service.ts` | `projectMaxCollectible` passed as single-unit `chargeAmount` in `recordScaffoldingCategoryPayments` | **Unresolved** |
| AUD-003 | `src/lib/db/postgres.ts` | Hardcoded live Neon DB credentials fallback & `rejectUnauthorized: false` | **Unresolved** |
| AUD-004 | `src/app/api/**` | Missing server-side auth/session checks; spoofable `body.actorId` | **Unresolved** |
| AUD-005b | `src/app/api/upload/route.ts` | Local `fs.writeFileSync` upload without MIME/size validation | **Unresolved** |

---

## 19. Major Bugs (High)

| ID | File | Problem Summary | Status |
|---|---|---|---|
| AUD-005 | `src/lib/services/project-audit-service.ts` | Duplicate buffer/creation audit events due to mismatched dedup keys | **Fixed & Retested** |
| AUD-006 | `src/app/(dashboard)/challans/page.tsx` | `loadError` set on fetch failure but never rendered in UI | **Fixed & Retested** |
| AUD-007 | `src/app/(dashboard)/users/page.tsx` | `handleAddUser` missing `addingUser` submitting guard / disabled button | **Fixed & Retested** |
| AUD-008 | `src/components/ui/ImageUploaderWithLightbox.tsx` | Dropzone bypassed `disabled` prop; upload/replace errors silently logged | **Fixed & Retested** |
| AUD-012 | `src/app/api/projects/[id]/route.ts` | `PATCH` stripped per-scaffolding buffer/rental/dismantle fields & logged wrong totals | **Fixed & Retested** |
| AUD-009 | `projects/[id]/(extend\|buffer\|dismantle\|install)`, `reports` | Missing `.catch()` / error state causes infinite loading on API error | **Unresolved** |
| AUD-010 | Multiple UI pages | Silent error swallowing (`settings`, `customers`, `inventory`, `ChallanForm`, `confirmation`, `challans/[id]`) | **Unresolved** |
| AUD-011 | `src/lib/services/project-service.ts` | `reopenProject()` leaves `scaffoldingItems[].dismantleStatus` as `'DISMANTLED'` | **Unresolved** |
| AUD-013 | `src/lib/formatters.ts` | `computeProjectFinancialSummary` & `getEffectiveRemovalDate` fallback inconsistencies | **Unresolved** |
| AUD-017 | `src/lib/services/challan-service.ts` | `addReturnEntries` & `recordLostMaterials` skip date & closed-project validation | **Unresolved** |
| AUD-018 | `src/lib/services/inventory-service.ts` | `submitInstallation` lacks stock check & can double-deduct with `ChallanService` | **Unresolved** |
| AUD-031 | `src/lib/services/project-audit-service.ts` | Reversed allocations in common payments still shown as full received amount | **Unresolved** |
| AUD-035 | `src/lib/db/store.ts` | `transaction()` / `ensureSynced()` load all 32 slices by default | **Unresolved** |
| AUD-037 | `tests/run-all.ts` | 12 of 31 test files orphaned from `npm test` | **Unresolved** |

---

## 20. Minor Bugs (Medium & Low)

- **Fixed:** `AUD-014` (`ChallanService.resolveChallanStatus` dead ternary), `AUD-015` (`RentalService.applyBufferPeriod` `effectivePaymentStatus` mismatch), `AUD-019` (duplicate `validateProjectMaterialDates` call in `ChallanService.updateChallan`), `AUD-025` (`ImageUploaderWithLightbox` touch visibility).
- **Unresolved (Medium/Low):** `calculateScaffoldingArea` `NaN` handling, `calculateGST` & `BillingService` rounding, `HRService.runMonthlyPayroll` deduction ordering & duplicate-run guard, `RentalService` `MAX` vs `MIN` `removalDate`, `createChallan`/`updateChallan` `blob:` URL filtering, `PATCH /api/challans/[id]` logging blocked edits, `.length + 1` ID collisions, `encodeURI` CSV `#` truncation, native `alert`/`confirm` usage, `notifications/page.tsx` missing loading/error states, and minor Tailwind/TS type cleanups.

---

## 21. Recommended Fixes

1. **Security (Immediate):** Rotate the Neon database password, remove the hardcoded connection string in `src/lib/db/postgres.ts`, enable `rejectUnauthorized: true`, and implement server-side session/JWT authentication across all `/api/**` routes.
2. **Uploads:** Migrate `src/app/api/upload/route.ts` to durable object storage (S3 / Vercel Blob / Cloudinary) with strict MIME and size validation.
3. **Financials:** Cap per-unit payments in `RentalService` to `maxBufCollectible` / `maxExtCollectible` (or split `sharedAllocation` across Base/Buffer/Extra categories), and reconcile `formatters.ts` fallbacks + `toDateOnlyString` IST timezone handling.
4. **Performance:** Pass explicit `targetSlices` / `requiredSlices` to `dbStore.transaction()` and `dbStore.ensureSynced()`.
5. **Testing & Linting:** Install `eslint` (`npm install --save-dev eslint`), wire the 12 orphaned test suites into `tests/run-all.ts`, and execute live browser verification across all 4 viewports.

---

## 22. Final Audit Status

- **Code Compilation (`npx tsc --noEmit`):** PASS
- **Production Build (`npm run build`):** PASS
- **Automated Suite (`npm run test` + dismantle restriction tests):** PASS
- **ESLint (`npm run lint`):** NOT VERIFIED (missing `eslint` binary)
- **Live Browser / Multi-Viewport Interactive QA:** NOT VERIFIED
- **Overall Production Readiness:** **CONDITIONAL / REQUIRES SECURITY & FINANCIAL HARDENING** — Core rental, dismantling, challan, and audit workflows compile and pass automated tests, but critical security items (hardcoded DB fallback, unauthenticated API routes, local upload handler) and remaining financial edge cases must be resolved before production sign-off.
