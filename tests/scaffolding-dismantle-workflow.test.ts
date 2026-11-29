import assert from 'node:assert';
import { dbStore } from '../src/lib/db/store';
import {
  getEffectiveRemovalDate,
  getProjectDismantleSummary,
  getScaffoldingFinancialBreakdown,
} from '../src/lib/formatters';
import { InventoryService } from '../src/lib/services/inventory-service';
import { ProjectAuditService } from '../src/lib/services/project-audit-service';
import { Project } from '../src/lib/schema';

async function runTests() {
  console.log('=== Running Scaffolding-Wise Dismantling Workflow Tests ===');

  const projId = `proj-dism-test-${Date.now()}`;
  const custId = `cust-dism-test-${Date.now()}`;

  await dbStore.transaction(async (state) => {
    state.customers.push({
      id: custId,
      customerCode: 'CUST-DISM-01',
      name: 'Dismantle Test Customer',
      phone: '9999999999',
      email: 'dism@example.com',
      address: 'Test Site',
      gstNumber: '',
      totalProjectsCount: 1,
      activeRentalsCount: 1,
      outstandingBalance: 3700,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as any);

    const project: Project = {
      id: projId,
      projectCode: 'AW-TEST-DISM-01',
      customerId: custId,
      customerName: 'Dismantle Test Customer',
      siteId: 'site-dism-01',
      siteName: 'Test Site',
      siteAddress: 'Test Address',
      status: 'ACTIVE_RENTAL',
      installationDate: '2026-11-01',
      actualInstallationDate: '2026-11-01',
      removalDate: '2026-12-01',
      originalRemovalDate: '2026-12-01',
      totalAmount: 4300,
      agreedProjectPrice: 4300,
      bufferChargesTotal: 300,
      extensionChargesTotal: 0,
      paymentReceived: 600,
      advancePaidAmount: 600,
      balanceAmount: 3700,
      completionDueAmount: 3700,
      supervisorName: 'Default Supervisor',
      scaffoldingPayments: [
        {
          id: 'spay-init-buf',
          projectId: projId,
          scaffoldingId: 'scaf-1',
          scaffoldingNumber: 1,
          scaffoldingLabel: 'Scaffolding 1',
          chargeCategory: 'BUFFER_PERIOD',
          paymentDate: '2026-11-20',
          amount: 100,
          paymentMode: 'CASH',
          recordedById: 'usr-admin',
          recordedByName: 'Admin',
          createdAt: new Date().toISOString(),
        },
      ],
      materials: [],
      scaffoldingItems: [
        {
          id: 'scaf-1',
          scaffoldingNumber: 1,
          label: 'Scaffolding 1',
          amount: 1000,
          receivedAmount: 200,
          balanceAmount: 800,
          originalRemovalDate: '2026-12-01',
          currentRemovalDate: '2026-12-01',
          bufferDays: 2,
          bufferCharges: 300,
          bufferPaidAmount: 100,
          bufferBalanceAmount: 200,
          extraRentalDays: 0,
          extraRentalCharges: 0,
          rentalPaidAmount: 0,
          rentalBalanceAmount: 0,
        },
        {
          id: 'scaf-2',
          scaffoldingNumber: 2,
          label: 'Scaffolding 2',
          amount: 1500,
          receivedAmount: 300,
          balanceAmount: 1200,
          originalRemovalDate: '2026-12-03',
          currentRemovalDate: '2026-12-03',
          bufferDays: 0,
          bufferCharges: 0,
          bufferPaidAmount: 0,
          bufferBalanceAmount: 0,
          extraRentalDays: 0,
          extraRentalCharges: 0,
          rentalPaidAmount: 0,
          rentalBalanceAmount: 0,
        },
        {
          id: 'scaf-3',
          scaffoldingNumber: 3,
          label: 'Scaffolding 3',
          amount: 1500,
          receivedAmount: 0,
          balanceAmount: 1500,
          originalRemovalDate: '2026-12-05',
          currentRemovalDate: '2026-12-05',
          bufferDays: 0,
          bufferCharges: 0,
          bufferPaidAmount: 0,
          bufferBalanceAmount: 0,
          extraRentalDays: 0,
          extraRentalCharges: 0,
          rentalPaidAmount: 0,
          rentalBalanceAmount: 0,
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as unknown as Project;
    state.projects.push(project);
  });

  // Verify 12-line financial breakdown on Scaffolding 1
  const initialState = await dbStore.transaction(async (s) => structuredClone(s));
  const p0 = initialState.projects.find((p) => p.id === projId)!;
  const b1 = getScaffoldingFinancialBreakdown(p0.scaffoldingItems![0]);
  assert.strictEqual(b1.baseAmount, 1000);
  assert.strictEqual(b1.baseReceived, 200);
  assert.strictEqual(b1.baseOutstanding, 800);
  assert.strictEqual(b1.bufferCharges, 300);
  assert.strictEqual(b1.bufferReceived, 100);
  assert.strictEqual(b1.bufferOutstanding, 200);
  assert.strictEqual(b1.totalAgreed, 1300);
  assert.strictEqual(b1.totalReceived, 300);
  assert.strictEqual(b1.finalOutstanding, 1000);
  assert.strictEqual(getEffectiveRemovalDate(p0), '2026-12-01');

  // Test 1 & 2 & 4: Dismantle Scaffolding 1 with PARTIAL payment (₹400 out of ₹1000)
  // Expect: project stays ACTIVE_RENTAL, Scaffolding 1 = DISMANTLED (PARTIALLY_PAID),
  // hasDismantledWithBalance = true (red highlight), MIN active removal date shifts 2026-12-01 -> 2026-12-03
  const res1 = await InventoryService.dismantleScaffoldings({
    projectId: projId,
    scaffoldingEntries: [
      {
        scaffoldingId: 'scaf-1',
        actualDismantlingDate: '2026-12-01',
        supervisorName: 'Ramesh Sup',
        reconciliationNotes: 'Scaffolding 1 returned cleanly',
        paymentAmount: 400,
        paymentDate: '2026-12-01',
        paymentMode: 'UPI',
        transactionReference: 'UTR-101',
      },
    ],
    actorId: 'usr-admin-01',
    actorName: 'Admin Tester',
  });

  assert.strictEqual(res1.project.status, 'ACTIVE_RENTAL', 'Project must stay open when active units remain');
  assert.notStrictEqual(res1.project.dismantleStatus, 'COMPLETED');
  assert.strictEqual(res1.dismantleSummary.dismantledCount, 1);
  assert.strictEqual(res1.dismantleSummary.totalUnits, 3);
  assert.strictEqual(res1.dismantleSummary.allDismantled, false);
  assert.strictEqual(res1.dismantleSummary.hasDismantledWithBalance, true);
  assert.strictEqual(getEffectiveRemovalDate(res1.project), '2026-12-03', 'Removal date must shift to MIN of active units (Dec 3)');
  assert.strictEqual(res1.project.removalDate, '2026-12-03');

  const s1After = res1.project.scaffoldingItems!.find((s) => s.id === 'scaf-1')!;
  assert.strictEqual(s1After.dismantleStatus, 'DISMANTLED');
  assert.strictEqual(s1After.dismantleSettlementStatus, 'PARTIALLY_PAID');
  assert.strictEqual(getScaffoldingFinancialBreakdown(s1After).finalOutstanding, 600);

  // Guard: Dismantling an already-dismantled unit must throw
  await assert.rejects(
    () =>
      InventoryService.dismantleScaffoldings({
        projectId: projId,
        scaffoldingEntries: [{ scaffoldingId: 'scaf-1', actualDismantlingDate: '2026-12-02', paymentAmount: 0 }],
      }),
    /already dismantled/i
  );

  // Test 3: Dismantle Scaffolding 2 with FULL payment (₹1200) -> still 2/3 dismantled, project stays open
  const res2 = await InventoryService.dismantleScaffoldings({
    projectId: projId,
    scaffoldingEntries: [
      {
        scaffoldingId: 'scaf-2',
        actualDismantlingDate: '2026-12-03',
        supervisorName: 'Ramesh Sup',
        paymentAmount: 1200,
        paymentDate: '2026-12-03',
        paymentMode: 'CASH',
      },
    ],
    actorId: 'usr-admin-01',
    actorName: 'Admin Tester',
  });

  assert.strictEqual(res2.project.status, 'ACTIVE_RENTAL');
  assert.strictEqual(res2.dismantleSummary.dismantledCount, 2);
  assert.strictEqual(getEffectiveRemovalDate(res2.project), '2026-12-05');
  const s2After = res2.project.scaffoldingItems!.find((s) => s.id === 'scaf-2')!;
  assert.strictEqual(s2After.dismantleSettlementStatus, 'PAID');
  assert.strictEqual(getScaffoldingFinancialBreakdown(s2After).finalOutstanding, 0);

  // Test 5: Dismantle final remaining unit (Scaffolding 3) with FULL payment (₹1500)
  // Because Scaffolding 1 still has ₹600 balance, project balance is ₹600 -> status becomes RETURNED_RECONCILIATION
  const res3 = await InventoryService.dismantleScaffoldings({
    projectId: projId,
    scaffoldingEntries: [
      {
        scaffoldingId: 'scaf-3',
        actualDismantlingDate: '2026-12-05',
        supervisorName: 'Suresh Sup',
        paymentAmount: 1500,
        paymentDate: '2026-12-05',
        paymentMode: 'BANK_TRANSFER',
      },
    ],
    actorId: 'usr-admin-01',
    actorName: 'Admin Tester',
  });

  assert.strictEqual(res3.dismantleSummary.allDismantled, true);
  assert.strictEqual(res3.project.dismantleStatus, 'COMPLETED');
  assert.strictEqual(res3.project.status, 'RETURNED_RECONCILIATION');
  assert.strictEqual(res3.project.balanceAmount, 600);

  // Test 5b: Separate 2-unit project where Select All dismantles both with full payment -> status CLOSED, green highlight
  const proj2Id = `proj-dism-all-${Date.now()}`;
  await dbStore.transaction(async (state) => {
    state.projects.push({
      id: proj2Id,
      projectCode: 'AW-TEST-DISM-02',
      customerId: custId,
      customerName: 'Dismantle Test Customer',
      siteId: 'site-dism-01',
      siteName: 'Test Site',
      siteAddress: 'Test Address',
      status: 'ACTIVE_RENTAL',
      installationDate: '2026-11-01',
      actualInstallationDate: '2026-11-01',
      removalDate: '2026-12-10',
      originalRemovalDate: '2026-12-10',
      totalAmount: 2000,
      agreedProjectPrice: 2000,
      paymentReceived: 0,
      advancePaidAmount: 0,
      balanceAmount: 2000,
      completionDueAmount: 2000,
      materials: [],
      scaffoldingItems: [
        {
          id: 'p2-s1',
          scaffoldingNumber: 1,
          label: 'Scaffolding 1',
          amount: 1000,
          receivedAmount: 0,
          balanceAmount: 1000,
          originalRemovalDate: '2026-12-10',
          currentRemovalDate: '2026-12-10',
        },
        {
          id: 'p2-s2',
          scaffoldingNumber: 2,
          label: 'Scaffolding 2',
          amount: 1000,
          receivedAmount: 0,
          balanceAmount: 1000,
          originalRemovalDate: '2026-12-10',
          currentRemovalDate: '2026-12-10',
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as unknown as Project);
  });

  const resAll = await InventoryService.dismantleScaffoldings({
    projectId: proj2Id,
    scaffoldingEntries: [
      { scaffoldingId: 'p2-s1', actualDismantlingDate: '2026-12-10', paymentAmount: 1000 },
      { scaffoldingId: 'p2-s2', actualDismantlingDate: '2026-12-10', paymentAmount: 1000 },
    ],
  });
  assert.strictEqual(resAll.dismantleSummary.allDismantled, true);
  assert.strictEqual(resAll.dismantleSummary.hasDismantledWithBalance, false);
  assert.strictEqual(resAll.project.status, 'CLOSED');
  assert.strictEqual(resAll.project.balanceAmount, 0);
  const sum2 = getProjectDismantleSummary(resAll.project);
  assert.strictEqual(sum2.allDismantled, true);
  assert.strictEqual(sum2.hasDismantledWithBalance, false);

  // Test 6: Persistence & Audit Timeline Check
  const finalState = await dbStore.transaction(async (s) => structuredClone(s));
  const timeline = ProjectAuditService.buildProjectTimeline(finalState as any, projId);
  const dismEvents = timeline.filter((e) => e.eventType === 'SCAFFOLDING_DISMANTLED');
  assert.strictEqual(dismEvents.length, 3, 'All 3 scaffolding dismantling actions must appear in Project Audit');
  assert.ok(dismEvents.every((e) => e.category === 'DISMANTLING'));

  console.log('ALL SCAFFOLDING DISMANTLING TESTS PASSED!');
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
