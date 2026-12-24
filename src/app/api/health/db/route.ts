import { NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { isPostgresEnabled, getDbPool } from '@/lib/db/postgres';

export const dynamic = 'force-dynamic';

function getMaskedDbInfo() {
  const raw = process.env.DATABASE_URL || '';
  if (!raw) {
    return { configured: false, host: null, database: null, provider: 'local-json' };
  }
  try {
    const parsed = new URL(raw);
    return {
      configured: true,
      host: parsed.hostname || null,
      database: parsed.pathname ? parsed.pathname.replace(/^\//, '') : null,
      provider: parsed.hostname.includes('neon') ? 'neon-postgresql' : 'postgresql',
    };
  } catch {
    return { configured: true, host: 'configured', database: 'configured', provider: 'postgresql' };
  }
}

export async function GET() {
  const startedAt = Date.now();
  try {
    const pgEnabled = isPostgresEnabled();
    await dbStore.ensureSynced(true);

    let dbPingOk = false;
    if (pgEnabled) {
      const pool = getDbPool();
      const ping = await pool.query('SELECT NOW() AS server_time');
      dbPingOk = ping.rows.length > 0;
    }

    const dbInfo = getMaskedDbInfo();
    return NextResponse.json({
      success: true,
      postgresEnabled: pgEnabled,
      dbPingOk,
      provider: dbInfo.provider,
      configured: dbInfo.configured,
      latencyMs: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        postgresEnabled: isPostgresEnabled(),
        dbPingOk: false,
        error: 'Database health check failed',
      },
      { status: 500 }
    );
  }
}
