import assert from 'node:assert';
import { dbStore } from '../src/lib/db/store';
import { computeCustomerStatsFromProjects, computeProjectFinancialSummary } from '../src/lib/formatters';
import { RentalService } from '../src/lib/services/rental-service';

async function readState() {
  return dbStore.transaction(async s => structuredClone(s));
}

async function runTests() {
  console.log('=== Running Buffer & Extra Rental Max Collectible Validation Tests ===');

  const state = await readState();
  const admin = state.users.find(u => u.role === 'ADMIN')!;
  const customer = state.customers[0];
  assert(admin && customer, 'Admin and customer must exist');

  const projId = `proj-maxcoll-${Date.now()}`;
  const siteId = `site-maxcoll-${Date.now()}`;
  const nowIso = new Date().toISOString();

  // Project starts with Total Agreed = ₹10,000, Total Received = ₹8,000, Total Outstanding = ₹2,000
  await dbStore.transaction(async s => {
    s.sites.push({
      id: siteId,
      customerId: customer.id,
      siteCode: `SITE-MC-${Date.now().toString().slice(-4)}`,
      siteName: 'Max Collectible Test Site',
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
      projectCode: `AW-MC-${Date.now().toString().slice(-4)}`,
      customerId: customer.id,
      customerName: customer.companyName,
      siteId,
      siteName: 'Max Collectible Test Site',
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
      scaffoldingCount: 2,
      scaffoldingItems: [
        { id: 'scf-1', scaffoldingNumber: 1, label: 'Scaffolding 1', amount: 5000, receivedAmount: 4000, balanceAmount: 1000 },
        { id: 'scf-2', scaffoldingNumber: 2, label: 'Scaffolding 2', amount: 5000, receivedAmount: 4000, balanceAmount: 1000 },
      ],
      totalAmount: 10000,
      paymentReceived: 8000,
      balanceAmount: 2000,
      hasCompanyGst: false,
      assignedItems: [],
      dismantleStatus: 'NONE',
      createdAt: nowIso,
      updatedAt: nowIso,
    } as any);
  });

  try {
    // 1. Buffer Period: New Charge ₹2,000 -> Max Collectible = ₹12,000.
    //    New Amount Received = ₹3,000 (> ₹2,000 new charge, New Received = ₹11,000 <= ₹12,000) -> MUST BE ACCEPTED
    const buf1 = await RentalService.applyBufferPeriod({
      projectId: projId,
      scaffoldingConfigs: [
        {
          scaffoldingId: 'scf-1',
          scaffoldingLabel: 'Scaffolding 1',
          paymentStatus: 'PAID',
          bufferDays: 3,
          chargeAmount: 2000,
          payments: [
            { clientRequestId: `mc-b1-${Date.now()}`, paymentDate: '2026-12-20', amount: 3000, paymentMode: 'UPI' },
          ],
        },
      ],
      actorId: admin.id,
      actorName: admin.fullName,
    });
    const fin1 = computeProjectFinancialSummary(buf1.project);
    assert.strictEqual(fin1.totalAgreedAmount, 12000, 'Total Agreed = 10000 + 2000 = 12000');
    assert.strictEqual(fin1.totalReceived, 11000, 'New Received = 8000 + 3000 = 11000');
    assert.strictEqual(fin1.totalBalance, 1000, 'Final Outstanding = 12000 - 11000 = 1000');

    // 2. Buffer Period: Cumulative exceeding Max Collectible MUST BE REJECTED
    //    Current Agreed = 12000, Received = 11000, New Charge = 500 -> Max Coll = 12500. Trying to pay 1600 -> New Received = 12600 > 12500
    let bufErr: any = null;
    try {
      await RentalService.applyBufferPeriod({
        projectId: projId,
        scaffoldingConfigs: [
          {
            scaffoldingId: 'scf-2',
            scaffoldingLabel: 'Scaffolding 2',
            paymentStatus: 'PAID',
            bufferDays: 2,
            chargeAmount: 500,
            payments: [
              { clientRequestId: `mc-b2-${Date.now()}`, paymentDate: '2026-12-23', amount: 1600, paymentMode: 'CASH' },
            ],
          },
        ],
        actorId: admin.id,
        actorName: admin.fullName,
      });
    } catch (e) {
      bufErr = e;
    }
    assert(bufErr, 'Buffer payment exceeding Max Collectible must be rejected');

    // 3. Extra Rental: Current Agreed = 12000, Received = 11000, New Extra Rental = 2000 -> Max Coll = 14000.
    //    New Amount Received = 3000 (> 2000 new charge, New Received = 14000 === Max Coll) -> MUST BE ACCEPTED
    const ext1 = await RentalService.extendRental({
      projectId: projId,
      scaffoldingConfigs: [
        {
          scaffoldingId: 'scf-1',
          scaffoldingLabel: 'Scaffolding 1',
          paymentStatus: 'PAID',
          extensionType: 'MONTHS',
          extensionValue: 1,
          chargeAmount: 0,
          payments: [],
        },
        {
          scaffoldingId: 'scf-2',
          scaffoldingLabel: 'Scaffolding 2',
          paymentStatus: 'PAID',
          extensionType: 'MONTHS',
          extensionValue: 1,
          chargeAmount: 0,
          payments: [],
        },
      ],
      sharedAllocation: {
        enabled: true,
        paymentStatus: 'PAID',
        newChargeAmount: 2000,
        newAmountReceived: 3000,
        paymentDate: '2026-12-24',
        paymentMode: 'BANK_TRANSFER',
        clientRequestId: `mc-e1-${Date.now()}`,
      },
      actorId: admin.id,
      actorName: admin.fullName,
    });
    const fin2 = computeProjectFinancialSummary(ext1.project);
    assert.strictEqual(fin2.totalAgreedAmount, 14000, 'Total Agreed = 12000 + 2000 = 14000');
    assert.strictEqual(fin2.totalReceived, 14000, 'New Received = 11000 + 3000 = 14000');
    assert.strictEqual(fin2.totalBalance, 0, 'Final Outstanding = 0');

    // 4. Extra Rental exceeding Max Collectible (14000 + 100 = 14100, trying to pay 200 -> 14200) -> MUST BE REJECTED
    let extErr: any = null;
    try {
      await RentalService.extendRental({
        projectId: projId,
        scaffoldingConfigs: [
          {
            scaffoldingId: 'scf-1',
            scaffoldingLabel: 'Scaffolding 1',
            paymentStatus: 'PAID',
            extensionType: 'DAYS',
            extensionValue: 5,
            chargeAmount: 100,
            payments: [
              { clientRequestId: `mc-e2-${Date.now()}`, paymentDate: '2026-12-28', amount: 200, paymentMode: 'CASH' },
            ],
          },
        ],
        actorId: admin.id,
        actorName: admin.fullName,
      });
    } catch (e) {
      extErr = e;
    }
    assert(extErr, 'Extra Rental payment exceeding Max Collectible must be rejected');

    console.log('ALL BUFFER & EXTRA RENTAL MAX COLLECTIBLE TESTS PASSED!');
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

