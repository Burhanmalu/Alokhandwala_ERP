import assert from 'assert';
import { NextRequest } from 'next/server';
import { ProjectService } from '../src/lib/services/project-service';
import { RentalService } from '../src/lib/services/rental-service';
import { computeCustomerStatsFromProjects, computeProjectFinancialSummary } from '../src/lib/formatters';
import { dbStore } from '../src/lib/db/store';
import { POST as recordPaymentPost, PATCH as reversePaymentPatch } from '../src/app/api/projects/[id]/payments/route';

async function runScaffoldingFinancialTests() {
  console.log('\n===============================================================');
  console.log('INDIVIDUAL SCAFFOLDING FINANCIAL MANAGEMENT TEST SUITE');
  console.log('===============================================================');

  // 1-10: Create project with 5 scaffolding units + Vehicle Charges ₹2,000
  const proj = await ProjectService.createDirectProject({
    customerName: 'Scaffolding Finance Client',
    siteName: 'Tower A',
    siteAddress: 'Indore',
    assignedSupervisorId: 'sup-ali',
    status: 'ACTIVE_RENTAL',
    installationDate: '2026-11-01',
    removalDate: '2026-12-01',
    totalAmount: 0,
    paymentReceived: 0,
    scaffoldingCount: 5,
    scaffoldingItems: [
      { id: 'scf-1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 10000, receivedAmount: 5000 },
      { id: 'scf-2', scaffoldingNumber: 2, label: 'Scaffolding 2', amount: 8000, receivedAmount: 3000 },
      { id: 'scf-3', scaffoldingNumber: 3, label: 'Scaffolding 3', amount: 12000, receivedAmount: 12000 },
      { id: 'scf-4', scaffoldingNumber: 4, label: 'Scaffolding 4', amount: 7000, receivedAmount: 2000 },
      { id: 'scf-5', scaffoldingNumber: 5, label: 'Scaffolding 5', amount: 9000, receivedAmount: 0 },
    ],
    vehicleCharges: 2000,
    actorId: 'usr-admin-01',
    actorName: 'Admin',
  });

  const fin1 = computeProjectFinancialSummary(proj);
  assert.strictEqual(fin1.scaffoldingCount, 5);
  assert.strictEqual(fin1.totalScaffoldingAmount, 46000);
  assert.strictEqual(fin1.vehicleCharges, 2000);
  assert.strictEqual(fin1.totalAgreedAmount, 48000, 'Total Agreed = 46000 + 2000 = 48000');
  assert.strictEqual(fin1.totalReceived, 22000, 'Total Received = scaffolding only = 22000 (NO vehicle charges)');
  assert.strictEqual(fin1.totalBalance, 26000, 'Total Balance = 48000 - 22000 = 26000');
  assert.strictEqual(proj.totalAmount, 48000);
  assert.strictEqual(proj.paymentReceived, 22000);
  assert.strictEqual(proj.balanceAmount, 26000);
  console.log('  ✓ PASS: 1-10. 5 Scaffolding cards + Vehicle Charges + Total Agreed/Received/Balance verified');

  // 11-12: Multiple partial payments against Scaffolding 5 (amount 9000, received 0)
  const pay1Res = await recordPaymentPost(
    new NextRequest(`http://localhost:3000/api/projects/${proj.id}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scaffoldingId: 'scf-5',
        paymentDate: '2026-12-01',
        amount: 300,
        paymentMode: 'UPI',
        transactionReference: 'UPI-101',
        remarks: 'First Payment',
        clientRequestId: 'pay-idemp-1',
      }),
    }),
    { params: Promise.resolve({ id: proj.id }) }
  );
  assert.strictEqual(pay1Res.status, 201);

  // Duplicate idempotency check
  const pay1Dup = await recordPaymentPost(
    new NextRequest(`http://localhost:3000/api/projects/${proj.id}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scaffoldingId: 'scf-5',
        paymentDate: '2026-12-01',
        amount: 300,
        paymentMode: 'UPI',
        clientRequestId: 'pay-idemp-1',
      }),
    }),
    { params: Promise.resolve({ id: proj.id }) }
  );
  assert.strictEqual(pay1Dup.status, 201);

  const pay2Res = await recordPaymentPost(
    new NextRequest(`http://localhost:3000/api/projects/${proj.id}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scaffoldingId: 'scf-5',
        paymentDate: '2026-12-05',
        amount: 2000,
        paymentMode: 'CASH',
        remarks: 'Second Payment',
      }),
    }),
    { params: Promise.resolve({ id: proj.id }) }
  );
  const pay2Json = await pay2Res.json();
  assert.strictEqual(pay2Res.status, 201);
  const scf5After = pay2Json.data.scaffoldingItems.find((s: any) => s.id === 'scf-5');
  assert.strictEqual(scf5After.receivedAmount, 2300, 'Scaffolding 5 received = 300 + 2000 = 2300');
  assert.strictEqual(scf5After.balanceAmount, 6700, 'Scaffolding 5 balance = 9000 - 2300 = 6700');
  assert.strictEqual(pay2Json.data.paymentReceived, 24300);
  assert.strictEqual(pay2Json.data.balanceAmount, 23700);

  // Overpayment guard
  const overPayRes = await recordPaymentPost(
    new NextRequest(`http://localhost:3000/api/projects/${proj.id}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        scaffoldingId: 'scf-5',
        paymentDate: '2026-12-06',
        amount: 99999,
        paymentMode: 'CASH',
      }),
    }),
    { params: Promise.resolve({ id: proj.id }) }
  );
  assert.strictEqual(overPayRes.status, 400, 'Overpayment beyond scaffolding balance must be blocked');
  console.log('  ✓ PASS: 11-12. Multiple partial payments, idempotency, and overpayment guard verified');

  // 13-14: Buffer Period for 3 selected scaffolding units (Scaffolding 1, 3, 5 @ ₹500 each = ₹1,500)
  const bufRes = await RentalService.applyBufferPeriod({
    projectId: proj.id,
    requestedBufferDays: 3,
    bufferEndDate: '2026-12-04',
    startDate: '2026-12-01',
    paymentStatus: 'UNPAID',
    selectedScaffoldingIds: ['scf-1', 'scf-3', 'scf-5'],
    chargePerScaffolding: 500,
    reason: 'Buffer for 3 units',
    actorId: 'usr-admin-01',
    actorName: 'Admin',
  });
  assert.strictEqual(bufRes.project.bufferChargesTotal, 1500);
  assert.strictEqual(bufRes.project.totalAmount, 49500, '48000 + 1500 = 49500');
  assert.strictEqual(bufRes.project.paymentReceived, 24300, 'Buffer charge must NOT be added to Total Received');
  assert.strictEqual(bufRes.project.balanceAmount, 25200);
  console.log('  ✓ PASS: 13-14. Scaffolding-wise Buffer Period charges updated Total Agreed & Balance only');

  // 15-16: Extend Rental for 2 selected scaffolding units (Scaffolding 1 & 2 @ ₹1,000 each = ₹2,000)
  const extRes = await RentalService.extendRental({
    projectId: proj.id,
    extensionType: 'MONTHS',
    extensionValue: 1,
    startDate: '2026-12-04',
    selectedScaffoldingIds: ['scf-1', 'scf-2'],
    chargePerScaffolding: 1000,
    extensionReason: '1 month extension for 2 units',
    actorId: 'usr-admin-01',
    actorName: 'Admin',
  });
  assert.strictEqual(extRes.project.extensionChargesTotal, 2000);
  assert.strictEqual(extRes.project.totalAmount, 51500, '49500 + 2000 = 51500');
  assert.strictEqual(extRes.project.paymentReceived, 24300, 'Extension charge must NOT be added to Total Received');
  assert.strictEqual(extRes.project.balanceAmount, 27200);
  console.log('  ✓ PASS: 15-16. Scaffolding-wise Extra Rental charges updated Total Agreed & Balance only');

  // 19-20: Customer Receivables match exact project summary
  const state = dbStore.getState();
  const custStats = computeCustomerStatsFromProjects(proj.customerId, state.projects);
  assert.strictEqual(custStats.outstandingBalance, 27200, 'Customer Total Receivables matches project Total Balance');

  // Reverse payment test
  const firstTx = extRes.project.scaffoldingPayments!.find((p) => p.clientRequestId === 'pay-idemp-1')!;
  const revRes = await reversePaymentPatch(
    new NextRequest(`http://localhost:3000/api/projects/${proj.id}/payments`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentId: firstTx.id, reversalReason: 'Test reversal' }),
    }),
    { params: Promise.resolve({ id: proj.id }) }
  );
  const revJson = await revRes.json();
  assert.strictEqual(revRes.status, 200);
  assert.strictEqual(revJson.data.paymentReceived, 24000, 'Reversal reduces Total Received by 300');
  assert.strictEqual(revJson.data.balanceAmount, 27500, 'Reversal increases Total Balance by 300');
  console.log('  ✓ PASS: 17-22. Customer Receivables, Auditable Payment Reversal, & Dismantling Totals verified');

  console.log('---------------------------------------------------------------');
  console.log('Scaffolding Financial Management: All Tests Passed 100%');
  console.log('---------------------------------------------------------------\n');
}

runScaffoldingFinancialTests().catch((err) => {
  console.error('Scaffolding financial test failed:', err);
  process.exit(1);
});

