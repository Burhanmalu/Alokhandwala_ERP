// ALOKHANDWALA - Rental Lifecycle, Extension & Buffer Service

import { dbStore } from '../db/store';
import { initialCompanySettings } from '../db/seed-data';
import {
  Project,
  BufferRequest,
  RentalExtension,
  RentalHistoryEntry,
  ScaffoldingBufferRecord,
  ScaffoldingPaymentCategory,
  ScaffoldingPaymentMode,
  ScaffoldingPaymentTransaction,
  ScaffoldingRentalExtensionRecord,
} from '../schema';
import {
  calculateExtendedRemovalDate,
  calculateRentalDurationBreakdown,
  classifyProjectColor,
  computeCustomerStatsFromProjects,
  computeProjectFinancialSummary,
  computeSelectedUnitsFinancialSummary,
  distributeSelectedReceivedAmount,
  getEffectiveRemovalDate,
  getProjectInstallDateStr,
  splitAmountEquallyAcrossIds,
  toDateOnlyString,
} from '../formatters';

import { RENTAL_CONSTANTS } from '../constants/terms-and-conditions';
import { ReminderService } from './reminder-service';

export interface ScaffoldingPaymentInput {
  clientRequestId?: string;
  paymentDate: string;
  amount: number;
  paymentMode?: ScaffoldingPaymentMode;
  transactionReference?: string;
  remarks?: string;
}

export interface ScaffoldingBufferConfigInput {
  scaffoldingId: string;
  scaffoldingLabel?: string;
  paymentStatus: 'PAID' | 'UNPAID';
  bufferDays?: number;
  bufferEndDate?: string;
  chargeAmount: number;
  reason?: string;
  payments?: ScaffoldingPaymentInput[];
}

export interface ScaffoldingExtensionConfigInput {
  scaffoldingId: string;
  scaffoldingLabel?: string;
  paymentStatus: 'PAID' | 'UNPAID';
  extensionType?: 'DAYS' | 'MONTHS';
  extensionValue?: number;
  endDate?: string;
  chargeAmount: number;
  reason?: string;
  payments?: ScaffoldingPaymentInput[];
}

export interface SharedRentalAllocationInput {
  enabled: boolean;
  paymentStatus: 'PAID' | 'UNPAID';
  newChargeAmount: number;
  newAmountReceived: number;
  paymentDate?: string;
  paymentMode?: ScaffoldingPaymentMode;
  transactionReference?: string;
  remarks?: string;
  clientRequestId?: string;
}

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export const DISMANTLED_SCAFFOLDING_ACTION_ERROR =
  'This scaffolding has already been dismantled. New Buffer Period and Extra Rental entries are not allowed.';

export class RentalService {
  private static validateActiveScaffoldings(
    project: Project,
    requestedIds: string[]
  ): void {
    const items = project.scaffoldingItems || [];
    if (items.length === 0) {
      const invalidIds = requestedIds.filter((id) => id !== 'project-default');
      if (invalidIds.length > 0) {
        throw new Error(`Scaffolding unit (${invalidIds[0]}) does not belong to this project.`);
      }
      return;
    }

    if (requestedIds.length === 0) {
      const hasActive = items.some((s) => s.dismantleStatus !== 'DISMANTLED');
      if (!hasActive) {
        throw new Error(DISMANTLED_SCAFFOLDING_ACTION_ERROR);
      }
      return;
    }

    for (const sid of requestedIds) {
      const item = items.find((s) => s.id === sid);
      if (!item) {
        throw new Error(`Scaffolding unit (${sid}) not found in this project.`);
      }
      if (item.dismantleStatus === 'DISMANTLED') {
        throw new Error(DISMANTLED_SCAFFOLDING_ACTION_ERROR);
      }
    }
  }
  private static applySharedAllocationToConfigs<
    T extends {
      scaffoldingId: string;
      paymentStatus: 'PAID' | 'UNPAID';
      chargeAmount: number;
      payments?: ScaffoldingPaymentInput[];
    }
  >(
    project: Project,
    configs: T[],
    shared: SharedRentalAllocationInput | undefined,
    category: 'BUFFER_PERIOD' | 'EXTEND_RENTAL',
    now: string
  ): T[] {
    if (!shared?.enabled || configs.length === 0) return configs;

    const selectedIds = configs.map((c) => c.scaffoldingId);
    const totalNewCharge = Math.max(0, round2(Number(shared.newChargeAmount) || 0));
    const totalNewReceived =
      shared.paymentStatus === 'PAID'
        ? Math.max(0, round2(Number(shared.newAmountReceived) || 0))
        : 0;

    const selFin = computeSelectedUnitsFinancialSummary(project, selectedIds);
    const maxCollectible = round2(selFin.totalOutstanding + totalNewCharge);

    if (totalNewReceived > maxCollectible) {
      throw new Error(
        `New Amount Received (₹${totalNewReceived.toLocaleString('en-IN')}) exceeds Maximum Collectible Amount (₹${maxCollectible.toLocaleString('en-IN')} = Total Outstanding ₹${selFin.totalOutstanding.toLocaleString('en-IN')} + New Charge ₹${totalNewCharge.toLocaleString('en-IN')}).`
      );
    }

    const chargeSplit = splitAmountEquallyAcrossIds(selectedIds, totalNewCharge);
    const receivedSplit = splitAmountEquallyAcrossIds(selectedIds, totalNewReceived);

    const paymentDate = toDateOnlyString(shared.paymentDate) || now.slice(0, 10);
    const baseReqId = shared.clientRequestId || `shared-${Date.now()}`;

    return configs.map((c) => {
      const unitCharge = chargeSplit[c.scaffoldingId] || 0;
      const unitReceived = receivedSplit[c.scaffoldingId] || 0;
      const payments: ScaffoldingPaymentInput[] =
        shared.paymentStatus === 'PAID' && unitReceived > 0
          ? [
            {
              clientRequestId: `${baseReqId}-${c.scaffoldingId}`,
              paymentDate,
              amount: unitReceived,
              paymentMode: shared.paymentMode || 'CASH',
              transactionReference: shared.transactionReference,
              remarks: shared.remarks,
            },
          ]
          : [];

      return {
        ...c,
        paymentStatus: shared.paymentStatus,
        chargeAmount: unitCharge,
        payments,
      };
    });
  }

  private static recordScaffoldingCategoryPayments(params: {
    project: Project;
    scaffoldingId: string;
    scaffoldingNumber: number;
    scaffoldingLabel: string;
    category: ScaffoldingPaymentCategory;
    recordId?: string;
    chargeAmount: number;
    payments: ScaffoldingPaymentInput[];
    actorId: string;
    actorName: string;
    now: string;
  }): number {
    const {
      project,
      scaffoldingId,
      scaffoldingNumber,
      scaffoldingLabel,
      category,
      recordId,
      chargeAmount,
      payments,
      actorId,
      actorName,
      now,
    } = params;

    if (!project.scaffoldingPayments) project.scaffoldingPayments = [];
    const existingClientIds = new Set(
      project.scaffoldingPayments.map((p) => p.clientRequestId).filter(Boolean)
    );

    let totalAdded = 0;
    for (let idx = 0; idx < payments.length; idx++) {
      const p = payments[idx];
      if (p.clientRequestId && existingClientIds.has(p.clientRequestId)) {
        continue;
      }
      const amt = round2(Number(p.amount) || 0);
      if (!Number.isFinite(amt) || amt <= 0) {
        throw new Error(`Payment amount for ${scaffoldingLabel} must be greater than zero.`);
      }
      if (round2(totalAdded + amt) > round2(chargeAmount)) {
        throw new Error(
          `Total payments (${round2(totalAdded + amt)}) for ${scaffoldingLabel} cannot exceed its charge amount (${round2(chargeAmount)}).`
        );
      }
      totalAdded = round2(totalAdded + amt);
      const tx: ScaffoldingPaymentTransaction = {
        id: `spay-${category === 'BUFFER_PERIOD' ? 'buf' : 'ext'}-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
        projectId: project.id,
        scaffoldingId,
        scaffoldingNumber,
        scaffoldingLabel,
        chargeCategory: category,
        bufferRecordId: category === 'BUFFER_PERIOD' ? recordId : undefined,
        extensionRecordId: category === 'EXTEND_RENTAL' ? recordId : undefined,
        paymentDate: toDateOnlyString(p.paymentDate) || now.slice(0, 10),
        amount: amt,
        paymentMode: p.paymentMode || 'CASH',
        transactionReference: p.transactionReference?.trim() || undefined,
        remarks: p.remarks?.trim() || undefined,
        clientRequestId: p.clientRequestId,
        recordedById: actorId,
        recordedByName: actorName,
        createdAt: now,
      };
      project.scaffoldingPayments.unshift(tx);
      if (p.clientRequestId) existingClientIds.add(p.clientRequestId);
    }

    return totalAdded;
  }

  /**
   * Apply configured Rental Buffer Period to a project's removal date.
   * Uses state.companySettings.bufferDaysDefault unless explicitly overridden,
   * updates Effective Removal Date, recalculates duration, and appends rentalHistory & bufferHistory.
   */
  public static async applyBufferPeriod(data: {
    projectId: string;
    requestedBufferDays?: number;
    bufferEndDate?: string;
    paymentStatus?: 'PAID' | 'UNPAID';
    totalAmount?: number;
    paymentReceived?: number;
    balanceAmount?: number;
    reason?: string;
    additionalCharges?: number;
    startDate?: string;
    selectedScaffoldingIds?: string[];
    chargePerScaffolding?: number;
    scaffoldingCharges?: Array<{ scaffoldingId: string; scaffoldingLabel: string; charge: number }>;
    scaffoldingConfigs?: ScaffoldingBufferConfigInput[];
    sharedAllocation?: SharedRentalAllocationInput;
    actorId: string;
    actorName: string;
  }): Promise<{ project: Project; bufferRequest: BufferRequest }> {
    return await dbStore.transaction(async (state) => {
      const project = state.projects.find(p => p.id === data.projectId || p.projectCode === data.projectId);
      if (!project) throw new Error('Project not found');

      if (
        project.dismantleStatus === 'COMPLETED' ||
        project.status === 'CLOSED' ||
        project.status === 'RETURNED_RECONCILIATION' ||
        Boolean(project.actualDismantlingDate)
      ) {
        throw new Error(
          'Dismantling is completed. Buffer Period controls are frozen and new entries are not allowed.'
        );
      }

      if (!['INSTALLED', 'ACTIVE_RENTAL', 'BUFFER_PERIOD', 'EXTENDED', 'REMOVAL_PENDING'].includes(project.status)) {
        throw new Error(`Cannot apply buffer period to project in status ${project.status}`);
      }

      const requestedBufferScaffoldingIds = Array.from(
        new Set(
          [
            ...(data.scaffoldingConfigs || []).map((c) => c.scaffoldingId),
            ...(data.scaffoldingCharges || []).map((c) => c.scaffoldingId),
            ...(data.selectedScaffoldingIds || []),
          ].filter(Boolean)
        )
      );
      this.validateActiveScaffoldings(project, requestedBufferScaffoldingIds);

      const paymentStatus: 'PAID' | 'UNPAID' = data.paymentStatus === 'PAID' ? 'PAID' : 'UNPAID';

      const configuredDefault =
        Number(state.companySettings?.bufferDaysDefault) > 0
          ? Math.trunc(Number(state.companySettings.bufferDaysDefault))
          : initialCompanySettings.bufferDaysDefault;

      const previousRemovalStr =
        toDateOnlyString(getEffectiveRemovalDate(project)) || toDateOnlyString(new Date());

      if (!project.originalRemovalDate) {
        project.originalRemovalDate = project.originalRentalEndDate || previousRemovalStr;
      }
      if (!project.originalRentalEndDate) {
        project.originalRentalEndDate = project.originalRemovalDate;
      }
      if (!project.rentalEndDate) {
        project.rentalEndDate = previousRemovalStr;
      }

      let bufferDays: number = configuredDefault;
      let bufferDeadlineStr: string = calculateExtendedRemovalDate(previousRemovalStr, configuredDefault, 'DAYS');
      let resolvedScaffoldingCharges: Array<{ scaffoldingId: string; scaffoldingLabel: string; charge: number }> | undefined;
      let bufferChargeAdded = 0;
      let totalBufferPaidNow = 0;
      let effectivePaymentStatus: 'PAID' | 'UNPAID' = paymentStatus;
      let reasonSummaryList: string[] = [];

      const now = new Date().toISOString();

      if (Array.isArray(data.scaffoldingConfigs) && data.scaffoldingConfigs.length > 0) {
        if (!project.bufferHistory) project.bufferHistory = [];
        for (const it of project.scaffoldingItems || []) {
          if (!it.originalRemovalDate) it.originalRemovalDate = project.originalRemovalDate || previousRemovalStr;
          if (!it.currentRemovalDate) it.currentRemovalDate = previousRemovalStr;
        }
        const effectiveConfigs = this.applySharedAllocationToConfigs(
          project,
          data.scaffoldingConfigs,
          data.sharedAllocation,
          'BUFFER_PERIOD',
          now
        );
        const selectedIdsForFin = effectiveConfigs.map((c) => c.scaffoldingId);
        const selFin = computeSelectedUnitsFinancialSummary(project, selectedIdsForFin);
        const batchNewCharge = round2(
          effectiveConfigs.reduce((s, c) => s + Math.max(0, round2(Number(c.chargeAmount) || 0)), 0)
        );
        const existingClientIds = new Set(
          (project.scaffoldingPayments || []).map((p) => p.clientRequestId).filter(Boolean)
        );
        const batchNewReceived = round2(
          effectiveConfigs.reduce(
            (s, c) =>
              c.paymentStatus === 'PAID'
                ? s +
                  (c.payments || [])
                    .filter((p) => !p.clientRequestId || !existingClientIds.has(p.clientRequestId))
                    .reduce((ps, p) => ps + Math.max(0, round2(Number(p.amount) || 0)), 0)
                : s,
            0
          )
        );
        const projectMaxCollectible = round2(selFin.totalOutstanding + batchNewCharge);
        if (batchNewReceived > projectMaxCollectible) {
          throw new Error(
            `New Amount Received (₹${batchNewReceived.toLocaleString('en-IN')}) exceeds Maximum Collectible Amount (₹${projectMaxCollectible.toLocaleString('en-IN')} = Total Outstanding ₹${selFin.totalOutstanding.toLocaleString('en-IN')} + New Buffer Amount ₹${batchNewCharge.toLocaleString('en-IN')}).`
          );
        }
        resolvedScaffoldingCharges = [];
        let maxEndStr = previousRemovalStr;
        let maxDays = 0;

        for (let idx = 0; idx < effectiveConfigs.length; idx++) {
          const cfg = effectiveConfigs[idx];
          const item = (project.scaffoldingItems || []).find((s) => s.id === cfg.scaffoldingId);
          const scafLabel = item?.label || cfg.scaffoldingLabel || cfg.scaffoldingId;
          const scafNumber = item?.scaffoldingNumber || idx + 1;
          const prevScafRemoval = toDateOnlyString(item?.currentRemovalDate) || previousRemovalStr;

          if (item && !item.originalRemovalDate) {
            item.originalRemovalDate = project.originalRemovalDate || prevScafRemoval;
          }

          let scafDays: number;
          let scafEndStr: string;
          if (cfg.bufferDays !== undefined && Number.isFinite(Number(cfg.bufferDays)) && Number(cfg.bufferDays) >= 1) {
            scafDays = Math.trunc(Number(cfg.bufferDays));
            scafEndStr = calculateExtendedRemovalDate(prevScafRemoval, scafDays, 'DAYS');
          } else if (cfg.bufferEndDate && cfg.bufferEndDate.trim()) {
            scafEndStr = toDateOnlyString(cfg.bufferEndDate);
            if (!scafEndStr) {
              throw new Error(`Invalid Buffer Period End Date for ${scafLabel}.`);
            }
            const prevD = new Date(prevScafRemoval + 'T00:00:00Z');
            const nextD = new Date(scafEndStr + 'T00:00:00Z');
            const diff = Math.round((nextD.getTime() - prevD.getTime()) / (1000 * 60 * 60 * 24));
            if (diff < 1) {
              throw new Error(`Buffer Period End Date for ${scafLabel} must be at least 1 day after ${prevScafRemoval}.`);
            }
            scafDays = diff;
          } else {
            scafDays = configuredDefault;
            scafEndStr = calculateExtendedRemovalDate(prevScafRemoval, scafDays, 'DAYS');
          }

          const scafStatus: 'PAID' | 'UNPAID' = cfg.paymentStatus === 'PAID' ? 'PAID' : 'UNPAID';
          const scafCharge = Math.max(0, round2(Number(cfg.chargeAmount) || 0));
          const scafPayments = scafStatus === 'PAID' ? (cfg.payments || []) : [];

          const prevBufCharge = round2(Number(item?.bufferCharges) || 0);
          const prevBufPaid = round2(Number(item?.bufferPaidAmount) || 0);
          const prevBufOutstanding = Math.max(0, round2(prevBufCharge - prevBufPaid));
          const maxBufCollectible = round2(prevBufOutstanding + scafCharge);

          const bufRecordId = `sbuf-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`;
          const paidNow =
            scafStatus === 'PAID' && scafPayments.length > 0
              ? this.recordScaffoldingCategoryPayments({
                project,
                scaffoldingId: cfg.scaffoldingId,
                scaffoldingNumber: scafNumber,
                scaffoldingLabel: scafLabel,
                category: 'BUFFER_PERIOD',
                recordId: bufRecordId,
                chargeAmount: projectMaxCollectible,
                payments: scafPayments,
                actorId: data.actorId,
                actorName: data.actorName,
                now,
              })
              : 0;

          if (item) {
            item.currentRemovalDate = scafEndStr;
            item.bufferDays = (item.bufferDays || 0) + scafDays;
            item.bufferCharges = round2(prevBufCharge + scafCharge);
            item.bufferPaidAmount = round2(prevBufPaid + paidNow);
            item.bufferBalanceAmount = Math.max(0, round2(item.bufferCharges - item.bufferPaidAmount));
            item.updatedAt = now;
          }

          const bufRecord: ScaffoldingBufferRecord = {
            id: bufRecordId,
            projectId: project.id,
            scaffoldingId: cfg.scaffoldingId,
            scaffoldingNumber: scafNumber,
            scaffoldingLabel: scafLabel,
            previousRemovalDate: prevScafRemoval,
            bufferDays: scafDays,
            newRemovalDate: scafEndStr,
            paymentStatus: scafStatus,
            previousChargeAmount: prevBufCharge,
            previousPaidAmount: prevBufPaid,
            previousOutstanding: prevBufOutstanding,
            chargeAmount: scafCharge,
            paidAmount: paidNow,
            balanceAmount: Math.max(0, round2(maxBufCollectible - paidNow)),
            reason: cfg.reason?.trim() || undefined,
            createdAt: now,
            createdById: data.actorId,
            createdByName: data.actorName,
          };
          project.bufferHistory.unshift(bufRecord);

          resolvedScaffoldingCharges.push({
            scaffoldingId: cfg.scaffoldingId,
            scaffoldingLabel: scafLabel,
            charge: scafCharge,
          });

          bufferChargeAdded = round2(bufferChargeAdded + scafCharge);
          totalBufferPaidNow = round2(totalBufferPaidNow + paidNow);
          if (scafStatus === 'PAID') effectivePaymentStatus = 'PAID';
          if (scafEndStr > maxEndStr) maxEndStr = scafEndStr;
          if (scafDays > maxDays) maxDays = scafDays;
          if (cfg.reason?.trim()) reasonSummaryList.push(`${scafLabel}: ${cfg.reason.trim()}`);
        }

        // Project effective removal date reflects the latest active removal date across scaffoldings
        const allItemEnds = (project.scaffoldingItems || [])
          .map((it) => toDateOnlyString(it.currentRemovalDate))
          .filter(Boolean) as string[];
        bufferDeadlineStr = allItemEnds.reduce((acc, d) => (d > acc ? d : acc), maxEndStr);
        bufferDays = maxDays || configuredDefault;
      } else {
        if (data.bufferEndDate && data.bufferEndDate.trim()) {
          bufferDeadlineStr = toDateOnlyString(data.bufferEndDate);
          if (!bufferDeadlineStr) {
            throw new Error('Invalid Buffer Period End Date.');
          }
          const prevDate = new Date(previousRemovalStr + 'T00:00:00Z');
          const nextDate = new Date(bufferDeadlineStr + 'T00:00:00Z');
          const diffDays = Math.round((nextDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));
          if (diffDays < 1) {
            throw new Error('Buffer Period End Date must be at least 1 day after the current removal date.');
          }
          bufferDays = diffDays;
        } else {
          bufferDays =
            data.requestedBufferDays !== undefined && Number(data.requestedBufferDays) > 0
              ? Math.trunc(Number(data.requestedBufferDays))
              : configuredDefault;
          bufferDeadlineStr = calculateExtendedRemovalDate(previousRemovalStr, bufferDays, 'DAYS');
        }

        if (Array.isArray(data.scaffoldingCharges) && data.scaffoldingCharges.length > 0) {
          resolvedScaffoldingCharges = data.scaffoldingCharges.map((sc) => ({
            scaffoldingId: sc.scaffoldingId,
            scaffoldingLabel: sc.scaffoldingLabel,
            charge: Math.max(0, round2(sc.charge)),
          }));
        } else if (Array.isArray(data.selectedScaffoldingIds) && data.selectedScaffoldingIds.length > 0) {
          const perCharge = Math.max(0, round2(Number(data.chargePerScaffolding) || 0));
          resolvedScaffoldingCharges = data.selectedScaffoldingIds.map((sid) => {
            const item = (project.scaffoldingItems || []).find((s) => s.id === sid);
            return {
              scaffoldingId: sid,
              scaffoldingLabel: item?.label || sid,
              charge: perCharge,
            };
          });
        }

        bufferChargeAdded = resolvedScaffoldingCharges
          ? round2(resolvedScaffoldingCharges.reduce((s, c) => s + c.charge, 0))
          : Math.max(0, round2(Number(data.additionalCharges) || 0));
      }

      const reasonText =
        (data.reason || '').trim() ||
        (reasonSummaryList.length > 0 ? reasonSummaryList.join(' | ') : '') ||
        `Configured ${bufferDays}-day rental buffer period (${effectivePaymentStatus === 'PAID' ? 'Paid' : 'Unpaid'}) activated`;

      const oldStatus = project.status;
      project.status = 'BUFFER_PERIOD';
      if (project.dismantleStatus === 'IN_PROGRESS') {
        project.dismantleStatus = 'PENDING';
      }
      project.bufferEndDate = bufferDeadlineStr;
      project.removalDate = bufferDeadlineStr;
      project.bufferDaysApplied = bufferDays;
      project.bufferActivatedAt = now;
      project.updatedAt = now;

      if (bufferChargeAdded > 0 || totalBufferPaidNow > 0) {
        project.bufferChargesTotal = round2((Number(project.bufferChargesTotal) || 0) + bufferChargeAdded);
        if (project.scaffoldingItems && project.scaffoldingItems.length > 0) {
          const summary = computeProjectFinancialSummary(project);
          project.totalAmount = summary.totalAgreedAmount;
          project.agreedProjectPrice = summary.totalAgreedAmount;
          project.paymentReceived = summary.totalReceived;
          project.advancePaidAmount = summary.totalReceived;
          project.balanceAmount = summary.totalBalance;
          project.completionDueAmount = summary.totalBalance;
        } else {
          const currentTotal = Number(project.totalAmount ?? project.agreedProjectPrice ?? 0);
          const currentReceived = Number(project.paymentReceived ?? project.advancePaidAmount ?? 0);
          const nextTotal = round2(currentTotal + bufferChargeAdded);
          const nextReceived = round2(currentReceived + totalBufferPaidNow);
          const nextBal = Math.max(0, round2(nextTotal - nextReceived));
          project.totalAmount = nextTotal;
          project.agreedProjectPrice = nextTotal;
          project.paymentReceived = nextReceived;
          project.advancePaidAmount = nextReceived;
          project.balanceAmount = nextBal;
          project.completionDueAmount = nextBal;
        }
        const customer = state.customers.find(c => c.id === project.customerId);
        if (customer) {
          const stats = computeCustomerStatsFromProjects(customer.id, state.projects);
          customer.outstandingBalance = stats.outstandingBalance;
          customer.activeRentalsCount = stats.activeRentalsCount;
          customer.updatedAt = now;
        }
      }

      project.projectColor = classifyProjectColor(project).color;

      // Financial update ONLY when Paid is selected (legacy non-scaffolding override)
      if (!data.scaffoldingConfigs?.length && effectivePaymentStatus === 'PAID' && bufferChargeAdded === 0) {
        const currentTotal = Number(project.totalAmount ?? project.agreedProjectPrice ?? 0);
        const currentReceived = Number(project.paymentReceived ?? project.advancePaidAmount ?? 0);
        const currentBalance = Number(
          project.balanceAmount ?? Math.round((currentTotal - currentReceived) * 100) / 100
        );

        const nextTotal =
          data.totalAmount !== undefined ? Number(data.totalAmount) : currentTotal;
        const nextReceived =
          data.paymentReceived !== undefined ? Number(data.paymentReceived) : currentReceived;

        if (isNaN(nextTotal) || nextTotal < 0) {
          throw new Error('Total Agreed Price cannot be negative.');
        }
        if (isNaN(nextReceived) || nextReceived < 0) {
          throw new Error('Payment Received cannot be negative.');
        }

        const nextBalance = Math.round((nextTotal - nextReceived) * 100) / 100;

        project.totalAmount = nextTotal;
        project.agreedProjectPrice = nextTotal;
        project.paymentReceived = nextReceived;
        project.advancePaidAmount = nextReceived;
        project.balanceAmount = nextBalance;
        project.completionDueAmount = nextBalance;

        const customer = state.customers.find(c => c.id === project.customerId);
        if (customer) {
          const stats = computeCustomerStatsFromProjects(customer.id, state.projects);
          customer.outstandingBalance = stats.outstandingBalance;
          customer.activeRentalsCount = stats.activeRentalsCount;
          customer.updatedAt = now;
        }
      }

      project.projectColor = classifyProjectColor(project).color;

      const installDate = getProjectInstallDateStr(project);
      if (installDate) {
        const dur = calculateRentalDurationBreakdown(installDate, bufferDeadlineStr);
        if (!dur.isInvalid) {
          project.rentalDurationMonths = dur.months;
          project.rentalDurationDays = dur.days;
          project.rentalDurationDisplay = dur.display;
          project.durationMonths = Math.max(1, dur.months || project.durationMonths || 1);
        }
      }

      const historyEntry: RentalHistoryEntry = {
        id: `rh-buf-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        projectId: project.id,
        projectCode: project.projectCode,
        actionType: 'BUFFER_PERIOD',
        originalRemovalDate: project.originalRemovalDate,
        previousRemovalDate: previousRemovalStr,
        newRemovalDate: bufferDeadlineStr,
        addedValue: bufferDays,
        addedUnit: 'DAYS',
        paymentStatus: effectivePaymentStatus,
        extensionAmount: bufferChargeAdded > 0 ? bufferChargeAdded : undefined,
        selectedScaffoldingIds: resolvedScaffoldingCharges?.map((s) => s.scaffoldingId),
        selectedScaffoldingLabels: resolvedScaffoldingCharges?.map((s) => s.scaffoldingLabel),
        scaffoldingCharges: resolvedScaffoldingCharges,
        startDate: data.startDate || previousRemovalStr,
        endDate: bufferDeadlineStr,
        chargePerScaffolding: data.chargePerScaffolding,
        totalAgreedPrice: project.totalAmount,
        paymentReceived: project.paymentReceived,
        balanceAmount: project.balanceAmount,
        reason: reasonText,
        changedAt: now,
        changedById: data.actorId,
        changedByName: data.actorName,
      };
      if (!project.rentalHistory) project.rentalHistory = [];
      project.rentalHistory.unshift(historyEntry);

      const bufferRequest: BufferRequest = {
        id: `buf-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        projectId: project.id,
        projectCode: project.projectCode,
        currentRentalEndDate: previousRemovalStr,
        requestedBufferDays: bufferDays,
        proposedRemovalDeadline: bufferDeadlineStr,
        bufferEndDate: bufferDeadlineStr,
        paymentStatus: effectivePaymentStatus,
        totalAgreedPrice: effectivePaymentStatus === 'PAID' ? project.totalAmount : undefined,
        paymentReceived: effectivePaymentStatus === 'PAID' ? project.paymentReceived : undefined,
        balanceAmount: effectivePaymentStatus === 'PAID' ? project.balanceAmount : undefined,
        reason: reasonText,
        additionalCharges: data.additionalCharges || 0,
        approvalStatus: 'APPROVED',
        approvedBy: data.actorId,
        approverName: data.actorName,
        approvedAt: now,
        createdBy: data.actorId,
        creatorName: data.actorName,
        createdAt: now,
      };
      state.bufferRequests.unshift(bufferRequest);

      // Record Activity & Audit
      state.activityEvents.unshift({
        id: `act-${Date.now()}`,
        projectId: project.id,
        eventType: 'BUFFER_APPROVED',
        eventTitle: `Buffer Period Active (+${bufferDays} Days · ${effectivePaymentStatus === 'PAID' ? 'Paid' : 'Unpaid'})`,
        eventDescription: `Removal date updated from ${previousRemovalStr} to ${bufferDeadlineStr} (Original: ${project.originalRemovalDate}). Payment Status: ${effectivePaymentStatus}. Reason: ${reasonText}`,
        actorId: data.actorId,
        actorName: data.actorName,
        createdAt: now,
      });

      state.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        actorId: data.actorId,
        actorEmail: data.actorName,
        action: 'BUFFER_PERIOD_ACTIVATED',
        entityTable: 'projects',
        entityId: project.id,
        oldState: { removalDate: previousRemovalStr, status: oldStatus },
        newState: {
          removalDate: bufferDeadlineStr,
          bufferEndDate: bufferDeadlineStr,
          bufferDays,
          paymentStatus: effectivePaymentStatus,
          totalAmount: project.totalAmount,
          paymentReceived: project.paymentReceived,
          balanceAmount: project.balanceAmount,
          status: 'BUFFER_PERIOD',
        },
        createdAt: now,
      });

      // Notification
      state.notifications.unshift({
        id: `notif-${Date.now()}`,
        roleTarget: 'SUPERVISOR',
        title: `Buffer Period Active: ${project.projectCode}`,
        message: `${bufferDays} buffer day(s) (${effectivePaymentStatus}) applied. Updated removal deadline: ${bufferDeadlineStr}.`,
        type: 'WARNING',
        entityType: 'RENTAL',
        entityId: project.id,
        isRead: false,
        createdAt: now,
      });

      ReminderService.syncProjectRentalExpiryInState(state, project);

      return { project, bufferRequest };
    });
  }

  /**
   * Request / Approve Rental Extension (Days or Calendar Months)
   * Updates Effective Removal Date = Current Effective Removal Date + Extension Duration,
   * recalculates rental duration, clears superseded buffer state, and appends rentalHistory.
   */
  public static async extendRental(data: {
    projectId: string;
    extensionType?: 'DAYS' | 'MONTHS';
    extensionValue?: number;
    durationMonths?: number;
    extensionReason?: string;
    monthlyRentalRate?: number;
    extensionAmount?: number;
    paymentReceived?: number;
    projectTotalAmount?: number;
    projectPaymentReceived?: number;
    projectBalanceAmount?: number;
    additionalCharges?: number;
    startDate?: string;
    selectedScaffoldingIds?: string[];
    chargePerScaffolding?: number;
    scaffoldingCharges?: Array<{ scaffoldingId: string; scaffoldingLabel: string; charge: number }>;
    scaffoldingConfigs?: ScaffoldingExtensionConfigInput[];
    sharedAllocation?: SharedRentalAllocationInput;
    actorId: string;
    actorName: string;
  }): Promise<{ project: Project; rentalExtension: RentalExtension }> {
    return await dbStore.transaction(async (state) => {
      const project = state.projects.find(p => p.id === data.projectId || p.projectCode === data.projectId);
      if (!project) throw new Error('Project not found');

      if (!['INSTALLED', 'ACTIVE_RENTAL', 'BUFFER_PERIOD', 'EXTENDED', 'REMOVAL_PENDING'].includes(project.status)) {
        throw new Error(`Cannot extend project in status ${project.status}`);
      }

      const requestedExtendScaffoldingIds = Array.from(
        new Set(
          [
            ...(data.scaffoldingConfigs || []).map((c) => c.scaffoldingId),
            ...(data.scaffoldingCharges || []).map((c) => c.scaffoldingId),
            ...(data.selectedScaffoldingIds || []),
          ].filter(Boolean)
        )
      );
      this.validateActiveScaffoldings(project, requestedExtendScaffoldingIds);

      const previousEndStr =
        toDateOnlyString(getEffectiveRemovalDate(project)) || toDateOnlyString(new Date());

      // Preserve original removal dates before overwriting
      if (!project.originalRemovalDate) {
        project.originalRemovalDate = project.originalRentalEndDate || previousEndStr;
      }
      if (!project.originalRentalEndDate) {
        project.originalRentalEndDate = project.originalRemovalDate;
      }

      const now = new Date().toISOString();
      const extensionNumber = `EXT-${new Date().getFullYear()}-${(state.rentalExtensions.length + 1).toString().padStart(6, '0')}`;
      const rate = data.monthlyRentalRate !== undefined ? data.monthlyRentalRate : project.monthlyRentalRate;

      const prevTotal = Number(project.totalAmount ?? project.agreedProjectPrice ?? 0);
      const prevReceived = Number(project.paymentReceived ?? project.advancePaidAmount ?? 0);

      let unit: 'DAYS' | 'MONTHS' = data.extensionType === 'DAYS' ? 'DAYS' : 'MONTHS';
      let addedValue = Math.trunc(Number(data.extensionValue ?? data.durationMonths ?? 0));
      let newEndStr = previousEndStr;
      let resolvedScaffoldingCharges: Array<{ scaffoldingId: string; scaffoldingLabel: string; charge: number }> | undefined;
      let extAmount = 0;
      let extPaymentReceived = 0;
      let extBalance = 0;
      let nextTotal = prevTotal;
      let nextReceived = prevReceived;
      let nextBalance = Math.max(0, round2(prevTotal - prevReceived));
      let reasonSummaryList: string[] = [];

      if (Array.isArray(data.scaffoldingConfigs) && data.scaffoldingConfigs.length > 0) {
        if (!project.rentalExtensionHistory) project.rentalExtensionHistory = [];
        for (const it of project.scaffoldingItems || []) {
          if (!it.originalRemovalDate) it.originalRemovalDate = project.originalRemovalDate || previousEndStr;
          if (!it.currentRemovalDate) it.currentRemovalDate = previousEndStr;
        }
        const effectiveConfigs = this.applySharedAllocationToConfigs(
          project,
          data.scaffoldingConfigs,
          data.sharedAllocation,
          'EXTEND_RENTAL',
          now
        );
        const selectedIdsForFin = effectiveConfigs.map((c) => c.scaffoldingId);
        const selFin = computeSelectedUnitsFinancialSummary(project, selectedIdsForFin);
        const batchNewCharge = round2(
          effectiveConfigs.reduce((s, c) => s + Math.max(0, round2(Number(c.chargeAmount) || 0)), 0)
        );
        const existingClientIds = new Set(
          (project.scaffoldingPayments || []).map((p) => p.clientRequestId).filter(Boolean)
        );
        const isDuplicateSharedRequest = Boolean(
          data.sharedAllocation?.clientRequestId &&
            existingClientIds.has(data.sharedAllocation.clientRequestId)
        );
        const batchSubmittedReceived = round2(
          effectiveConfigs.reduce(
            (s, c) =>
              c.paymentStatus === 'PAID'
                ? s +
                  (c.payments || []).reduce((ps, p) => ps + Math.max(0, round2(Number(p.amount) || 0)), 0)
                : s,
            0
          )
        );
        const batchNewReceived = round2(
          effectiveConfigs.reduce(
            (s, c) =>
              c.paymentStatus === 'PAID'
                ? s +
                  (c.payments || [])
                    .filter((p) => !p.clientRequestId || !existingClientIds.has(p.clientRequestId))
                    .reduce((ps, p) => ps + Math.max(0, round2(Number(p.amount) || 0)), 0)
                : s,
            0
          )
        );
        const projectMaxCollectible = round2(selFin.totalOutstanding + batchNewCharge);
        if (!isDuplicateSharedRequest && batchSubmittedReceived > projectMaxCollectible) {
          throw new Error(
            `New Amount Received (₹${batchSubmittedReceived.toLocaleString('en-IN')}) exceeds Maximum Collectible Amount (₹${projectMaxCollectible.toLocaleString('en-IN')} = Total Outstanding ₹${selFin.totalOutstanding.toLocaleString('en-IN')} + New Extra Rental Amount ₹${batchNewCharge.toLocaleString('en-IN')}).`
          );
        }
        resolvedScaffoldingCharges = [];
        let maxEndStr = previousEndStr;
        let maxEffectiveDays = 0;

        for (let idx = 0; idx < effectiveConfigs.length; idx++) {
          const cfg = effectiveConfigs[idx];
          const item = (project.scaffoldingItems || []).find((s) => s.id === cfg.scaffoldingId);
          const scafLabel = item?.label || cfg.scaffoldingLabel || cfg.scaffoldingId;
          const scafNumber = item?.scaffoldingNumber || idx + 1;
          const prevScafRemoval = toDateOnlyString(item?.currentRemovalDate) || previousEndStr;

          if (item && !item.originalRemovalDate) {
            item.originalRemovalDate = project.originalRemovalDate || prevScafRemoval;
          }

          const cfgUnit: 'DAYS' | 'MONTHS' = cfg.extensionType === 'MONTHS' ? 'MONTHS' : 'DAYS';
          let cfgVal = Math.trunc(Number(cfg.extensionValue ?? 0));
          let scafEndStr: string;
          if (cfg.endDate && cfg.endDate.trim() && (!cfgVal || cfgVal < 1)) {
            scafEndStr = toDateOnlyString(cfg.endDate);
            if (!scafEndStr) throw new Error(`Invalid extension end date for ${scafLabel}.`);
            const prevD = new Date(prevScafRemoval + 'T00:00:00Z');
            const nextD = new Date(scafEndStr + 'T00:00:00Z');
            const diff = Math.round((nextD.getTime() - prevD.getTime()) / (1000 * 60 * 60 * 24));
            if (diff < 1) {
              throw new Error(`Extension end date for ${scafLabel} must be at least 1 day after ${prevScafRemoval}.`);
            }
            cfgVal = diff;
          } else {
            if (!Number.isFinite(cfgVal) || cfgVal < 1) {
              throw new Error(`Extension duration for ${scafLabel} must be a positive integer.`);
            }
            scafEndStr = calculateExtendedRemovalDate(prevScafRemoval, cfgVal, cfgUnit);
          }

          const effectiveDays =
            cfgUnit === 'MONTHS' ? cfgVal * RENTAL_CONSTANTS.RENTAL_DAYS_PER_MONTH : cfgVal;
          const scafStatus: 'PAID' | 'UNPAID' = cfg.paymentStatus === 'PAID' ? 'PAID' : 'UNPAID';
          const scafCharge = Math.max(0, round2(Number(cfg.chargeAmount) || 0));
          const scafPayments = scafStatus === 'PAID' ? (cfg.payments || []) : [];

          const prevExtCharge = round2(Number(item?.extraRentalCharges) || 0);
          const prevExtPaid = round2(Number(item?.rentalPaidAmount) || 0);
          const prevExtOutstanding = Math.max(0, round2(prevExtCharge - prevExtPaid));
          const maxExtCollectible = round2(prevExtOutstanding + scafCharge);

          const extRecordId = `sext-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`;
          const paidNow =
            scafStatus === 'PAID' && scafPayments.length > 0
              ? this.recordScaffoldingCategoryPayments({
                project,
                scaffoldingId: cfg.scaffoldingId,
                scaffoldingNumber: scafNumber,
                scaffoldingLabel: scafLabel,
                category: 'EXTEND_RENTAL',
                recordId: extRecordId,
                chargeAmount: projectMaxCollectible,
                payments: scafPayments,
                actorId: data.actorId,
                actorName: data.actorName,
                now,
              })
              : 0;

          if (item) {
            item.currentRemovalDate = scafEndStr;
            if (cfgUnit === 'MONTHS') {
              item.extraRentalMonths = (item.extraRentalMonths || 0) + cfgVal;
            }
            item.extraRentalDays = (item.extraRentalDays || 0) + effectiveDays;
            item.extraRentalCharges = round2(prevExtCharge + scafCharge);
            item.rentalPaidAmount = round2(prevExtPaid + paidNow);
            item.rentalBalanceAmount = Math.max(0, round2(item.extraRentalCharges - item.rentalPaidAmount));
            item.updatedAt = now;
          }

          const recordPaymentStatus: 'PAID' | 'PARTIALLY_PAID' | 'UNPAID' =
            paidNow <= 0
              ? 'UNPAID'
              : round2(maxExtCollectible - paidNow) > 0
                ? 'PARTIALLY_PAID'
                : 'PAID';

          const extRecord: ScaffoldingRentalExtensionRecord = {
            id: extRecordId,
            projectId: project.id,
            scaffoldingId: cfg.scaffoldingId,
            scaffoldingNumber: scafNumber,
            scaffoldingLabel: scafLabel,
            previousRemovalDate: prevScafRemoval,
            extensionType: cfgUnit,
            extensionValue: cfgVal,
            effectiveDays,
            newRemovalDate: scafEndStr,
            paymentStatus: recordPaymentStatus,
            previousChargeAmount: prevExtCharge,
            previousPaidAmount: prevExtPaid,
            previousOutstanding: prevExtOutstanding,
            chargeAmount: scafCharge,
            paidAmount: paidNow,
            balanceAmount: Math.max(0, round2(maxExtCollectible - paidNow)),
            reason: cfg.reason?.trim() || undefined,
            createdAt: now,
            createdById: data.actorId,
            createdByName: data.actorName,
          };
          project.rentalExtensionHistory.unshift(extRecord);

          resolvedScaffoldingCharges.push({
            scaffoldingId: cfg.scaffoldingId,
            scaffoldingLabel: scafLabel,
            charge: scafCharge,
          });

          extAmount = round2(extAmount + scafCharge);
          extPaymentReceived = round2(extPaymentReceived + paidNow);
          if (scafEndStr > maxEndStr) maxEndStr = scafEndStr;
          if (effectiveDays > maxEffectiveDays) maxEffectiveDays = effectiveDays;
          if (cfg.reason?.trim()) reasonSummaryList.push(`${scafLabel}: ${cfg.reason.trim()}`);
        }

        const allItemEnds = (project.scaffoldingItems || [])
          .map((it) => toDateOnlyString(it.currentRemovalDate))
          .filter(Boolean) as string[];
        newEndStr = allItemEnds.reduce((acc, d) => (d > acc ? d : acc), maxEndStr);
        unit = 'DAYS';
        addedValue = maxEffectiveDays || 1;
        extBalance = Math.max(0, round2(extAmount - extPaymentReceived));
        project.extensionChargesTotal = round2((Number(project.extensionChargesTotal) || 0) + extAmount);

        if (project.scaffoldingItems && project.scaffoldingItems.length > 0) {
          const summaryAfterExt = computeProjectFinancialSummary(project);
          nextTotal = summaryAfterExt.totalAgreedAmount;
          nextReceived = summaryAfterExt.totalReceived;
          nextBalance = summaryAfterExt.totalBalance;
        } else {
          nextTotal = round2(prevTotal + extAmount);
          nextReceived = round2(prevReceived + extPaymentReceived);
          nextBalance = Math.max(0, round2(nextTotal - nextReceived));
        }
      } else {
        if (!Number.isFinite(addedValue) || addedValue < 1) {
          throw new Error('Extension duration must be a positive integer.');
        }

        // Scaffolding-wise Extension Charges
        if (Array.isArray(data.scaffoldingCharges) && data.scaffoldingCharges.length > 0) {
          resolvedScaffoldingCharges = data.scaffoldingCharges.map((sc) => ({
            scaffoldingId: sc.scaffoldingId,
            scaffoldingLabel: sc.scaffoldingLabel,
            charge: Math.max(0, round2(sc.charge)),
          }));
        } else if (Array.isArray(data.selectedScaffoldingIds) && data.selectedScaffoldingIds.length > 0) {
          const perCharge = Math.max(0, round2(Number(data.chargePerScaffolding) || 0));
          resolvedScaffoldingCharges = data.selectedScaffoldingIds.map((sid) => {
            const item = (project.scaffoldingItems || []).find((s) => s.id === sid);
            return {
              scaffoldingId: sid,
              scaffoldingLabel: item?.label || sid,
              charge: perCharge,
            };
          });
        }

        const scaffoldingExtTotal = resolvedScaffoldingCharges
          ? round2(resolvedScaffoldingCharges.reduce((s, c) => s + c.charge, 0))
          : 0;

        const hasDirectProjectTotals = data.projectTotalAmount !== undefined;
        extAmount = scaffoldingExtTotal > 0
          ? scaffoldingExtTotal
          : Number(data.extensionAmount ?? data.additionalCharges ?? 0);
        extPaymentReceived = Number(data.paymentReceived ?? 0);
        if (!hasDirectProjectTotals) {
          if (!Number.isFinite(extAmount) || extAmount < 0 || (extAmount === 0 && !resolvedScaffoldingCharges)) {
            throw new Error('Extension Amount must be greater than zero.');
          }
          if (!Number.isFinite(extPaymentReceived) || extPaymentReceived < 0) {
            throw new Error('Payment Received cannot be negative.');
          }
          if (extPaymentReceived > extAmount) {
            throw new Error('Payment Received cannot exceed Extension Amount.');
          }
        }

        newEndStr = calculateExtendedRemovalDate(previousEndStr, addedValue, unit);

        nextTotal =
          data.projectTotalAmount !== undefined
            ? round2(Number(data.projectTotalAmount))
            : round2(prevTotal + extAmount);
        nextReceived =
          data.projectPaymentReceived !== undefined
            ? round2(Number(data.projectPaymentReceived))
            : round2(prevReceived + extPaymentReceived);

        if (isNaN(nextTotal) || nextTotal < 0) {
          throw new Error('Total Agreed Price cannot be negative.');
        }
        if (isNaN(nextReceived) || nextReceived < 0) {
          throw new Error('Total Payment Received cannot be negative.');
        }

        nextBalance =
          data.projectBalanceAmount !== undefined
            ? round2(Number(data.projectBalanceAmount))
            : round2(nextTotal - nextReceived);

        if (isNaN(nextBalance) || nextBalance < 0) {
          throw new Error('Balance Amount cannot be negative.');
        }
        if (Math.abs((nextTotal - nextReceived) - nextBalance) > 0.01) {
          throw new Error('Balance Amount must equal Total Agreed Price − Total Payment Received.');
        }

        if (hasDirectProjectTotals) {
          extAmount = Math.max(0, round2(nextTotal - prevTotal));
          extPaymentReceived = Math.max(0, round2(nextReceived - prevReceived));
        }
        extBalance = Math.max(0, round2(extAmount - extPaymentReceived));

        if (scaffoldingExtTotal > 0) {
          project.extensionChargesTotal = round2((Number(project.extensionChargesTotal) || 0) + scaffoldingExtTotal);
        }

        const summaryAfterExt =
          scaffoldingExtTotal > 0 && project.scaffoldingItems && project.scaffoldingItems.length > 0
            ? computeProjectFinancialSummary(project)
            : null;
        if (summaryAfterExt) {
          nextTotal = summaryAfterExt.totalAgreedAmount;
          nextReceived = summaryAfterExt.totalReceived;
          nextBalance = summaryAfterExt.totalBalance;
        }
      }

      const reasonText =
        (data.extensionReason || '').trim() ||
        (reasonSummaryList.length > 0 ? reasonSummaryList.join(' | ') : '') ||
        `Extended by ${addedValue} ${unit === 'DAYS' ? (addedValue === 1 ? 'Day' : 'Days') : (addedValue === 1 ? 'Month' : 'Months')}`;

      const oldStatus = project.status;
      project.status = 'EXTENDED';
      if (project.dismantleStatus === 'IN_PROGRESS' || project.dismantleStatus === 'COMPLETED') {
        project.dismantleStatus = 'PENDING';
      }
      project.rentalEndDate = newEndStr;
      project.removalDate = newEndStr;
      project.bufferEndDate = undefined;
      project.bufferDaysApplied = undefined;
      project.bufferActivatedAt = undefined;
      project.updatedAt = now;

      if (
        extPaymentReceived > 0 &&
        (!project.scaffoldingItems || project.scaffoldingItems.length === 0)
      ) {
        if (!project.scaffoldingPayments) project.scaffoldingPayments = [];
        project.scaffoldingPayments.unshift({
          id: `pay-ext-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          projectId: project.id,
          scaffoldingId: 'PROJECT_GENERAL',
          scaffoldingNumber: 0,
          scaffoldingLabel: 'Extra Rental Payment',
          chargeCategory: 'EXTEND_RENTAL',
          paymentDate: now.slice(0, 10),
          amount: extPaymentReceived,
          paymentMode: 'OTHER',
          remarks: 'Payment recorded during Rental Extension',
          recordedById: data.actorId,
          recordedByName: data.actorName,
          createdAt: now,
        });
      }

      project.totalAmount = nextTotal;
      project.agreedProjectPrice = project.totalAmount;
      project.paymentReceived = nextReceived;
      project.advancePaidAmount = project.paymentReceived;
      project.balanceAmount = nextBalance;
      project.completionDueAmount = project.balanceAmount;
      project.paymentStatus = nextReceived <= 0 ? 'UNPAID' : nextBalance <= 0 ? 'PAID' : 'PARTIALLY_PAID';
      project.projectColor = classifyProjectColor(project).color;

      const customer = state.customers.find(c => c.id === project.customerId);
      if (customer) {
        const stats = computeCustomerStatsFromProjects(customer.id, state.projects);
        customer.outstandingBalance = stats.outstandingBalance;
        customer.activeRentalsCount = stats.activeRentalsCount;
        customer.updatedAt = now;
      }

      const installDate = getProjectInstallDateStr(project);
      if (installDate) {
        const dur = calculateRentalDurationBreakdown(installDate, newEndStr);
        if (!dur.isInvalid) {
          project.rentalDurationMonths = dur.months;
          project.rentalDurationDays = dur.days;
          project.rentalDurationDisplay = dur.display;
          project.durationMonths = Math.max(1, dur.months || project.durationMonths || 1);
        }
      }

      const historyEntry: RentalHistoryEntry = {
        id: `rh-ext-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        projectId: project.id,
        projectCode: project.projectCode,
        actionType: 'EXTEND_RENTAL',
        originalRemovalDate: project.originalRemovalDate,
        previousRemovalDate: previousEndStr,
        newRemovalDate: newEndStr,
        addedValue,
        addedUnit: unit,
        extensionAmount: extAmount,
        selectedScaffoldingIds: resolvedScaffoldingCharges?.map((s) => s.scaffoldingId),
        selectedScaffoldingLabels: resolvedScaffoldingCharges?.map((s) => s.scaffoldingLabel),
        scaffoldingCharges: resolvedScaffoldingCharges,
        startDate: data.startDate || previousEndStr,
        endDate: newEndStr,
        chargePerScaffolding: data.chargePerScaffolding,
        paymentReceived: extPaymentReceived,
        balanceAmount: extBalance,
        totalAgreedPrice: nextTotal,
        reason: reasonText,
        changedAt: now,
        changedById: data.actorId,
        changedByName: data.actorName,
      };
      if (!project.rentalHistory) project.rentalHistory = [];
      project.rentalHistory.unshift(historyEntry);

      const durationMonthsEquivalent =
        unit === 'MONTHS'
          ? addedValue
          : Math.max(1, Math.ceil(addedValue / RENTAL_CONSTANTS.RENTAL_DAYS_PER_MONTH));

      const rentalExtension: RentalExtension = {
        id: `ext-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        extensionNumber,
        projectId: project.id,
        projectCode: project.projectCode,
        originalRentalEndDate: project.originalRemovalDate,
        previousRentalEndDate: previousEndStr,
        newRentalEndDate: newEndStr,
        durationMonths: durationMonthsEquivalent,
        extensionUnit: unit,
        extensionValue: addedValue,
        extensionReason: reasonText,
        monthlyRentalRate: rate,
        additionalCharges: extAmount,
        extensionAmount: extAmount,
        selectedScaffoldingIds: resolvedScaffoldingCharges?.map((s) => s.scaffoldingId),
        selectedScaffoldingLabels: resolvedScaffoldingCharges?.map((s) => s.scaffoldingLabel),
        scaffoldingCharges: resolvedScaffoldingCharges,
        startDate: data.startDate || previousEndStr,
        endDate: newEndStr,
        chargePerScaffolding: data.chargePerScaffolding,
        paymentReceived: extPaymentReceived,
        balanceAmount: extBalance,
        approvalStatus: 'APPROVED',
        approvedBy: data.actorId,
        approverName: data.actorName,
        approvedAt: now,
        createdBy: data.actorId,
        creatorName: data.actorName,
        createdAt: now,
      };
      state.rentalExtensions.unshift(rentalExtension);

      const unitLabel = unit === 'DAYS' ? (addedValue === 1 ? 'Day' : 'Days') : (addedValue === 1 ? 'Month' : 'Months');

      // Record Activity & Audit
      state.activityEvents.unshift({
        id: `act-${Date.now()}`,
        projectId: project.id,
        eventType: 'RENTAL_EXTENDED',
        eventTitle: `Rental Extended by ${addedValue} ${unitLabel}`,
        eventDescription: `Effective removal date updated from ${previousEndStr} to ${newEndStr} (Original: ${project.originalRemovalDate}). Extension Charge: ₹${extAmount.toLocaleString('en-IN')}, Payment Received: ₹${extPaymentReceived.toLocaleString('en-IN')}. Reason: ${reasonText}`,
        actorId: data.actorId,
        actorName: data.actorName,
        createdAt: now,
      });

      state.auditLogs.unshift({
        id: `aud-${Date.now()}`,
        actorId: data.actorId,
        actorEmail: data.actorName,
        action: 'RENTAL_EXTENDED',
        entityTable: 'projects',
        entityId: project.id,
        oldState: {
          removalDate: previousEndStr,
          status: oldStatus,
          totalAmount: prevTotal,
          paymentReceived: prevReceived,
        },
        newState: {
          removalDate: newEndStr,
          addedValue,
          addedUnit: unit,
          extensionAmount: extAmount,
          extPaymentReceived,
          totalAmount: nextTotal,
          paymentReceived: nextReceived,
          balanceAmount: nextBalance,
          status: 'EXTENDED',
        },
        createdAt: now,
      });

      // Notification to Admin to bill extension
      state.notifications.unshift({
        id: `notif-${Date.now()}`,
        roleTarget: 'ADMIN',
        title: `Rental Extension Approved: ${project.projectCode}`,
        message: `Project extended by ${addedValue} ${unitLabel} until ${newEndStr}.`,
        type: 'INFO',
        entityType: 'RENTAL',
        entityId: project.id,
        isRead: false,
        createdAt: now,
      });

      ReminderService.syncProjectRentalExpiryInState(state, project);

      return { project, rentalExtension };
    });
  }
}
