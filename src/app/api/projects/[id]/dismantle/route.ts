import { NextRequest, NextResponse } from 'next/server';
import { InventoryService } from '@/lib/services/inventory-service';
import { removalDismantlingSchema, scaffoldingDismantleSchema } from '@/lib/validations';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { permission: 'PROJECT_DISMANTLE_SUBMIT' });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await req.json();

    if (body.mode === 'SCAFFOLDING_WISE' || Array.isArray(body.scaffoldingEntries)) {
      const validated = scaffoldingDismantleSchema.parse({
        ...body,
        projectId: id,
      });

      const result = await InventoryService.dismantleScaffoldings({
        projectId: validated.projectId,
        scaffoldingEntries: validated.scaffoldingEntries,
        actorId: validated.actorId || body.actorId || 'usr-sup-01',
        actorName: validated.actorName || body.actorName || 'Mustafa Alokhandwala',
      });

      return NextResponse.json({ success: true, data: result }, { status: 200 });
    }

    const validated = removalDismantlingSchema.parse({
      ...body,
      projectId: id,
    });

    const result = await InventoryService.reconcileDismantling({
      projectId: id,
      actualDismantlingDate: validated.actualDismantlingDate,
      warehouseId: validated.warehouseId,
      supervisorId: validated.supervisorId,
      teamMembers: validated.teamMembers,
      transportDetails: validated.transportDetails,
      reconciliationNotes: validated.reconciliationNotes,
      afterPhotoUrls: validated.afterPhotoUrls,
      projectTotalAmount: validated.projectTotalAmount,
      projectPaymentReceived: validated.projectPaymentReceived,
      projectBalanceAmount: validated.projectBalanceAmount,
      outstandingPaymentNote: validated.outstandingPaymentNote,
      paymentDateType: validated.paymentDateType,
      outstandingPaymentDate: validated.outstandingPaymentDate,
      materialReturns: validated.materialReturns,
      actorId: body.actorId || 'usr-sup-01',
      actorName: body.actorName || 'Mustafa Alokhandwala',
    });

    return NextResponse.json({ success: true, data: result }, { status: 200 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to dismantle' },
      { status: 400 }
    );
  }
}
