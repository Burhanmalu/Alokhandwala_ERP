import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { ChallanService } from '@/lib/services/challan-service';
import {
  challanAddReturnSchema,
  challanRecordLossSchema,
  challanUpsertSchema,
} from '@/lib/validations';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { permission: 'CHALLAN_VIEW' });
    if (!auth.ok) return auth.response;

    await dbStore.ensureSynced();
    const { id } = await params;
    const challan = dbStore
      .getChallans()
      .find(c => c.id === id || c.challanNumber === id);

    if (!challan) {
      return NextResponse.json({ success: false, error: 'Challan not found' }, { status: 404 });
    }

    const customer = dbStore.getCustomers().find(c => c.id === challan.customerId);
    const site = challan.siteId
      ? dbStore.getSites().find(s => s.id === challan.siteId)
      : undefined;
    const project = challan.projectId
      ? dbStore.getProjects().find(p => p.id === challan.projectId)
      : undefined;

    return NextResponse.json({
      success: true,
      data: {
        ...challan,
        customer,
        site,
        project: project
          ? {
              id: project.id,
              projectCode: project.projectCode,
              status: project.status,
              dismantleStatus: project.dismantleStatus,
              customerName: project.customerName,
            }
          : undefined,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { permission: 'CHALLAN_EDIT' });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await req.json();
    const actorId = auth.user.id;
    const actorName = auth.user.fullName;

    if (body.action === 'ADD_RETURN') {
      const validated = challanAddReturnSchema.parse(body);
      const updated = await ChallanService.addReturnEntries(
        id,
        validated.entries,
        actorId,
        actorName,
        validated.images
      );
      return NextResponse.json({ success: true, data: updated });
    }

    if (body.action === 'RECORD_LOSS') {
      const validated = challanRecordLossSchema.parse(body);
      const updated = await ChallanService.recordLostMaterials(
        id,
        validated.entries,
        Boolean(validated.approveLoss),
        actorId,
        actorName
      );
      return NextResponse.json({ success: true, data: updated });
    }

    if (body.action === 'CLOSE') {
      const updated = await ChallanService.closeChallan(
        id,
        actorId,
        actorName,
        Boolean(body.approveLoss)
      );
      return NextResponse.json({ success: true, data: updated });
    }

    // Default full update
    const validated = challanUpsertSchema.parse(body);
    const updated = await ChallanService.updateChallan(id, {
      customerId: validated.customerId,
      siteId: validated.siteId,
      siteName: validated.siteName,
      projectId: validated.projectId,
      size: validated.size,
      issueDate: validated.issueDate,
      outputEntries: validated.outputEntries,
      inputEntries: validated.inputEntries,
      lostEntries: validated.lostEntries,
      status: validated.status,
      lossApproved: validated.lossApproved,
      notes: validated.notes,
      images: validated.images,
      actorId,
      actorName,
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    if (error?.code === 'PROJECT_CLOSED') {
      await dbStore
        .transaction((state) => {
          state.auditLogs.unshift({
            id: `aud-chl-blk-${Date.now()}`,
            actorId: 'system',
            actorEmail: 'Challan Edit Guard',
            action: 'CHALLAN_EDIT_BLOCKED_CLOSED_PROJECT',
            entityTable: 'challans',
            entityId: (error.projectId || 'unknown'),
            newState: { reason: error.message },
            createdAt: new Date().toISOString(),
          });
        })
        .catch(() => {});
      return NextResponse.json(
        {
          success: false,
          code: 'PROJECT_CLOSED',
          projectId: error.projectId,
          error: error.message,
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to update challan' },
      { status: 400 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { permission: 'CHALLAN_DELETE' });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const actorId = auth.user.id;
    const actorName = auth.user.fullName;
    try {
      await req.json();
    } catch {
      // Optional DELETE body
    }

    const result = await ChallanService.deleteChallan(id, actorId, actorName);
    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    const status = error.message === 'Challan not found.' ? 404 : 400;
    return NextResponse.json({ success: false, error: error.message }, { status });
  }
}

