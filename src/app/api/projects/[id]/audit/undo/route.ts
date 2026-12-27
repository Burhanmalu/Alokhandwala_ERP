import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import { classifyDbError } from '@/lib/db/postgres';
import { requireApiAuth } from '@/lib/auth/api-auth';
import {
  classifyProjectColor,
  computeCustomerStatsFromProjects,
  computeProjectFinancialSummary,
} from '@/lib/formatters';

export const dynamic = 'force-dynamic';

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { roles: ['ADMIN', 'ACCOUNTANT'] });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await req.json();
    const eventId = String(body.eventId || '').trim();
    const undoTargetType = String(body.undoTargetType || '').trim().toUpperCase();
    const undoTargetId = String(body.undoTargetId || '').trim();
    const reason = String(body.reason || '').trim();

    if (!undoTargetType || !undoTargetId) {
      return NextResponse.json(
        { success: false, error: 'undoTargetType and undoTargetId are required.' },
        { status: 400 }
      );
    }
    if (!reason) {
      return NextResponse.json(
        { success: false, error: 'A reason is required to undo an audit event.' },
        { status: 400 }
      );
    }

    if (undoTargetType !== 'PAYMENT' && auth.user.role !== 'ADMIN') {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Only Admin can undo rental extensions or buffer periods.' },
        { status: 403 }
      );
    }

    const updatedProject = await dbStore.transaction(
      async (state) => {
        const project = state.projects.find((p) => p.id === id || p.projectCode === id);
        if (!project) {
          throw new Error('Project not found.');
        }

        if (project.status === 'CLOSED' || project.dismantleStatus === 'COMPLETED') {
          throw new Error(
            'Completed physical dismantling or permanently closed projects cannot be undone automatically.'
          );
        }

        const now = new Date().toISOString();
        let undoTitle = 'Undo — Project Action';
        let undoDescription = '';

        if (undoTargetType === 'EXTRA_RENTAL') {
          const hist = project.rentalExtensionHistory || [];
          const rec = hist.find((r) => r.id === undoTargetId);
          if (!rec) throw new Error('Rental extension record not found.');
          if (rec.isReversed) throw new Error('This rental extension has already been undone.');
          if ((Number(rec.paidAmount) || 0) > 0) {
            throw new Error(
              'Paid rental extension cannot be undone directly. Please reverse the associated payment first.'
            );
          }

          rec.isReversed = true;
          rec.reversedAt = now;
          rec.reversedById = auth.user.id;
          rec.reversedByName = auth.user.fullName;
          rec.reversalReason = reason;
          rec.reversedEventId = eventId || `audit-ext-${rec.id}`;

          const item = (project.scaffoldingItems || []).find((s) => s.id === rec.scaffoldingId);
          if (item) {
            item.currentRemovalDate = rec.previousRemovalDate;
            item.extraRentalDays = Math.max(0, (item.extraRentalDays || 0) - (rec.effectiveDays || 0));
            if (rec.extensionType === 'MONTHS') {
              item.extraRentalMonths = Math.max(0, (item.extraRentalMonths || 0) - (rec.extensionValue || 0));
            }
            item.extraRentalCharges = Math.max(
              0,
              round2((item.extraRentalCharges || 0) - (Number(rec.chargeAmount) || 0))
            );
            item.rentalBalanceAmount = Math.max(
              0,
              round2((item.extraRentalCharges || 0) - (item.rentalPaidAmount || 0))
            );
            item.updatedAt = now;
          }

          const activeExts = hist.filter((r) => !r.isReversed);
          project.extensionChargesTotal = round2(
            activeExts.reduce((sum, r) => sum + (Number(r.chargeAmount) || 0), 0)
          );
          if (rec.previousRemovalDate) {
            project.removalDate = rec.previousRemovalDate;
          }

          undoTitle = 'Undo — Extra Rental Extension';
          undoDescription = `Reversed ${rec.scaffoldingLabel} extension (${rec.previousRemovalDate} → ${rec.newRemovalDate}). Reason: ${reason}`;
        } else if (undoTargetType === 'BUFFER_PERIOD') {
          const hist = project.bufferHistory || [];
          const rec = hist.find((b) => b.id === undoTargetId);
          if (!rec) throw new Error('Buffer period record not found.');
          if (rec.isReversed) throw new Error('This buffer period has already been undone.');
          if ((Number(rec.paidAmount) || 0) > 0) {
            throw new Error(
              'Paid buffer period cannot be undone directly. Please reverse the associated payment first.'
            );
          }

          rec.isReversed = true;
          rec.reversedAt = now;
          rec.reversedById = auth.user.id;
          rec.reversedByName = auth.user.fullName;
          rec.reversalReason = reason;
          rec.reversedEventId = eventId || `audit-buf-${rec.id}`;

          const item = (project.scaffoldingItems || []).find((s) => s.id === rec.scaffoldingId);
          if (item) {
            item.currentRemovalDate = rec.previousRemovalDate;
            item.bufferDays = Math.max(0, (item.bufferDays || 0) - (rec.bufferDays || 0));
            item.bufferCharges = Math.max(
              0,
              round2((item.bufferCharges || 0) - (Number(rec.chargeAmount) || 0))
            );
            item.bufferBalanceAmount = Math.max(
              0,
              round2((item.bufferCharges || 0) - (item.bufferPaidAmount || 0))
            );
            item.updatedAt = now;
          }

          const activeBufs = hist.filter((b) => !b.isReversed);
          project.bufferChargesTotal = round2(
            activeBufs.reduce((sum, b) => sum + (Number(b.chargeAmount) || 0), 0)
          );
          if (activeBufs.length === 0 && project.status === 'BUFFER_PERIOD') {
            project.status = (project.rentalExtensionHistory || []).some((e) => !e.isReversed)
              ? 'EXTENDED'
              : 'ACTIVE_RENTAL';
          }
          if (rec.previousRemovalDate) {
            project.removalDate = rec.previousRemovalDate;
          }

          undoTitle = 'Undo — Buffer Period Activation';
          undoDescription = `Reversed ${rec.scaffoldingLabel} buffer (${rec.bufferDays}d: ${rec.previousRemovalDate} → ${rec.newRemovalDate}). Reason: ${reason}`;
        } else if (undoTargetType === 'PAYMENT') {
          const tx = (project.scaffoldingPayments || []).find((p) => p.id === undoTargetId);
          if (!tx) throw new Error('Payment transaction not found.');
          if (tx.isReversed) throw new Error('This payment has already been reversed.');
          if (tx.isLegacy || tx.paymentMode === ('LEGACY' as any)) {
            throw new Error('Legacy historical payment record cannot be undone automatically.');
          }

          tx.isReversed = true;
          tx.reversedAt = now;
          tx.reversedBy = auth.user.fullName;
          tx.reversalReason = reason;

          const activeBase = (project.scaffoldingPayments || []).filter(
            (p) => !p.isReversed && (!p.chargeCategory || p.chargeCategory === 'SCAFFOLDING')
          );
          for (const item of project.scaffoldingItems || []) {
            const txSum = activeBase
              .filter((p) => p.scaffoldingId === item.id)
              .reduce((s, p) => s + (Number(p.amount) || 0), 0);
            item.receivedAmount = round2(txSum);
            item.balanceAmount = Math.max(0, round2((Number(item.amount) || 0) - item.receivedAmount));
            item.updatedAt = now;
          }

          undoTitle = 'Undo — Payment Reversed';
          undoDescription = `Reversed payment of ₹${Number(tx.amount).toLocaleString('en-IN')} (${tx.scaffoldingLabel}). Reason: ${reason}`;
        } else {
          throw new Error(`Unsupported undo target type: ${undoTargetType}`);
        }

        // Recalculate project-level financial totals and colour classification
        const summary = computeProjectFinancialSummary(project);
        project.totalAmount = summary.totalAgreedAmount;
        project.agreedProjectPrice = summary.totalAgreedAmount;
        project.paymentReceived = summary.totalReceived;
        project.advancePaidAmount = summary.totalReceived;
        project.balanceAmount = summary.totalBalance;
        project.completionDueAmount = summary.totalBalance;
        project.paymentStatus =
          summary.totalReceived <= 0
            ? 'UNPAID'
            : summary.totalBalance <= 0
            ? 'PAID'
            : 'PARTIALLY_PAID';
        project.projectColor = classifyProjectColor(project).color;
        project.updatedAt = now;

        const customer = state.customers.find((c) => c.id === project.customerId);
        if (customer) {
          const stats = computeCustomerStatsFromProjects(customer.id, state.projects);
          customer.outstandingBalance = stats.outstandingBalance;
          customer.activeRentalsCount = stats.activeRentalsCount;
          customer.updatedAt = now;
        }

        // Preserve original history & append linked Undo event
        state.activityEvents.unshift({
          id: `act-undo-${Date.now()}`,
          projectId: project.id,
          eventType: 'AUDIT_UNDO',
          eventTitle: undoTitle,
          eventDescription: undoDescription,
          actorId: auth.user.id,
          actorName: auth.user.fullName,
          actorRole: auth.user.role,
          metadata: {
            reversedEventId: eventId,
            undoTargetType,
            undoTargetId,
            reason,
          },
          createdAt: now,
        });

        state.auditLogs.unshift({
          id: `aud-undo-${Date.now()}`,
          actorId: auth.user.id,
          actorEmail: auth.user.fullName,
          actorRole: auth.user.role,
          action: 'PROJECT_AUDIT_UNDO',
          entityTable: 'projects',
          entityId: project.id,
          newState: {
            reversedEventId: eventId,
            undoTargetType,
            undoTargetId,
            reason,
            projectTotalAgreed: summary.totalAgreedAmount,
            projectTotalBalance: summary.totalBalance,
          },
          createdAt: now,
        });

        return project;
      },
      ['projects', 'customers', 'activityEvents', 'auditLogs']
    );

    return NextResponse.json({ success: true, data: updatedProject }, { status: 200 });
  } catch (error: any) {
    const classified = classifyDbError(error);
    const msg = error?.message || classified.message || 'Failed to undo audit event.';
    const status = msg.includes('already been') ? 409 : classified.isDbError ? classified.status : 400;
    return NextResponse.json({ success: false, error: msg }, { status });
  }
}
