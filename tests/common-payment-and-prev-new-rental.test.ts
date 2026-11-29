import assert from 'node:assert';
import { dbStore } from '../src/lib/db/store';
import {
  computeCommonScaffoldingAllocation,
  computeCustomerStatsFromProjects,
  computeProjectFinancialSummary,
} from '../src/lib/formatters';
import { RentalService } from '../src/lib/services/rental-service';
import { ProjectAuditService } from '../src/lib/services/project-audit-service';
import { POST as recordPaymentPOST } from '../src/app/api/projects/[id]/payments/route';

async function readState() {
  return dbStore.transaction(async s => structuredClone(s));
}

async function callPaymentApi(projectId: string, body: Record<string, any>) {
  const req = new Request(`http://localhost:3000/api/projects/${projectId}/payments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const res = await recordPaymentPOST(req as any, { params: Promise.resolve({ id: projectId }) });
  const json = await res.json();
  return { status: res.status, json };
}

async function runTests() {
  console.log('=== Running Common Payment & Buffer/Extra Rental Previous+New Tests ===');

  // --- PART A: Pure Allocation Algorithm Unit Tests ---
  // 1. Equal distribution
  const ex1 = computeCommonScaffoldingAllocation(
    [
      { id: 's1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 1000, receivedAmount: 0 },
      { id: 's2', scaffoldingNumber: 2, label: 'Scaffolding 2', amount: 2000, receivedAmount: 0 },
      { id: 's3', scaffoldingNumber: 3, label: 'Scaffolding 3', amount: 3000, receivedAmount: 0 },
    ],
    3000
  );
  assert.deepStrictEqual(
    ex1.allocations.map(a => a.allocatedAmount),
    [1000, 1000, 1000],
    'Ex1 equal distribution'
  );

  // 2. One scaffolding has zero balance
  const ex2 = computeCommonScaffoldingAllocation(
    [
      { id: 's1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 1000, receivedAmount: 1000 },
      { id: 's2', scaffoldingNumber: 2, label: 'Scaffolding 2', amount: 2000, receivedAmount: 0 },
      { id: 's3', scaffoldingNumber: 3, label: 'Scaffolding 3', amount: 4000, receivedAmount: 0 },
    ],
    3000
  );
  assert.deepStrictEqual(
    ex2.allocations.map(a => a.allocatedAmount),
    [0, 1500, 1500],
    'Ex2 zero-balance excluded'
  );

  // 3. One scaffolding has smaller balance than equal share -> redistribute excess
  const ex3 = computeCommonScaffoldingAllocation(
    [
      { id: 's1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 500, receivedAmount: 0 },
      { id: 's2', scaffoldingNumber: 2, label: 'Scaffolding 2', amount: 2000, receivedAmount: 0 },
      { id: 's3', scaffoldingNumber: 3, label: 'Scaffolding 3', amount: 3000, receivedAmount: 0 },
    ],
    3000
  );
  assert.deepStrictEqual(
    ex3.allocations.map(a => a.allocatedAmount),
    [500, 1250, 1250],
    'Ex3 excess redistributed fairly'
  );

  // 4. Multiple zero-balance units + decimal precision
  const dec = computeCommonScaffoldingAllocation(
    [
      { id: 's1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 500, receivedAmount: 500 },
      { id: 's2', scaffoldingNumber: 2, label: 'Scaffolding 2', amount: 100.25, receivedAmount: 0 },
      { id: 's3', scaffoldingNumber: 3, label: 'Scaffolding 3', amount: 200.50, receivedAmount: 0 },
    ],
    100.55
  );
  assert.strictEqual(dec.totalAllocated, 100.55, 'Decimal total allocated exact');
  assert.strictEqual(dec.allocations[0].allocatedAmount, 0, 'Zero-balance unit gets 0');

  // 5. Exceeds total outstanding
  const over = computeCommonScaffoldingAllocation(
    [{ id: 's1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 500, receivedAmount: 0 }],
    600
  );
  assert.strictEqual(over.exceedsMax, true, 'Exceeds max flagged');

  // --- PART B: Database & API Integration Tests ---
  const state = await readState();
  const admin = state.users.find(u => u.role === 'ADMIN')!;
  const customer = state.customers[0];
  assert(admin && customer, 'Admin and customer must exist');

  const projId = `proj-cpay-test-${Date.now()}`;
  const siteId = `site-cpay-test-${Date.now()}`;
  const nowIso = new Date().toISOString();

  await dbStore.transaction(async s => {
    s.sites.push({
      id: siteId,
      customerId: customer.id,
      siteCode: `SITE-CP-${Date.now().toString().slice(-4)}`,
      siteName: 'Common Pay Test Site',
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
      projectCode: `AW-CP-${Date.now().toString().slice(-4)}`,
      customerId: customer.id,
      customerName: customer.companyName,
      siteId,
      siteName: 'Common Pay Test Site',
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
        { id: 'scf-1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 500, receivedAmount: 0, balanceAmount: 500 },
        { id: 'scf-2', scaffoldingNumber: 2, label: 'Scaffolding 2', amount: 2000, receivedAmount: 0, balanceAmount: 2000 },
        { id: 'scf-3', scaffoldingNumber: 3, label: 'Scaffolding 3', amount: 3000, receivedAmount: 0, balanceAmount: 3000 },
      ],
      vehicleCharges: 1000,
      totalAmount: 6500,
      paymentReceived: 0,
      balanceAmount: 6500,
      hasCompanyGst: false,
      assignedItems: [],
      dismantleStatus: 'NONE',
      createdAt: nowIso,
      updatedAt: nowIso,
    } as any);
  });

  try {
    // 6. Common Payment exceeding combined scaffolding balance (5500) must be rejected
    const excessRes = await callPaymentApi(projId, {
      scaffoldingId: 'ALL_SCAFFOLDING',
      paymentDate: '2026-11-28',
      amount: 5600,
      paymentMode: 'CASH',
      clientRequestId: `req-excess-${Date.now()}`,
      actorId: admin.id,
      actorName: admin.fullName,
    });
    assert.strictEqual(excessRes.status, 400, 'Excess common payment rejected with 400');

    // 7. Common Payment of 3000 with double-click idempotency
    const reqId = `req-cpay-${Date.now()}`;
    const cpay1 = await callPaymentApi(projId, {
      scaffoldingId: 'ALL_SCAFFOLDING',
      paymentDate: '2026-11-28',
      amount: 3000,
      paymentMode: 'UPI',
      transactionReference: 'UTR-COMMON-1',
      clientRequestId: reqId,
      actorId: admin.id,
      actorName: admin.fullName,
    });
    assert.strictEqual(cpay1.status, 201, 'Common payment saved');

    // Double-click with same clientRequestId
    const cpayDup = await callPaymentApi(projId, {
      scaffoldingId: 'ALL_SCAFFOLDING',
      paymentDate: '2026-11-28',
      amount: 3000,
      paymentMode: 'UPI',
      clientRequestId: reqId,
      actorId: admin.id,
      actorName: admin.fullName,
    });
    assert.strictEqual(cpayDup.status, 201, 'Duplicate request returns idempotently');

    const afterCommonState = await readState();
    const p1 = afterCommonState.projects.find(p => p.id === projId)!;
    assert.strictEqual(p1.scaffoldingItems![0].receivedAmount, 500, 'Scaffolding 1 received 500');
    assert.strictEqual(p1.scaffoldingItems![1].receivedAmount, 1250, 'Scaffolding 2 received 1250');
    assert.strictEqual(p1.scaffoldingItems![2].receivedAmount, 1250, 'Scaffolding 3 received 1250');
    assert.strictEqual(p1.paymentReceived, 3000, 'Project total received = 3000 (no double-click dup)');
    assert.strictEqual(p1.balanceAmount, 2500, 'Project balance = 5500 - 3000 = 2500');

    // 8. Individual scaffolding payment still works (pay 500 to Scaffolding 2)
    const indPay = await callPaymentApi(projId, {
      scaffoldingId: 'scf-2',
      paymentDate: '2026-11-28',
      amount: 500,
      paymentMode: 'CASH',
      clientRequestId: `req-ind-${Date.now()}`,
      actorId: admin.id,
      actorName: admin.fullName,
    });
    assert.strictEqual(indPay.status, 201, 'Individual payment still works');
    assert.strictEqual(indPay.json.data.scaffoldingItems[1].receivedAmount, 1750);

    // 9. Buffer Period Previous + New Financial Validation
    // First buffer: charge 2000, paid 1500 -> prevOutstanding = 500
    await RentalService.applyBufferPeriod({
      projectId: projId,
      scaffoldingConfigs: [
        {
          scaffoldingId: 'scf-1',
          scaffoldingLabel: 'Scaffolding 1',
          paymentStatus: 'PAID',
          bufferDays: 3,
          chargeAmount: 2000,
          payments: [
            { clientRequestId: `bpay1-${Date.now()}`, paymentDate: '2026-12-21', amount: 1500, paymentMode: 'CASH' },
          ],
        },
      ],
      actorId: admin.id,
      actorName: admin.fullName,
    });

    // Second buffer: New charge 1000, New received 1200 (<= 500 + 1000 = 1500) -> MUST SUCCEED
    const buf2 = await RentalService.applyBufferPeriod({
      projectId: projId,
      scaffoldingConfigs: [
        {
          scaffoldingId: 'scf-1',
          scaffoldingLabel: 'Scaffolding 1',
          paymentStatus: 'PAID',
          bufferDays: 2,
          chargeAmount: 1000,
          payments: [
            { clientRequestId: `bpay2-${Date.now()}`, paymentDate: '2026-12-24', amount: 1200, paymentMode: 'UPI' },
          ],
        },
      ],
      actorId: admin.id,
      actorName: admin.fullName,
    });
    const scf1AfterBuf2 = buf2.project.scaffoldingItems!.find(s => s.id === 'scf-1')!;
    assert.strictEqual(scf1AfterBuf2.bufferCharges, 3000, 'Buffer total charges = 2000 + 1000');
    assert.strictEqual(scf1AfterBuf2.bufferPaidAmount, 2700, 'Buffer total paid = 1500 + 1200');
    assert.strictEqual(scf1AfterBuf2.bufferBalanceAmount, 300, 'Buffer final outstanding = 300');
    assert.strictEqual(buf2.project.bufferHistory?.length, 2, 'Both buffer history records preserved');

    // Third buffer exceeding project Max Collectible (Total Agreed + New Charge) -> MUST FAIL
    let bufExceedErr: any = null;
    try {
      await RentalService.applyBufferPeriod({
        projectId: projId,
        scaffoldingConfigs: [
          {
            scaffoldingId: 'scf-1',
            scaffoldingLabel: 'Scaffolding 1',
            paymentStatus: 'PAID',
            bufferDays: 1,
            chargeAmount: 200,
            payments: [
              { clientRequestId: `bpay3-${Date.now()}`, paymentDate: '2026-12-26', amount: 4000, paymentMode: 'CASH' },
            ],
          },
        ],
        actorId: admin.id,
        actorName: admin.fullName,
      });
    } catch (e) {
      bufExceedErr = e;
    }
    assert(bufExceedErr, 'Buffer payment exceeding Total Agreed + New Charge must fail');

    // 10. Extra Rental Partial & Full Payment Validation:
    // scf-2 currently has prevOutstanding = 250 (buffer 1000 paid 750). New charge 3000 -> maxCollectible = 3250.
    // Partial payment: 500 -> MUST SUCCEED with PARTIALLY_PAID and remaining balance!
    const ext1 = await RentalService.extendRental({
      projectId: projId,
      scaffoldingConfigs: [
        {
          scaffoldingId: 'scf-2',
          scaffoldingLabel: 'Scaffolding 2',
          paymentStatus: 'PAID',
          extensionType: 'MONTHS',
          extensionValue: 1,
          chargeAmount: 3000,
          payments: [
            { clientRequestId: `epay1-${Date.now()}`, paymentDate: '2026-12-21', amount: 500, paymentMode: 'BANK_TRANSFER' },
          ],
        },
      ],
      actorId: admin.id,
      actorName: admin.fullName,
    });
    assert.strictEqual(ext1.project.rentalExtensionHistory![0].paymentStatus, 'PARTIALLY_PAID');
    assert.strictEqual(ext1.project.scaffoldingItems!.find(s => s.id === 'scf-2')!.rentalBalanceAmount, 2500);

    // Second extension: New charge 2000, paid 4750 (2750 prev outstanding + 2000 new charge) -> MUST SUCCEED as PAID
    const ext2 = await RentalService.extendRental({
      projectId: projId,
      scaffoldingConfigs: [
        {
          scaffoldingId: 'scf-2',
          scaffoldingLabel: 'Scaffolding 2',
          paymentStatus: 'PAID',
          extensionType: 'DAYS',
          extensionValue: 5,
          chargeAmount: 2000,
          payments: [
            { clientRequestId: `epay2-${Date.now()}`, paymentDate: '2026-12-28', amount: 4750, paymentMode: 'UPI' },
          ],
        },
      ],
      actorId: admin.id,
      actorName: admin.fullName,
    });
    const scf2AfterExt2 = ext2.project.scaffoldingItems!.find(s => s.id === 'scf-2')!;
    assert.strictEqual(scf2AfterExt2.extraRentalCharges, 5000);
    assert.strictEqual(scf2AfterExt2.rentalPaidAmount, 5250);
    assert.strictEqual(scf2AfterExt2.rentalBalanceAmount, 0);
    assert.strictEqual(ext2.project.rentalExtensionHistory![0].paymentStatus, 'PAID');

    // Final financial summary check (no double counting, base scaffolding receivedAmount untouched by buffer/rental payments!)
    const finalState = await readState();
    const finalProj = finalState.projects.find(p => p.id === projId)!;
    const fin = computeProjectFinancialSummary(finalProj);
    // Base scf: 5500 (received 3500), Buffer: 3000 (paid 2700), Ext: 5000 (paid 5250)
    assert.strictEqual(fin.totalScaffoldingAmount, 5500);
    assert.strictEqual(fin.totalScaffoldingReceived, 3500);
    assert.strictEqual(fin.bufferChargesTotal, 3000);
    assert.strictEqual(fin.bufferPaidTotal, 2700);
    assert.strictEqual(fin.extensionChargesTotal, 5000);
    assert.strictEqual(fin.extensionPaidTotal, 5250);
    assert.strictEqual(fin.totalAgreedAmount, 13500);
    assert.strictEqual(fin.totalReceived, 11450);
    assert.strictEqual(fin.totalBalance, 2050);

    const custStats = computeCustomerStatsFromProjects(customer.id, finalState.projects);
    assert(custStats.outstandingBalance >= 2050, 'Customer receivables include project balance');

    // 11. Project Audit Common Payment & Individual Scaffolding Balance Verification
    const auditMockProj: any = {
      id: 'proj-audit-600',
      projectCode: 'AW-AUDIT-600',
      customerName: 'Audit Test',
      status: 'ACTIVE_RENTAL',
      createdAt: '2026-12-01T10:00:00.000Z',
      scaffoldingItems: [
        { id: 's1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 1000, receivedAmount: 200, balanceAmount: 800 },
        { id: 's2', scaffoldingNumber: 2, label: 'Scaffolding 2', amount: 1000, receivedAmount: 700, balanceAmount: 300 },
        { id: 's3', scaffoldingNumber: 3, label: 'Scaffolding 3', amount: 1000, receivedAmount: 200, balanceAmount: 800 },
      ],
      scaffoldingPayments: [
        {
          id: 'p1', projectId: 'proj-audit-600', scaffoldingId: 's1', scaffoldingNumber: 1, scaffoldingLabel: 'Scaffolding 1',
          chargeCategory: 'SCAFFOLDING', parentPaymentId: 'cpay-1', isCommonPayment: true, commonPaymentTotal: 600,
          paymentDate: '2026-12-02', amount: 200, paymentMode: 'CASH', recordedById: 'u1', recordedByName: 'Admin', createdAt: '2026-12-02T10:00:00.000Z',
        },
        {
          id: 'p2', projectId: 'proj-audit-600', scaffoldingId: 's2', scaffoldingNumber: 2, scaffoldingLabel: 'Scaffolding 2',
          chargeCategory: 'SCAFFOLDING', parentPaymentId: 'cpay-1', isCommonPayment: true, commonPaymentTotal: 600,
          paymentDate: '2026-12-02', amount: 200, paymentMode: 'CASH', recordedById: 'u1', recordedByName: 'Admin', createdAt: '2026-12-02T10:00:00.000Z',
        },
        {
          id: 'p3', projectId: 'proj-audit-600', scaffoldingId: 's3', scaffoldingNumber: 3, scaffoldingLabel: 'Scaffolding 3',
          chargeCategory: 'SCAFFOLDING', parentPaymentId: 'cpay-1', isCommonPayment: true, commonPaymentTotal: 600,
          paymentDate: '2026-12-02', amount: 200, paymentMode: 'CASH', recordedById: 'u1', recordedByName: 'Admin', createdAt: '2026-12-02T10:00:00.000Z',
        },
        {
          id: 'p4', projectId: 'proj-audit-600', scaffoldingId: 's2', scaffoldingNumber: 2, scaffoldingLabel: 'Scaffolding 2',
          chargeCategory: 'SCAFFOLDING',
          paymentDate: '2026-12-03', amount: 500, paymentMode: 'UPI', recordedById: 'u1', recordedByName: 'Admin', createdAt: '2026-12-03T10:00:00.000Z',
        },
      ],
    };
    const auditEvents = ProjectAuditService.buildProjectTimeline(
      { ...finalState, projects: [auditMockProj] },
      'proj-audit-600'
    );
    const commonEv = auditEvents.find(e => e.eventType === 'COMMON_PAYMENT_RECEIVED');
    assert(commonEv, 'Parent common payment event must exist');
    assert.strictEqual(commonEv!.amount, 600);
    assert.strictEqual(commonEv!.previousValue, 'Project Outstanding: ₹3,000');
    assert.strictEqual(commonEv!.newValue, 'Project Outstanding: ₹2,400');
    assert.strictEqual(commonEv!.allocations?.length, 3);
    for (const al of commonEv!.allocations!) {
      assert.strictEqual(al.previousBalance, 1000, `${al.scaffoldingLabel} previousBalance must be 1000`);
      assert.strictEqual(al.allocatedAmount, 200);
      assert.strictEqual(al.newBalance, 800, `${al.scaffoldingLabel} newBalance must be 800`);
    }
    const indEv = auditEvents.find(e => e.eventType === 'PAYMENT_RECEIVED');
    assert(indEv, 'Individual payment event after common payment must exist');
    assert.strictEqual(indEv!.previousValue, '₹800', 'Scaffolding 2 individual balance before ₹500 is ₹800');
    assert.strictEqual(indEv!.newValue, '₹300', 'Scaffolding 2 individual balance after ₹500 is ₹300');

    console.log('ALL COMMON PAYMENT & BUFFER/EXTRA RENTAL PREVIOUS+NEW TESTS PASSED!');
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

