import { NextRequest, NextResponse } from 'next/server';
import { dbStore } from '@/lib/db/store';
import {
  classifyProjectColor,
  computeCommonScaffoldingAllocation,
  computeCustomerStatsFromProjects,
  computeProjectFinancialSummary,
} from '@/lib/formatters';
import { ReminderService } from '@/lib/services/reminder-service';
import { ScaffoldingPaymentMode, ScaffoldingPaymentTransaction } from '@/lib/schema';
import { classifyDbError } from '@/lib/db/postgres';
import { requireApiAuth } from '@/lib/auth/api-auth';

export const dynamic = 'force-dynamic';

const VALID_MODES = new Set<ScaffoldingPaymentMode>([
  'CASH',
  'UPI',
  'BANK_TRANSFER',
  'CHEQUE',
  'OTHER',
]);

function isBaseScaffoldingPayment(p: ScaffoldingPaymentTransaction): boolean {
  return !p.isReversed && (!p.chargeCategory || p.chargeCategory === 'SCAFFOLDING');
}

function recomputeProjectScaffoldingTotals(project: any, now: string) {
  const activeBasePayments = (project.scaffoldingPayments || []).filter(isBaseScaffoldingPayment);

  if (Array.isArray(project.scaffoldingItems) && project.scaffoldingItems.length > 0) {
    for (const item of project.scaffoldingItems) {
      const itemTxSum = activeBasePayments
        .filter((p: ScaffoldingPaymentTransaction) => p.scaffoldingId === item.id)
        .reduce((sum: number, p: ScaffoldingPaymentTransaction) => sum + (Number(p.amount) || 0), 0);
      item.receivedAmount = Math.round(itemTxSum * 100) / 100;
      item.balanceAmount = Math.max(
        0,
        Math.round(((Number(item.amount) || 0) - item.receivedAmount) * 100) / 100
      );
      item.updatedAt = now;
    }
  }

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
  return summary;
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { permission: 'BILLING_RECORD_PAYMENT' });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await req.json();

    const scaffoldingId = String(body.scaffoldingId || '').trim();
    const paymentDate = String(body.paymentDate || '').trim();
    const amount = Math.round((Number(body.amount) || 0) * 100) / 100;
    const rawMode = String(body.paymentMode || 'CASH').toUpperCase() as ScaffoldingPaymentMode;
    const paymentMode: ScaffoldingPaymentMode = VALID_MODES.has(rawMode) ? rawMode : 'OTHER';
    const transactionReference = body.transactionReference ? String(body.transactionReference).trim() : undefined;
    const remarks = body.remarks ? String(body.remarks).trim() : undefined;
    const clientRequestId = body.clientRequestId ? String(body.clientRequestId).trim() : undefined;
    const actorId = auth.user.id;
    const actorName = auth.user.fullName;
    const receivedByName = String(body.receivedByName || '').trim() || actorName;

    if (!scaffoldingId) {
      return NextResponse.json(
        { success: false, error: 'Please select a Scaffolding unit for this payment.' },
        { status: 400 }
      );
    }
    if (!paymentDate) {
      return NextResponse.json(
        { success: false, error: 'Payment Date is required.' },
        { status: 400 }
      );
    }
    if (isNaN(amount) || amount <= 0) {
      return NextResponse.json(
        { success: false, error: 'Payment Amount must be greater than ₹0.' },
        { status: 400 }
      );
    }

    const updatedProject = await dbStore.transaction(async (state) => {
      const project = state.projects.find((p) => p.id === id || p.projectCode === id);
      if (!project) throw new Error('Project not found.');

      if (!project.scaffoldingPayments) project.scaffoldingPayments = [];

      if (clientRequestId) {
        const dup = project.scaffoldingPayments.find((p) => p.clientRequestId === clientRequestId);
        if (dup) return project;
      }

      const items = project.scaffoldingItems || [];
      const now = new Date().toISOString();

      if (scaffoldingId === 'PROJECT_GENERAL' || items.length === 0) {
        // Preserve any pre-existing lump-sum received amount before adding transaction entries
        if (project.scaffoldingPayments.length === 0 && project.openingPaymentReceived === undefined) {
          project.openingPaymentReceived = Math.max(
            0,
            Math.round((Number(project.paymentReceived ?? project.advancePaidAmount ?? 0)) * 100) / 100
          );
        }

        const preSummary = computeProjectFinancialSummary(project);
        if (preSummary.totalAgreedAmount > 0 && amount > preSummary.totalBalance + 0.01) {
          throw new Error(
            `Payment ₹${amount.toLocaleString('en-IN')} exceeds remaining project balance ₹${preSummary.totalBalance.toLocaleString('en-IN')}.`
          );
        }

        const tx: ScaffoldingPaymentTransaction = {
          id: `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          projectId: project.id,
          scaffoldingId: 'PROJECT_GENERAL',
          scaffoldingNumber: 0,
          scaffoldingLabel: 'Project Payment',
          chargeCategory: 'SCAFFOLDING',
          paymentDate,
          amount,
          paymentMode,
          transactionReference,
          remarks,
          clientRequestId,
          receivedByName,
          recordedById: actorId,
          recordedByName: actorName,
          createdAt: now,
        };

        project.scaffoldingPayments.unshift(tx);
        const summary = recomputeProjectScaffoldingTotals(project, now);

        const customer = state.customers.find((c) => c.id === project.customerId);
        if (customer) {
          const stats = computeCustomerStatsFromProjects(customer.id, state.projects);
          customer.outstandingBalance = stats.outstandingBalance;
          customer.activeRentalsCount = stats.activeRentalsCount;
          customer.updatedAt = now;
        }

        ReminderService.syncProjectPaymentReminderInState(state, project);

        state.activityEvents.unshift({
          id: `act-${Date.now()}`,
          projectId: project.id,
          eventType: 'SCAFFOLDING_PAYMENT_RECORDED',
          eventTitle: 'Financial – Payment Received',
          eventDescription: `Payment of ₹${amount.toLocaleString('en-IN')} received through ${paymentMode.replace(/_/g, ' ')}. Project Balance: ₹${summary.totalBalance.toLocaleString('en-IN')}.`,
          actorId,
          actorName,
          createdAt: now,
        });

        state.auditLogs.unshift({
          id: `aud-${Date.now()}`,
          actorId,
          actorEmail: actorName,
          action: 'SCAFFOLDING_PAYMENT_RECORDED',
          entityTable: 'projects',
          entityId: project.id,
          oldState: {
            projectTotalBalance: preSummary.totalBalance,
            projectTotalReceived: preSummary.totalReceived,
          },
          newState: {
            paymentId: tx.id,
            scaffoldingLabel: 'Project Payment',
            amount,
            paymentDate,
            paymentMode,
            transactionReference,
            projectTotalReceived: summary.totalReceived,
            projectTotalBalance: summary.totalBalance,
          },
          createdAt: now,
        });

        return project;
      }

      if (scaffoldingId === 'ALL_SCAFFOLDING' || scaffoldingId === 'COMMON_ALL') {
        if (items.length === 0) {
          throw new Error('No scaffolding units found on this project.');
        }

        const itemBalances = items.map((s) => {
          const curRec = (project.scaffoldingPayments || [])
            .filter((p) => isBaseScaffoldingPayment(p) && p.scaffoldingId === s.id)
            .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
          return {
            id: s.id,
            scaffoldingNumber: s.scaffoldingNumber,
            label: s.label,
            amount: Number(s.amount) || 0,
            receivedAmount: Math.round(curRec * 100) / 100,
          };
        });

        const dist = computeCommonScaffoldingAllocation(itemBalances, amount);
        if (dist.totalEligibleBalance <= 0) {
          throw new Error('All scaffolding units already have ₹0 outstanding balance.');
        }
        if (dist.exceedsMax) {
          throw new Error(
            `Payment ₹${amount.toLocaleString('en-IN')} exceeds combined scaffolding outstanding balance ₹${dist.totalEligibleBalance.toLocaleString('en-IN')}. Maximum collectible amount is ₹${dist.totalEligibleBalance.toLocaleString('en-IN')}.`
          );
        }

        const parentPaymentId = `cpay-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const allocatedRows = dist.allocations.filter((a) => a.allocatedAmount > 0);

        for (let idx = allocatedRows.length - 1; idx >= 0; idx--) {
          const alloc = allocatedRows[idx];
          const tx: ScaffoldingPaymentTransaction = {
            id: `pay-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
            projectId: project.id,
            scaffoldingId: alloc.scaffoldingId,
            scaffoldingNumber: alloc.scaffoldingNumber,
            scaffoldingLabel: alloc.scaffoldingLabel,
            chargeCategory: 'SCAFFOLDING',
            parentPaymentId,
            isCommonPayment: true,
            commonPaymentTotal: amount,
            paymentDate,
            amount: alloc.allocatedAmount,
            paymentMode,
            transactionReference,
            remarks: remarks
              ? `${remarks} (Common Payment: ₹${amount.toLocaleString('en-IN')})`
              : `Common Payment allocation (Total: ₹${amount.toLocaleString('en-IN')})`,
            clientRequestId,
            receivedByName,
            recordedById: actorId,
            recordedByName: actorName,
            createdAt: now,
          };
          project.scaffoldingPayments.unshift(tx);
        }

        const summary = recomputeProjectScaffoldingTotals(project, now);

        const customer = state.customers.find((c) => c.id === project.customerId);
        if (customer) {
          const stats = computeCustomerStatsFromProjects(customer.id, state.projects);
          customer.outstandingBalance = stats.outstandingBalance;
          customer.activeRentalsCount = stats.activeRentalsCount;
          customer.updatedAt = now;
        }

        ReminderService.syncProjectPaymentReminderInState(state, project);

        const allocSummaryText = allocatedRows
          .map((a) => `${a.scaffoldingLabel}: ₹${a.allocatedAmount.toLocaleString('en-IN')}`)
          .join(', ');

        state.activityEvents.unshift({
          id: `act-${Date.now()}`,
          projectId: project.id,
          eventType: 'SCAFFOLDING_PAYMENT_RECORDED',
          eventTitle: 'Common Scaffolding Payment Recorded',
          eventDescription: `Received ₹${amount.toLocaleString('en-IN')} (${paymentMode}) distributed across scaffoldings: ${allocSummaryText}. Project Balance: ₹${summary.totalBalance.toLocaleString('en-IN')}.`,
          actorId,
          actorName,
          createdAt: now,
        });

        state.auditLogs.unshift({
          id: `aud-${Date.now()}`,
          actorId,
          actorEmail: actorName,
          action: 'COMMON_SCAFFOLDING_PAYMENT_RECORDED',
          entityTable: 'projects',
          entityId: project.id,
          newState: {
            parentPaymentId,
            totalAmount: amount,
            paymentMode,
            allocations: allocatedRows,
            projectTotalBalance: summary.totalBalance,
          },
          createdAt: now,
        });

        return project;
      }

      const targetScaffolding = items.find((s) => s.id === scaffoldingId);
      if (!targetScaffolding) {
        throw new Error('Selected scaffolding unit not found on this project.');
      }

      const currentReceived = (project.scaffoldingPayments || [])
        .filter((p) => isBaseScaffoldingPayment(p) && p.scaffoldingId === targetScaffolding.id)
        .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
      const remainingOnScaffolding = Math.max(
        0,
        Math.round(((Number(targetScaffolding.amount) || 0) - currentReceived) * 100) / 100
      );

      if (amount > remainingOnScaffolding + 0.01) {
        throw new Error(
          `Payment ₹${amount.toLocaleString('en-IN')} exceeds remaining balance ₹${remainingOnScaffolding.toLocaleString('en-IN')} on ${targetScaffolding.label}.`
        );
      }

      const tx: ScaffoldingPaymentTransaction = {
        id: `pay-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        projectId: project.id,
        scaffoldingId: targetScaffolding.id,
        scaffoldingNumber: targetScaffolding.scaffoldingNumber,
        scaffoldingLabel: targetScaffolding.label,
        chargeCategory: 'SCAFFOLDING',
        paymentDate,
        amount,
        paymentMode,
        transactionReference,
        remarks,
        clientRequestId,
        receivedByName,
        recordedById: actorId,
        recordedByName: actorName,
        createdAt: now,
      };

      project.scaffoldingPayments.unshift(tx);
      const summary = recomputeProjectScaffoldingTotals(project, now);

      const customer = state.customers.find((c) => c.id === project.customerId);
      if (customer) {
        const stats = computeCustomerStatsFromProjects(customer.id, state.projects);
        customer.outstandingBalance = stats.outstandingBalance;
        customer.activeRentalsCount = stats.activeRentalsCount;
        customer.updatedAt = now;
      }

      ReminderService.syncProjectPaymentReminderInState(state, project);

      state.activityEvents.unshift({
        id: `act-${Date.now()}`,
        projectId: project.id,
        eventType: 'SCAFFOLDING_PAYMENT_RECORDED',
        eventTitle: 'Scaffolding Payment Recorded',
        eventDescription: `Received ₹${amount.toLocaleString('en-IN')} against ${targetScaffolding.label} (${paymentMode}). Project Balance: ₹${summary.totalBalance.toLocaleString('en-IN')}.`,
        actorId,
        actorName,
        createdAt: now,
      });

      state.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        actorId,
        actorEmail: actorName,
        action: 'SCAFFOLDING_PAYMENT_RECORDED',
        entityTable: 'projects',
        entityId: project.id,
        newState: {
          paymentId: tx.id,
          scaffoldingLabel: targetScaffolding.label,
          amount,
          paymentMode,
          projectTotalBalance: summary.totalBalance,
        },
        createdAt: now,
      });

      return project;
    });

    return NextResponse.json({ success: true, data: updatedProject }, { status: 201 });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/projects/[id]/payments] POST error [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message || 'Failed to record payment.' },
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
    const paymentId = String(body.paymentId || '').trim();
    const reversalReason = String(body.reversalReason || 'Payment entry reversed by authorized user').trim();
    const actorId = auth.user.id;
    const actorName = auth.user.fullName;

    if (!paymentId) {
      return NextResponse.json({ success: false, error: 'paymentId is required.' }, { status: 400 });
    }

    const updatedProject = await dbStore.transaction(async (state) => {
      const project = state.projects.find((p) => p.id === id || p.projectCode === id);
      if (!project) throw new Error('Project not found.');
      const tx = (project.scaffoldingPayments || []).find((p) => p.id === paymentId);
      if (!tx) throw new Error('Payment transaction not found.');
      if (tx.isReversed) throw new Error('This payment entry has already been reversed.');

      const now = new Date().toISOString();
      tx.isReversed = true;
      tx.reversedAt = now;
      tx.reversedBy = actorName;
      tx.reversalReason = reversalReason;

      const summary = recomputeProjectScaffoldingTotals(project, now);

      const customer = state.customers.find((c) => c.id === project.customerId);
      if (customer) {
        const stats = computeCustomerStatsFromProjects(customer.id, state.projects);
        customer.outstandingBalance = stats.outstandingBalance;
        customer.updatedAt = now;
      }

      state.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        actorId,
        actorEmail: actorName,
        action: 'SCAFFOLDING_PAYMENT_REVERSED',
        entityTable: 'projects',
        entityId: project.id,
        oldState: { paymentId: tx.id, amount: tx.amount, scaffoldingLabel: tx.scaffoldingLabel },
        newState: { reversed: true, reason: reversalReason, projectTotalBalance: summary.totalBalance },
        createdAt: now,
      });

      return project;
    });

    return NextResponse.json({ success: true, data: updatedProject }, { status: 200 });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/projects/[id]/payments] PATCH error [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message || 'Failed to reverse payment.' },
      { status: classified.status }
    );
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireApiAuth(req, { permission: 'BILLING_RECORD_PAYMENT' });
    if (!auth.ok) return auth.response;

    const { id } = await params;
    const body = await req.json();

    const paymentId = String(body.paymentId || '').trim();
    const paymentDate = String(body.paymentDate || '').trim();
    const amount = Math.round((Number(body.amount) || 0) * 100) / 100;
    const rawMode = String(body.paymentMode || 'CASH').toUpperCase() as ScaffoldingPaymentMode;
    const paymentMode: ScaffoldingPaymentMode = VALID_MODES.has(rawMode) ? rawMode : 'OTHER';
    const transactionReference = body.transactionReference
      ? String(body.transactionReference).trim()
      : undefined;
    const remarks = body.remarks ? String(body.remarks).trim() : undefined;
    const receivedByName = String(body.receivedByName || '').trim();
    const editReason = String(body.editReason || '').trim();

    if (!paymentId) {
      return NextResponse.json({ success: false, error: 'paymentId is required.' }, { status: 400 });
    }
    if (!paymentDate || isNaN(Date.parse(paymentDate))) {
      return NextResponse.json({ success: false, error: 'A valid Payment Date is required.' }, { status: 400 });
    }
    if (isNaN(amount) || amount <= 0) {
      return NextResponse.json({ success: false, error: 'Amount Received must be greater than ₹0.' }, { status: 400 });
    }
    if (!receivedByName) {
      return NextResponse.json({ success: false, error: 'Received By is required.' }, { status: 400 });
    }
    if (!editReason) {
      return NextResponse.json({ success: false, error: 'Reason for editing is required.' }, { status: 400 });
    }

    const updatedProject = await dbStore.transaction(
      async (state) => {
        const project = state.projects.find((p) => p.id === id || p.projectCode === id);
        if (!project) {
          throw new Error('Project not found.');
        }

        const tx = (project.scaffoldingPayments || []).find((p) => p.id === paymentId);
        if (!tx) {
          throw new Error('Payment transaction not found.');
        }
        if (tx.isReversed) {
          throw new Error(
            'Reversed payment transactions cannot be edited. Please use the appropriate correction workflow.'
          );
        }
        if (tx.isLegacy || tx.paymentMode === ('LEGACY' as any)) {
          throw new Error('Legacy historical payment records cannot be edited directly.');
        }

        const now = new Date().toISOString();
        const previousState = {
          paymentDate: tx.paymentDate,
          amount: tx.amount,
          paymentMode: tx.paymentMode,
          transactionReference: tx.transactionReference || null,
          remarks: tx.remarks || null,
          receivedByName: tx.receivedByName || tx.recordedByName,
        };

        const oldAmount = Number(tx.amount) || 0;
        const delta = Math.round((amount - oldAmount) * 100) / 100;

        // Validate unit/project balance limits before mutating
        if ((!tx.chargeCategory || tx.chargeCategory === 'SCAFFOLDING') && tx.scaffoldingId !== 'PROJECT_GENERAL') {
          const item = (project.scaffoldingItems || []).find((s) => s.id === tx.scaffoldingId);
          if (item) {
            const otherActiveSum = (project.scaffoldingPayments || [])
              .filter(
                (p) =>
                  p.id !== tx.id &&
                  !p.isReversed &&
                  (!p.chargeCategory || p.chargeCategory === 'SCAFFOLDING') &&
                  p.scaffoldingId === tx.scaffoldingId
              )
              .reduce((s, p) => s + (Number(p.amount) || 0), 0);
            if (Math.round((otherActiveSum + amount) * 100) / 100 > (Number(item.amount) || 0) + 0.01) {
              throw new Error(
                `Updated amount exceeds agreed balance for ${item.label} (max allowed: ₹${Math.max(0, Math.round(((Number(item.amount) || 0) - otherActiveSum) * 100) / 100).toLocaleString('en-IN')}).`
              );
            }
          }
        } else if (tx.chargeCategory === 'BUFFER_PERIOD' && tx.bufferRecordId) {
          const buf = (project.bufferHistory || []).find((b) => b.id === tx.bufferRecordId);
          if (buf) {
            const nextPaid = Math.round(((Number(buf.paidAmount) || 0) + delta) * 100) / 100;
            if (nextPaid < 0 || nextPaid > (Number(buf.chargeAmount) || 0) + 0.01) {
              throw new Error('Updated amount exceeds buffer period charge.');
            }
            buf.paidAmount = nextPaid;
            buf.balanceAmount = Math.max(0, Math.round(((Number(buf.chargeAmount) || 0) - nextPaid) * 100) / 100);
            buf.paymentStatus = nextPaid <= 0 ? 'UNPAID' : buf.balanceAmount <= 0 ? 'PAID' : 'PARTIALLY_PAID';
          }
        } else if (tx.chargeCategory === 'EXTEND_RENTAL' && tx.extensionRecordId) {
          const ext = (project.rentalExtensionHistory || []).find((r) => r.id === tx.extensionRecordId);
          if (ext) {
            const nextPaid = Math.round(((Number(ext.paidAmount) || 0) + delta) * 100) / 100;
            if (nextPaid < 0 || nextPaid > (Number(ext.chargeAmount) || 0) + 0.01) {
              throw new Error('Updated amount exceeds extra rental charge.');
            }
            ext.paidAmount = nextPaid;
            ext.balanceAmount = Math.max(0, Math.round(((Number(ext.chargeAmount) || 0) - nextPaid) * 100) / 100);
            ext.paymentStatus = nextPaid <= 0 ? 'UNPAID' : ext.balanceAmount <= 0 ? 'PAID' : 'PARTIALLY_PAID';
          }
        }

        // Update only editable fields; preserve id, recordedById, recordedByName, createdAt
        tx.paymentDate = paymentDate;
        tx.amount = amount;
        tx.paymentMode = paymentMode;
        tx.transactionReference = transactionReference;
        tx.remarks = remarks;
        tx.receivedByName = receivedByName;

        const summary = recomputeProjectScaffoldingTotals(project, now);

        const customer = state.customers.find((c) => c.id === project.customerId);
        if (customer) {
          const stats = computeCustomerStatsFromProjects(customer.id, state.projects);
          customer.outstandingBalance = stats.outstandingBalance;
          customer.activeRentalsCount = stats.activeRentalsCount;
          customer.updatedAt = now;
        }

        ReminderService.syncProjectPaymentReminderInState(state, project);

        const updatedValues = {
          paymentDate: tx.paymentDate,
          amount: tx.amount,
          paymentMode: tx.paymentMode,
          transactionReference: tx.transactionReference || null,
          remarks: tx.remarks || null,
          receivedByName: tx.receivedByName,
        };

        state.activityEvents.unshift({
          id: `act-pay-edit-${Date.now()}`,
          projectId: project.id,
          eventType: 'SCAFFOLDING_PAYMENT_EDITED',
          eventTitle: 'Payment Transaction Edited',
          eventDescription: `Payment ${tx.id} updated (₹${oldAmount.toLocaleString('en-IN')} → ₹${amount.toLocaleString('en-IN')}, Received By: ${receivedByName}). Reason: ${editReason}`,
          actorId: auth.user.id,
          actorName: auth.user.fullName,
          actorRole: auth.user.role,
          metadata: {
            paymentId: tx.id,
            editReason,
            previousState,
            updatedValues,
          },
          createdAt: now,
        });

        state.auditLogs.unshift({
          id: `aud-pay-edit-${Date.now()}`,
          actorId: auth.user.id,
          actorEmail: auth.user.fullName,
          actorRole: auth.user.role,
          action: 'SCAFFOLDING_PAYMENT_EDITED',
          entityTable: 'projects',
          entityId: project.id,
          oldState: { paymentId: tx.id, ...previousState },
          newState: { paymentId: tx.id, ...updatedValues, editReason, projectTotalBalance: summary.totalBalance },
          createdAt: now,
        });

        return project;
      },
      ['projects', 'customers', 'notifications', 'activityEvents', 'auditLogs']
    );

    return NextResponse.json({ success: true, data: updatedProject }, { status: 200 });
  } catch (error: any) {
    const classified = classifyDbError(error);
    console.error(`[API /api/projects/[id]/payments] PUT error [${classified.code}]:`, classified.message);
    return NextResponse.json(
      { success: false, code: classified.code, error: classified.message || 'Failed to update payment.' },
      { status: classified.isDbError ? classified.status : 400 }
    );
  }
}


