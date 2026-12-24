import { NextRequest, NextResponse } from 'next/server';
import { RentalService } from '@/lib/services/rental-service';
import { extensionRequestSchema } from '@/lib/validations';
import { classifyDbError } from '@/lib/db/postgres';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const startedAt = Date.now();
  try {
    const auth = await requireApiAuth(req, { permission: 'PROJECT_EXTEND' });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await req.json();

    const validated = extensionRequestSchema.parse({
      ...body,
      projectId: id,
    });

    const result = await RentalService.extendRental({
      projectId: id,
      extensionType: validated.extensionType,
      extensionValue: validated.extensionValue,
      durationMonths: validated.durationMonths,
      extensionReason: validated.extensionReason,
      monthlyRentalRate: validated.monthlyRentalRate,
      extensionAmount: validated.extensionAmount,
      paymentReceived: validated.paymentReceived,
      projectTotalAmount: validated.projectTotalAmount,
      projectPaymentReceived: validated.projectPaymentReceived,
      projectBalanceAmount: validated.projectBalanceAmount,
      additionalCharges: validated.additionalCharges,
      startDate: validated.startDate,
      selectedScaffoldingIds: validated.selectedScaffoldingIds,
      chargePerScaffolding: validated.chargePerScaffolding,
      scaffoldingCharges: validated.scaffoldingCharges,
      scaffoldingConfigs: validated.scaffoldingConfigs,
      sharedAllocation: validated.sharedAllocation,
      actorId: body.actorId || 'system',
      actorName: body.actorName || 'Authorized User',
    });

    return NextResponse.json({ success: true, data: result }, { status: 200 });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(
      `[API /api/projects/[id]/extend] POST error (${Date.now() - startedAt}ms) [${classified.code}]:`,
      classified.message
    );
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message },
      { status: classified.status }
    );
  }
}
