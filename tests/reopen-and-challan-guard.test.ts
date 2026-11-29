import assert from 'node:assert';
import { dbStore } from '../src/lib/db/store';
import { ProjectService } from '../src/lib/services/project-service';
import { InventoryService } from '../src/lib/services/inventory-service';
import { ChallanService } from '../src/lib/services/challan-service';

async function readState() {
  return dbStore.transaction(async s => structuredClone(s));
}

async function runTests() {
  console.log('=== Running Undo/Reopen Project & Challan Guard Tests ===');
  const state = await readState();
  const admin = state.users.find(u => u.role === 'ADMIN');
  const supervisor = state.users.find(u => u.role === 'SUPERVISOR') || {
    id: 'usr-test-sup',
    fullName: 'Test Supervisor',
    email: 'sup-test@alokhandwala.local',
    role: 'SUPERVISOR' as const,
  };
  assert(admin, 'Admin user must exist in seed/db');

  if (!state.users.some(u => u.id === supervisor.id)) {
    await dbStore.transaction(async s => {
      s.users.push({
        ...supervisor,
        passwordHash: 'test',
        active: true,
        createdAt: new Date().toISOString(),
      } as any);
    });
  }

  // Pick a material with enough stock
  const mat = state.materials.find(m => m.usableWarehouseQty >= 20) || state.materials[0];
  assert(mat, 'At least one material must exist');
  const initialUsableQty = mat.usableWarehouseQty;
  const initialAvailableToAllocate = mat.availableToAllocate;
  const initialSiteAllocatedQty = mat.siteAllocatedQty;

  const customer = state.customers[0];
  assert(customer, 'At least one customer must exist');

  const projId = `proj-reopen-test-${Date.now()}`;
  const siteId = `site-reopen-test-${Date.now()}`;
  const challanReqId = `req-chl-reopen-${Date.now()}`;
  const nowIso = new Date().toISOString();

  await dbStore.transaction(async s => {
    s.sites.push({
      id: siteId,
      customerId: customer.id,
      siteCode: `SITE-TEST-${Date.now().toString().slice(-4)}`,
      siteName: 'Reopen Guard Test Site',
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
      projectCode: `AW-TEST-${Date.now().toString().slice(-4)}`,
      customerId: customer.id,
      customerName: customer.companyName,
      siteId,
      siteName: 'Reopen Guard Test Site',
      siteAddress: 'Test Address',
      supervisorId: supervisor.id,
      supervisorName: supervisor.fullName,
      status: 'ACTIVE_RENTAL',
      projectType: 'RESIDENTIAL',
      widthFt: 10,
      depthFt: 10,
      heightFt: 10,
      totalAmount: 50000,
      advancePaidAmount: 10000,
      paymentReceived: 20000,
      balanceAmount: 30000,
      scaffoldingPayments: [
        {
          id: `pay-test-${Date.now()}`,
          scaffoldingId: 'scf-1',
          scaffoldingName: 'Scaffolding 1',
          amount: 20000,
          paymentDate: nowIso.slice(0, 10),
          paymentMode: 'BANK_TRANSFER',
          recordedById: admin.id,
          recordedByName: admin.fullName,
          createdAt: nowIso,
        },
      ],
      assignedItems: [],
      dismantleStatus: 'NONE',
      createdAt: nowIso,
      updatedAt: nowIso,
    } as any);
  });

  // 2. Create a linked Challan while project is ACTIVE_RENTAL
  const challan = await ChallanService.createChallan({
    clientRequestId: challanReqId,
    customerId: customer.id,
    siteId,
    siteName: 'Reopen Guard Test Site',
    projectId: projId,
    size: '10x10',
    issueDate: nowIso.slice(0, 10),
    outputEntries: [
      {
        materialId: mat.id,
        quantity: 5,
        date: nowIso.slice(0, 10),
        remarks: 'Initial issue',
      },
    ],
    inputEntries: [],
    lostEntries: [],
    actorId: admin.id,
    actorName: admin.fullName,
  });
  assert(challan.id, 'Challan created');

  const afterIssueState = await readState();
  const matAfterIssue = afterIssueState.materials.find(m => m.id === mat.id)!;
  assert.strictEqual(matAfterIssue.usableWarehouseQty, initialUsableQty - 5, 'Stock reduced by 5 on issue');

  // 2b. Return all 5 NOS in the Challan so dismantling reconciliation is allowed
  await ChallanService.updateChallan(challan.id, {
    customerId: customer.id,
    siteId,
    siteName: 'Reopen Guard Test Site',
    projectId: projId,
    size: '10x10',
    issueDate: nowIso.slice(0, 10),
    outputEntries: [
      {
        materialId: mat.id,
        quantity: 5,
        date: nowIso.slice(0, 10),
        remarks: 'Initial issue',
      },
    ],
    inputEntries: [
      {
        materialId: mat.id,
        quantity: 5,
        date: nowIso.slice(0, 10),
        remarks: 'Returned before dismantle',
      },
    ],
    lostEntries: [],
    actorId: admin.id,
    actorName: admin.fullName,
  });

  const afterReturnState = await readState();
  const matAfterReturn = afterReturnState.materials.find(m => m.id === mat.id)!;
  assert.strictEqual(matAfterReturn.usableWarehouseQty, initialUsableQty, 'Stock restored after full return');

  // 3. Complete dismantling -> transitions project to CLOSED & saves previousActiveStatus
  await InventoryService.reconcileDismantling({
    projectId: projId,
    actualDismantlingDate: nowIso.slice(0, 10),
    supervisorId: supervisor.id,
    reconciliationNotes: 'Test dismantle complete',
    actorId: admin.id,
    actorName: admin.fullName,
    materialReturns: [],
  });

  const closedState = await readState();
  const closedProject = closedState.projects.find(p => p.id === projId)!;
  assert.strictEqual(closedProject.status, 'CLOSED', 'Project should be CLOSED after dismantling');
  assert.strictEqual(closedProject.dismantleStatus, 'COMPLETED', 'dismantleStatus should be COMPLETED');
  assert.strictEqual(closedProject.previousActiveStatus, 'ACTIVE_RENTAL', 'previousActiveStatus saved');

  // 4. Attempting to edit linked Challan while CLOSED must fail with PROJECT_CLOSED
  let closedEditError: any = null;
  try {
    await ChallanService.updateChallan(challan.id, {
      customerId: customer.id,
      siteId,
      siteName: 'Reopen Guard Test Site',
      projectId: projId,
      size: '10x10',
      issueDate: nowIso.slice(0, 10),
      outputEntries: [
        {
          materialId: mat.id,
          quantity: 6,
          date: nowIso.slice(0, 10),
          remarks: 'Should fail',
        },
      ],
      inputEntries: [],
      lostEntries: [],
      actorId: admin.id,
      actorName: admin.fullName,
    });
  } catch (err) {
    closedEditError = err;
  }
  assert(closedEditError, 'Editing Challan of CLOSED project must throw');
  assert.strictEqual(closedEditError.code, 'PROJECT_CLOSED', 'Error code must be PROJECT_CLOSED');

  // 5. Non-admin attempting to reopen project must fail
  let nonAdminReopenError: any = null;
  try {
    await ProjectService.reopenProject({
      projectId: projId,
      reason: 'Supervisor trying to reopen',
      actorId: supervisor.id,
      actorName: supervisor.fullName,
    });
  } catch (err) {
    nonAdminReopenError = err;
  }
  assert(nonAdminReopenError, 'Non-admin reopen must throw');
  assert(/Unauthorized|permission/i.test(nonAdminReopenError.message), 'Non-admin error must indicate Unauthorized');

  // 6. Admin reopens project -> restores previousActiveStatus, preserves financials/payments/inventory
  const reopenedProject = await ProjectService.reopenProject({
    projectId: projId,
    reason: 'Need to adjust challan quantity',
    actorId: admin.id,
    actorName: admin.fullName,
  });

  assert.strictEqual(reopenedProject.status, 'ACTIVE_RENTAL', 'Status restored to ACTIVE_RENTAL');
  assert.strictEqual(reopenedProject.totalAmount, 50000, 'Total amount preserved');
  assert.strictEqual(reopenedProject.paymentReceived, 20000, 'Payment received preserved');
  assert.strictEqual(reopenedProject.balanceAmount, 30000, 'Balance amount preserved');
  assert.strictEqual(reopenedProject.scaffoldingPayments?.length, 1, 'Payment history preserved');
  assert.strictEqual(reopenedProject.reopenReason, 'Need to adjust challan quantity', 'Reopen reason saved');

  const afterReopenState = await readState();
  const matAfterReopen = afterReopenState.materials.find(m => m.id === mat.id)!;
  assert.strictEqual(matAfterReopen.usableWarehouseQty, initialUsableQty, 'Inventory unchanged on reopen');

  const reopenActivity = afterReopenState.activityEvents.find(
    a => a.projectId === projId && a.eventType === 'PROJECT_REOPENED'
  );
  assert(reopenActivity, 'PROJECT_REOPENED activity event recorded');

  const reopenAudit = afterReopenState.auditLogs.find(
    a => a.entityId === projId && a.action === 'PROJECT_REOPENED'
  );
  assert(reopenAudit, 'PROJECT_REOPENED audit log recorded');

  // 7. Editing linked Challan after reopen succeeds without creating duplicate Challans
  const updatedChallan = await ChallanService.updateChallan(challan.id, {
    customerId: customer.id,
    siteId,
    siteName: 'Reopen Guard Test Site',
    projectId: projId,
    size: '10x10',
    issueDate: nowIso.slice(0, 10),
    outputEntries: [
      {
        materialId: mat.id,
        quantity: 7,
        date: nowIso.slice(0, 10),
        remarks: 'Updated after reopen',
      },
    ],
    inputEntries: [
      {
        materialId: mat.id,
        quantity: 5,
        date: nowIso.slice(0, 10),
        remarks: 'Returned before dismantle',
      },
    ],
    lostEntries: [],
    actorId: admin.id,
    actorName: admin.fullName,
  });
  assert.strictEqual(updatedChallan.id, challan.id, 'Same Challan ID updated (no duplicate)');
  assert.strictEqual(updatedChallan.totalOutputQuantity, 7, 'Issued qty updated to 7');

  const afterEditState = await readState();
  const matAfterEdit = afterEditState.materials.find(m => m.id === mat.id)!;
  assert.strictEqual(matAfterEdit.usableWarehouseQty, initialUsableQty - 2, 'Stock delta applied accurately');

  // 8. Re-closing project via return + dismantling blocks save again (concurrent close simulation)
  await ChallanService.updateChallan(challan.id, {
    customerId: customer.id,
    siteId,
    siteName: 'Reopen Guard Test Site',
    projectId: projId,
    size: '10x10',
    issueDate: nowIso.slice(0, 10),
    outputEntries: [
      {
        materialId: mat.id,
        quantity: 7,
        date: nowIso.slice(0, 10),
        remarks: 'Updated after reopen',
      },
    ],
    inputEntries: [
      {
        materialId: mat.id,
        quantity: 7,
        date: nowIso.slice(0, 10),
        remarks: 'All returned before re-close',
      },
    ],
    lostEntries: [],
    actorId: admin.id,
    actorName: admin.fullName,
  });
  await InventoryService.reconcileDismantling({
    projectId: projId,
    actualDismantlingDate: nowIso.slice(0, 10),
    supervisorId: supervisor.id,
    reconciliationNotes: 'Re-closing after correction',
    actorId: admin.id,
    actorName: admin.fullName,
    materialReturns: [],
  });
  let reclosedEditError: any = null;
  try {
    await ChallanService.updateChallan(challan.id, {
      customerId: customer.id,
      siteId,
      siteName: 'Reopen Guard Test Site',
      projectId: projId,
      size: '10x10',
      issueDate: nowIso.slice(0, 10),
      outputEntries: [
        {
          materialId: mat.id,
          quantity: 8,
          date: nowIso.slice(0, 10),
          remarks: 'Should fail after re-close',
        },
      ],
      inputEntries: [],
      lostEntries: [],
      actorId: admin.id,
      actorName: admin.fullName,
    });
  } catch (err) {
    reclosedEditError = err;
  }
  assert(reclosedEditError, 'Editing Challan after project re-closed must throw');
  assert.strictEqual(reclosedEditError.code, 'PROJECT_CLOSED', 'Error code must be PROJECT_CLOSED after re-close');

  // Cleanup test records & restore stock
  await dbStore.transaction(async s => {
    const m = s.materials.find(x => x.id === mat.id);
    if (m) {
      m.usableWarehouseQty = initialUsableQty;
      m.availableToAllocate = initialAvailableToAllocate;
      m.siteAllocatedQty = initialSiteAllocatedQty;
    }
    s.challans = (s.challans || []).filter(c => c.id !== challan.id);
    s.projects = s.projects.filter(p => p.id !== projId);
    s.sites = s.sites.filter(site => site.id !== siteId);
    s.activityEvents = s.activityEvents.filter(a => a.projectId !== projId);
    s.auditLogs = s.auditLogs.filter(a => a.entityId !== projId && a.entityId !== challan.id);
    s.notifications = s.notifications.filter(n => n.entityId !== projId);
  });

  console.log('ALL REOPEN & CHALLAN GUARD TESTS PASSED!');
}

runTests().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
