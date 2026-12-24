import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const auth = await requireApiAuth(req, { roles: ['ADMIN', 'ACCOUNTANT', 'SUPERVISOR'] });
    if (!auth.ok) return auth.response;

    await dbStore.ensureSynced();
    const { searchParams } = new URL(req.url);
    const customerId = searchParams.get('customerId');
    let sites = dbStore.getSites();

    if (customerId) {
      sites = sites.filter(s => s.customerId === customerId);
    }

    return NextResponse.json({
      success: true,
      count: sites.length,
      data: sites,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

