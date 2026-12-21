// ALOKHANDWALA - Formatting and Localization Utilities (en-IN, INR)

export const NON_ACTIVE_PROJECT_STATUSES = [
  'NOT_INSTALLED',
  'SITE_CREATED',
  'QUOTATION_DRAFT',
  'QUOTATION_SENT',
  'QUOTATION_ACCEPTED',
] as const;

export function isEligibleActiveProjectStatus(status?: string | null): boolean {
  if (!status) return false;
  return !(NON_ACTIVE_PROJECT_STATUSES as readonly string[]).includes(status);
}

const CUSTOMER_ACTIVE_RENTAL_STATUSES = new Set([
  'INSTALLED',
  'ACTIVE_RENTAL',
  'BUFFER_PERIOD',
  'EXTENSION_REQUESTED',
  'EXTENDED',
  'SHIFTING_PENDING',
  'SHIFTING_IN_PROGRESS',
  'REMOVAL_PENDING',
]);

export const RECEIVABLE_ELIGIBLE_PROJECT_STATUSES = new Set<string>([
  'CONFIRMED_PROJECT',
  'SCHEDULED',
  'INSTALLED',
  'ACTIVE_RENTAL',
  'BUFFER_PERIOD',
  'EXTENSION_REQUESTED',
  'EXTENDED',
  'SHIFTING_PENDING',
  'SHIFTING_IN_PROGRESS',
  'REMOVAL_PENDING',
]);

export function isReceivableEligibleProjectStatus(status?: string | null): boolean {
  if (!status) return false;
  return RECEIVABLE_ELIGIBLE_PROJECT_STATUSES.has(status);
}

export function computeProjectFinancialSummary(project: {
  scaffoldingItems?: Array<{
    id?: string;
    scaffoldingNumber?: number;
    label?: string;
    amount?: number;
    receivedAmount?: number;
  }>;
  scaffoldingPayments?: Array<{
    scaffoldingId?: string;
    chargeCategory?: 'SCAFFOLDING' | 'BUFFER_PERIOD' | 'EXTEND_RENTAL';
    amount?: number;
    isReversed?: boolean;
  }>;
  vehicleCharges?: number;
  bufferChargesTotal?: number;
  extensionChargesTotal?: number;
  otherAdditionalCharges?: number;
  totalAmount?: number;
  agreedProjectPrice?: number;
  quotationAmount?: number;
  paymentReceived?: number;
  advancePaidAmount?: number;
}) {
  const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
  const items = Array.isArray(project.scaffoldingItems) ? project.scaffoldingItems : [];
  const payments = Array.isArray(project.scaffoldingPayments) ? project.scaffoldingPayments : [];
  const activePayments = payments.filter((p) => !p?.isReversed);
  const vehicleCharges = 0; // Vehicle charges removed from financial calculations
  const bufferChargesTotal = Math.max(0, round2(Number(project.bufferChargesTotal) || 0));
  const extensionChargesTotal = Math.max(0, round2(Number(project.extensionChargesTotal) || 0));
  const otherAdditionalCharges = Math.max(0, round2(Number(project.otherAdditionalCharges) || 0));

  const bufferPaidTotal = round2(
    activePayments
      .filter((p) => p.chargeCategory === 'BUFFER_PERIOD')
      .reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0)
  );
  const bufferBalanceTotal = Math.max(0, round2(bufferChargesTotal - bufferPaidTotal));

  const extensionPaidTotal = round2(
    activePayments
      .filter((p) => p.chargeCategory === 'EXTEND_RENTAL')
      .reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0)
  );
  const extensionBalanceTotal = Math.max(0, round2(extensionChargesTotal - extensionPaidTotal));

  if (items.length > 0) {
    const totalScaffoldingAmount = round2(
      items.reduce((sum, item) => sum + Math.max(0, Number(item.amount) || 0), 0)
    );
    const totalScaffoldingReceived = round2(
      items.reduce((sum, item) => sum + Math.max(0, Number(item.receivedAmount) || 0), 0)
    );
    const totalScaffoldingBalance = round2(
      items.reduce(
        (sum, item) =>
          sum + Math.max(0, round2((Number(item.amount) || 0) - (Number(item.receivedAmount) || 0))),
        0
      )
    );
    const totalAgreedAmount = round2(
      totalScaffoldingAmount +
      bufferChargesTotal +
      extensionChargesTotal +
      otherAdditionalCharges
    );
    const generalPaidTotal = round2(
      activePayments
        .filter((p: any) => p.scaffoldingId === 'PROJECT_GENERAL' && (!p.chargeCategory || p.chargeCategory === 'SCAFFOLDING'))
        .reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0)
    );
    const totalReceived = round2(totalScaffoldingReceived + generalPaidTotal + bufferPaidTotal + extensionPaidTotal);
    const totalBalance = Math.max(0, round2(totalAgreedAmount - totalReceived));

    return {
      hasScaffoldingBreakdown: true,
      scaffoldingCount: items.length,
      totalScaffoldingAmount,
      totalScaffoldingReceived,
      totalScaffoldingBalance,
      vehicleCharges,
      bufferChargesTotal,
      bufferPaidTotal,
      bufferBalanceTotal,
      extensionChargesTotal,
      extensionPaidTotal,
      extensionBalanceTotal,
      otherAdditionalCharges,
      totalAgreedAmount,
      totalReceived,
      totalBalance,
    };
  }

  const totalAgreedAmount = Math.max(
    0,
    round2(Number(project.totalAmount ?? project.agreedProjectPrice ?? project.quotationAmount ?? 0))
  );
  const totalReceived =
    payments.length > 0
      ? round2(
          Math.max(0, round2(Number((project as any).openingPaymentReceived ?? 0))) +
            activePayments.reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0)
        )
      : Math.max(0, round2(Number(project.paymentReceived ?? project.advancePaidAmount ?? 0)));
  const totalBalance = Math.max(0, round2(totalAgreedAmount - totalReceived));

  return {
    hasScaffoldingBreakdown: false,
    scaffoldingCount: 0,
    totalScaffoldingAmount: totalAgreedAmount,
    totalScaffoldingReceived: totalReceived,
    totalScaffoldingBalance: totalBalance,
    vehicleCharges,
    bufferChargesTotal,
    bufferPaidTotal,
    bufferBalanceTotal,
    extensionChargesTotal,
    extensionPaidTotal,
    extensionBalanceTotal,
    otherAdditionalCharges,
    totalAgreedAmount,
    totalReceived,
    totalBalance,
  };
}

export function getProjectOutstandingBalance(project: {
  scaffoldingItems?: Array<{ amount?: number; receivedAmount?: number }>;
  vehicleCharges?: number;
  bufferChargesTotal?: number;
  extensionChargesTotal?: number;
  otherAdditionalCharges?: number;
  totalAmount?: number;
  agreedProjectPrice?: number;
  quotationAmount?: number;
  paymentReceived?: number;
  advancePaidAmount?: number;
}): number {
  return computeProjectFinancialSummary(project).totalBalance;
}

export interface CommonScaffoldingAllocationRow {
  scaffoldingId: string;
  scaffoldingNumber: number;
  scaffoldingLabel: string;
  currentBalance: number;
  allocatedAmount: number;
  newBalance: number;
}

export interface CommonScaffoldingAllocationResult {
  paymentAmount: number;
  totalEligibleBalance: number;
  totalAllocated: number;
  remainingOutstanding: number;
  exceedsMax: boolean;
  allocations: CommonScaffoldingAllocationRow[];
}

/**
 * Fair, capped equal distribution of a customer payment across all scaffolding units
 * with outstanding balance > 0 (working in integer paise for exact decimal accuracy).
 */
export function computeCommonScaffoldingAllocation(
  items: Array<{
    id: string;
    scaffoldingNumber?: number;
    label?: string;
    amount?: number;
    receivedAmount?: number;
  }>,
  paymentAmount: number
): CommonScaffoldingAllocationResult {
  const toPaise = (v: number) => Math.max(0, Math.round((Number(v) || 0) * 100));
  const fromPaise = (p: number) => Math.round(p) / 100;

  const normalized = (items || []).map((it, idx) => {
    const amtP = toPaise(Number(it.amount) || 0);
    const recP = toPaise(Number(it.receivedAmount) || 0);
    const balP = Math.max(0, amtP - recP);
    return {
      scaffoldingId: it.id,
      scaffoldingNumber: it.scaffoldingNumber || idx + 1,
      scaffoldingLabel: it.label || `Scaffolding ${it.scaffoldingNumber || idx + 1}`,
      balPaise: balP,
      allocatedPaise: 0,
    };
  });

  const totalEligiblePaise = normalized.reduce((s, r) => s + r.balPaise, 0);
  const paymentPaise = toPaise(paymentAmount);
  const exceedsMax = paymentPaise > totalEligiblePaise;

  let remainingToDistribute = Math.min(paymentPaise, totalEligiblePaise);

  while (remainingToDistribute > 0) {
    const eligible = normalized.filter((r) => r.balPaise - r.allocatedPaise > 0);
    if (eligible.length === 0) break;

    const equalShare = Math.floor(remainingToDistribute / eligible.length);
    if (equalShare === 0) {
      // Distribute remaining odd paise (<= eligible.length - 1) 1 paisa at a time
      for (const unit of eligible) {
        if (remainingToDistribute <= 0) break;
        if (unit.balPaise - unit.allocatedPaise > 0) {
          unit.allocatedPaise += 1;
          remainingToDistribute -= 1;
        }
      }
      break;
    }

    let distributedInRound = 0;
    for (const unit of eligible) {
      const cap = unit.balPaise - unit.allocatedPaise;
      const give = Math.min(cap, equalShare);
      unit.allocatedPaise += give;
      remainingToDistribute -= give;
      distributedInRound += give;
    }
    if (distributedInRound === 0) break;
  }

  const totalAllocatedPaise = normalized.reduce((s, r) => s + r.allocatedPaise, 0);

  return {
    paymentAmount: fromPaise(paymentPaise),
    totalEligibleBalance: fromPaise(totalEligiblePaise),
    totalAllocated: fromPaise(totalAllocatedPaise),
    remainingOutstanding: fromPaise(Math.max(0, totalEligiblePaise - totalAllocatedPaise)),
    exceedsMax,
    allocations: normalized.map((r) => ({
      scaffoldingId: r.scaffoldingId,
      scaffoldingNumber: r.scaffoldingNumber,
      scaffoldingLabel: r.scaffoldingLabel,
      currentBalance: fromPaise(r.balPaise),
      allocatedAmount: fromPaise(r.allocatedPaise),
      newBalance: fromPaise(Math.max(0, r.balPaise - r.allocatedPaise)),
    })),
  };
}

/**
 * Divide an amount equally across N selected scaffolding IDs in integer paise,
 * allocating any rounding difference to the FINAL selected unit so sum === totalAmount exactly.
 * Example: 5000 across 3 -> [1666.67, 1666.67, 1666.66]
 */
export function splitAmountEquallyAcrossIds(
  ids: string[],
  totalAmount: number
): Record<string, number> {
  const result: Record<string, number> = {};
  if (!ids || ids.length === 0) return result;
  const totalPaise = Math.max(0, Math.round((Number(totalAmount) || 0) * 100));
  if (ids.length === 1) {
    result[ids[0]] = totalPaise / 100;
    return result;
  }
  const perUnitRounded = Math.round(totalPaise / ids.length);
  let allocatedSoFar = 0;
  for (let i = 0; i < ids.length; i++) {
    if (i === ids.length - 1) {
      result[ids[i]] = Math.max(0, totalPaise - allocatedSoFar) / 100;
    } else {
      const give = Math.min(perUnitRounded, Math.max(0, totalPaise - allocatedSoFar));
      result[ids[i]] = give / 100;
      allocatedSoFar += give;
    }
  }
  return result;
}

/**
 * Compute previous financial totals for ONLY the selected scaffolding IDs.
 * Never includes unselected scaffolding units.
 */
export function computeSelectedUnitsFinancialSummary(
  project: {
    scaffoldingItems?: Array<{
      id: string;
      amount?: number;
      receivedAmount?: number;
      bufferCharges?: number;
      bufferPaidAmount?: number;
      extraRentalCharges?: number;
      rentalPaidAmount?: number;
    }>;
    totalAmount?: number;
    agreedProjectPrice?: number;
    quotationAmount?: number;
    paymentReceived?: number;
    advancePaidAmount?: number;
  },
  selectedIds: string[]
) {
  const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
  const items = Array.isArray(project.scaffoldingItems) ? project.scaffoldingItems : [];
  if (items.length === 0) {
    const fin = computeProjectFinancialSummary(project);
    return {
      totalAgreed: fin.totalAgreedAmount,
      totalReceived: fin.totalReceived,
      totalOutstanding: fin.totalBalance,
    };
  }
  const selectedSet = new Set(selectedIds);
  const selected = items.filter((it) => selectedSet.has(it.id));
  const totalAgreed = round2(
    selected.reduce(
      (s, it) =>
        s +
        Math.max(0, Number(it.amount) || 0) +
        Math.max(0, Number(it.bufferCharges) || 0) +
        Math.max(0, Number(it.extraRentalCharges) || 0),
      0
    )
  );
  const totalReceived = round2(
    selected.reduce(
      (s, it) =>
        s +
        Math.max(0, Number(it.receivedAmount) || 0) +
        Math.max(0, Number(it.bufferPaidAmount) || 0) +
        Math.max(0, Number(it.rentalPaidAmount) || 0),
      0
    )
  );
  const totalOutstanding = Math.max(0, round2(totalAgreed - totalReceived));
  return { totalAgreed, totalReceived, totalOutstanding };
}

/**
 * Distribute a new received amount equally across selected scaffoldings,
 * capping each unit at its (previousOutstanding + newCharge) so no balance ever goes negative.
 */
export function distributeSelectedReceivedAmount(
  units: Array<{ id: string; maxCollectible: number }>,
  totalReceived: number
): Record<string, number> {
  const result: Record<string, number> = {};
  if (!units || units.length === 0) return result;
  const toPaise = (v: number) => Math.max(0, Math.round((Number(v) || 0) * 100));

  const state = units.map((u) => ({
    id: u.id,
    capP: toPaise(u.maxCollectible),
    allocP: 0,
  }));
  const totalCapP = state.reduce((s, u) => s + u.capP, 0);
  let rem = Math.min(toPaise(totalReceived), totalCapP);

  while (rem > 0) {
    const eligible = state.filter((u) => u.capP - u.allocP > 0);
    if (eligible.length === 0) break;
    const share = Math.floor(rem / eligible.length);
    if (share === 0) {
      for (const u of eligible) {
        if (rem <= 0) break;
        if (u.capP - u.allocP > 0) {
          u.allocP += 1;
          rem -= 1;
        }
      }
      break;
    }
    let moved = 0;
    for (const u of eligible) {
      const give = Math.min(u.capP - u.allocP, share);
      u.allocP += give;
      rem -= give;
      moved += give;
    }
    if (moved === 0) break;
  }

  for (const u of state) {
    result[u.id] = u.allocP / 100;
  }
  return result;
}

/**
 * Compute per-scaffolding Total Received and Total Overdue across Base, Buffer, and Extra Rental.
 * Vehicle charges are excluded as they are tracked at the project level only.
 */
export function computeScaffoldingRowTotals(item: {
  amount?: number;
  receivedAmount?: number;
  bufferCharges?: number;
  bufferPaidAmount?: number;
  extraRentalCharges?: number;
  rentalPaidAmount?: number;
}): {
  totalReceived: number;
  totalOverdue: number;
} {
  const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
  const baseAmount = Math.max(0, Number(item.amount) || 0);
  const baseReceived = Math.max(0, Number(item.receivedAmount) || 0);
  const bufferCharges = Math.max(0, Number(item.bufferCharges) || 0);
  const bufferPaid = Math.max(0, Number(item.bufferPaidAmount) || 0);
  const extraRentalCharges = Math.max(0, Number(item.extraRentalCharges) || 0);
  const extraRentalPaid = Math.max(0, Number(item.rentalPaidAmount) || 0);

  const totalAgreed = r2(baseAmount + bufferCharges + extraRentalCharges);
  const totalReceived = r2(baseReceived + bufferPaid + extraRentalPaid);
  const totalOverdue = Math.max(0, r2(totalAgreed - totalReceived));

  return {
    totalReceived,
    totalOverdue,
  };
}

/**
 * Full per-scaffolding financial breakdown across Base, Buffer, and Extra Rental (no vehicle charges).
 */
export function getScaffoldingFinancialBreakdown(item: {
  amount?: number;
  receivedAmount?: number;
  bufferCharges?: number;
  bufferPaidAmount?: number;
  extraRentalCharges?: number;
  rentalPaidAmount?: number;
}) {
  const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
  const baseAmount = Math.max(0, r2(Number(item.amount) || 0));
  const baseReceived = Math.max(0, r2(Number(item.receivedAmount) || 0));
  const baseOutstanding = Math.max(0, r2(baseAmount - baseReceived));

  const bufferCharges = Math.max(0, r2(Number(item.bufferCharges) || 0));
  const bufferReceived = Math.max(0, r2(Number(item.bufferPaidAmount) || 0));
  const bufferOutstanding = Math.max(0, r2(bufferCharges - bufferReceived));

  const extraRentalCharges = Math.max(0, r2(Number(item.extraRentalCharges) || 0));
  const extraRentalReceived = Math.max(0, r2(Number(item.rentalPaidAmount) || 0));
  const extraRentalOutstanding = Math.max(0, r2(extraRentalCharges - extraRentalReceived));

  const totalAgreed = r2(baseAmount + bufferCharges + extraRentalCharges);
  const totalReceived = r2(baseReceived + bufferReceived + extraRentalReceived);
  const finalOutstanding = Math.max(0, r2(totalAgreed - totalReceived));

  return {
    baseAmount,
    baseReceived,
    baseOutstanding,
    bufferCharges,
    bufferReceived,
    bufferOutstanding,
    extraRentalCharges,
    extraRentalReceived,
    extraRentalOutstanding,
    totalAgreed,
    totalReceived,
    finalOutstanding,
  };
}

/**
 * Compute per-project dismantling progress & whether any dismantled unit still has unpaid balance.
 */
export function getProjectDismantleSummary(project: {
  status?: string;
  dismantleStatus?: string;
  actualDismantlingDate?: string | null;
  totalAmount?: number;
  paymentReceived?: number;
  balanceAmount?: number;
  scaffoldingItems?: Array<{
    dismantleStatus?: 'ACTIVE' | 'DISMANTLED';
    amount?: number;
    receivedAmount?: number;
    bufferCharges?: number;
    bufferPaidAmount?: number;
    extraRentalCharges?: number;
    rentalPaidAmount?: number;
  }>;
}) {
  const items = Array.isArray(project.scaffoldingItems) ? project.scaffoldingItems : [];
  if (items.length === 0) {
    const isCompleted =
      project.dismantleStatus === 'COMPLETED' ||
      project.status === 'CLOSED' ||
      project.status === 'RETURNED_RECONCILIATION' ||
      Boolean(project.actualDismantlingDate);
    const bal = Math.max(
      0,
      Math.round(
        (Number(project.balanceAmount ?? (Number(project.totalAmount || 0) - Number(project.paymentReceived || 0))) || 0) *
          100
      ) / 100
    );
    return {
      totalUnits: 0,
      dismantledCount: 0,
      activeCount: 0,
      allDismantled: isCompleted,
      hasDismantledWithBalance: isCompleted && bal > 0,
    };
  }

  const dismantledItems = items.filter((it) => it.dismantleStatus === 'DISMANTLED');
  const activeCount = items.length - dismantledItems.length;
  const allDismantled = activeCount === 0 && items.length > 0;
  const hasDismantledWithBalance = dismantledItems.some(
    (it) => getScaffoldingFinancialBreakdown(it).finalOutstanding > 0
  );

  return {
    totalUnits: items.length,
    dismantledCount: dismantledItems.length,
    activeCount,
    allDismantled,
    hasDismantledWithBalance,
  };
}

export function computeCustomerStatsFromProjects(customerId: string, projects: any[]) {
  const seenProjectIds = new Set<string>();
  const validProjects: any[] = [];
  for (const p of projects || []) {
    if (!p || p.customerId !== customerId || p.status === 'CANCELLED') continue;
    if (p.id && seenProjectIds.has(p.id)) continue;
    if (p.id) seenProjectIds.add(p.id);
    validProjects.push(p);
  }

  const siteKeys = new Set<string>();
  let activeRentalsCount = 0;
  let outstandingBalance = 0;

  for (const p of validProjects) {
    const siteKey = p.siteId || (p.siteName ? `name:${String(p.siteName).trim().toLowerCase()}` : p.id);
    siteKeys.add(siteKey);

    if (CUSTOMER_ACTIVE_RENTAL_STATUSES.has(p.status)) {
      activeRentalsCount++;
    }

    if (isReceivableEligibleProjectStatus(p.status)) {
      const bal = getProjectOutstandingBalance(p);
      outstandingBalance = Math.round((outstandingBalance + bal) * 100) / 100;
    }
  }

  return {
    sitesCount: siteKeys.size,
    projectsCount: validProjects.length,
    activeRentalsCount,
    outstandingBalance,
  };
}

export interface PendingChallanMaterial {
  materialId: string;
  materialName: string;
  itemCode: string;
  unit: string;
  issued: number;
  returned: number;
  lost: number;
  remaining: number;
}

export interface ChallanReconciliationVerification {
  allowed: boolean;
  challanCount: number;
  challanIds: string[];
  pendingMaterials: PendingChallanMaterial[];
  totalIssued: number;
  totalReturned: number;
  totalLost: number;
  totalRemaining: number;
}

/**
 * Verifies whether all materials issued via Challans for a project have been
 * fully accounted for (Remaining = max(0, Issued - Returned - Lost) === 0).
 */
export function verifyProjectChallanReconciliation(
  project: { id?: string; customerId?: string; siteId?: string; siteName?: string },
  allChallans: any[]
): ChallanReconciliationVerification {
  const projSiteName = (project.siteName || '').trim().toLowerCase();

  const matchingChallans = (allChallans || []).filter((c) => {
    if (c.projectId && project.id) {
      return c.projectId === project.id;
    }
    if (!project.customerId || c.customerId !== project.customerId) {
      return false;
    }
    if (project.siteId && c.siteId) {
      return c.siteId === project.siteId;
    }
    const cSiteName = (c.siteName || '').trim().toLowerCase();
    return Boolean(projSiteName && cSiteName && cSiteName === projSiteName);
  });

  const byMaterial = new Map<string, PendingChallanMaterial>();

  for (const ch of matchingChallans) {
    for (const out of ch.outputEntries || []) {
      const existing = byMaterial.get(out.materialId) || {
        materialId: out.materialId,
        materialName: out.materialName || 'Material',
        itemCode: out.itemCode || '',
        unit: out.unit || 'NOS',
        issued: 0,
        returned: 0,
        lost: 0,
        remaining: 0,
      };
      existing.issued += Math.max(0, Number(out.quantity) || 0);
      byMaterial.set(out.materialId, existing);
    }

    for (const ret of ch.inputEntries || []) {
      const existing = byMaterial.get(ret.materialId);
      if (existing) {
        existing.returned += Math.max(0, Number(ret.quantity) || 0);
      }
    }

    for (const lst of ch.lostEntries || []) {
      const existing = byMaterial.get(lst.materialId);
      if (existing) {
        existing.lost += Math.max(0, Number(lst.quantity) || 0);
      }
    }
  }

  const pendingMaterials: PendingChallanMaterial[] = [];
  let totalIssued = 0;
  let totalReturned = 0;
  let totalLost = 0;
  let totalRemaining = 0;

  for (const item of byMaterial.values()) {
    item.remaining = Math.max(0, item.issued - item.returned - item.lost);
    totalIssued += item.issued;
    totalReturned += item.returned;
    totalLost += item.lost;
    totalRemaining += item.remaining;
    if (item.remaining > 0) {
      pendingMaterials.push(item);
    }
  }

  return {
    allowed: pendingMaterials.length === 0,
    challanCount: matchingChallans.length,
    challanIds: matchingChallans.map((c) => c.id),
    pendingMaterials,
    totalIssued,
    totalReturned,
    totalLost,
    totalRemaining,
  };
}

/**
 * Format a number as Indian Currency (INR / ₹)
 * Supports Indian number numbering system (e.g. ₹ 1,50,000.00 or ₹ 12,50,000)
 */
/**
 * Scaffolding Engineering Dimensions Area Calculation - GLOBAL BUSINESS FORMULA
 *
 * Rules:
 *   Condition 1: When Depth > 3 ft:
 *     Elevation Area = Width × (Depth / 3) × Height
 *   Condition 2: When Depth < 3 ft:
 *     Elevation Area = Width × 1 × Height
 *   Condition 3: When Depth = 3 ft:
 *     Elevation Area = Width × 1 × Height
 *
 * Reusable Standard Formula:
 *   const effectiveDepth = depthFt > 3 ? depthFt / 3 : 1;
 *   const area = widthFt * effectiveDepth * heightFt;
 *
 * All inputs normalized to Feet (ft).
 * Returns calculated elevation area in sq. ft. rounded to 2 decimal places.
 */
export function calculateScaffoldingArea(
  width: number,
  depth: number,
  height: number,
  unit: 'FEET' | 'METERS' = 'FEET'
): number {
  if (width <= 0 || height <= 0 || depth <= 0) return 0;

  // Convert meters to feet if unit is METERS (1m = 1 / 0.3048 ft)
  const widthFt = unit === 'METERS' ? width / 0.3048 : width;
  const depthFt = unit === 'METERS' ? depth / 0.3048 : depth;
  const heightFt = unit === 'METERS' ? height / 0.3048 : height;

  // Global Scaffolding Business Formula
  const effectiveDepth = depthFt > 3 ? depthFt / 3 : 1;
  const area = widthFt * effectiveDepth * heightFt;

  return Math.round(area * 100) / 100;
}

export interface ExtractedDimensions {
  width: number;
  depth: number;
  height: number;
  unit: 'FEET' | 'METERS';
  elevationAreaSqFt: number;
  formattedDimensions: string; // e.g. "10 (W) × 15 (D) × 20 (H) FEET"
  formattedArea: string; // e.g. "1,000 sq. ft."
}

/**
 * Robustly extract, normalize, and format scaffolding dimensions from any
 * project, site measurement, or quotation record as the single source of truth.
 */
export function extractProjectDimensions(source: any): ExtractedDimensions {
  if (!source) {
    return {
      width: 0,
      depth: 0,
      height: 0,
      unit: 'FEET',
      elevationAreaSqFt: 0,
      formattedDimensions: 'Dimensions Pending',
      formattedArea: '0 sq. ft.',
    };
  }

  // Handle nested objects: project.measurements, project.siteDimensions, quotation.dimensions, or flat object
  const meas = source.measurements || source.siteDimensions || source.dimensions || source;

  // Width: width or length (in legacy records, length was used as width)
  const width = Number(
    meas.width !== undefined && meas.width !== null
      ? meas.width
      : meas.length !== undefined && meas.length !== null
        ? meas.length
        : meas.w || 0
  ) || 0;

  // Depth: depth or d, default to 3 if not specified
  const depth = Number(
    meas.depth !== undefined && meas.depth !== null
      ? meas.depth
      : meas.d !== undefined && meas.d !== null
        ? meas.d
        : 3
  ) || 3;

  // Height: height or h
  const height = Number(
    meas.height !== undefined && meas.height !== null
      ? meas.height
      : meas.h || 0
  ) || 0;

  // Unit: FEET or METERS
  const rawUnit = (meas.unit || source.unit || 'FEET').toString().toUpperCase();
  const unit: 'FEET' | 'METERS' = rawUnit.includes('M') ? 'METERS' : 'FEET';

  // Elevation Area (Sq. Ft.) - Always calculate from dimensions using Global Formula as Single Source of Truth
  const calculatedArea = (width > 0 && height > 0)
    ? calculateScaffoldingArea(width, depth, height, unit)
    : 0;

  const elevationAreaSqFt = calculatedArea > 0
    ? calculatedArea
    : Number(
      meas.elevationAreaSqFt ||
      source.elevationAreaSqFt ||
      meas.totalAreaSqFt ||
      source.totalAreaSqFt ||
      0
    );

  const formattedDimensions = (width > 0 && height > 0)
    ? `${width} (W) × ${depth} (D) × ${height} (H) ${unit}`
    : 'Dimensions Pending';

  const formattedArea = `${Math.round(elevationAreaSqFt).toLocaleString('en-IN')} sq. ft.`;

  return {
    width,
    depth,
    height,
    unit,
    elevationAreaSqFt: Math.round(elevationAreaSqFt * 100) / 100,
    formattedDimensions,
    formattedArea,
  };
}

export function formatINR(amount: number | undefined | null, includeDecimals = true): string {
  if (amount === undefined || amount === null || isNaN(amount)) {
    return '₹0.00';
  }

  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);

  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: includeDecimals ? 2 : 0,
    maximumFractionDigits: includeDecimals ? 2 : 0,
  }).format(absAmount);

  return isNegative ? `-${formatted}` : formatted;
}

/**
 * Format quantity with unit (e.g. "1,200 Nos", "500 Sets")
 */
export function formatQuantity(quantity: number | undefined | null, unit = 'Nos'): string {
  if (quantity === undefined || quantity === null) return `0 ${unit}`;
  return `${new Intl.NumberFormat('en-IN').format(quantity)} ${unit}`;
}

/**
 * Format Date to readable Indian standard format (DD MMM YYYY)
 */
export function formatDate(dateString?: string | Date | null): string {
  if (!dateString) return '-';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return '-';

  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Format Date & Time for audit and activity logs
 */
export function formatDateTime(dateString?: string | Date | null): string {
  if (!dateString) return '-';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return '-';

  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Calculate difference in days between two dates
 */
export function getDaysDifference(targetDate?: string | Date | null, baseDate = new Date()): number | null {
  if (!targetDate) return null;
  const target = new Date(targetDate);
  if (isNaN(target.getTime())) return null;

  const diffTime = target.getTime() - baseDate.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * Calendar-month date addition arithmetic
 * Accurately handles variable month lengths (28, 30, 31 days)
 */
export function addCalendarMonths(startDate: string | Date, monthsToAdd: number): Date {
  const start =
    typeof startDate === 'string'
      ? toUtcMidnightFromDateOnly(startDate) || new Date(startDate)
      : new Date(startDate);
  // Use UTC methods to prevent local timezone offsets from shifting dates across midnight
  const targetYear = start.getUTCFullYear();
  const targetMonth = start.getUTCMonth() + monthsToAdd;
  const originalDay = start.getUTCDate();

  const result = new Date(Date.UTC(targetYear, targetMonth, 1));
  const maxDaysInTargetMonth = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(originalDay, maxDaysInTargetMonth));

  return result;
}

/**
 * Add days in UTC-safe calendar arithmetic (typically buffer or daily extensions)
 */
export function addDays(startDate: string | Date, daysToAdd: number): Date {
  const start =
    typeof startDate === 'string'
      ? toUtcMidnightFromDateOnly(startDate) || new Date(startDate)
      : new Date(startDate);
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate() + daysToAdd));
}

/**
 * Extract clean YYYY-MM-DD string from any date input
 */
export function toDateOnlyString(dateInput?: string | Date | null): string {
  if (!dateInput) return '';
  if (typeof dateInput === 'string') {
    const clean = dateInput.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(clean)) {
      return clean.slice(0, 10);
    }
    const d = new Date(clean);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  }
  if (isNaN(dateInput.getTime())) return '';
  return dateInput.toISOString().slice(0, 10);
}

/**
 * Calculate New Removal Date = Current Effective Removal Date + Extension Duration (Days or Calendar Months)
 */
export function calculateExtendedRemovalDate(
  baseDate: string | Date,
  amount: number,
  unit: 'DAYS' | 'MONTHS'
): string {
  const safeAmount = Math.max(0, Math.trunc(Number(amount) || 0));
  const resultDate =
    unit === 'DAYS'
      ? addDays(baseDate, safeAmount)
      : addCalendarMonths(baseDate, safeAmount);
  return toDateOnlyString(resultDate);
}

/**
 * Calculate Removal Date from Installation Date + Rental Duration in Months (supports decimals e.g. 1.5, 2.5)
 * Example: 2026-12-01 + 3 Months => 2027-03-01
 */
export function calculateRemovalDateFromMonths(
  installationDate?: string | null,
  monthsValue?: number | string | null
): string {
  if (!installationDate) return '';
  const start = toUtcMidnightFromDateOnly(installationDate);
  if (!start) return '';
  const numMonths = Number(monthsValue);
  if (isNaN(numMonths) || numMonths <= 0) return '';

  const wholeMonths = Math.floor(numMonths);
  const fractionalMonths = numMonths - wholeMonths;
  const extraDays = Math.round(fractionalMonths * 30);

  let target = start;
  if (wholeMonths > 0) {
    target = addCalendarMonths(target, wholeMonths);
  }
  if (extraDays > 0) {
    target = addDays(target, extraDays);
  }
  return toDateOnlyString(target);
}

/**
 * Project statuses where Date of Installation and Date of Removal are not applicable:
 * 1. Not Installed (NOT_INSTALLED)
 * 2. Pending Approval (Draft Quotation) (QUOTATION_DRAFT)
 * 3. Quotation Accepted (QUOTATION_ACCEPTED)
 * 4. Confirmed (Reserved) (CONFIRMED_PROJECT)
 */
export function isDateNotApplicableStatus(status?: string | null): boolean {
  if (!status) return false;
  return (
    status === 'NOT_INSTALLED' ||
    status === 'QUOTATION_DRAFT' ||
    status === 'QUOTATION_ACCEPTED' ||
    status === 'CONFIRMED_PROJECT'
  );
}

/**
 * Single source of truth for Effective Removal Date across Directory, Project Details, Edit Form, & Dashboard
 */
export function getEffectiveRemovalDate(project: {
  bufferEndDate?: string | null;
  removalDate?: string | null;
  rentalEndDate?: string | null;
  actualDismantlingDate?: string | null;
  scaffoldingItems?: Array<{
    dismantleStatus?: 'ACTIVE' | 'DISMANTLED';
    currentRemovalDate?: string | null;
  }>;
} | null | undefined): string {
  if (!project) return '';
  const items = Array.isArray(project.scaffoldingItems) ? project.scaffoldingItems : [];
  if (items.length > 0) {
    const activeItems = items.filter((it) => it.dismantleStatus !== 'DISMANTLED');
    if (activeItems.length > 0) {
      const activeDates = activeItems
        .map(
          (it) =>
            toDateOnlyString(it.currentRemovalDate) ||
            toDateOnlyString(project.removalDate) ||
            toDateOnlyString(project.rentalEndDate)
        )
        .filter((d): d is string => Boolean(d));
      if (activeDates.length > 0) {
        return activeDates.reduce((min, d) => (d < min ? d : min), activeDates[0]);
      }
    } else {
      return (
        project.actualDismantlingDate ||
        project.removalDate ||
        project.rentalEndDate ||
        project.bufferEndDate ||
        ''
      );
    }
  }
  return (
    project.bufferEndDate ||
    project.removalDate ||
    project.rentalEndDate ||
    project.actualDismantlingDate ||
    ''
  );
}

/**
 * Single source of truth for Project Installation Date
 */
export function getProjectInstallDateStr(project: {
  installationDate?: string | null;
  actualInstallationDate?: string | null;
  plannedInstallationDate?: string | null;
  rentalStartDate?: string | null;
} | null | undefined): string {
  if (!project) return '';
  return (
    project.installationDate ||
    project.actualInstallationDate ||
    project.plannedInstallationDate ||
    project.rentalStartDate ||
    ''
  );
}

/**
 * Calculate GST Breakdown (Intra-state = CGST 9% + SGST 9%, Inter-state = IGST 18%)
 */
export function calculateGST(
  taxableAmount: number,
  clientState = 'Maharashtra',
  companyState = 'Maharashtra',
  gstRate = 18
) {
  const isIntraState = clientState.trim().toLowerCase() === companyState.trim().toLowerCase();
  const totalTaxAmount = Math.round(((taxableAmount * gstRate) / 100) * 100) / 100;

  if (isIntraState) {
    const halfRate = gstRate / 2;
    const halfTax = Math.round((totalTaxAmount / 2) * 100) / 100;
    return {
      isIntraState: true,
      cgstRate: halfRate,
      cgstAmount: halfTax,
      sgstRate: halfRate,
      sgstAmount: halfTax,
      igstRate: 0,
      igstAmount: 0,
      totalTax: halfTax * 2,
      totalAmount: taxableAmount + halfTax * 2,
    };
  } else {
    return {
      isIntraState: false,
      cgstRate: 0,
      cgstAmount: 0,
      sgstRate: 0,
      sgstAmount: 0,
      igstRate: gstRate,
      igstAmount: totalTaxAmount,
      totalTax: totalTaxAmount,
      totalAmount: taxableAmount + totalTaxAmount,
    };
  }
}

/**
 * Get human readable status label and Tailwind badge classes
 */
export function getStatusBadgeConfig(status: string) {
  switch (status) {
    case 'SITE_CREATED':
      return {
        label: 'Site Created',
        className: 'bg-stone-100 text-stone-800 border-stone-300',
        dotColor: 'bg-stone-500',
      };
    case 'QUOTATION_DRAFT':
    case 'QUOTATION_SENT':
      return {
        label: 'Pending Approval',
        className: 'bg-amber-50 text-amber-900 border-amber-300',
        dotColor: 'bg-amber-600',
      };
    case 'QUOTATION_ACCEPTED':
      return {
        label: 'Quotation Accepted',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-300',
        dotColor: 'bg-emerald-600',
      };
    case 'QUOTATION_REJECTED':
      return {
        label: 'Quotation Rejected',
        className: 'bg-rose-50 text-rose-800 border-rose-300',
        dotColor: 'bg-rose-600',
      };
    case 'NOT_INSTALLED':
      return {
        label: 'Not Installed',
        className: 'bg-slate-100 text-slate-800 border-slate-300',
        dotColor: 'bg-slate-500',
      };
    case 'CONFIRMED_PROJECT':
      return {
        label: 'Confirmed (Reserved)',
        className: 'bg-blue-50 text-blue-700 border-blue-200',
        dotColor: 'bg-blue-600',
      };
    case 'SCHEDULED':
      return {
        label: 'Installation Scheduled',
        className: 'bg-purple-50 text-purple-700 border-purple-200',
        dotColor: 'bg-purple-600',
      };
    case 'INSTALLED':
    case 'ACTIVE_RENTAL':
      return {
        label: 'Active Rental',
        className: 'bg-emerald-50 text-emerald-800 border-emerald-300',
        dotColor: 'bg-emerald-600',
      };
    case 'BUFFER_PERIOD':
      return {
        label: 'Buffer Period',
        className: 'bg-amber-50 text-amber-800 border-amber-300',
        dotColor: 'bg-amber-600',
      };
    case 'EXTENSION_REQUESTED':
      return {
        label: 'Extension Requested',
        className: 'bg-cyan-50 text-cyan-800 border-cyan-300',
        dotColor: 'bg-cyan-600',
      };
    case 'EXTENDED':
      return {
        label: 'Rental Extended',
        className: 'bg-teal-50 text-teal-800 border-teal-300',
        dotColor: 'bg-teal-600',
      };
    case 'SHIFTING_PENDING':
    case 'SHIFTING_IN_PROGRESS':
      return {
        label: 'Shifting Active',
        className: 'bg-indigo-50 text-indigo-800 border-indigo-200',
        dotColor: 'bg-indigo-600',
      };
    case 'REMOVAL_PENDING':
      return {
        label: 'Removal Pending',
        className: 'bg-orange-50 text-orange-800 border-orange-300',
        dotColor: 'bg-orange-600',
      };
    case 'RETURNED_RECONCILIATION':
      return {
        label: 'Reconciliation',
        className: 'bg-rose-50 text-rose-800 border-rose-300',
        dotColor: 'bg-rose-600',
      };
    case 'CLOSED':
      return {
        label: 'Project Closed',
        className: 'bg-gray-100 text-gray-700 border-gray-300',
        dotColor: 'bg-gray-500',
      };
    case 'CANCELLED':
      return {
        label: 'Cancelled',
        className: 'bg-red-50 text-red-700 border-red-200',
        dotColor: 'bg-red-600',
      };
    default:
      return {
        label: status,
        className: 'bg-slate-100 text-slate-700 border-slate-200',
        dotColor: 'bg-slate-500',
      };
  }
}

export interface RentalDurationBreakdown {
  months: number;
  days: number;
  totalDays: number;
  isOngoing: boolean;
  isInvalid: boolean;
  isScheduled: boolean;
  display: string; // e.g. "2 Months, 15 Days" or "Ongoing – 3 Months, 5 Days"
}

/**
 * Calculate Rental Duration automatically from Installation Date & Removal Date
 * Formula: Rental Duration = Date of Removal - Date of Installation
 * If Removal Date is absent, calculates ongoing duration up to the current date.
 */
export function calculateRentalDurationBreakdown(
  installationDate?: string | null,
  removalDate?: string | null,
  referenceDate?: Date
): RentalDurationBreakdown {
  if (!installationDate || !installationDate.trim()) {
    return {
      months: 0,
      days: 0,
      totalDays: 0,
      isOngoing: false,
      isInvalid: false,
      isScheduled: false,
      display: '',
    };
  }

  const parseUtcDate = (isoDate: string): Date | null => {
    const clean = isoDate.slice(0, 10);
    const parts = clean.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  };

  const start = parseUtcDate(installationDate);
  if (!start) {
    return {
      months: 0,
      days: 0,
      totalDays: 0,
      isOngoing: false,
      isInvalid: false,
      isScheduled: false,
      display: '',
    };
  }

  const hasRemoval = Boolean(removalDate && removalDate.trim());
  const now = referenceDate || new Date();
  const end = hasRemoval
    ? parseUtcDate(removalDate!)
    : new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

  if (!end) {
    return {
      months: 0,
      days: 0,
      totalDays: 0,
      isOngoing: false,
      isInvalid: false,
      isScheduled: false,
      display: '',
    };
  }

  if (hasRemoval && end.getTime() < start.getTime()) {
    return {
      months: 0,
      days: 0,
      totalDays: -1,
      isOngoing: false,
      isInvalid: true,
      isScheduled: false,
      display: 'Removal date cannot be earlier than installation date',
    };
  }

  if (!hasRemoval && end.getTime() < start.getTime()) {
    return {
      months: 0,
      days: 0,
      totalDays: 0,
      isOngoing: true,
      isInvalid: false,
      isScheduled: true,
      display: 'Scheduled (Not Started)',
    };
  }

  const sy = start.getUTCFullYear();
  const sm = start.getUTCMonth() + 1;
  const sd = start.getUTCDate();
  const ey = end.getUTCFullYear();
  const em = end.getUTCMonth() + 1;
  const ed = end.getUTCDate();

  let months = (ey - sy) * 12 + (em - sm);
  let days = ed - sd;

  if (days < 0) {
    months -= 1;
    const daysInPrevMonth = new Date(Date.UTC(ey, em - 1, 0)).getUTCDate();
    days = Math.max(0, daysInPrevMonth - sd) + ed;
  }

  const totalDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const monthLabel = `${months} ${months === 1 ? 'Month' : 'Months'}`;
  const dayLabel = `${days} ${days === 1 ? 'Day' : 'Days'}`;

  let durationText = '';
  if (months > 0 && days > 0) {
    durationText = `${monthLabel}, ${dayLabel}`;
  } else if (months > 0 && days === 0) {
    durationText = monthLabel;
  } else {
    durationText = `${monthLabel}, ${dayLabel}`;
  }

  const display = !hasRemoval ? `Ongoing – ${durationText}` : durationText;

  return {
    months,
    days,
    totalDays,
    isOngoing: !hasRemoval,
    isInvalid: false,
    isScheduled: false,
    display,
  };
}

export type RemainingDaysSeverity = 'success' | 'warning' | 'danger' | 'overdue' | 'neutral';

export interface RemainingDaysInfo {
  days: number | null;
  label: string;
  severity: RemainingDaysSeverity;
  badgeClass: string;
  dotClass: string;
  isAlert: boolean; // true when <= 7 days or overdue
}

function toUtcMidnightFromDateOnly(dateInput?: string | Date | null): Date | null {
  if (!dateInput) return null;
  if (typeof dateInput === 'string') {
    const clean = dateInput.trim().slice(0, 10);
    const parts = clean.split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    }
    const parsed = new Date(dateInput);
    if (isNaN(parsed.getTime())) return null;
    return new Date(Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()));
  }
  if (isNaN(dateInput.getTime())) return null;
  return new Date(Date.UTC(dateInput.getFullYear(), dateInput.getMonth(), dateInput.getDate()));
}

/**
 * Dynamic Remaining Rental Days Calculation & Expiry Alert Classification
 * Formula: Remaining Days = Date of Removal - Current Date (local calendar days)
 * Color Rules:
 *   > 15 days  -> Green (success)
 *   8–15 days  -> Orange (warning)
 *   0–7 days   -> Red Alert (danger)
 *   < 0 days   -> Red Overdue (overdue)
 */
export function getRemainingDaysInfo(
  removalDate?: string | null,
  status?: string,
  referenceDate?: Date
): RemainingDaysInfo {
  if (status === 'CLOSED' || status === 'RETURNED_RECONCILIATION' || status === 'CANCELLED') {
    return {
      days: null,
      label: status === 'CANCELLED' ? 'Cancelled' : 'Removed',
      severity: 'neutral',
      badgeClass: 'bg-stone-100 text-stone-700 border-stone-300',
      dotClass: 'bg-stone-500',
      isAlert: false,
    };
  }

  const target = toUtcMidnightFromDateOnly(removalDate);
  if (!target) {
    return {
      days: null,
      label: 'Not Scheduled',
      severity: 'neutral',
      badgeClass: 'bg-stone-100 text-stone-600 border-stone-200',
      dotClass: 'bg-stone-400',
      isAlert: false,
    };
  }

  const now = referenceDate || new Date();
  const todayUtc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const diffDays = Math.round((target.getTime() - todayUtc.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays > 15) {
    return {
      days: diffDays,
      label: `${diffDays} Days Left`,
      severity: 'success',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
      dotClass: 'bg-emerald-600',
      isAlert: false,
    };
  }

  if (diffDays >= 8) {
    return {
      days: diffDays,
      label: `${diffDays} Days Left`,
      severity: 'warning',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
      dotClass: 'bg-amber-500',
      isAlert: false,
    };
  }

  if (diffDays >= 1) {
    return {
      days: diffDays,
      label: diffDays === 1 ? '1 Day Left' : `${diffDays} Days Left`,
      severity: 'danger',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-400 font-bold',
      dotClass: 'bg-rose-600',
      isAlert: true,
    };
  }

  if (diffDays === 0) {
    return {
      days: 0,
      label: 'Due Today',
      severity: 'danger',
      badgeClass: 'bg-rose-100 text-rose-800 border-rose-500 font-bold',
      dotClass: 'bg-rose-600 animate-pulse',
      isAlert: true,
    };
  }

  const overdueDays = Math.abs(diffDays);
  return {
    days: diffDays,
    label: `Overdue by ${overdueDays} ${overdueDays === 1 ? 'Day' : 'Days'}`,
    severity: 'overdue',
    badgeClass: 'bg-rose-600 text-white border-rose-700 font-bold shadow-2xs',
    dotClass: 'bg-white animate-pulse',
    isAlert: true,
  };
}

export interface FollowUpStatusInfo {
  isOverdue: boolean;
  isDueToday: boolean;
  isAfterRemoval: boolean;
  daysDiff: number | null;
}

/**
 * Evaluate Follow-Up Date status (overdue, due today, or scheduled after removal date)
 */
export function getFollowUpStatus(
  followUpDate?: string | null,
  removalDate?: string | null,
  status?: string,
  referenceDate?: Date
): FollowUpStatusInfo {
  if (!followUpDate || status === 'CLOSED' || status === 'CANCELLED') {
    return { isOverdue: false, isDueToday: false, isAfterRemoval: false, daysDiff: null };
  }

  const followUtc = toUtcMidnightFromDateOnly(followUpDate);
  if (!followUtc) {
    return { isOverdue: false, isDueToday: false, isAfterRemoval: false, daysDiff: null };
  }

  const now = referenceDate || new Date();
  const todayUtc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const daysDiff = Math.round((followUtc.getTime() - todayUtc.getTime()) / (1000 * 60 * 60 * 24));
  const removalUtc = toUtcMidnightFromDateOnly(removalDate);

  return {
    isOverdue: daysDiff < 0,
    isDueToday: daysDiff === 0,
    isAfterRemoval: Boolean(removalUtc && followUtc.getTime() > removalUtc.getTime()),
    daysDiff,
  };
}

export type ProjectColorCode = 'GREEN' | 'BLUE' | 'RED' | 'WHITE';

export interface ProjectColorClassification {
  color: ProjectColorCode;
  label: string;
  shortLabel: string;
  isPreInstallation: boolean;
  reason: string;
}

const PRE_INSTALLATION_STATUSES = new Set([
  'NOT_INSTALLED',
  'QUOTATION_DRAFT',
  'QUOTATION_SENT',
  'QUOTATION_ACCEPTED',
  'QUOTATION_REJECTED',
  'CONFIRMED_PROJECT',
  'CANCELLED',
]);

/**
 * Central, authoritative project colour classification.
 * Priority:
 * 1. Confirmed missing material or confirmed payment default -> RED
 * 2. Removal in progress / completed with outstanding balance -> BLUE
 * 3. Removal completed, closed, and balance ₹0 -> GREEN
 * 4. Active scaffolding / active rental / active Buffer Period / Rental Extension -> WHITE
 * 5. Pre-installation statuses -> preserved as neutral WHITE with isPreInstallation = true
 */
export function classifyProjectColor(project: any): ProjectColorClassification {
  if (!project) {
    return {
      color: 'WHITE',
      label: 'White – Currently Working',
      shortLabel: 'White',
      isPreInstallation: false,
      reason: 'Default active classification',
    };
  }

  const status = String(project.status || '');
  if (PRE_INSTALLATION_STATUSES.has(status)) {
    return {
      color: 'WHITE',
      label: 'Pre-Installation',
      shortLabel: 'White',
      isPreInstallation: true,
      reason: `Pre-installation status (${status})`,
    };
  }

  const fin = computeProjectFinancialSummary(project);
  const disSummary = getProjectDismantleSummary(project);

  const hasMissingMaterial =
    Boolean(project.hasMissingMaterial) ||
    (Array.isArray(project.materials) &&
      project.materials.some((m: any) => Number(m?.missingQuantity || 0) > 0)) ||
    (Array.isArray(project.challanReconciliation?.pendingMaterials) &&
      project.challanReconciliation.pendingMaterials.some((pm: any) => Number(pm?.missingQty || 0) > 0));

  const isConfirmedPaymentDefault =
    Boolean(project.isPaymentDefault) ||
    (project.projectColor === 'RED' && status !== 'CLOSED');

  // 1. RED: Confirmed missing material or confirmed payment default
  if (hasMissingMaterial || isConfirmedPaymentDefault) {
    return {
      color: 'RED',
      label: 'Red – Attention Required',
      shortLabel: 'Red',
      isPreInstallation: false,
      reason: hasMissingMaterial ? 'Confirmed missing material' : 'Confirmed payment default',
    };
  }

  const isActiveWorkingStatus =
    status === 'INSTALLED' ||
    status === 'ACTIVE_RENTAL' ||
    status === 'BUFFER_PERIOD' ||
    status === 'EXTENDED' ||
    status === 'EXTENSION_REQUESTED' ||
    status === 'SHIFTING_PENDING' ||
    status === 'SHIFTING_IN_PROGRESS' ||
    status === 'SCHEDULED';

  const isDismantleCompleted =
    disSummary.totalUnits > 0
      ? disSummary.allDismantled
      : project.dismantleStatus === 'COMPLETED' ||
        status === 'CLOSED' ||
        status === 'RETURNED_RECONCILIATION' ||
        (Boolean(project.actualDismantlingDate) && !isActiveWorkingStatus);

  const isRemovalInProgress =
    status === 'REMOVAL_PENDING' ||
    status === 'RETURNED_RECONCILIATION' ||
    (project.dismantleStatus === 'IN_PROGRESS' && !isActiveWorkingStatus);

  // 2 & 3. Removal completed -> GREEN if balance == 0, else BLUE
  if (isDismantleCompleted) {
    if (fin.totalBalance <= 0) {
      return {
        color: 'GREEN',
        label: 'Green – Completed',
        shortLabel: 'Green',
        isPreInstallation: false,
        reason: 'Dismantling completed and full payment received',
      };
    }
    return {
      color: 'BLUE',
      label: 'Blue – Removal / Payment Pending',
      shortLabel: 'Blue',
      isPreInstallation: false,
      reason: 'Dismantling completed with outstanding balance',
    };
  }

  // 2. Removal in progress or partial dismantle with outstanding balance -> BLUE
  if (isRemovalInProgress || disSummary.hasDismantledWithBalance) {
    return {
      color: 'BLUE',
      label: 'Blue – Removal / Payment Pending',
      shortLabel: 'Blue',
      isPreInstallation: false,
      reason: 'Removal in progress with pending payment',
    };
  }

  // 4. Active scaffolding / active rental / Buffer Period / Rental Extension -> WHITE
  return {
    color: 'WHITE',
    label: 'White – Currently Working',
    shortLabel: 'White',
    isPreInstallation: false,
    reason: 'Active installed project',
  };
}
