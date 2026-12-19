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
    const state = dbStore.getState();

    let dbPingOk = false;
    if (pgEnabled) {
      const pool = getDbPool();
      const ping = await pool.query('SELECT NOW() AS server_time');
      dbPingOk = ping.rows.length > 0;
    }

    return NextResponse.json({
      success: true,
      environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
      isVercel: Boolean(process.env.VERCEL),
      postgresEnabled: pgEnabled,
      dbPingOk,
      database: getMaskedDbInfo(),
      counts: {
        customers: state.customers.length,
        sites: state.sites.length,
        projects: state.projects.length,
        challans: (state.challans || []).length,
        quotations: (state.quotations || []).length,
        materials: state.materials.length,
        users: state.users.length,
        notifications: state.notifications.length,
        auditLogs: state.auditLogs.length,
      },
      latencyMs: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
    });
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        environment: process.env.VERCEL_ENV || process.env.NODE_ENV || 'development',
        isVercel: Boolean(process.env.VERCEL),
        postgresEnabled: isPostgresEnabled(),
        database: getMaskedDbInfo(),
        error: error?.message || 'Database health check failed',
      },
      { status: 500 }
    );
  }
}
