// ALOKHANDWALA - Transactional Persistent Storage Engine
// Supports ACID mutex transactions, atomic inventory operations, audit logging, and persistence

import fs from 'fs';
import path from 'path';
import { 
  UserProfile, 
  Customer, 
  Site, 
  MaterialCategory, 
  Material, 
  Warehouse, 
  Project, 
  Invoice, 
  Payment,
  InventoryTransaction,
  CompanySettings,
  BufferRequest,
  RentalExtension,
  ShiftingRequest,
  RemovalRequest,
  Notification,
  InstallationReminder,
  RentalExpiryReminderRecord,
  AuditLog,
  ProjectActivityEvent,
  ProjectStatus,
  Quotation,
  ChartOfAccount,
  AccountingPeriod,
  JournalEntry,
  VendorBill,
  CostCenter,
  Department,
  Employee,
  AttendanceRecord,
  LeaveRequest,
  PaySlip,
  Challan
} from '../schema';
import { 
  initialCompanySettings, 
  initialUsers, 
  initialWarehouses, 
  initialCategories, 
  initialMaterials, 
  initialCustomers, 
  initialSites, 
  initialProjects, 
  initialInvoices, 
  initialPayments, 
  initialTransactions,
  initialChartOfAccounts,
  initialAccountingPeriods,
  initialCostCenters,
  initialDepartments,
  initialJournalEntries,
  initialVendorBills,
  initialEmployees,
  initialAttendanceRecords,
  initialLeaveRequests,
  initialPaySlips
} from './seed-data';

export interface DatabaseState {
  companySettings: CompanySettings;
  users: UserProfile[];
  warehouses: Warehouse[];
  categories: MaterialCategory[];
  materials: Material[];
  customers: Customer[];
  sites: Site[];
  projects: Project[];
  invoices: Invoice[];
  payments: Payment[];
  transactions: InventoryTransaction[];
  bufferRequests: BufferRequest[];
  rentalExtensions: RentalExtension[];
  shiftingRequests: ShiftingRequest[];
  removalRequests: RemovalRequest[];
  notifications: Notification[];
  installationReminders: InstallationReminder[];
  rentalExpiryReminders: RentalExpiryReminderRecord[];
  auditLogs: AuditLog[];
  activityEvents: ProjectActivityEvent[];
  quotations: Quotation[];
  chartOfAccounts: ChartOfAccount[];
  accountingPeriods: AccountingPeriod[];
  costCenters: CostCenter[];
  departments: Department[];
  journalEntries: JournalEntry[];
  vendorBills: VendorBill[];
  employees: Employee[];
  attendanceRecords: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  paySlips: PaySlip[];
  challans: Challan[];
}

const DATA_DIR = path.join(process.cwd(), '.data');
const SLICE_PREFIX = 'slice:';
const TX_LOCK_KEY = 'tx_lock';

const STATE_KEYS: readonly (keyof DatabaseState)[] = [
  'companySettings',
  'users',
  'warehouses',
  'categories',
  'materials',
  'customers',
  'sites',
  'projects',
  'invoices',
  'payments',
  'transactions',
  'bufferRequests',
  'rentalExtensions',
  'shiftingRequests',
  'removalRequests',
  'notifications',
  'installationReminders',
  'rentalExpiryReminders',
  'auditLogs',
  'activityEvents',
  'quotations',
  'chartOfAccounts',
  'accountingPeriods',
  'costCenters',
  'departments',
  'journalEntries',
  'vendorBills',
  'employees',
  'attendanceRecords',
  'leaveRequests',
  'paySlips',
  'challans',
] as const;

function getDataFilePath(): string {
  const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.IS_TEST);
  return path.join(DATA_DIR, isTest ? 'alokhandwala-erp-test.json' : 'alokhandwala-erp.json');
}

class ERPDataStore {
  private state: DatabaseState;
  private lockPromise: Promise<void> = Promise.resolve();
  private lastMtime: number = 0;
  private sliceInFlight: Map<keyof DatabaseState, Promise<void>> = new Map();
  private sliceLastSyncedAt: Partial<Record<keyof DatabaseState, number>> = {};
  private sliceUpdatedAt: Partial<Record<keyof DatabaseState, string>> = {};
  private loadedSlices: Set<keyof DatabaseState> = new Set();
  private slicesInitialized: boolean = false;
  private slicesInitInFlight: Promise<void> | null = null;

  private normalizeUsers(rawUsers: any): UserProfile[] {
    if (!Array.isArray(rawUsers)) {
      return JSON.parse(JSON.stringify(initialUsers));
    }
    const normalized = rawUsers.map((u: any) => {
      if (u.role === 'ADMIN' || u.role === 'SUPER_ADMIN' || u.role === 'ADMIN_PM' || u.role === 'INVENTORY_MGR') {
        return { ...u, role: 'ADMIN' };
      }
      if (u.role === 'SUPERVISOR') return { ...u, role: 'SUPERVISOR' };
      if (u.role === 'ACCOUNTANT') return { ...u, role: 'ACCOUNTANT' };
      if (u.role === 'CLIENT') return { ...u, role: 'CLIENT' };
      return { ...u, role: 'WORKER' };
    });
    const existingUserIds = new Set(normalized.map((u: any) => u.id));
    for (const seedUser of initialUsers) {
      if (!existingUserIds.has(seedUser.id)) {
        normalized.push(JSON.parse(JSON.stringify(seedUser)));
      }
    }
    return normalized as UserProfile[];
  }

  private mergeSeedById<T extends { id: string }>(rawList: any, seedList: T[]): T[] {
    if (!Array.isArray(rawList)) {
      return JSON.parse(JSON.stringify(seedList));
    }
    const list = [...rawList];
    const existingIds = new Set(list.map((item: any) => item.id));
    for (const seedItem of seedList) {
      if (!existingIds.has(seedItem.id)) {
        list.push(JSON.parse(JSON.stringify(seedItem)));
      }
    }
    return list as T[];
  }

  private normalizeSlice<K extends keyof DatabaseState>(key: K, value: any): DatabaseState[K] {
    switch (key) {
      case 'materials':
        return this.mergeSeedById(value, initialMaterials) as DatabaseState[K];
      case 'categories':
        return this.mergeSeedById(value, initialCategories) as DatabaseState[K];
      case 'users':
        return this.normalizeUsers(value) as DatabaseState[K];
      case 'companySettings': {
        const settings = value && typeof value === 'object'
          ? { ...value }
          : JSON.parse(JSON.stringify(initialCompanySettings));
        if (!settings.termsAndConditions) {
          settings.termsAndConditions = JSON.parse(JSON.stringify(initialCompanySettings.termsAndConditions));
        }
        return settings as DatabaseState[K];
      }
      case 'warehouses':
        return (Array.isArray(value) ? value : JSON.parse(JSON.stringify(initialWarehouses))) as DatabaseState[K];
      case 'customers':
        return (Array.isArray(value) ? value : JSON.parse(JSON.stringify(initialCustomers))) as DatabaseState[K];
      case 'sites':
        return (Array.isArray(value) ? value : JSON.parse(JSON.stringify(initialSites))) as DatabaseState[K];
      case 'chartOfAccounts':
        return (Array.isArray(value) && value.length > 0 ? value : JSON.parse(JSON.stringify(initialChartOfAccounts))) as DatabaseState[K];
      case 'accountingPeriods':
        return (Array.isArray(value) && value.length > 0 ? value : JSON.parse(JSON.stringify(initialAccountingPeriods))) as DatabaseState[K];
      case 'costCenters':
        return (Array.isArray(value) && value.length > 0 ? value : JSON.parse(JSON.stringify(initialCostCenters))) as DatabaseState[K];
      case 'departments':
        return (Array.isArray(value) && value.length > 0 ? value : JSON.parse(JSON.stringify(initialDepartments))) as DatabaseState[K];
      default:
        return (Array.isArray(value) ? value : []) as DatabaseState[K];
    }
  }

  private normalizeState(parsed: any): DatabaseState {
    if (!parsed || typeof parsed !== 'object') {
      return this.createSeedState();
    }
    for (const key of STATE_KEYS) {
      parsed[key] = this.normalizeSlice(key, parsed[key]);
    }
    return parsed as DatabaseState;
  }

  private createSeedState(): DatabaseState {
    return {
      companySettings: JSON.parse(JSON.stringify(initialCompanySettings)),
      users: JSON.parse(JSON.stringify(initialUsers)),
      warehouses: JSON.parse(JSON.stringify(initialWarehouses)),
      categories: JSON.parse(JSON.stringify(initialCategories)),
      materials: JSON.parse(JSON.stringify(initialMaterials)),
      customers: JSON.parse(JSON.stringify(initialCustomers)),
      sites: JSON.parse(JSON.stringify(initialSites)),
      projects: JSON.parse(JSON.stringify(initialProjects)),
      invoices: JSON.parse(JSON.stringify(initialInvoices)),
      payments: JSON.parse(JSON.stringify(initialPayments)),
      transactions: JSON.parse(JSON.stringify(initialTransactions)),
      bufferRequests: [],
      rentalExtensions: [],
      shiftingRequests: [],
      removalRequests: [],
      notifications: [],
      installationReminders: [],
      rentalExpiryReminders: [],
      auditLogs: [],
      activityEvents: [],
      quotations: [],
      chartOfAccounts: JSON.parse(JSON.stringify(initialChartOfAccounts)),
      accountingPeriods: JSON.parse(JSON.stringify(initialAccountingPeriods)),
      costCenters: JSON.parse(JSON.stringify(initialCostCenters)),
      departments: JSON.parse(JSON.stringify(initialDepartments)),
      journalEntries: [],
      vendorBills: [],
      employees: [],
      attendanceRecords: [],
      leaveRequests: [],
      paySlips: [],
      challans: [],
    };
  }

  public syncFromDisk(): void {
    try {
      const dataFile = getDataFilePath();
      if (fs.existsSync(dataFile)) {
        const stat = fs.statSync(dataFile);
        if (stat.mtimeMs !== this.lastMtime) {
          this.state = this.loadState();
          this.lastMtime = stat.mtimeMs;
        }
      }
    } catch {
      // ignore
    }
  }

  private async ensureSlicesInitialized(executor: { query: (text: string, params?: any[]) => Promise<any> }): Promise<void> {
    if (this.slicesInitialized) return;
    if (this.slicesInitInFlight) return this.slicesInitInFlight;

    this.slicesInitInFlight = (async () => {
      try {
        await executor.query(
          `INSERT INTO erp_state_sync (key, payload, updated_at)
           VALUES ($1, '{}'::jsonb, NOW())
           ON CONFLICT (key) DO NOTHING`,
          [TX_LOCK_KEY]
        );

        const existingSlice = await executor.query(
          `SELECT 1 FROM erp_state_sync WHERE key LIKE $1 LIMIT 1`,
          [`${SLICE_PREFIX}%`]
        );

        if (existingSlice.rows.length === 0) {
          // Migrate legacy monolithic 'latest_state' row server-side inside PostgreSQL (zero network transfer)
          await executor.query(
            `INSERT INTO erp_state_sync (key, payload, updated_at)
             SELECT $1 || k, payload -> k, COALESCE(updated_at, NOW())
             FROM erp_state_sync, jsonb_object_keys(payload) AS k
             WHERE key = 'latest_state'
             ON CONFLICT (key) DO NOTHING`,
            [SLICE_PREFIX]
          );

          // Seed any missing slices from local seed/disk state
          const initial = this.loadState();
          const sliceKeys = STATE_KEYS.map((k) => `${SLICE_PREFIX}${k}`);
          const slicePayloads = STATE_KEYS.map((k) => JSON.stringify(initial[k]));
          await executor.query(
            `INSERT INTO erp_state_sync (key, payload, updated_at)
             SELECT k, p, NOW()
             FROM UNNEST($1::text[], $2::jsonb[]) AS t(k, p)
             ON CONFLICT (key) DO NOTHING`,
            [sliceKeys, slicePayloads]
          );
        }

        this.slicesInitialized = true;
      } finally {
        this.slicesInitInFlight = null;
      }
    })();

    return this.slicesInitInFlight;
  }

  /**
   * Synchronize in-memory state from Neon PostgreSQL before serving any read API request.
   * Uses per-slice metadata checks so routes only download slices that actually changed
   * (and targeted routes like /api/notifications only sync their own slice).
   */
  public async ensureSynced(
    force: boolean = false,
    requiredSlices?: (keyof DatabaseState)[]
  ): Promise<void> {
    const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.IS_TEST);
    if (isTest) {
      this.syncFromDisk();
      return;
    }

    const targetSlices: (keyof DatabaseState)[] =
      requiredSlices && requiredSlices.length > 0
        ? Array.from(new Set(requiredSlices))
        : [...STATE_KEYS];

    const ttlMs = process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME ? 5_000 : 60_000;
    const nowMs = Date.now();

    // 1. Collect any already in-flight per-slice sync promises
    const pendingInFlight: Promise<void>[] = [];
    const slicesToCheck: (keyof DatabaseState)[] = [];

    for (const s of targetSlices) {
      const existing = this.sliceInFlight.get(s);
      if (existing) {
        pendingInFlight.push(existing);
        continue;
      }
      if (
        !force &&
        this.loadedSlices.has(s) &&
        nowMs - (this.sliceLastSyncedAt[s] || 0) < ttlMs
      ) {
        continue;
      }
      slicesToCheck.push(s);
    }

    if (slicesToCheck.length === 0) {
      if (pendingInFlight.length > 0) {
        await Promise.all(pendingInFlight);
      }
      return;
    }

    let batchPromise!: Promise<void>;
    batchPromise = (async () => {
      const startedAt = Date.now();
      let retryCount = 0;
      try {
        const { isPostgresEnabled, getDbPool, ensureErpStateTable, isTransientDbError } = await import('./postgres');
        if (!isPostgresEnabled()) {
          this.syncFromDisk();
          return;
        }

        const runSyncOnce = async () => {
          await ensureErpStateTable();
          const pool = getDbPool();
          await this.ensureSlicesInitialized(pool);

          const metaStarted = Date.now();
          const targetDbKeys = slicesToCheck.map((s) => `${SLICE_PREFIX}${s}`);
          const metaRes = await pool.query(
            `SELECT key, updated_at FROM erp_state_sync WHERE key = ANY($1)`,
            [targetDbKeys]
          );
          const metaMs = Date.now() - metaStarted;

          const dbMetaBySlice = new Map<keyof DatabaseState, string | null>();
          for (const row of metaRes.rows) {
            const sliceName = String(row.key).slice(SLICE_PREFIX.length) as keyof DatabaseState;
            dbMetaBySlice.set(
              sliceName,
              row.updated_at ? new Date(row.updated_at).toISOString() : null
            );
          }

          const staleDbKeys: string[] = [];
          const missingSeedSlices: (keyof DatabaseState)[] = [];
          for (const s of slicesToCheck) {
            if (!dbMetaBySlice.has(s)) {
              missingSeedSlices.push(s);
            } else {
              const dbTs = dbMetaBySlice.get(s) || null;
              if (!this.loadedSlices.has(s) || dbTs !== (this.sliceUpdatedAt[s] || null)) {
                staleDbKeys.push(`${SLICE_PREFIX}${s}`);
              }
            }
          }

          if (missingSeedSlices.length > 0) {
            const seedKeys = missingSeedSlices.map((s) => `${SLICE_PREFIX}${s}`);
            const seedPayloads = missingSeedSlices.map((s) => JSON.stringify(this.state[s]));
            await pool.query(
              `INSERT INTO erp_state_sync (key, payload, updated_at)
               SELECT k, p, NOW()
               FROM UNNEST($1::text[], $2::jsonb[]) AS t(k, p)
               ON CONFLICT (key) DO NOTHING`,
              [seedKeys, seedPayloads]
            );
            staleDbKeys.push(...seedKeys);
          }

          if (staleDbKeys.length > 0) {
            // Fetch stale slices individually to avoid one giant multi-MB query timing out
            for (const dbKey of staleDbKeys) {
              const sliceStarted = Date.now();
              const rowsRes = await pool.query(
                `SELECT key, payload, updated_at FROM erp_state_sync WHERE key = $1`,
                [dbKey]
              );
              for (const row of rowsRes.rows) {
                const sliceName = String(row.key).slice(SLICE_PREFIX.length) as keyof DatabaseState;
                (this.state as any)[sliceName] = this.normalizeSlice(sliceName, row.payload);
                this.sliceUpdatedAt[sliceName] = row.updated_at
                  ? new Date(row.updated_at).toISOString()
                  : undefined;
                this.loadedSlices.add(sliceName);
                const sliceMs = Date.now() - sliceStarted;
                if (sliceMs > 1500) {
                  console.warn(`[ERPDataStore] Slow slice download (${sliceName}): ${sliceMs}ms`);
                }
              }
            }
          }

          const syncedAt = Date.now();
          for (const s of slicesToCheck) {
            this.sliceLastSyncedAt[s] = syncedAt;
          }

          const elapsed = syncedAt - startedAt;
          if (elapsed > 1500) {
            console.warn(
              `[ERPDataStore] Slow ensureSynced (${staleDbKeys.length}/${slicesToCheck.length} stale, meta=${metaMs}ms, retries=${retryCount}): ${elapsed}ms`
            );
          }
        };

        try {
          await runSyncOnce();
        } catch (firstErr: any) {
          const msg = String(firstErr?.message || '').toLowerCase();
          const isConnDrop =
            msg.includes('connection terminated') ||
            msg.includes('server conn crashed') ||
            msg.includes('econnreset') ||
            msg.includes('econnrefused');
          if (isConnDrop && isTransientDbError(firstErr)) {
            retryCount += 1;
            await new Promise((r) => setTimeout(r, 300));
            await runSyncOnce();
          } else {
            throw firstErr;
          }
        }
      } catch (err: any) {
        console.error(
          `[ERPDataStore] Failed to sync slices [${slicesToCheck.join(',')}] (retries=${retryCount}):`,
          err?.message || err
        );
        throw new Error('Database connection error while loading ERP records. Please retry.');
      } finally {
        for (const s of slicesToCheck) {
          if (this.sliceInFlight.get(s) === batchPromise) {
            this.sliceInFlight.delete(s);
          }
        }
      }
    })();

    for (const s of slicesToCheck) {
      this.sliceInFlight.set(s, batchPromise);
    }

    await Promise.all([...pendingInFlight, batchPromise]);
  }

  constructor() {
    this.state = this.loadState();
  }

  private loadState(): DatabaseState {
    try {
      const dataFile = getDataFilePath();
      if (fs.existsSync(dataFile)) {
        const raw = fs.readFileSync(dataFile, 'utf-8');
        const parsed = JSON.parse(raw);
        return this.normalizeState(parsed);
      }
    } catch (e) {
      console.warn('Failed to load persistent file, falling back to seed state:', e);
    }

    return this.createSeedState();
  }

  private saveStateToDiskBestEffort() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const dataFile = getDataFilePath();
      fs.writeFileSync(dataFile, JSON.stringify(this.state, null, 2), 'utf-8');
      try {
        if (fs.existsSync(dataFile)) {
          this.lastMtime = fs.statSync(dataFile).mtimeMs;
        }
      } catch {}
    } catch {
      // Vercel serverless filesystem is read-only; Neon PostgreSQL is the primary persistence store
    }
  }

  /**
   * Concurrency mutex lock + PostgreSQL FOR UPDATE row lock:
   * Serializes transactional writes across both local and Vercel serverless instances.
   */
  public async transaction<T>(
    fn: (state: DatabaseState) => Promise<T> | T,
    targetSlices?: (keyof DatabaseState)[]
  ): Promise<T> {
    let releaseLock: () => void;
    const currentLock = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });

    const previousLock = this.lockPromise;
    this.lockPromise = (async () => {
      await previousLock;
      await currentLock;
    })();

    await previousLock;

    try {
      const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.IS_TEST);
      if (isTest) {
        this.syncFromDisk();
        const result = await fn(this.state);
        this.saveStateToDiskBestEffort();
        return result;
      }

      const { isPostgresEnabled, getDbPool, ensureErpStateTable } = await import('./postgres');
      if (!isPostgresEnabled()) {
        if (process.env.VERCEL) {
          throw new Error(
            'Production database (DATABASE_URL) is not configured on Vercel. Please add DATABASE_URL in Vercel Project Settings → Environment Variables.'
          );
        }
        this.syncFromDisk();
        const result = await fn(this.state);
        this.saveStateToDiskBestEffort();
        return result;
      }

      await ensureErpStateTable();
      const pool = getDbPool();
      const txStart = Date.now();
      const client = await pool.connect();
      const acquireMs = Date.now() - txStart;
      if (acquireMs > 1000) {
        console.warn(`[ERPDataStore] Slow pool.connect(): ${acquireMs}ms`);
      }

      let clientErrored = false;
      const beforeBySlice: Record<string, string> = {};
      try {
        await client.query('BEGIN');
        await client.query("SET LOCAL lock_timeout = '10000ms'");
        await client.query("SET LOCAL idle_in_transaction_session_timeout = '15000ms'");

        await this.ensureSlicesInitialized(client);

        const activeSlices: readonly (keyof DatabaseState)[] =
          targetSlices && targetSlices.length > 0
            ? Array.from(new Set(targetSlices))
            : STATE_KEYS;
        const activeDbKeys = activeSlices.map((s) => `${SLICE_PREFIX}${s}`);

        const lockStart = Date.now();
        await client.query(
          `SELECT updated_at FROM erp_state_sync WHERE key = $1 FOR UPDATE`,
          [TX_LOCK_KEY]
        );

        const metaRes = await client.query(
          `SELECT key, updated_at FROM erp_state_sync WHERE key = ANY($1)`,
          [activeDbKeys]
        );
        const dbMetaBySlice = new Map<keyof DatabaseState, string | null>();
        for (const row of metaRes.rows) {
          const sliceName = String(row.key).slice(SLICE_PREFIX.length) as keyof DatabaseState;
          dbMetaBySlice.set(
            sliceName,
            row.updated_at ? new Date(row.updated_at).toISOString() : null
          );
        }

        const staleDbKeys: string[] = [];
        const missingSeedSlices: (keyof DatabaseState)[] = [];
        for (const s of activeSlices) {
          if (!dbMetaBySlice.has(s)) {
            missingSeedSlices.push(s);
          } else {
            const dbTs = dbMetaBySlice.get(s) || null;
            if (!this.loadedSlices.has(s) || dbTs !== (this.sliceUpdatedAt[s] || null)) {
              staleDbKeys.push(`${SLICE_PREFIX}${s}`);
            }
          }
        }

        if (missingSeedSlices.length > 0) {
          const seedKeys = missingSeedSlices.map((s) => `${SLICE_PREFIX}${s}`);
          const seedPayloads = missingSeedSlices.map((s) => JSON.stringify(this.state[s]));
          await client.query(
            `INSERT INTO erp_state_sync (key, payload, updated_at)
             SELECT k, p, NOW()
             FROM UNNEST($1::text[], $2::jsonb[]) AS t(k, p)
             ON CONFLICT (key) DO NOTHING`,
            [seedKeys, seedPayloads]
          );
          staleDbKeys.push(...seedKeys);
        }

        if (staleDbKeys.length > 0) {
          const rowsRes = await client.query(
            `SELECT key, payload, updated_at FROM erp_state_sync WHERE key = ANY($1)`,
            [staleDbKeys]
          );
          for (const row of rowsRes.rows) {
            const sliceName = String(row.key).slice(SLICE_PREFIX.length) as keyof DatabaseState;
            (this.state as any)[sliceName] = this.normalizeSlice(sliceName, row.payload);
            this.sliceUpdatedAt[sliceName] = row.updated_at
              ? new Date(row.updated_at).toISOString()
              : undefined;
            this.loadedSlices.add(sliceName);
          }
        }
        const lockMs = Date.now() - lockStart;

        const fnStart = Date.now();
        for (const s of activeSlices) {
          beforeBySlice[s] = JSON.stringify(this.state[s]);
        }
        const result = await fn(this.state);
        const changedKeys: string[] = [];
        const changedPayloads: string[] = [];
        for (const s of activeSlices) {
          const afterSerialized = JSON.stringify(this.state[s]);
          if (afterSerialized !== beforeBySlice[s]) {
            changedKeys.push(`${SLICE_PREFIX}${s}`);
            changedPayloads.push(afterSerialized);
          }
        }
        const fnMs = Date.now() - fnStart;

        const writeStart = Date.now();
        if (changedKeys.length > 0) {
          const upserted = await client.query(
            `INSERT INTO erp_state_sync (key, payload, updated_at)
             SELECT k, p, NOW()
             FROM UNNEST($1::text[], $2::jsonb[]) AS t(k, p)
             ON CONFLICT (key) DO UPDATE
             SET payload = EXCLUDED.payload, updated_at = NOW()
             RETURNING key, updated_at`,
            [changedKeys, changedPayloads]
          );
          for (const row of upserted.rows) {
            const sliceName = String(row.key).slice(SLICE_PREFIX.length) as keyof DatabaseState;
            if (row.updated_at) {
              this.sliceUpdatedAt[sliceName] = new Date(row.updated_at).toISOString();
            }
          }
          this.saveStateToDiskBestEffort();
        }

        await client.query('COMMIT');
        const writeCommitMs = Date.now() - writeStart;
        const syncedAt = Date.now();
        for (const s of activeSlices) {
          this.sliceLastSyncedAt[s] = syncedAt;
        }

        const totalMs = syncedAt - txStart;
        if (totalMs > 1500) {
          console.warn(
            `[ERPDataStore] Slow transaction (${activeSlices.length} slices): ${totalMs}ms (acquire ${acquireMs}ms, lock+sync ${lockMs}ms, fn ${fnMs}ms, write+commit ${writeCommitMs}ms, changed=${changedKeys.length})`
          );
        }
        return result;
      } catch (err: any) {
        clientErrored = true;
        // Restore any in-memory mutations made before the transaction rolled back
        for (const s of STATE_KEYS) {
          if (beforeBySlice[s] !== undefined && JSON.stringify(this.state[s]) !== beforeBySlice[s]) {
            try {
              (this.state as any)[s] = JSON.parse(beforeBySlice[s]);
            } catch {
              this.loadedSlices.delete(s);
            }
          }
        }
        console.error(`[ERPDataStore] Transaction error after ${Date.now() - txStart}ms:`, err?.message || err);
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release(clientErrored);
      }
    } finally {
      releaseLock!();
    }
  }

  // Read Accessors
  public getState(): DatabaseState {
    const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.IS_TEST);
    if (isTest || !process.env.DATABASE_URL) {
      this.syncFromDisk();
    }
    return this.state;
  }

  public getCompanySettings() { return this.getState().companySettings; }
  public getUsers() { return this.getState().users; }
  public getWarehouses() { return this.getState().warehouses; }
  public getCategories() { return this.getState().categories; }
  public getMaterials() { return this.getState().materials; }
  public getCustomers() { return this.getState().customers; }
  public getSites() { return this.getState().sites; }
  public getProjects() { return this.getState().projects; }
  public getInvoices() { return this.getState().invoices; }
  public getPayments() { return this.getState().payments; }
  public getTransactions() { return this.getState().transactions; }
  public getBufferRequests() { return this.getState().bufferRequests; }
  public getRentalExtensions() { return this.getState().rentalExtensions; }
  public getShiftingRequests() { return this.getState().shiftingRequests; }
  public getRemovalRequests() { return this.getState().removalRequests; }
  public getNotifications() { return this.getState().notifications; }
  public getInstallationReminders() { return this.getState().installationReminders || []; }
  public getRentalExpiryReminders() { return this.getState().rentalExpiryReminders || []; }
  public getAuditLogs() { return this.getState().auditLogs; }
  public getQuotations() { return this.getState().quotations || []; }
  public getQuotationById(id: string) { 
    return (this.getState().quotations || []).find(q => q.id === id); 
  }
  public getQuotationByProjectId(projectId: string) { 
    return (this.getState().quotations || []).find(q => q.projectId === projectId); 
  }
  public getActivityEvents(projectId?: string) {
    if (projectId) {
      return this.getState().activityEvents.filter(e => e.projectId === projectId);
    }
    return this.getState().activityEvents;
  }

  // Accounts & Finance Accessors
  public getChartOfAccounts() { return this.getState().chartOfAccounts || []; }
  public getAccountingPeriods() { return this.getState().accountingPeriods || []; }
  public getCostCenters() { return this.getState().costCenters || []; }
  public getJournalEntries() { return this.getState().journalEntries || []; }
  public getVendorBills() { return this.getState().vendorBills || []; }

  // HR & Workforce Accessors
  public getDepartments() { return this.getState().departments || []; }
  public getEmployees() { return this.getState().employees || []; }
  public getAttendanceRecords() { return this.getState().attendanceRecords || []; }
  public getLeaveRequests() { return this.getState().leaveRequests || []; }
  public getPaySlips() { return this.getState().paySlips || []; }
  public getChallans() { return this.getState().challans || []; }

  // Reset to seed data
  public resetToSeed() {
    this.state = {
      companySettings: JSON.parse(JSON.stringify(initialCompanySettings)),
      users: JSON.parse(JSON.stringify(initialUsers)),
      warehouses: JSON.parse(JSON.stringify(initialWarehouses)),
      categories: JSON.parse(JSON.stringify(initialCategories)),
      materials: JSON.parse(JSON.stringify(initialMaterials)),
      customers: JSON.parse(JSON.stringify(initialCustomers)),
      sites: JSON.parse(JSON.stringify(initialSites)),
      projects: JSON.parse(JSON.stringify(initialProjects)),
      invoices: JSON.parse(JSON.stringify(initialInvoices)),
      payments: JSON.parse(JSON.stringify(initialPayments)),
      transactions: JSON.parse(JSON.stringify(initialTransactions)),
      bufferRequests: [],
      rentalExtensions: [],
      shiftingRequests: [],
      removalRequests: [],
      notifications: [],
      installationReminders: [],
      rentalExpiryReminders: [],
      auditLogs: [],
      activityEvents: [],
      quotations: [],
      chartOfAccounts: JSON.parse(JSON.stringify(initialChartOfAccounts)),
      accountingPeriods: JSON.parse(JSON.stringify(initialAccountingPeriods)),
      costCenters: JSON.parse(JSON.stringify(initialCostCenters)),
      departments: JSON.parse(JSON.stringify(initialDepartments)),
      journalEntries: [],
      vendorBills: [],
      employees: [],
      attendanceRecords: [],
      leaveRequests: [],
      paySlips: [],
      challans: [],
    };
    this.saveStateToDiskBestEffort();
  }
}

const globalForStore = globalThis as unknown as {
  __alokhandwalaErpStore?: ERPDataStore;
};

export const dbStore: ERPDataStore =
  globalForStore.__alokhandwalaErpStore ??
  (globalForStore.__alokhandwalaErpStore = new ERPDataStore());
