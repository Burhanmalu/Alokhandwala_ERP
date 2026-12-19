# Global Database Persistence & Cross-Device Synchronization Audit Report

## 1. Root Causes Identified
1. **3-Second In-Memory Stale Read TTL in `ERPDataStore.ensureSynced()` (`src/lib/db/store.ts`):**
   - `SYNC_TTL_MS = 3_000` allowed warm serverless instances on Vercel (and localhost) to skip checking Neon PostgreSQL `updated_at` timestamps if a read occurred within 3 seconds of an earlier sync. Writes performed on another serverless lambda or device were invisible during that window, and immediate refreshes on the same lambda could return stale state.
2. **Local Disk Overwrite Risk in `ERPDataStore.getState()` (`src/lib/db/store.ts`):**
   - `getState()` unconditionally invoked `this.syncFromDisk()`, which could overwrite PostgreSQL-backed state if a local `.data/alokhandwala-erp.json` file existed.
3. **Missing HTTP `Cache-Control: no-store` Headers on API Routes (`next.config.ts`):**
   - `33` of `53` API routes did not emit `Cache-Control: no-store`, allowing mobile browsers, desktop browsers, and edge proxies to serve cached `GET` responses after mutations.
4. **Payment Edit Desynchronization in `PATCH /api/projects/[id]` (`src/app/api/projects/[id]/route.ts`):**
   - When a user edited `paymentReceived` via the Edit Project modal on a project without `scaffoldingItems`, `proj.paymentReceived` was updated without synchronizing `proj.scaffoldingPayments`. Subsequent reads via `computeProjectFinancialSummary` recomputed `totalReceived` from `scaffoldingPayments` and reverted the displayed amount to the pre-edit value.
5. **Unbackfilled Historical Projects (`slice:projects` in Neon PostgreSQL):**
   - `569` existing projects had cumulative `paymentReceived > 0` (`₹9,005,139` total) with `0` `scaffoldingPayments` transactions, causing the **Financial Transactions & Payment History** panel to appear empty on existing projects.

## 2. Modules Audited
- Dashboard, Projects Directory, Project Details, Customers, Quotations, Challan, Inventory, Accounts & Finance, Financial Transactions & Payment History, Dismantle, Buffer Period, Extend Rental, Notifications, Reports & Analytics, Settings, and User Management.
- Verified `localStorage` / `sessionStorage` usage across `src/`: `localStorage` is used only for dismissed notification popups (`NotificationPopupHost.tsx`), and `sessionStorage` is used only for the active login session (`auth-context.tsx`). All business data uses Neon PostgreSQL (`erp_state_sync`) via `DATABASE_URL`.

## 3. Files & APIs Corrected
- [src/lib/db/store.ts](file:///d:/Downloads/Project/ALOKHANDWALA_ERP/src/lib/db/store.ts): Removed the `SYNC_TTL_MS = 3_000` short-circuit so `ensureSynced()` always verifies per-slice `updated_at` metadata in Neon PostgreSQL before serving reads; restricted `syncFromDisk()` in `getState()` to test/non-Postgres mode only.
- [next.config.ts](file:///d:/Downloads/Project/ALOKHANDWALA_ERP/next.config.ts): Added global `headers()` for `/api/:path*` (`Cache-Control: no-store, no-cache, must-revalidate, proxy-revalidate`, `Pragma: no-cache`, `Expires: 0`, `Surrogate-Control: no-store`).
- [src/app/api/projects/[id]/route.ts](file:///d:/Downloads/Project/ALOKHANDWALA_ERP/src/app/api/projects/%5Bid%5D/route.ts): Synchronized `proj.scaffoldingPayments` (and `openingPaymentReceived` for negative adjustments) whenever `PATCH` updates `paymentReceived` on projects without `scaffoldingItems`.
- [src/app/api/projects/[id]/payments/route.ts](file:///d:/Downloads/Project/ALOKHANDWALA_ERP/src/app/api/projects/%5Bid%5D/payments/route.ts): Added `PROJECT_GENERAL` payment transaction support and `paymentStatus` recalculation.
- [src/lib/formatters.ts](file:///d:/Downloads/Project/ALOKHANDWALA_ERP/src/lib/formatters.ts): Unified `computeProjectFinancialSummary` so `PROJECT_GENERAL` and legacy payments are always summed consistently.
- [src/lib/services/project-audit-service.ts](file:///d:/Downloads/Project/ALOKHANDWALA_ERP/src/lib/services/project-audit-service.ts): Added `Legacy / Historical Payment` and `Financial – Payment Received` timeline events.

## 4. Database Changes & Backfill
- Backfilled `569` existing projects in Neon PostgreSQL (`erp_state_sync` `slice:projects`) with idempotent `Legacy Record / Historical Payment` entries (`pay-legacy-<projectId>`, `₹9,005,139` total); verified `0` duplicates on second run.

## 5. Verification Results
- `npx tsc --noEmit`: Passed (`0` errors).
- `npm run build`: Passed (`35/35` static pages generated, exit code `0`).
- Note: Live deployed Vercel multi-device browser tests (Tests A–H on the production URL) require testing in the deployed environment after pushing/redeploying these changes.
