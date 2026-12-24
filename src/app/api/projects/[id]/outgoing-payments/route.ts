import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { classifyDbError } from '@/lib/db/postgres';
import { OutgoingPaymentTransaction, ScaffoldingPaymentMode } from '@/lib/schema';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

const VALID_MODES = new Set<ScaffoldingPaymentMode>([
  'CASH',
  'UPI',
  'BANK_TRANSFER',
  'CHEQUE',
  'OTHER',
]);

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { permission: 'BILLING_RECORD_PAYMENT' });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await req.json();

    const recipientName = String(body.recipientName || '').trim();
    const recipientId = body.recipientId ? String(body.recipientId).trim() : undefined;
    const amount = Math.round((Number(body.amount) || 0) * 100) / 100;
    const paymentDate = String(body.paymentDate || '').trim();
    const rawMode = String(body.paymentMode || 'CASH').toUpperCase() as ScaffoldingPaymentMode;
    const paymentMode: ScaffoldingPaymentMode = VALID_MODES.has(rawMode) ? rawMode : 'OTHER';
    const transactionReference = body.transactionReference ? String(body.transactionReference).trim() : undefined;
    const purpose = String(body.purpose || '').trim();
    const attachmentUrl = body.attachmentUrl ? String(body.attachmentUrl).trim() : undefined;
    const attachmentName = body.attachmentName ? String(body.attachmentName).trim() : undefined;
    const clientRequestId = body.clientRequestId ? String(body.clientRequestId).trim() : undefined;
    const givenById = auth.user.id;
    const givenByName = body.givenByName ? String(body.givenByName).trim() : auth.user.fullName;

    if (!recipientName) {
      return NextResponse.json({ success: false, error: 'Given To / Recipient Name is required.' }, { status: 400 });
    }
    if (isNaN(amount) || amount <= 0) {
      return NextResponse.json({ success: false, error: 'Amount must be greater than ₹0.' }, { status: 400 });
    }
    if (!paymentDate) {
      return NextResponse.json({ success: false, error: 'Payment Date is required.' }, { status: 400 });
    }
    if (!purpose) {
      return NextResponse.json({ success: false, error: 'Purpose / Remarks is required.' }, { status: 400 });
    }

    const updatedProject = await dbStore.transaction(
      async (state) => {
        const project = state.projects.find((p) => p.id === id || p.projectCode === id);
        if (!project) throw new Error('Project not found.');

        if (!Array.isArray(project.outgoingPayments)) {
          project.outgoingPayments = [];
        }

        if (clientRequestId) {
          const dup = project.outgoingPayments.find((op) => op.clientRequestId === clientRequestId);
          if (dup) return project;
        }

        const now = new Date().toISOString();
        const tx: OutgoingPaymentTransaction = {
          id: `out-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          projectId: project.id,
          recipientName,
          recipientId,
          amount,
          paymentDate,
          paymentMode,
          transactionReference,
          purpose,
          attachmentUrl,
          attachmentName,
          givenById,
          givenByName,
          clientRequestId,
          createdAt: now,
          updatedAt: now,
        };

        project.outgoingPayments.unshift(tx);
        project.updatedAt = now;

        state.activityEvents.unshift({
          id: `act-out-${Date.now()}`,
          projectId: project.id,
          eventType: 'OUTGOING_PAYMENT_RECORDED',
          eventTitle: 'Money Given / Outgoing Payment',
          eventDescription: `Paid ₹${amount.toLocaleString('en-IN')} to ${recipientName} (${purpose}) via ${paymentMode.replace(/_/g, ' ')}.`,
          actorId: givenById,
          actorName: givenByName,
          createdAt: now,
        });

        state.auditLogs.unshift({
          id: `aud-out-${Date.now()}`,
          actorId: givenById,
          actorEmail: givenByName,
          action: 'OUTGOING_PAYMENT_RECORDED',
          entityTable: 'projects',
          entityId: project.id,
          newState: {
            outgoingPaymentId: tx.id,
            recipientName,
            amount,
            paymentDate,
            paymentMode,
            purpose,
          },
          createdAt: now,
        });

        return project;
      },
      ['projects', 'activityEvents', 'auditLogs']
    );

    return NextResponse.json({ success: true, data: updatedProject }, { status: 201 });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/projects/[id]/outgoing-payments] POST error [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message || 'Failed to record outgoing payment.' },
      { status: classified.status }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { roles: ['ADMIN'] });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await req.json();
    const outgoingPaymentId = String(body.outgoingPaymentId || '').trim();
    const voidReason = String(body.voidReason || 'Voided by authorized user').trim();
    const actorId = auth.user.id;
    const actorName = auth.user.fullName;

    if (!outgoingPaymentId) {
      return NextResponse.json({ success: false, error: 'outgoingPaymentId is required.' }, { status: 400 });
    }

    const updatedProject = await dbStore.transaction(
      async (state) => {
        const project = state.projects.find((p) => p.id === id || p.projectCode === id);
        if (!project) throw new Error('Project not found.');
        const tx = (project.outgoingPayments || []).find((op) => op.id === outgoingPaymentId);
        if (!tx) throw new Error('Outgoing payment record not found.');
        if (tx.isVoided) throw new Error('This outgoing payment has already been voided.');

        const now = new Date().toISOString();
        tx.isVoided = true;
        tx.voidedAt = now;
        tx.voidedBy = actorName;
        tx.voidReason = voidReason;
        tx.updatedAt = now;
        project.updatedAt = now;

        state.auditLogs.unshift({
          id: `aud-out-void-${Date.now()}`,
          actorId,
          actorEmail: actorName,
          action: 'OUTGOING_PAYMENT_VOIDED',
          entityTable: 'projects',
          entityId: project.id,
          oldState: { outgoingPaymentId: tx.id, recipientName: tx.recipientName, amount: tx.amount },
          newState: { isVoided: true, voidReason },
          createdAt: now,
        });

        return project;
      },
      ['projects', 'auditLogs']
    );

    return NextResponse.json({ success: true, data: updatedProject }, { status: 200 });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/projects/[id]/outgoing-payments] PATCH error [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message || 'Failed to void outgoing payment.' },
      { status: classified.status }
    );
  }
}
