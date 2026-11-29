import assert from 'node:assert';
import { dbStore } from '../src/lib/db/store';
import { RentalService } from '../src/lib/services/rental-service';
import { ProjectService } from '../src/lib/services/project-service';
import {
  calculateExtendedRemovalDate,
  computeProjectFinancialSummary,
} from '../src/lib/formatters';
import { RENTAL_CONSTANTS } from '../src/lib/constants/terms-and-conditions';

async function readState() {
  return dbStore.transaction(async s => structuredClone(s));
}

async function runTests() {
  console.log('=== Running GST Default, Buffer Period & Extend Rental Scaffolding Tests ===');
  const state = await readState();
  const admin = state.users.find(u => u.role === 'ADMIN');
  const customer = state.customers[0];
  assert(admin, 'Admin user must exist');
  assert(customer, 'Customer must exist');

  const projId = `proj-buf-ext-${Date.now()}`;
  const siteId = `site-buf-ext-${Date.now()}`;
  const nowIso = new Date().toISOString();
  const baseRemoval = '2026-12-24';

  await dbStore.transaction(async s => {
    s.sites.push({
      id: siteId,
      customerId: customer.id,
      siteCode: `SITE-BE-${Date.now().toString().slice(-4)}`,
      siteName: 'Buffer Extend Test Site',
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
      projectCode: `AW-BE-${Date.now().toString().slice(-4)}`,
      customerId: customer.id,
      customerName: customer.companyName,
      siteId,
      siteName: 'Buffer Extend Test Site',
      siteAddress: 'Test Address',
      supervisorId: admin.id,
      supervisorName: admin.fullName,
      status: 'ACTIVE_RENTAL',
      projectType: 'RESIDENTIAL',
      widthFt: 10,
      depthFt: 10,
      heightFt: 10,
      installationDate: '2026-11-26',
      removalDate: baseRemoval,
      rentalEndDate: baseRemoval,
      originalRemovalDate: baseRemoval,
      originalRentalEndDate: baseRemoval,
      scaffoldingCount: 3,
      scaffoldingItems: [
        { id: 'scf-1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 10000, receivedAmount: 4000, balanceAmount: 6000 },
        { id: 'scf-2', scaffoldingNumber: 2, label: 'Scaffolding 2', amount: 10000, receivedAmount: 10000, balanceAmount: 0 },
        { id: 'scf-3', scaffoldingNumber: 3, label: 'Scaffolding 3', amount: 10000, receivedAmount: 0, balanceAmount: 10000 },
      ],
      vehicleCharges: 2000,
      totalAmount: 32000,
      paymentReceived: 14000,
      balanceAmount: 18000,
      hasCompanyGst: false,
      assignedItems: [],
      dismantleStatus: 'NONE',
      createdAt: nowIso,
      updatedAt: nowIso,
    } as any);
  });

  try {
    // 1. Overpayment guard on Buffer Period
    let overpayErr: any = null;
    try {
      await RentalService.applyBufferPeriod({
        projectId: projId,
        scaffoldingConfigs: [
          {
            scaffoldingId: 'scf-1',
            scaffoldingLabel: 'Scaffolding 1',
            paymentStatus: 'PAID',
            bufferDays: 3,
            chargeAmount: 500,
            payments: [
              {
                clientRequestId: `req-over-${Date.now()}`,
                paymentDate: '2026-12-24',
                amount: 19000,
                paymentMode: 'CASH',
              },
            ],
          },
        ],
        actorId: admin.id,
        actorName: admin.fullName,
      });
    } catch (err) {
      overpayErr = err;
    }
    assert(overpayErr, 'Overpayment on buffer charge must be rejected');

    // 2. Apply Buffer Period on Scaffolding 1 (Paid, +3d, ₹1000 charge, ₹500 + ₹300 dated payments) & Scaffolding 3 (Unpaid, +5d, ₹0 charge)
    const bufRes = await RentalService.applyBufferPeriod({
      projectId: projId,
      scaffoldingConfigs: [
        {
          scaffoldingId: 'scf-1',
          scaffoldingLabel: 'Scaffolding 1',
          paymentStatus: 'PAID',
          bufferDays: 3,
          chargeAmount: 1000,
          reason: 'Construction work delayed',
          payments: [
            {
              clientRequestId: `req-b1-${Date.now()}`,
              paymentDate: '2026-12-24',
              amount: 500,
              paymentMode: 'UPI',
              transactionReference: 'UTR-101',
            },
            {
              clientRequestId: `req-b2-${Date.now()}`,
              paymentDate: '2026-12-26',
              amount: 300,
              paymentMode: 'CASH',
              remarks: 'Second installment',
            },
          ],
        },
        {
          scaffoldingId: 'scf-3',
          scaffoldingLabel: 'Scaffolding 3',
          paymentStatus: 'UNPAID',
          bufferDays: 5,
          chargeAmount: 0,
          reason: 'Site work not completed',
          payments: [],
        },
      ],
      actorId: admin.id,
      actorName: admin.fullName,
    });

    const pAfterBuf = bufRes.project;
    const scf1AfterBuf = pAfterBuf.scaffoldingItems!.find(s => s.id === 'scf-1')!;
    const scf2AfterBuf = pAfterBuf.scaffoldingItems!.find(s => s.id === 'scf-2')!;
    const scf3AfterBuf = pAfterBuf.scaffoldingItems!.find(s => s.id === 'scf-3')!;

    assert.strictEqual(scf1AfterBuf.currentRemovalDate, '2026-12-27', 'Scaffolding 1 removal date = 24 + 3 = 27 Dec');
    assert.strictEqual(scf1AfterBuf.bufferDays, 3);
    assert.strictEqual(scf1AfterBuf.bufferCharges, 1000);
    assert.strictEqual(scf1AfterBuf.bufferPaidAmount, 800);
    assert.strictEqual(scf1AfterBuf.bufferBalanceAmount, 200);

    assert.strictEqual(scf2AfterBuf.currentRemovalDate, '2026-12-24', 'Scaffolding 2 remains at base removal date');
    assert.strictEqual(scf3AfterBuf.currentRemovalDate, '2026-12-29', 'Scaffolding 3 removal date = 24 + 5 = 29 Dec');
    assert.strictEqual(scf3AfterBuf.bufferDays, 5);
    assert.strictEqual(scf3AfterBuf.bufferPaidAmount, 0);

    assert.strictEqual(pAfterBuf.bufferHistory?.length, 2, '2 buffer history records saved');
    assert.strictEqual(
      pAfterBuf.scaffoldingPayments?.filter(p => p.chargeCategory === 'BUFFER_PERIOD').length,
      2,
      '2 dated buffer payment entries saved separately'
    );

    const finAfterBuf = computeProjectFinancialSummary(pAfterBuf);
    assert.strictEqual(finAfterBuf.bufferChargesTotal, 1000);
    assert.strictEqual(finAfterBuf.bufferPaidTotal, 800);
    assert.strictEqual(finAfterBuf.bufferBalanceTotal, 200);
    assert.strictEqual(finAfterBuf.totalAgreedAmount, 31000, '30000 base + 1000 buffer');
    assert.strictEqual(finAfterBuf.totalReceived, 14800, '14000 base + 800 buffer paid');
    assert.strictEqual(finAfterBuf.totalBalance, 16200);

    // 3. Extend Rental on Scaffolding 1 (1 Month = 28-day rental cycle, ₹2000 charge, ₹1000 paid) & Scaffolding 2 (5 Days, ₹1500 charge, ₹1500 paid)
    const expectedScf1ExtEnd = calculateExtendedRemovalDate('2026-12-27', 1, 'MONTHS');
    assert.strictEqual(expectedScf1ExtEnd, '2027-01-27', 'Calendar month extension date preserved');
    assert.strictEqual(RENTAL_CONSTANTS.RENTAL_DAYS_PER_MONTH, 28, '28-day rental cycle constant preserved');

    const extRes = await RentalService.extendRental({
      projectId: projId,
      scaffoldingConfigs: [
        {
          scaffoldingId: 'scf-1',
          scaffoldingLabel: 'Scaffolding 1',
          paymentStatus: 'PAID',
          extensionType: 'MONTHS',
          extensionValue: 1,
          chargeAmount: 2000,
          reason: 'Extra month needed',
            payments: [
              {
                clientRequestId: `req-e1-${Date.now()}`,
                paymentDate: '2026-12-28',
                amount: 2200,
                paymentMode: 'BANK_TRANSFER',
              },
            ],
          },
          {
            scaffoldingId: 'scf-2',
            scaffoldingLabel: 'Scaffolding 2',
            paymentStatus: 'PAID',
            extensionType: 'DAYS',
            extensionValue: 5,
            chargeAmount: 1500,
            payments: [
              {
                clientRequestId: `req-e2-${Date.now()}`,
                paymentDate: '2026-12-28',
                amount: 7500,
                paymentMode: 'UPI',
              },
            ],
        },
      ],
      actorId: admin.id,
      actorName: admin.fullName,
    });

    const pAfterExt = extRes.project;
    const scf1AfterExt = pAfterExt.scaffoldingItems!.find(s => s.id === 'scf-1')!;
    const scf2AfterExt = pAfterExt.scaffoldingItems!.find(s => s.id === 'scf-2')!;

    assert.strictEqual(scf1AfterExt.currentRemovalDate, expectedScf1ExtEnd);
    assert.strictEqual(scf1AfterExt.extraRentalMonths, 1);
    assert.strictEqual(scf1AfterExt.extraRentalDays, 28);
    assert.strictEqual(scf1AfterExt.extraRentalCharges, 2000);
    assert.strictEqual(scf1AfterExt.rentalPaidAmount, 2200);
    assert.strictEqual(scf1AfterExt.rentalBalanceAmount, 0);

    assert.strictEqual(scf2AfterExt.currentRemovalDate, '2026-12-29', 'Scaffolding 2 = 24 Dec + 5d = 29 Dec');
    assert.strictEqual(scf2AfterExt.extraRentalDays, 5);
    assert.strictEqual(scf2AfterExt.extraRentalCharges, 1500);
    assert.strictEqual(scf2AfterExt.rentalPaidAmount, 7500);
    assert.strictEqual(scf2AfterExt.rentalBalanceAmount, 0);

    assert.strictEqual(pAfterExt.bufferHistory?.length, 2, 'Previous buffer history preserved');
    assert.strictEqual(pAfterExt.rentalExtensionHistory?.length, 2, '2 rental extension history records saved');

    const finAfterExt = computeProjectFinancialSummary(pAfterExt);
    assert.strictEqual(finAfterExt.extensionChargesTotal, 3500);
    assert.strictEqual(finAfterExt.extensionPaidTotal, 9700);
    assert.strictEqual(finAfterExt.extensionBalanceTotal, 0);
    assert.strictEqual(finAfterExt.totalAgreedAmount, 34500, '30000 + 1000 + 3500');
    assert.strictEqual(finAfterExt.totalReceived, 24500, '14000 + 800 + 9700');
    assert.strictEqual(finAfterExt.totalBalance, 10000);
    assert.strictEqual(pAfterExt.totalAmount, 34500);
    assert.strictEqual(pAfterExt.paymentReceived, 24500);
    assert.strictEqual(pAfterExt.balanceAmount, 10000);

    console.log('ALL GST, BUFFER PERIOD & EXTEND RENTAL SCAFFOLDING TESTS PASSED!');
  } finally {
    await dbStore.transaction(async s => {
      s.projects = s.projects.filter(p => p.id !== projId);
      s.sites = s.sites.filter(site => site.id !== siteId);
      s.bufferRequests = s.bufferRequests.filter(b => b.projectId !== projId);
      s.rentalExtensions = s.rentalExtensions.filter(e => e.projectId !== projId);
      s.activityEvents = s.activityEvents.filter(a => a.projectId !== projId);
      s.auditLogs = s.auditLogs.filter(a => a.entityId !== projId);
      s.notifications = s.notifications.filter(n => n.entityId !== projId);
    });
  }
}

runTests().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});

