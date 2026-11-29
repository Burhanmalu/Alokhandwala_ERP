import assert from 'node:assert';
import { dbStore } from '../src/lib/db/store';
import {
  computeCustomerStatsFromProjects,
  computeProjectFinancialSummary,
  computeScaffoldingRowTotals,
  computeSelectedUnitsFinancialSummary,
  distributeSelectedReceivedAmount,
  splitAmountEquallyAcrossIds,
} from '../src/lib/formatters';
import { RentalService } from '../src/lib/services/rental-service';
import { ProjectAuditService } from '../src/lib/services/project-audit-service';

async function readState() {
  return dbStore.transaction(async s => structuredClone(s));
}

async function runTests() {
  console.log('=== Running Selection-Based Financial & Buffer/Extra Rental Distribution Tests ===');

  // 1. Equal split rounding test (remainder on final unit: ₹100 -> 33.33 + 33.33 + 33.34; ₹5000 -> 1666.67 + 1666.67 + 1666.66)
  const oddSplit = splitAmountEquallyAcrossIds(['s1', 's2', 's3'], 100);
  assert.strictEqual(oddSplit.s1, 33.33);
  assert.strictEqual(oddSplit.s2, 33.33);
  assert.strictEqual(oddSplit.s3, 33.34);

  const fiveKSplit = splitAmountEquallyAcrossIds(['s1', 's2', 's3'], 5000);
  assert.strictEqual(fiveKSplit.s1, 1666.67);
  assert.strictEqual(fiveKSplit.s2, 1666.67);
  assert.strictEqual(fiveKSplit.s3, 1666.66);

  // 1b. Selection-based financial summary excludes unselected units
  const mockProjForSel = {
    scaffoldingItems: [
      { id: 's1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 10000, receivedAmount: 4000, balanceAmount: 6000, bufferCharges: 500, bufferPaidAmount: 500 },
      { id: 's2', scaffoldingNumber: 2, label: 'Scaffolding 2', amount: 20000, receivedAmount: 0, balanceAmount: 20000 },
    ],
    totalAmount: 30500,
    paymentReceived: 4500,
    balanceAmount: 26000,
  } as any;
  const selOne = computeSelectedUnitsFinancialSummary(mockProjForSel, ['s1']);
  assert.deepStrictEqual(selOne, { totalAgreed: 10500, totalReceived: 4500, totalOutstanding: 6000 });

  // 1c. Per-scaffolding Total Received & Total Overdue across all 5 cases
  // Case 1: Only base payment
  assert.deepStrictEqual(computeScaffoldingRowTotals({ amount: 1000, receivedAmount: 400 }), {
    totalReceived: 400,
    totalOverdue: 600,
  });
  // Case 2: Base + buffer payments
  assert.deepStrictEqual(
    computeScaffoldingRowTotals({ amount: 1000, receivedAmount: 200, bufferCharges: 500, bufferPaidAmount: 300 }),
    { totalReceived: 500, totalOverdue: 1000 }
  );
  // Case 3: Base + buffer + extra-rental payments (matches prompt examples)
  assert.deepStrictEqual(
    computeScaffoldingRowTotals({
      amount: 1000,
      receivedAmount: 200,
      bufferCharges: 500,
      bufferPaidAmount: 500,
      extraRentalCharges: 400,
      rentalPaidAmount: 300,
    }),
    { totalReceived: 1000, totalOverdue: 900 }
  );
  // Case 4: Partial payments & outstanding balances across all 3 categories
  assert.deepStrictEqual(
    computeScaffoldingRowTotals({
      amount: 1000,
      receivedAmount: 200,
      bufferCharges: 500,
      bufferPaidAmount: 300,
      extraRentalCharges: 400,
      rentalPaidAmount: 100,
    }),
    { totalReceived: 600, totalOverdue: 1300 }
  );
  // Case 5: Fully settled scaffolding
  assert.deepStrictEqual(
    computeScaffoldingRowTotals({
      amount: 3000,
      receivedAmount: 3000,
      bufferCharges: 500,
      bufferPaidAmount: 500,
      extraRentalCharges: 600,
      rentalPaidAmount: 600,
    }),
    { totalReceived: 4100, totalOverdue: 0 }
  );
  // Case 6: Buffer payment greater than buffer charge (reduces total overdue cleanly without negative balance)
  // (1000 + 300) - (100 + 500) = 700
  assert.deepStrictEqual(
    computeScaffoldingRowTotals({
      amount: 1000,
      receivedAmount: 100,
      bufferCharges: 300,
      bufferPaidAmount: 500,
      extraRentalCharges: 0,
      rentalPaidAmount: 0,
    }),
    { totalReceived: 600, totalOverdue: 700 }
  );

  // 2. Capped received distribution (no negative balance)
  const capDist = distributeSelectedReceivedAmount(
    [
      { id: 's1', maxCollectible: 500 },
      { id: 's2', maxCollectible: 2000 },
      { id: 's3', maxCollectible: 2000 },
    ],
    3000
  );
  assert.deepStrictEqual(capDist, { s1: 500, s2: 1250, s3: 1250 });

  const state = await readState();
  const admin = state.users.find(u => u.role === 'ADMIN')!;
  const customer = state.customers[0];
  assert(admin && customer, 'Admin and customer must exist');

  const projId = `proj-sel-fin-${Date.now()}`;
  const siteId = `site-sel-fin-${Date.now()}`;
  const nowIso = new Date().toISOString();

  await dbStore.transaction(async s => {
    s.sites.push({
      id: siteId,
      customerId: customer.id,
      siteCode: `SITE-SF-${Date.now().toString().slice(-4)}`,
      siteName: 'Selection Financial Test Site',
      siteAddress: 'Test Address',
      city: 'Mumbai',
      state: 'Maharashtra',
      contactPerson: customer.contactPerson,
      contactPhone: customer.phone,
      status: 'ACTIVE',
      createdAt: nowIso,
    });
    s.projects.push({
      id: projId,
      projectCode: `AW-SF-${Date.now().toString().slice(-4)}`,
      customerId: customer.id,
      customerName: customer.companyName,
      siteId,
      siteName: 'Selection Financial Test Site',
      siteAddress: 'Test Address',
      supervisorId: admin.id,
      supervisorName: admin.fullName,
      status: 'ACTIVE_RENTAL',
      projectType: 'RESIDENTIAL',
      widthFt: 10,
      depthFt: 10,
      heightFt: 10,
      installationDate: '2026-11-20',
      removalDate: '2026-12-20',
      rentalEndDate: '2026-12-20',
      originalRemovalDate: '2026-12-20',
      originalRentalEndDate: '2026-12-20',
      scaffoldingCount: 3,
      scaffoldingItems: [
        { id: 'scf-1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 10000, receivedAmount: 4000, balanceAmount: 6000 },
        { id: 'scf-2', scaffoldingNumber: 2, label: 'Scaffolding 2', amount: 10000, receivedAmount: 0, balanceAmount: 10000 },
        { id: 'scf-3', scaffoldingNumber: 3, label: 'Scaffolding 3', amount: 10000, receivedAmount: 0, balanceAmount: 10000 },
      ],
      vehicleCharges: 1500,
      totalAmount: 31500,
      paymentReceived: 4000,
      balanceAmount: 27500,
      hasCompanyGst: false,
      assignedItems: [],
      dismantleStatus: 'NONE',
      createdAt: nowIso,
      updatedAt: nowIso,
    } as any);
  });

  try {
    // 3. Only Scaffolding 1 selected: New Buffer Charge ₹3,000, New Received ₹2,000 -> scf-2 & scf-3 untouched
    await RentalService.applyBufferPeriod({
      projectId: projId,
      scaffoldingConfigs: [
        {
          scaffoldingId: 'scf-1',
          scaffoldingLabel: 'Scaffolding 1',
          paymentStatus: 'PAID',
          bufferDays: 3,
          chargeAmount: 3000,
          payments: [
            { clientRequestId: `sb1-${Date.now()}`, paymentDate: '2026-12-20', amount: 2000, paymentMode: 'CASH' },
          ],
        },
      ],
      actorId: admin.id,
      actorName: admin.fullName,
    });

    let st = await readState();
    let proj = st.projects.find(p => p.id === projId)!;
    assert.strictEqual(proj.scaffoldingItems![0].bufferCharges, 3000);
    assert.strictEqual(proj.scaffoldingItems![0].bufferPaidAmount, 2000);
    assert.strictEqual(proj.scaffoldingItems![0].bufferBalanceAmount, 1000);
    assert.strictEqual(proj.scaffoldingItems![1].bufferCharges || 0, 0, 'Scaffolding 2 untouched');
    assert.strictEqual(proj.scaffoldingItems![2].bufferCharges || 0, 0, 'Scaffolding 3 untouched');

    // 4. Select All (3 units) with sharedAllocation: New Buffer Charge ₹3,000, New Received ₹1,500
    //    Expected: each gets +1000 charge, +500 received; scf-1 prevOutstanding (1000) + 1000 - 500 = 1500
    await RentalService.applyBufferPeriod({
      projectId: projId,
      scaffoldingConfigs: [
        { scaffoldingId: 'scf-1', scaffoldingLabel: 'Scaffolding 1', paymentStatus: 'PAID', bufferDays: 2, chargeAmount: 0, payments: [] },
        { scaffoldingId: 'scf-2', scaffoldingLabel: 'Scaffolding 2', paymentStatus: 'PAID', bufferDays: 2, chargeAmount: 0, payments: [] },
        { scaffoldingId: 'scf-3', scaffoldingLabel: 'Scaffolding 3', paymentStatus: 'PAID', bufferDays: 2, chargeAmount: 0, payments: [] },
      ],
      sharedAllocation: {
        enabled: true,
        paymentStatus: 'PAID',
        newChargeAmount: 3000,
        newAmountReceived: 1500,
        paymentDate: '2026-12-23',
        paymentMode: 'UPI',
        clientRequestId: `shared-buf-${Date.now()}`,
      },
      actorId: admin.id,
      actorName: admin.fullName,
    });

    st = await readState();
    proj = st.projects.find(p => p.id === projId)!;
    assert.strictEqual(proj.scaffoldingItems![0].bufferCharges, 4000);
    assert.strictEqual(proj.scaffoldingItems![0].bufferPaidAmount, 2500);
    assert.strictEqual(proj.scaffoldingItems![0].bufferBalanceAmount, 1500);
    assert.strictEqual(proj.scaffoldingItems![1].bufferCharges, 1000);
    assert.strictEqual(proj.scaffoldingItems![1].bufferPaidAmount, 500);
    assert.strictEqual(proj.scaffoldingItems![2].bufferCharges, 1000);
    assert.strictEqual(proj.scaffoldingItems![2].bufferPaidAmount, 500);

    // Verify every buffer payment is linked to a bufferRecordId
    const bufPayments = (proj.scaffoldingPayments || []).filter(p => p.chargeCategory === 'BUFFER_PERIOD');
    assert.strictEqual(bufPayments.length, 4);
    assert(bufPayments.every(p => Boolean(p.bufferRecordId)), 'All buffer payments linked to bufferRecordId');

    // 5. Two units selected (scf-1 & scf-2): Prev buffer outstanding = 1500 + 500 = 2000.
    //    New Buffer Charge = 1000, New Received = 2500 (<= 2000 + 1000 = 3000) -> ACCEPTED
    await RentalService.applyBufferPeriod({
      projectId: projId,
      scaffoldingConfigs: [
        { scaffoldingId: 'scf-1', scaffoldingLabel: 'Scaffolding 1', paymentStatus: 'PAID', bufferDays: 1, chargeAmount: 0, payments: [] },
        { scaffoldingId: 'scf-2', scaffoldingLabel: 'Scaffolding 2', paymentStatus: 'PAID', bufferDays: 1, chargeAmount: 0, payments: [] },
      ],
      sharedAllocation: {
        enabled: true,
        paymentStatus: 'PAID',
        newChargeAmount: 1000,
        newAmountReceived: 2500,
        paymentDate: '2026-12-25',
        paymentMode: 'CASH',
        clientRequestId: `shared-buf2-${Date.now()}`,
      },
      actorId: admin.id,
      actorName: admin.fullName,
    });

    st = await readState();
    proj = st.projects.find(p => p.id === projId)!;
    // scf-1: 4500 chg, prevPaid 2500 + 1250 = 3750 (bal 750); scf-2: 1500 chg, prevPaid 500 + 1250 -> bal clamped 0
    assert.strictEqual(proj.scaffoldingItems![0].bufferBalanceAmount, 750);
    assert.strictEqual(proj.scaffoldingItems![1].bufferBalanceAmount, 0);
    assert.strictEqual(proj.scaffoldingItems![2].bufferBalanceAmount, 500, 'scf-3 unselected & untouched');

    // 6. Extra Rental Unpaid & Partial Payment allowed:
    // First test UNPAID (₹0 received) -> allowed, status UNPAID
    const unpaidExt = await RentalService.extendRental({
      projectId: projId,
      scaffoldingConfigs: [
        { scaffoldingId: 'scf-1', scaffoldingLabel: 'Scaffolding 1', paymentStatus: 'UNPAID', extensionType: 'DAYS', extensionValue: 1, chargeAmount: 0, payments: [] },
      ],
      sharedAllocation: {
        enabled: true,
        paymentStatus: 'UNPAID',
        newChargeAmount: 0,
        newAmountReceived: 0,
        paymentDate: '2026-12-26',
        paymentMode: 'BANK_TRANSFER',
        clientRequestId: `shared-ext-unpaid-${Date.now()}`,
      },
      actorId: admin.id,
      actorName: admin.fullName,
    });
    assert.strictEqual(unpaidExt.project.rentalExtensionHistory![0].paymentStatus, 'UNPAID');

    // Select All (3 units): New Charge ₹6,000, Full Payment ₹33,000 -> status PAID

    await RentalService.extendRental({
      projectId: projId,
      scaffoldingConfigs: [
        { scaffoldingId: 'scf-1', scaffoldingLabel: 'Scaffolding 1', paymentStatus: 'PAID', extensionType: 'MONTHS', extensionValue: 1, chargeAmount: 0, payments: [] },
        { scaffoldingId: 'scf-2', scaffoldingLabel: 'Scaffolding 2', paymentStatus: 'PAID', extensionType: 'MONTHS', extensionValue: 1, chargeAmount: 0, payments: [] },
        { scaffoldingId: 'scf-3', scaffoldingLabel: 'Scaffolding 3', paymentStatus: 'PAID', extensionType: 'MONTHS', extensionValue: 1, chargeAmount: 0, payments: [] },
      ],
      sharedAllocation: {
        enabled: true,
        paymentStatus: 'PAID',
        newChargeAmount: 6000,
        newAmountReceived: 33000,
        paymentDate: '2026-12-26',
        paymentMode: 'BANK_TRANSFER',
        clientRequestId: `shared-ext-${Date.now()}`,
      },
      actorId: admin.id,
      actorName: admin.fullName,
    });

    st = await readState();
    proj = st.projects.find(p => p.id === projId)!;
    for (const item of proj.scaffoldingItems!) {
      assert.strictEqual(item.extraRentalCharges, 2000);
      assert.strictEqual(item.rentalPaidAmount, 11000);
      assert.strictEqual(item.rentalBalanceAmount, 0);
    }

    // 7. Exceeding max collectible on Extra Rental must fail
    let extErr: any = null;
    try {
      await RentalService.extendRental({
        projectId: projId,
        scaffoldingConfigs: [
          { scaffoldingId: 'scf-1', scaffoldingLabel: 'Scaffolding 1', paymentStatus: 'PAID', extensionType: 'DAYS', extensionValue: 5, chargeAmount: 0, payments: [] },
        ],
        sharedAllocation: {
          enabled: true,
          paymentStatus: 'PAID',
          newChargeAmount: 500,
          newAmountReceived: 35000,
          paymentDate: '2026-12-27',
          paymentMode: 'CASH',
          clientRequestId: `shared-ext-over-${Date.now()}`,
        },
        actorId: admin.id,
        actorName: admin.fullName,
      });
    } catch (e) {
      extErr = e;
    }
    assert(extErr, 'Extra rental exceeding selected unit max collectible must fail');

    // Final financial summary check (no double counting, vehicle charges excluded)
    const fin = computeProjectFinancialSummary(proj);
    assert.strictEqual(fin.totalScaffoldingAmount, 30000);
    assert.strictEqual(fin.totalScaffoldingReceived, 4000);
    assert.strictEqual(fin.vehicleCharges, 0);
    assert.strictEqual(fin.bufferChargesTotal, 7000); // 3000 + 3000 + 1000
    assert.strictEqual(fin.bufferPaidTotal, 6000); // 2000 + 1500 + 2500
    assert.strictEqual(fin.extensionChargesTotal, 6000);
    assert.strictEqual(fin.extensionPaidTotal, 33000);
    assert.strictEqual(fin.totalAgreedAmount, 43000);
    assert.strictEqual(fin.totalReceived, 43000);
    assert.strictEqual(fin.totalBalance, 0);

    // Project Audit timeline check (contains Project Creation, Buffer Period, Extra Rental, Payments, no duplicates)
    const auditTimeline = ProjectAuditService.buildProjectTimeline(st, projId);
    assert(auditTimeline.some(e => e.category === 'PROJECT'), 'Audit includes Project Creation');
    assert(auditTimeline.some(e => e.category === 'BUFFER_PERIOD'), 'Audit includes Buffer Period');
    assert(auditTimeline.some(e => e.category === 'EXTRA_RENTAL'), 'Audit includes Extra Rental');
    assert(auditTimeline.some(e => e.category === 'PAYMENT'), 'Audit includes Payments');

    // 8. Scaffolding-wise independent removal dates in Buffer Period & Extra Rental
    // Set Scaffolding 1 = 2026-12-12, Scaffolding 2 = 2026-12-11, Scaffolding 3 = 2026-12-11
    await dbStore.transaction(async s => {
      const p = s.projects.find(pr => pr.id === projId)!;
      p.scaffoldingItems![0].currentRemovalDate = '2026-12-12';
      p.scaffoldingItems![1].currentRemovalDate = '2026-12-11';
      p.scaffoldingItems![2].currentRemovalDate = '2026-12-11';
      p.removalDate = '2026-12-12';
    });
    // Select ONLY Scaffolding 2 & 3 for +1 Buffer Day (even if a stale bufferEndDate is sent, bufferDays=1 must use each unit's own 2026-12-11 -> 2026-12-12)
    const bufIndep = await RentalService.applyBufferPeriod({
      projectId: projId,
      scaffoldingConfigs: [
        { scaffoldingId: 'scf-2', scaffoldingLabel: 'Scaffolding 2', paymentStatus: 'UNPAID', bufferDays: 1, bufferEndDate: '2026-12-13', chargeAmount: 0, payments: [] },
        { scaffoldingId: 'scf-3', scaffoldingLabel: 'Scaffolding 3', paymentStatus: 'UNPAID', bufferDays: 1, bufferEndDate: '2026-12-13', chargeAmount: 0, payments: [] },
      ],
      actorId: admin.id,
      actorName: admin.fullName,
    });
    assert.strictEqual(bufIndep.project.scaffoldingItems![0].currentRemovalDate, '2026-12-12', 'Scaffolding 1 untouched');
    assert.strictEqual(bufIndep.project.scaffoldingItems![1].currentRemovalDate, '2026-12-12', 'Scaffolding 2 = 11 Dec + 1d = 12 Dec');
    assert.strictEqual(bufIndep.project.scaffoldingItems![2].currentRemovalDate, '2026-12-12', 'Scaffolding 3 = 11 Dec + 1d = 12 Dec');

    // Now set Scaffolding 1 = 2026-12-01, Scaffolding 2 = 2026-12-03, Scaffolding 3 = 2026-12-03 and extend all 3 by +3 Days
    await dbStore.transaction(async s => {
      const p = s.projects.find(pr => pr.id === projId)!;
      p.scaffoldingItems![0].currentRemovalDate = '2026-12-01';
      p.scaffoldingItems![1].currentRemovalDate = '2026-12-03';
      p.scaffoldingItems![2].currentRemovalDate = '2026-12-03';
    });
    const extIndep = await RentalService.extendRental({
      projectId: projId,
      scaffoldingConfigs: [
        { scaffoldingId: 'scf-1', scaffoldingLabel: 'Scaffolding 1', paymentStatus: 'UNPAID', extensionType: 'DAYS', extensionValue: 3, chargeAmount: 0, payments: [] },
        { scaffoldingId: 'scf-2', scaffoldingLabel: 'Scaffolding 2', paymentStatus: 'UNPAID', extensionType: 'DAYS', extensionValue: 3, chargeAmount: 0, payments: [] },
        { scaffoldingId: 'scf-3', scaffoldingLabel: 'Scaffolding 3', paymentStatus: 'UNPAID', extensionType: 'DAYS', extensionValue: 3, chargeAmount: 0, payments: [] },
      ],
      actorId: admin.id,
      actorName: admin.fullName,
    });
    assert.strictEqual(extIndep.project.scaffoldingItems![0].currentRemovalDate, '2026-12-04', 'Scaffolding 1 = 1 Dec + 3d = 4 Dec');
    assert.strictEqual(extIndep.project.scaffoldingItems![1].currentRemovalDate, '2026-12-06', 'Scaffolding 2 = 3 Dec + 3d = 6 Dec');
    assert.strictEqual(extIndep.project.scaffoldingItems![2].currentRemovalDate, '2026-12-06', 'Scaffolding 3 = 3 Dec + 3d = 6 Dec');

    console.log('ALL SELECTION-BASED FINANCIAL & BUFFER/EXTRA RENTAL DISTRIBUTION TESTS PASSED!');
  } finally {
    await dbStore.transaction(async s => {
      s.projects = s.projects.filter(p => p.id !== projId);
      s.sites = s.sites.filter(site => site.id !== siteId);
      s.bufferRequests = s.bufferRequests.filter(b => b.projectId !== projId);
      s.rentalExtensions = s.rentalExtensions.filter(e => e.projectId !== projId);
      s.activityEvents = s.activityEvents.filter(a => a.projectId !== projId);
      s.auditLogs = s.auditLogs.filter(a => a.entityId !== projId);
      s.notifications = s.notifications.filter(n => n.entityId !== projId);
      const cust = s.customers.find(c => c.id === customer.id);
      if (cust) {
        const stats = computeCustomerStatsFromProjects(cust.id, s.projects);
        cust.sitesCount = stats.sitesCount;
        cust.projectsCount = stats.projectsCount;
        cust.activeRentalsCount = stats.activeRentalsCount;
        cust.outstandingBalance = stats.outstandingBalance;
      }
    });
  }
}

runTests().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});

