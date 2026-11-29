import assert from 'node:assert';
import { dbStore } from '../src/lib/db/store';
import { InventoryService } from '../src/lib/services/inventory-service';
import {
  DISMANTLED_SCAFFOLDING_ACTION_ERROR,
  RentalService,
} from '../src/lib/services/rental-service';
import { Project } from '../src/lib/schema';

async function runTests() {
  console.log('=== Running Dismantled Scaffolding Buffer & Extra Rental Restriction Tests ===');

  const projId = `proj-dism-restrict-${Date.now()}`;
  const custId = `cust-dism-restrict-${Date.now()}`;

  await dbStore.transaction(async (state) => {
    state.customers.push({
      id: custId,
      customerCode: 'CUST-RESTRICT-01',
      name: 'Restriction Test Customer',
      phone: '9999999998',
      email: 'restrict@example.com',
      address: 'Test Site',
      gstNumber: '',
      totalProjectsCount: 1,
      activeRentalsCount: 1,
      outstandingBalance: 3300,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as any);

    const project: Project = {
      id: projId,
      projectCode: 'AW-TEST-RESTRICT-01',
      customerId: custId,
      customerName: 'Restriction Test Customer',
      siteId: 'site-restrict-01',
      siteName: 'Test Site',
      siteAddress: 'Test Address',
      status: 'ACTIVE_RENTAL',
      installationDate: '2026-11-01',
      actualInstallationDate: '2026-11-01',
      removalDate: '2026-12-01',
      originalRemovalDate: '2026-12-01',
      totalAmount: 3500,
      agreedProjectPrice: 3500,
      bufferChargesTotal: 300,
      extensionChargesTotal: 200,
      paymentReceived: 200,
      advancePaidAmount: 200,
      balanceAmount: 3300,
      completionDueAmount: 3300,
      supervisorName: 'Default Supervisor',
      bufferHistory: [
        {
          id: 'buf-hist-init-1',
          projectId: projId,
          scaffoldingId: 'scaf-1',
          scaffoldingNumber: 1,
          scaffoldingLabel: 'Scaffolding 1',
          bufferDays: 2,
          previousRemovalDate: '2026-12-01',
          newRemovalDate: '2026-12-03',
          paymentStatus: 'PAID',
          chargeAmount: 300,
          paidAmount: 100,
          balanceAmount: 200,
          createdAt: '2026-11-15T10:00:00.000Z',
          createdById: 'usr-admin',
          createdByName: 'Admin',
        },
      ],
      rentalExtensionHistory: [
        {
          id: 'ext-hist-init-1',
          projectId: projId,
          scaffoldingId: 'scaf-1',
          scaffoldingNumber: 1,
          scaffoldingLabel: 'Scaffolding 1',
          extensionType: 'DAYS',
          extensionValue: 5,
          effectiveDays: 5,
          previousRemovalDate: '2026-12-03',
          newRemovalDate: '2026-12-08',
          paymentStatus: 'PAID',
          chargeAmount: 200,
          paidAmount: 100,
          balanceAmount: 100,
          createdAt: '2026-11-16T10:00:00.000Z',
          createdById: 'usr-admin',
          createdByName: 'Admin',
        },
      ],
      scaffoldingPayments: [
        {
          id: 'spay-hist-buf-1',
          projectId: projId,
          scaffoldingId: 'scaf-1',
          scaffoldingNumber: 1,
          scaffoldingLabel: 'Scaffolding 1',
          chargeCategory: 'BUFFER_PERIOD',
          bufferRecordId: 'buf-hist-init-1',
          paymentDate: '2026-11-15',
          amount: 100,
          paymentMode: 'CASH',
          recordedById: 'usr-admin',
          recordedByName: 'Admin',
          createdAt: '2026-11-15T10:00:00.000Z',
        },
        {
          id: 'spay-hist-ext-1',
          projectId: projId,
          scaffoldingId: 'scaf-1',
          scaffoldingNumber: 1,
          scaffoldingLabel: 'Scaffolding 1',
          chargeCategory: 'EXTEND_RENTAL',
          extensionRecordId: 'ext-hist-init-1',
          paymentDate: '2026-11-16',
          amount: 100,
          paymentMode: 'UPI',
          recordedById: 'usr-admin',
          recordedByName: 'Admin',
          createdAt: '2026-11-16T10:00:00.000Z',
        },
      ],
      materials: [],
      scaffoldingItems: [
        {
          id: 'scaf-1',
          scaffoldingNumber: 1,
          label: 'Scaffolding 1',
          amount: 1000,
          receivedAmount: 0,
          balanceAmount: 1000,
          originalRemovalDate: '2026-12-01',
          currentRemovalDate: '2026-12-08',
          bufferDays: 2,
          bufferCharges: 300,
          bufferPaidAmount: 100,
          bufferBalanceAmount: 200,
          extraRentalDays: 5,
          extraRentalCharges: 200,
          rentalPaidAmount: 100,
          rentalBalanceAmount: 100,
          dismantleStatus: 'ACTIVE',
        },
        {
          id: 'scaf-2',
          scaffoldingNumber: 2,
          label: 'Scaffolding 2',
          amount: 1000,
          receivedAmount: 0,
          balanceAmount: 1000,
          originalRemovalDate: '2026-12-01',
          currentRemovalDate: '2026-12-01',
          bufferDays: 0,
          bufferCharges: 0,
          bufferPaidAmount: 0,
          bufferBalanceAmount: 0,
          extraRentalDays: 0,
          extraRentalCharges: 0,
          rentalPaidAmount: 0,
          rentalBalanceAmount: 0,
          dismantleStatus: 'ACTIVE',
        },
        {
          id: 'scaf-3',
          scaffoldingNumber: 3,
          label: 'Scaffolding 3',
          amount: 1000,
          receivedAmount: 0,
          balanceAmount: 1000,
          originalRemovalDate: '2026-12-01',
          currentRemovalDate: '2026-12-01',
          bufferDays: 0,
          bufferCharges: 0,
          bufferPaidAmount: 0,
          bufferBalanceAmount: 0,
          extraRentalDays: 0,
          extraRentalCharges: 0,
          rentalPaidAmount: 0,
          rentalBalanceAmount: 0,
          dismantleStatus: 'ACTIVE',
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as unknown as Project;

    state.projects.push(project);
  });

  try {
    // 1. Dismantle Scaffolding 1 only
    const dismantleRes = await InventoryService.dismantleScaffoldings({
      projectId: projId,
      scaffoldingEntries: [
        {
          scaffoldingId: 'scaf-1',
          actualDismantlingDate: '2026-11-25',
          paymentAmount: 0,
          reconciliationNotes: 'Dismantled Scaffolding 1',
        },
      ],
      actorId: 'usr-admin',
      actorName: 'Admin',
    });

    assert.strictEqual(dismantleRes.project.status, 'ACTIVE_RENTAL', 'Project must remain open');

    // 2. Reject Buffer Period on dismantled Scaffolding 1 (scaffoldingConfigs)
    await assert.rejects(
      async () =>
        RentalService.applyBufferPeriod({
          projectId: projId,
          scaffoldingConfigs: [
            {
              scaffoldingId: 'scaf-1',
              paymentStatus: 'UNPAID',
              bufferDays: 3,
              chargeAmount: 0,
            },
          ],
          actorId: 'usr-admin',
          actorName: 'Admin',
        }),
      (err: any) => err?.message === DISMANTLED_SCAFFOLDING_ACTION_ERROR
    );

    // 3. Reject Buffer Period when mixed [scaf-1, scaf-2] (e.g. Select All bypass)
    await assert.rejects(
      async () =>
        RentalService.applyBufferPeriod({
          projectId: projId,
          scaffoldingConfigs: [
            {
              scaffoldingId: 'scaf-1',
              paymentStatus: 'UNPAID',
              bufferDays: 3,
              chargeAmount: 0,
            },
            {
              scaffoldingId: 'scaf-2',
              paymentStatus: 'UNPAID',
              bufferDays: 3,
              chargeAmount: 0,
            },
          ],
          actorId: 'usr-admin',
          actorName: 'Admin',
        }),
      (err: any) => err?.message === DISMANTLED_SCAFFOLDING_ACTION_ERROR
    );

    // 4. Reject Buffer Period via legacy selectedScaffoldingIds
    await assert.rejects(
      async () =>
        RentalService.applyBufferPeriod({
          projectId: projId,
          requestedBufferDays: 2,
          selectedScaffoldingIds: ['scaf-1'],
          actorId: 'usr-admin',
          actorName: 'Admin',
        }),
      (err: any) => err?.message === DISMANTLED_SCAFFOLDING_ACTION_ERROR
    );

    // 5. Reject Extra Rental on dismantled Scaffolding 1
    await assert.rejects(
      async () =>
        RentalService.extendRental({
          projectId: projId,
          scaffoldingConfigs: [
            {
              scaffoldingId: 'scaf-1',
              paymentStatus: 'PAID',
              extensionType: 'DAYS',
              extensionValue: 5,
              chargeAmount: 500,
              payments: [],
            },
          ],
          actorId: 'usr-admin',
          actorName: 'Admin',
        }),
      (err: any) => err?.message === DISMANTLED_SCAFFOLDING_ACTION_ERROR
    );

    // 6. Reject Extra Rental when mixed [scaf-1, scaf-3]
    await assert.rejects(
      async () =>
        RentalService.extendRental({
          projectId: projId,
          scaffoldingConfigs: [
            {
              scaffoldingId: 'scaf-1',
              paymentStatus: 'UNPAID',
              extensionType: 'DAYS',
              extensionValue: 5,
              chargeAmount: 500,
            },
            {
              scaffoldingId: 'scaf-3',
              paymentStatus: 'UNPAID',
              extensionType: 'DAYS',
              extensionValue: 5,
              chargeAmount: 500,
            },
          ],
          actorId: 'usr-admin',
          actorName: 'Admin',
        }),
      (err: any) => err?.message === DISMANTLED_SCAFFOLDING_ACTION_ERROR
    );

    // 7. Reject unknown scaffolding ID not belonging to project
    await assert.rejects(
      async () =>
        RentalService.applyBufferPeriod({
          projectId: projId,
          scaffoldingConfigs: [
            {
              scaffoldingId: 'non-existent-scaf',
              paymentStatus: 'UNPAID',
              bufferDays: 3,
              chargeAmount: 0,
            },
          ],
          actorId: 'usr-admin',
          actorName: 'Admin',
        }),
      (err: any) => String(err?.message || '').includes('not found in this project')
    );

    // 8. Allow Buffer Period on active Scaffolding 2 and 3
    const bufSuccess = await RentalService.applyBufferPeriod({
      projectId: projId,
      scaffoldingConfigs: [
        {
          scaffoldingId: 'scaf-2',
          paymentStatus: 'PAID',
          bufferDays: 3,
          chargeAmount: 400,
          payments: [
            {
              paymentDate: '2026-11-26',
              amount: 400,
              paymentMode: 'CASH',
            },
          ],
        },
        {
          scaffoldingId: 'scaf-3',
          paymentStatus: 'UNPAID',
          bufferDays: 3,
          chargeAmount: 0,
        },
      ],
      actorId: 'usr-admin',
      actorName: 'Admin',
    });

    const scaf2AfterBuf = bufSuccess.project.scaffoldingItems?.find((s) => s.id === 'scaf-2');
    const scaf3AfterBuf = bufSuccess.project.scaffoldingItems?.find((s) => s.id === 'scaf-3');
    assert.strictEqual(scaf2AfterBuf?.currentRemovalDate, '2026-12-04');
    assert.strictEqual(scaf3AfterBuf?.currentRemovalDate, '2026-12-04');

    // 9. Allow Extra Rental on active Scaffolding 2 and 3
    const extSuccess = await RentalService.extendRental({
      projectId: projId,
      scaffoldingConfigs: [
        {
          scaffoldingId: 'scaf-2',
          paymentStatus: 'PAID',
          extensionType: 'DAYS',
          extensionValue: 7,
          chargeAmount: 700,
          payments: [
            {
              paymentDate: '2026-11-26',
              amount: 350,
              paymentMode: 'UPI',
            },
          ],
        },
      ],
      actorId: 'usr-admin',
      actorName: 'Admin',
    });

    const scaf2AfterExt = extSuccess.project.scaffoldingItems?.find((s) => s.id === 'scaf-2');
    assert.strictEqual(scaf2AfterExt?.currentRemovalDate, '2026-12-11');

    // 10. Verify historical records on Scaffolding 1 remain intact
    const scaf1Final = extSuccess.project.scaffoldingItems?.find((s) => s.id === 'scaf-1');
    assert.strictEqual(scaf1Final?.dismantleStatus, 'DISMANTLED');
    assert.strictEqual(scaf1Final?.bufferDays, 2);
    assert.strictEqual(scaf1Final?.bufferCharges, 300);
    assert.strictEqual(scaf1Final?.extraRentalDays, 5);
    assert.strictEqual(scaf1Final?.extraRentalCharges, 200);
    assert.ok(
      (extSuccess.project.bufferHistory || []).some((b) => b.id === 'buf-hist-init-1'),
      'Historical buffer record on Scaffolding 1 must be preserved'
    );
    assert.ok(
      (extSuccess.project.rentalExtensionHistory || []).some((e) => e.id === 'ext-hist-init-1'),
      'Historical extra rental record on Scaffolding 1 must be preserved'
    );
    assert.ok(
      (extSuccess.project.scaffoldingPayments || []).some((p) => p.id === 'spay-hist-buf-1') &&
        (extSuccess.project.scaffoldingPayments || []).some((p) => p.id === 'spay-hist-ext-1'),
      'Historical payments on Scaffolding 1 must be preserved'
    );

    console.log('✅ All dismantled scaffolding buffer & extra rental restriction tests passed!');
  } finally {
    await dbStore.transaction(async (state) => {
      state.projects = state.projects.filter((p) => p.id !== projId);
      state.customers = state.customers.filter((c) => c.id !== custId);
      state.bufferRequests = state.bufferRequests.filter((b) => b.projectId !== projId);
      state.rentalExtensions = state.rentalExtensions.filter((e) => e.projectId !== projId);
      state.auditLogs = state.auditLogs.filter((a) => a.entityId !== projId);
    });
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Test failed:', err);
    process.exit(1);
  });
