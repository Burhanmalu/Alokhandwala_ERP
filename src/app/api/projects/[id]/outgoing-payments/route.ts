import { NextRequest, NextResponse } from 'next/server';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

/**
 * Outgoing Payments creation/management has been retired.
 * Historical outgoingPayments records remain preserved in Neon PostgreSQL.
 */
export async function POST(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  return NextResponse.json(
    {
      success: false,
      error: 'Money Given To / Outgoing Payments feature has been removed. Creating outgoing payments is disabled.',
    },
    { status: 410 }
  );
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiAuth(req);
  if (!auth.ok) return auth.response;

  return NextResponse.json(
    {
      success: false,
      error: 'Money Given To / Outgoing Payments feature has been removed.',
    },
    { status: 410 }
  );
}
