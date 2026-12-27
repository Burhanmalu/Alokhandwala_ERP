import { dbStore } from '../src/lib/db/store';
import { ProjectAuditService } from '../src/lib/services/project-audit-service';
import { computeProjectFinancialSummary } from '../src/lib/formatters';
import { PUT as editPaymentPut } from '../src/app/api/projects/[id]/payments/route';
import { createSessionToken } from '../src/lib/auth/session';
import { initialUsers } from '../src/lib/db/seed-data';
import { NextRequest } from 'next/server';

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error(`❌ FAIL: ${msg}`);
    process.exit(1);
  }
  console.log(`  ✓ PASS: ${msg}`);
}

export async function runPaymentAndAuditUndoTests() {
  console.log('\n===============================================================');
  console.log('PAYMENT RECEIVED BY, AUDIT UNDO & OUTGOING REMOVAL TEST SUITE');
  console.log('===============================================================\n');

  const projId = `proj-undo-test-${Date.now()}`;
  const scafId = `scf-undo-1`;

  await dbStore.transaction((state) => {
    state.projects.unshift({
      id: projId,
      projectCode: 'AW-SCF-TEST-UNDO',
      customerId: state.customers[0]?.id || 'cust-1',
      customerName: 'Undo Test Customer',
      siteId: 'site-1',
      siteName: 'Undo Test Site',
      siteAddress: 'Indore',
      assignedSupervisorId: 'usr-sup-01',
      supervisorName: 'Supervisor',
      status: 'ACTIVE_RENTAL',
      totalAmount: 13000,
      agreedProjectPrice: 13000,
      paymentReceived: 5000,
      balanceAmount: 8000,
      scaffoldingCount: 1,
      scaffoldingItems: [
        {
          id: scafId,
          scaffoldingNumber: 1,
          label: 'Scaffolding 1',
          amount: 10000,
          receivedAmount: 5000,
          balanceAmount: 5000,
          extraRentalCharges: 5000,
          rentalPaidAmount: 2000,
          rentalBalanceAmount: 3000,
        },
      ],
      scaffoldingPayments: [
        {
          id: 'pay-undo-1',
          projectId: projId,
          scaffoldingId: scafId,
          scaffoldingNumber: 1,
          scaffoldingLabel: 'Scaffolding 1',
          chargeCategory: 'SCAFFOLDING',
          paymentDate: '2026-12-20',
          amount: 5000,
          paymentMode: 'CASH',
          receivedByName: 'Burhanuddin',
          recordedById: 'usr-admin-01',
          recordedByName: 'Ali/Abdeali (Admin)',
          createdAt: '2026-12-20T10:00:00.000Z',
        },
      ],
      rentalExtensionHistory: [
        {
          id: 'ext-undo-unpaid',
          projectId: projId,
          scaffoldingId: scafId,
          scaffoldingNumber: 1,
          scaffoldingLabel: 'Scaffolding 1',
          previousRemovalDate: '2026-12-23',
          extensionType: 'DAYS',
          extensionValue: 7,
          effectiveDays: 7,
          newRemovalDate: '2026-12-30',
          paymentStatus: 'UNPAID',
          chargeAmount: 3000,
          paidAmount: 0,
          balanceAmount: 3000,
          createdAt: '2026-12-23T10:59:00.000Z',
          createdById: 'usr-admin-01',
          createdByName: 'Ali/Abdeali (Admin)',
        },
        {
          id: 'ext-undo-paid',
          projectId: projId,
          scaffoldingId: scafId,
          scaffoldingNumber: 1,
          scaffoldingLabel: 'Scaffolding 1',
          previousRemovalDate: '2026-12-30',
          extensionType: 'DAYS',
          extensionValue: 5,
          effectiveDays: 5,
          newRemovalDate: '2027-01-04',
          paymentStatus: 'PAID',
          chargeAmount: 2000,
          paidAmount: 2000,
          balanceAmount: 0,
          createdAt: '2026-12-24T10:59:00.000Z',
          createdById: 'usr-admin-01',
          createdByName: 'Ali/Abdeali (Admin)',
        },
      ],
      bufferHistory: [
        {
          id: 'buf-undo-1',
          projectId: projId,
          scaffoldingId: scafId,
          scaffoldingNumber: 1,
          scaffoldingLabel: 'Scaffolding 1',
          previousRemovalDate: '2026-12-21',
          bufferDays: 2,
          newRemovalDate: '2026-12-23',
          paymentStatus: 'UNPAID',
          chargeAmount: 0,
          paidAmount: 0,
          balanceAmount: 0,
          createdAt: '2026-12-21T09:00:00.000Z',
          createdById: 'usr-admin-01',
          createdByName: 'Ali/Abdeali (Admin)',
        },
      ],
      outgoingPayments: [
        {
          id: 'out-hist-1',
          projectId: projId,
          recipientName: 'Historical Staff',
          amount: 2500,
          paymentDate: '2026-12-20',
          paymentMode: 'CASH',
          purpose: 'Legacy historical entry',
          givenById: 'usr-admin-01',
          givenByName: 'Admin',
          createdAt: '2026-12-20T12:00:00.000Z',
          updatedAt: '2026-12-20T12:00:00.000Z',
        },
      ],
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-24T11:00:00.000Z',
    } as any);
  });

  const state = dbStore.getState();
  const proj = state.projects.find((p) => p.id === projId)!;
  const fin = computeProjectFinancialSummary(proj);
  const finWithoutOutgoing = computeProjectFinancialSummary({ ...proj, outgoingPayments: [] } as any);
  assert(
    fin.totalReceived === finWithoutOutgoing.totalReceived &&
      fin.totalBalance === finWithoutOutgoing.totalBalance &&
      fin.totalAgreedAmount === finWithoutOutgoing.totalAgreedAmount,
    `Historical outgoingPayments (₹2,500) do not affect customer totalReceived (${fin.totalReceived}) or totalBalance (${fin.totalBalance})`
  );

  const timeline = ProjectAuditService.buildProjectTimeline(state, projId);
  const payEv = timeline.find((e) => e.id === 'audit-pay-pay-undo-1');
  assert(
    Boolean(payEv?.details?.some((d) => d.label === 'Received By' && d.value === 'Burhanuddin')) &&
      Boolean(payEv?.details?.some((d) => d.label === 'Recorded By' && d.value === 'Ali/Abdeali (Admin)')),
    'Payment audit preserves both Received By (Burhanuddin) and Recorded By (Ali/Abdeali (Admin))'
  );

  const unpaidExtEv = timeline.find((e) => e.id === 'audit-ext-ext-undo-unpaid');
  const paidExtEv = timeline.find((e) => e.id === 'audit-ext-ext-undo-paid');
  const bufEv = timeline.find((e) => e.id === 'audit-buf-buf-undo-1');

  assert(unpaidExtEv?.canUndo === true, 'Unpaid rental extension is eligible for Audit Undo');
  assert(paidExtEv?.canUndo === false, 'Paid rental extension is blocked from direct Audit Undo');
  assert(bufEv?.canUndo === true, 'Unpaid buffer period is eligible for Audit Undo');
  assert(payEv?.canUndo === true, 'Incoming payment is eligible for Audit Undo (reversal)');

  // Test PUT /api/projects/[id]/payments (Edit Payment) in isolated IS_TEST mode
  const adminToken = await createSessionToken(initialUsers[0].id, 'ADMIN', 300);
  const supUser = initialUsers.find((u) => u.role === 'SUPERVISOR')!;
  const supToken = await createSessionToken(supUser.id, 'SUPERVISOR', 300);

  // Supervisor must be rejected with 403
  const supReq = new NextRequest(`http://localhost/api/projects/${projId}/payments`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `alokhandwala_session=${supToken}`,
    },
    body: JSON.stringify({
      paymentId: 'pay-undo-1',
      paymentDate: '2026-12-21',
      amount: 6000,
      paymentMode: 'UPI',
      receivedByName: 'Burhanuddin Corrected',
      editReason: 'Unauthorized test',
    }),
  });
  const supRes = await editPaymentPut(supReq, { params: Promise.resolve({ id: projId }) });
  assert(supRes.status === 403, `Supervisor is blocked from editing payments (got ${supRes.status})`);

  // Admin edits payment successfully
  const adminReq = new NextRequest(`http://localhost/api/projects/${projId}/payments`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `alokhandwala_session=${adminToken}`,
    },
    body: JSON.stringify({
      paymentId: 'pay-undo-1',
      paymentDate: '2026-12-21',
      amount: 6500,
      paymentMode: 'UPI',
      transactionReference: 'UTR-9988',
      remarks: 'Updated note',
      receivedByName: 'Burhanuddin Corrected',
      editReason: 'Corrected amount and mode',
    }),
  });
  const adminRes = await editPaymentPut(adminReq, { params: Promise.resolve({ id: projId }) });
  const adminJson = await adminRes.json();
  assert(adminRes.status === 200 && adminJson.success === true, 'Admin edits payment transaction successfully');

  const editedTx = adminJson.data.scaffoldingPayments.find((p: any) => p.id === 'pay-undo-1');
  assert(
    editedTx.amount === 6500 &&
      editedTx.paymentMode === 'UPI' &&
      editedTx.paymentDate === '2026-12-21' &&
      editedTx.transactionReference === 'UTR-9988' &&
      editedTx.remarks === 'Updated note' &&
      editedTx.receivedByName === 'Burhanuddin Corrected' &&
      editedTx.recordedByName === 'Ali/Abdeali (Admin)' &&
      editedTx.createdAt === '2026-12-20T10:00:00.000Z',
    'Edited payment updates editable fields while preserving id, recordedByName, and createdAt'
  );
  assert(
    adminJson.data.scaffoldingItems[0].receivedAmount === 6500 &&
      adminJson.data.scaffoldingItems[0].balanceAmount === 3500,
    'Unit receivedAmount and balanceAmount recalculate immediately after payment edit'
  );

  // Reversed payment cannot be edited
  await dbStore.transaction((s) => {
    const p = s.projects.find((x) => x.id === projId);
    const tx = p?.scaffoldingPayments?.find((t) => t.id === 'pay-undo-1');
    if (tx) tx.isReversed = true;
  });
  const revReq = new NextRequest(`http://localhost/api/projects/${projId}/payments`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: `alokhandwala_session=${adminToken}`,
    },
    body: JSON.stringify({
      paymentId: 'pay-undo-1',
      paymentDate: '2026-12-21',
      amount: 7000,
      paymentMode: 'CASH',
      receivedByName: 'Burhanuddin',
      editReason: 'Should fail on reversed',
    }),
  });
  const revRes = await editPaymentPut(revReq, { params: Promise.resolve({ id: projId }) });
  assert(revRes.status === 400, `Reversed payment cannot be edited (got ${revRes.status})`);

  // Clean up test project from test store
  await dbStore.transaction((s) => {
    s.projects = s.projects.filter((p) => p.id !== projId);
  });
}

if (require.main === module) {
  runPaymentAndAuditUndoTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
