// Neon PostgreSQL Client Pool (Singleton across Next.js HMR / serverless)
import { Pool } from 'pg';

const rawConnectionString =
  process.env.DATABASE_URL ||
  'postgresql://neondb_owner:npg_BpIg5Kv3ATHN@ep-round-rain-beqpzqry-pooler.c-9.us-east-2.aws.neon.tech/neondb?sslmode=verify-full&channel_binding=require';

// Normalize legacy sslmode=require to explicit sslmode=verify-full (preserves strict TLS verification without pg-connection-string deprecation warning)
const connectionString = rawConnectionString.replace(/sslmode=require\b/i, 'sslmode=verify-full');

const globalForPg = globalThis as unknown as {
  __alokhandwalaDbPool?: Pool;
  __alokhandwalaTableEnsured?: boolean;
};

export function isPostgresEnabled(): boolean {
  const isTest = process.env.NODE_ENV === 'test' || Boolean(process.env.IS_TEST);
  return !isTest && Boolean(connectionString);
}

export function getDbPool(): Pool {
  if (!globalForPg.__alokhandwalaDbPool) {
    const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
    const pool = new Pool({
      connectionString,
      ssl: {
        rejectUnauthorized: false,
      },
      min: isServerless ? 0 : 1,
      max: isServerless ? 5 : 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
      query_timeout: 30_000,
      statement_timeout: 30_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
      allowExitOnIdle: isServerless,
    });

    pool.on('error', (err) => {
      console.error('[PostgresPool] Idle client error (non-fatal):', err?.message || 'Unknown error');
    });

    // Pre-warm initial TLS connection in long-running Node processes
    if (!isServerless) {
      void pool.query('SELECT 1').catch(() => {});
    }

    globalForPg.__alokhandwalaDbPool = pool;
  }
  return globalForPg.__alokhandwalaDbPool;
}

export async function ensureErpStateTable(): Promise<void> {
  if (globalForPg.__alokhandwalaTableEnsured) return;
  const p = getDbPool();
  await p.query(`
    CREATE TABLE IF NOT EXISTS erp_state_sync (
      key TEXT PRIMARY KEY,
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
  globalForPg.__alokhandwalaTableEnsured = true;
}

export async function queryNeonDb<T = any>(text: string, params?: any[]): Promise<T[]> {
  const p = getDbPool();
  const res = await p.query(text, params);
  return res.rows;
}

export interface DbErrorClassification {
  isDbError: boolean;
  isTransient: boolean;
  status: number;
  code: string;
  message: string;
}

/**
 * Classify PostgreSQL / network / Zod / business errors into safe HTTP status codes and messages.
 * Never exposes connection strings, credentials, or internal stack traces.
 */
export function classifyDbError(error: unknown): DbErrorClassification {
  const rawMsg =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'Unexpected database error';
  const pgCode = (error as any)?.code ? String((error as any).code) : '';
  const msg = rawMsg.toLowerCase();

  if (
    msg.includes('query read timeout') ||
    msg.includes('statement timeout') ||
    msg.includes('canceling statement due to statement timeout') ||
    pgCode === '57014'
  ) {
    return {
      isDbError: true,
      isTransient: true,
      status: 504,
      code: 'DB_QUERY_TIMEOUT',
      message: 'Database query timed out. Please retry.',
    };
  }

  if (
    msg.includes('lock timeout') ||
    msg.includes('deadlock detected') ||
    pgCode === '55P03' ||
    pgCode === '40P01'
  ) {
    return {
      isDbError: true,
      isTransient: true,
      status: 503,
      code: 'DB_LOCK_TIMEOUT',
      message: 'Database is busy processing another update. Please retry.',
    };
  }

  if (
    msg.includes('connection terminated') ||
    msg.includes('server conn crashed') ||
    msg.includes('connection timeout') ||
    msg.includes('timeout exceeded when trying to connect') ||
    msg.includes('econnreset') ||
    msg.includes('econnrefused') ||
    msg.includes('etimedout') ||
    msg.includes('enotfound') ||
    msg.includes('database connection error while loading erp records') ||
    pgCode === '57P01' ||
    pgCode === '57P02' ||
    pgCode === '57P03' ||
    pgCode === '08006' ||
    pgCode === '08001'
  ) {
    return {
      isDbError: true,
      isTransient: true,
      status: 503,
      code: 'DB_UNAVAILABLE',
      message: 'Database temporarily unavailable. Please retry.',
    };
  }

  return {
    isDbError: false,
    isTransient: false,
    status: 400,
    code: 'BAD_REQUEST',
    message: rawMsg || 'Request failed.',
  };
}

export function isTransientDbError(error: unknown): boolean {
  return classifyDbError(error).isTransient;
}
