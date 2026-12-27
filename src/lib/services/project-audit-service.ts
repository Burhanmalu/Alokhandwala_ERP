import { DatabaseState } from '@/lib/db/store';
import { formatDate, formatINR, toDateOnlyString } from '@/lib/formatters';

export type ProjectAuditCategory =
  | 'PROJECT'
  | 'QUOTATION'
  | 'PAYMENT'
  | 'BUFFER_PERIOD'
  | 'EXTRA_RENTAL'
  | 'INSTALLATION'
  | 'CHALLAN'
  | 'DISMANTLING'
  | 'STATUS_UPDATE'
  | 'GENERAL';

export interface ProjectAuditEventItem {
  id: string;
  projectId: string;
  category: ProjectAuditCategory;
  eventType: string;
  title: string;
  description: string;
  eventAt: string;
  eventDate: string;
  amount?: number;
  actorName?: string;
  scaffoldingLabel?: string;
  reference?: string;
  previousValue?: string;
  newValue?: string;
  isReconstructed?: boolean;
  canUndo?: boolean;
  undoBlockedReason?: string;
  undoTargetType?: 'EXTRA_RENTAL' | 'BUFFER_PERIOD' | 'PAYMENT';
  undoTargetId?: string;
  isReversed?: boolean;
  reversedByName?: string;
  reversedAt?: string;
  reversalReason?: string;
  allocations?: Array<{
    scaffoldingId: string;
    scaffoldingLabel: string;
    previousBalance: number;
    allocatedAmount: number;
    newBalance: number;
    parentPaymentId?: string;
  }>;
  details?: Array<{ label: string; value: string }>;
}

const DEDUPED_ACTIVITY_TYPES = new Set([
  'PROJECT_CREATED',
  'CREATE_PROJECT',
  'INSPECTION_SUBMITTED',
  'SCAFFOLDING_PAYMENT_RECORDED',
  'BUFFER_PERIOD_APPLIED',
  'BUFFER_APPROVED',
  'RENTAL_EXTENDED',
  'CHALLAN_CREATED',
  'CHALLAN_UPDATED',
  'CHALLAN_RETURNED',
  'CHALLAN_CLOSED',
]);

const DEDUPED_AUDIT_ACTIONS = new Set([
  'PROJECT_CREATED',
  'CREATE_PROJECT',
  'INSPECTION_SUBMITTED',
  'SCAFFOLDING_PAYMENT_RECORDED',
  'COMMON_SCAFFOLDING_PAYMENT_RECORDED',
  'SCAFFOLDING_PAYMENT_REVERSED',
  'BUFFER_PERIOD_APPLIED',
  'BUFFER_PERIOD_ACTIVATED',
  'RENTAL_EXTENDED',
  'CHALLAN_CREATED',
  'CHALLAN_UPDATED',
  'CHALLAN_RETURNED',
  'CHALLAN_CLOSED',
]);

function safeIso(raw?: string | null, fallback?: string): string {
  if (!raw) return fallback || new Date().toISOString();
  const d = new Date(raw);
  if (!isNaN(d.getTime())) return d.toISOString();
  return fallback || new Date().toISOString();
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export class ProjectAuditService {
  public static buildProjectTimeline(
    state: DatabaseState,
    projectId: string
  ): ProjectAuditEventItem[] {
    const project = state.projects.find(
      (p) => p.id === projectId || p.projectCode === projectId
    );
    if (!project) return [];

    const events: ProjectAuditEventItem[] = [];
    const projCreatedIso = safeIso(project.createdAt);

    // 1. Project Creation
    const creationAudit = (state.auditLogs || []).find(
      (a) => a.entityId === project.id && a.action === 'PROJECT_CREATED'
    );
    const creationAct = (state.activityEvents || []).find(
      (e) => e.projectId === project.id && e.eventType === 'PROJECT_CREATED'
    );
    const createdBy =
      creationAct?.actorName || creationAudit?.actorEmail || project.supervisorName || 'Authorized User';
    const scafItems = Array.isArray(project.scaffoldingItems) ? project.scaffoldingItems : [];
    const scafSummary = scafItems
      .map((s) => `${s.label || `Scaffolding ${s.scaffoldingNumber}`}: ${formatINR(s.amount || 0)}`)
      .join(', ');
    const initialAgreed =
      scafItems.length > 0
        ? round2(scafItems.reduce((sum, s) => sum + (Number(s.amount) || 0), 0))
        : Number(project.totalAmount ?? project.agreedProjectPrice ?? 0);

    events.push({
      id: `audit-proj-create-${project.id}`,
      projectId: project.id,
      category: 'PROJECT',
      eventType: 'PROJECT_CREATED',
      title: `Project Created (${project.projectCode})`,
      description: `Project initialized for ${project.customerName} at ${project.siteName || project.siteAddress || 'site'}.`,
      eventAt: projCreatedIso,
      eventDate: toDateOnlyString(projCreatedIso) || projCreatedIso.slice(0, 10),
      amount: initialAgreed,
      actorName: createdBy,
      isReconstructed: !creationAudit && !creationAct,
      details: [
        { label: 'Project ID', value: project.projectCode },
        { label: 'Customer', value: project.customerName },
        { label: 'Initial Status', value: project.status.replace(/_/g, ' ') },
        { label: 'Scaffolding Units', value: String(scafItems.length || project.scaffoldingCount || 0) },
        ...(scafSummary ? [{ label: 'Scaffolding Amounts', value: scafSummary }] : []),
        { label: 'Initial Agreed Amount', value: formatINR(initialAgreed, initialAgreed % 1 !== 0) },
      ],
    });

    // Quotation and Challan categories are excluded from PROJECT AUDIT display (records remain intact in DB)

    // 3. Payment & Collection History (from actual saved scaffoldingPayments)
    // Track individual scaffolding base balances AND project-level base balance separately
    const allPayments = Array.isArray(project.scaffoldingPayments)
      ? [...project.scaffoldingPayments]
      : [];
    const scafBaseAgreedMap = new Map<string, number>();
    const scafBasePaidMap = new Map<string, number>();
    for (const s of scafItems) {
      scafBaseAgreedMap.set(s.id, Math.max(0, Number(s.amount) || 0));
      scafBasePaidMap.set(s.id, 0);
    }
    const baseTotalAgreed = round2(
      scafItems.reduce((sum, s) => sum + Math.max(0, Number(s.amount) || 0), 0)
    );
    const chronological = [...allPayments].sort((a, b) =>
      safeIso(a.createdAt || a.paymentDate).localeCompare(safeIso(b.createdAt || b.paymentDate))
    );
    let runningProjectBasePaid = 0;

    // Group common payments by parentPaymentId while preserving chronological order
    const processedCommonParents = new Set<string>();

    for (const tx of chronological) {
      const txAt = safeIso(tx.createdAt || (tx.paymentDate ? `${tx.paymentDate}T00:00:00.000Z` : undefined));
      const isBase = !tx.chargeCategory || tx.chargeCategory === 'SCAFFOLDING';

      // If this is part of a Common Payment (multiple allocations sharing parentPaymentId), emit ONE parent event + allocation table
      if (isBase && tx.isCommonPayment && tx.parentPaymentId) {
        if (processedCommonParents.has(tx.parentPaymentId)) continue;
        processedCommonParents.add(tx.parentPaymentId);

        const groupTxs = chronological.filter(
          (g) => g.parentPaymentId === tx.parentPaymentId && (!g.chargeCategory || g.chargeCategory === 'SCAFFOLDING')
        );
        const projPrevOutstanding = Math.max(0, round2(baseTotalAgreed - runningProjectBasePaid));
        const allocations: NonNullable<ProjectAuditEventItem['allocations']> = [];
        let commonTotal = 0;

        for (const g of groupTxs) {
          const gAmt = Number(g.amount) || 0;
          const scafAgreed = scafBaseAgreedMap.get(g.scaffoldingId) ?? 0;
          const scafPrevPaid = scafBasePaidMap.get(g.scaffoldingId) ?? 0;
          const scafPrevBal = Math.max(0, round2(scafAgreed - scafPrevPaid));
          if (!g.isReversed) {
            scafBasePaidMap.set(g.scaffoldingId, round2(scafPrevPaid + gAmt));
            runningProjectBasePaid = round2(runningProjectBasePaid + gAmt);
            commonTotal = round2(commonTotal + gAmt);
          }
          const scafNewBal = Math.max(
            0,
            round2(scafAgreed - (scafBasePaidMap.get(g.scaffoldingId) ?? 0))
          );
          allocations.push({
            scaffoldingId: g.scaffoldingId,
            scaffoldingLabel: g.scaffoldingLabel,
            previousBalance: scafPrevBal,
            allocatedAmount: gAmt,
            newBalance: scafNewBal,
            parentPaymentId: tx.parentPaymentId,
          });
        }

        const displayTotal = Number(tx.commonPaymentTotal ?? commonTotal) || commonTotal;
        const projAfterOutstanding = Math.max(0, round2(baseTotalAgreed - runningProjectBasePaid));

        events.push({
          id: `audit-cpay-${tx.parentPaymentId}`,
          projectId: project.id,
          category: 'PAYMENT',
          eventType: 'COMMON_PAYMENT_RECEIVED',
          title: `Common Payment Received (${allocations.length} ${allocations.length === 1 ? 'Unit' : 'Units'})`,
          description: `₹${displayTotal.toLocaleString('en-IN')} (${tx.paymentMode?.replace(/_/g, ' ') || 'CASH'}) distributed across ${allocations.length} scaffolding unit(s)${tx.transactionReference ? ` · Ref: ${tx.transactionReference}` : ''}`,
          eventAt: txAt,
          eventDate: toDateOnlyString(tx.paymentDate || txAt) || txAt.slice(0, 10),
          amount: displayTotal,
          actorName: tx.recordedByName || 'Authorized User',
          reference: tx.transactionReference || tx.parentPaymentId,
          previousValue: `Project Outstanding: ${formatINR(projPrevOutstanding, projPrevOutstanding % 1 !== 0)}`,
          newValue: `Project Outstanding: ${formatINR(projAfterOutstanding, projAfterOutstanding % 1 !== 0)}`,
          allocations,
          details: [
            { label: 'Parent Payment ID', value: tx.parentPaymentId },
            { label: 'Total Payment', value: formatINR(displayTotal, displayTotal % 1 !== 0) },
            { label: 'Payment Date', value: formatDate(tx.paymentDate || txAt) },
            { label: 'Payment Mode', value: tx.paymentMode?.replace(/_/g, ' ') || 'CASH' },
            { label: 'Total Scaffolding Units', value: String(allocations.length) },
            { label: 'Remarks', value: tx.remarks || 'Common Payment Allocation' },
            { label: 'Project Total Agreed', value: formatINR(baseTotalAgreed, baseTotalAgreed % 1 !== 0) },
            { label: 'Project Total Received', value: formatINR(runningProjectBasePaid, runningProjectBasePaid % 1 !== 0) },
            { label: 'Project Total Outstanding', value: formatINR(projAfterOutstanding, projAfterOutstanding % 1 !== 0) },
          ],
        });
        continue;
      }

      const amt = Number(tx.amount) || 0;
      const isProjectGeneral = tx.scaffoldingId === 'PROJECT_GENERAL' || scafItems.length === 0;
      const openingPaid = Number((project as any).openingPaymentReceived ?? 0);
      const projAgreedTotal = Number(project.totalAmount ?? project.agreedProjectPrice ?? 0);
      const scafAgreed = isProjectGeneral ? projAgreedTotal : (scafBaseAgreedMap.get(tx.scaffoldingId) ?? 0);
      const scafPrevPaid = isProjectGeneral
        ? round2(openingPaid + runningProjectBasePaid)
        : (scafBasePaidMap.get(tx.scaffoldingId) ?? 0);
      const scafPrevOutstanding = isBase ? Math.max(0, round2(scafAgreed - scafPrevPaid)) : undefined;

      if (isBase && !tx.isReversed) {
        if (!isProjectGeneral) {
          scafBasePaidMap.set(tx.scaffoldingId, round2(scafPrevPaid + amt));
        }
        runningProjectBasePaid = round2(runningProjectBasePaid + amt);
      }

      const scafAfterOutstanding = isBase
        ? isProjectGeneral
          ? Math.max(0, round2(projAgreedTotal - round2(openingPaid + runningProjectBasePaid)))
          : Math.max(0, round2(scafAgreed - (scafBasePaidMap.get(tx.scaffoldingId) ?? 0)))
        : undefined;
      const isLegacyTx = Boolean((tx as any).isLegacy || tx.paymentMode === ('LEGACY' as any));
      const catLabel =
        isLegacyTx
          ? 'Legacy / Historical Payment'
          : isProjectGeneral
          ? 'Financial – Payment'
          : tx.chargeCategory === 'BUFFER_PERIOD'
          ? 'Buffer Payment'
          : tx.chargeCategory === 'EXTEND_RENTAL'
          ? 'Extra Rental Payment'
          : 'Scaffolding Payment';

      events.push({
        id: `audit-pay-${tx.id}`,
        projectId: project.id,
        category: 'PAYMENT',
        eventType: tx.isReversed ? 'PAYMENT_REVERSED' : isLegacyTx ? 'LEGACY_PAYMENT_MIGRATED' : 'PAYMENT_RECEIVED',
        title: tx.isReversed ? `${catLabel} Reversed` : isLegacyTx ? 'Legacy / Historical Payment' : `${catLabel} Received`,
        description: isLegacyTx
          ? `Legacy Record / Historical Payment — ${formatINR(amt, amt % 1 !== 0)} (cumulative received amount preserved)`
          : isProjectGeneral
          ? `Payment of ${formatINR(amt, amt % 1 !== 0)} received through ${tx.paymentMode?.replace(/_/g, ' ') || 'CASH'}.${tx.transactionReference ? ` Ref: ${tx.transactionReference}` : ''}`
          : `${tx.scaffoldingLabel} · ${tx.paymentMode?.replace(/_/g, ' ') || 'CASH'}${tx.transactionReference ? ` (Ref: ${tx.transactionReference})` : ''}`,
        eventAt: txAt,
        eventDate: toDateOnlyString(tx.paymentDate || txAt) || txAt.slice(0, 10),
        amount: amt,
        actorName: tx.recordedByName || 'Authorized User',
        scaffoldingLabel: tx.scaffoldingLabel,
        reference: tx.transactionReference,
        isReversed: Boolean(tx.isReversed),
        reversedByName: tx.reversedBy,
        reversedAt: tx.reversedAt,
        reversalReason: tx.reversalReason,
        canUndo:
          !tx.isReversed &&
          !isLegacyTx &&
          project.status !== 'CLOSED' &&
          project.dismantleStatus !== 'COMPLETED',
        undoBlockedReason: tx.isReversed
          ? 'Already reversed.'
          : isLegacyTx
          ? 'Legacy opening balance record cannot be undone automatically.'
          : project.status === 'CLOSED' || project.dismantleStatus === 'COMPLETED'
          ? 'Cannot undo on a dismantled/closed project.'
          : undefined,
        undoTargetType: !tx.isReversed && !isLegacyTx ? 'PAYMENT' : undefined,
        undoTargetId: !tx.isReversed && !isLegacyTx ? tx.id : undefined,
        previousValue:
          scafPrevOutstanding !== undefined
            ? formatINR(scafPrevOutstanding, scafPrevOutstanding % 1 !== 0)
            : undefined,
        newValue:
          scafAfterOutstanding !== undefined
            ? formatINR(scafAfterOutstanding, scafAfterOutstanding % 1 !== 0)
            : undefined,
        details: [
          { label: 'Scaffolding', value: tx.scaffoldingLabel },
          ...(tx.receivedByName ? [{ label: 'Received By', value: tx.receivedByName }] : []),
          { label: 'Recorded By', value: tx.recordedByName || 'Legacy Record' },
          { label: 'Payment Date', value: tx.paymentDate ? formatDate(tx.paymentDate) : 'Legacy Record (Date N/A)' },
          { label: 'Payment Mode', value: isLegacyTx ? 'Legacy Record' : tx.paymentMode?.replace(/_/g, ' ') || 'CASH' },
          ...(tx.transactionReference ? [{ label: 'Transaction Ref', value: tx.transactionReference }] : []),
          ...(tx.remarks ? [{ label: 'Remarks', value: tx.remarks }] : []),
          ...(scafPrevOutstanding !== undefined
            ? [
                {
                  label: `Previous Individual Balance (${tx.scaffoldingLabel})`,
                  value: formatINR(scafPrevOutstanding, scafPrevOutstanding % 1 !== 0),
                },
              ]
            : []),
          ...(scafAfterOutstanding !== undefined
            ? [
                {
                  label: `Balance After Payment (${tx.scaffoldingLabel})`,
                  value: formatINR(scafAfterOutstanding, scafAfterOutstanding % 1 !== 0),
                },
              ]
            : []),
          ...(tx.isReversed
            ? [{ label: 'Reversal Reason', value: tx.reversalReason || 'Reversed' }]
            : []),
        ],
      });
    }

    // 4. Buffer Period History
    const bufHist = Array.isArray(project.bufferHistory) ? project.bufferHistory : [];
    for (const b of bufHist) {
      const bAt = safeIso(b.createdAt);
      const chg = Number(b.chargeAmount) || 0;
      const paid = Number(b.paidAmount) || 0;
      const bal = Number(b.balanceAmount ?? Math.max(0, round2(chg - paid)));
      events.push({
        id: `audit-buf-${b.id}`,
        projectId: project.id,
        category: 'BUFFER_PERIOD',
        eventType: 'BUFFER_PERIOD_ADDED',
        title: `Buffer Period Added (${b.bufferDays} ${b.bufferDays === 1 ? 'Day' : 'Days'})`,
        description: `${b.scaffoldingLabel} · ${formatDate(b.previousRemovalDate)} → ${formatDate(b.newRemovalDate)}`,
        eventAt: bAt,
        eventDate: toDateOnlyString(bAt) || bAt.slice(0, 10),
        amount: chg,
        actorName: b.createdByName || 'Authorized User',
        scaffoldingLabel: b.scaffoldingLabel,
        isReversed: Boolean(b.isReversed),
        reversedByName: b.reversedByName,
        reversedAt: b.reversedAt,
        reversalReason: b.reversalReason,
        canUndo:
          !b.isReversed &&
          (Number(b.paidAmount) || 0) <= 0 &&
          project.status !== 'CLOSED' &&
          project.dismantleStatus !== 'COMPLETED',
        undoBlockedReason: b.isReversed
          ? 'Already reversed.'
          : project.status === 'CLOSED' || project.dismantleStatus === 'COMPLETED'
          ? 'Cannot undo on a dismantled/closed project.'
          : (Number(b.paidAmount) || 0) > 0
          ? 'Paid buffer period cannot be undone directly; reverse the payment first.'
          : undefined,
        undoTargetType: !b.isReversed ? 'BUFFER_PERIOD' : undefined,
        undoTargetId: !b.isReversed ? b.id : undefined,
        previousValue: formatDate(b.previousRemovalDate),
        newValue: formatDate(b.newRemovalDate),
        details: [
          { label: 'Scaffolding', value: b.scaffoldingLabel },
          { label: 'Duration', value: `${b.bufferDays} Day(s)` },
          { label: 'Previous Removal Date', value: formatDate(b.previousRemovalDate) },
          { label: 'Revised Removal Date', value: formatDate(b.newRemovalDate) },
          { label: 'Buffer Charge', value: formatINR(chg, chg % 1 !== 0) },
          { label: 'Buffer Paid', value: formatINR(paid, paid % 1 !== 0) },
          { label: 'Outstanding', value: formatINR(bal, bal % 1 !== 0) },
          { label: 'Payment Status', value: b.paymentStatus },
          ...(b.reason ? [{ label: 'Reason', value: b.reason }] : []),
        ],
      });
    }

    // 5. Extra Rental History (always Paid)
    const extHist = Array.isArray(project.rentalExtensionHistory) ? project.rentalExtensionHistory : [];
    for (const r of extHist) {
      const rAt = safeIso(r.createdAt);
      const chg = Number(r.chargeAmount) || 0;
      const paid = Number(r.paidAmount) || 0;
      const bal = Number(r.balanceAmount ?? Math.max(0, round2(chg - paid)));
      const durText =
        r.extensionType === 'MONTHS'
          ? `${r.extensionValue} Month(s) (${r.effectiveDays}d)`
          : `${r.extensionValue} Day(s)`;
      const extStatusLabel =
        r.paymentStatus === 'PARTIALLY_PAID'
          ? 'PARTIALLY PAID'
          : r.paymentStatus || 'UNPAID';
      events.push({
        id: `audit-ext-${r.id}`,
        projectId: project.id,
        category: 'EXTRA_RENTAL',
        eventType: 'RENTAL_EXTENDED',
        title: `Extra Rental Extension (${durText})`,
        description: `${r.scaffoldingLabel} · ${formatDate(r.previousRemovalDate)} → ${formatDate(r.newRemovalDate)} (${extStatusLabel})`,
        eventAt: rAt,
        eventDate: toDateOnlyString(rAt) || rAt.slice(0, 10),
        amount: chg,
        actorName: r.createdByName || 'Authorized User',
        scaffoldingLabel: r.scaffoldingLabel,
        isReversed: Boolean(r.isReversed),
        reversedByName: r.reversedByName,
        reversedAt: r.reversedAt,
        reversalReason: r.reversalReason,
        canUndo:
          !r.isReversed &&
          (Number(r.paidAmount) || 0) <= 0 &&
          project.status !== 'CLOSED' &&
          project.dismantleStatus !== 'COMPLETED',
        undoBlockedReason: r.isReversed
          ? 'Already reversed.'
          : project.status === 'CLOSED' || project.dismantleStatus === 'COMPLETED'
          ? 'Cannot undo on a dismantled/closed project.'
          : (Number(r.paidAmount) || 0) > 0
          ? 'Paid rental extension cannot be undone directly; reverse the payment first.'
          : undefined,
        undoTargetType: !r.isReversed ? 'EXTRA_RENTAL' : undefined,
        undoTargetId: !r.isReversed ? r.id : undefined,
        previousValue: formatDate(r.previousRemovalDate),
        newValue: formatDate(r.newRemovalDate),
        details: [
          { label: 'Scaffolding', value: r.scaffoldingLabel },
          { label: 'Duration', value: durText },
          { label: 'Previous Removal Date', value: formatDate(r.previousRemovalDate) },
          { label: 'New Removal Date', value: formatDate(r.newRemovalDate) },
          { label: 'Extra Rental Charge', value: formatINR(chg, chg % 1 !== 0) },
          { label: 'Amount Paid', value: formatINR(paid, paid % 1 !== 0) },
          { label: 'Outstanding', value: formatINR(bal, bal % 1 !== 0) },
          { label: 'Payment Status', value: extStatusLabel },
          ...(r.reason ? [{ label: 'Reason', value: r.reason }] : []),
        ],
      });
    }

    // 6. Installation & Dismantling Milestones (reconstructed only when actual dates exist; Challan events excluded from Project Audit display)
    if (project.actualInstallationDate) {
      const instAt = safeIso(project.actualInstallationDate);
      events.push({
        id: `audit-install-${project.id}`,
        projectId: project.id,
        category: 'INSTALLATION',
        eventType: 'INSTALLATION_COMPLETED',
        title: 'Installation Completed',
        description: `Site installation recorded on ${formatDate(project.actualInstallationDate)}.`,
        eventAt: instAt,
        eventDate: toDateOnlyString(project.actualInstallationDate) || instAt.slice(0, 10),
        actorName: project.supervisorName,
        isReconstructed: true,
        canUndo: false,
        undoBlockedReason: 'Completed physical dismantling cannot be silently undone. Use the authorized Reopen workflow.',
      });
    }

    if (project.actualDismantlingDate || project.dismantleStatus === 'COMPLETED') {
      const disAt = safeIso(project.actualDismantlingDate || project.updatedAt);
      events.push({
        id: `audit-dismantle-${project.id}`,
        projectId: project.id,
        category: 'DISMANTLING',
        eventType: 'DISMANTLING_COMPLETED',
        title: 'Dismantling Completed',
        description: `Project dismantling recorded on ${formatDate(project.actualDismantlingDate || disAt)}.`,
        eventAt: disAt,
        eventDate: toDateOnlyString(project.actualDismantlingDate || disAt) || disAt.slice(0, 10),
        actorName: project.supervisorName,
        isReconstructed: true,
        canUndo: false,
        undoBlockedReason: 'Completed physical dismantling cannot be silently undone. Use the authorized Reopen workflow.',
      });
    }

    // 8. Activity Events (Status changes, general operational notes; excludes Challan/Quotation)
    for (const act of state.activityEvents || []) {
      if (act.projectId !== project.id) continue;
      if (
        DEDUPED_ACTIVITY_TYPES.has(act.eventType) ||
        act.eventType.includes('CHALLAN') ||
        act.eventType.includes('QUOTATION')
      ) {
        continue;
      }
      const aAt = safeIso(act.createdAt);
      const cat: ProjectAuditCategory =
        act.eventType.includes('STATUS')
          ? 'STATUS_UPDATE'
          : act.eventType.includes('INSTALL')
          ? 'INSTALLATION'
          : act.eventType.includes('DISMANTL')
          ? 'DISMANTLING'
          : 'GENERAL';
      events.push({
        id: `audit-act-${act.id}`,
        projectId: project.id,
        category: cat,
        eventType: act.eventType,
        title: act.eventTitle,
        description: act.eventDescription,
        eventAt: aAt,
        eventDate: toDateOnlyString(aAt) || aAt.slice(0, 10),
        actorName: act.actorName,
      });
    }

    // 9. Audit Logs (Field edits, status changes, old -> new value diffs; excludes Challan/Quotation)
    for (const log of state.auditLogs || []) {
      if (log.entityId !== project.id) continue;
      if (
        DEDUPED_AUDIT_ACTIONS.has(log.action) ||
        log.action.includes('CHALLAN') ||
        log.action.includes('QUOTATION')
      ) {
        continue;
      }
      const lAt = safeIso(log.createdAt);
      const oldStatus = log.oldState?.status;
      const newStatus = log.newState?.status;
      const prevRem = log.oldState?.removalDate;
      const newRem = log.newState?.removalDate;
      const details: Array<{ label: string; value: string }> = [];
      if (oldStatus && newStatus && oldStatus !== newStatus) {
        details.push({ label: 'Previous Status', value: String(oldStatus) });
        details.push({ label: 'New Status', value: String(newStatus) });
      }
      if (prevRem && newRem && prevRem !== newRem) {
        details.push({ label: 'Previous Removal Date', value: formatDate(prevRem) });
        details.push({ label: 'New Removal Date', value: formatDate(newRem) });
      }
      events.push({
        id: `audit-log-${log.id}`,
        projectId: project.id,
        category: oldStatus !== newStatus ? 'STATUS_UPDATE' : 'GENERAL',
        eventType: log.action,
        title: log.action.replace(/_/g, ' '),
        description:
          oldStatus && newStatus && oldStatus !== newStatus
            ? `Status changed from ${oldStatus} to ${newStatus}`
            : `Updated by ${log.actorEmail || 'Authorized User'}`,
        eventAt: lAt,
        eventDate: toDateOnlyString(lAt) || lAt.slice(0, 10),
        actorName: log.actorEmail,
        previousValue: oldStatus && newStatus && oldStatus !== newStatus ? String(oldStatus) : prevRem ? formatDate(prevRem) : undefined,
        newValue: oldStatus && newStatus && oldStatus !== newStatus ? String(newStatus) : newRem ? formatDate(newRem) : undefined,
        details: details.length > 0 ? details : undefined,
      });
    }

    return events;
  }
}
