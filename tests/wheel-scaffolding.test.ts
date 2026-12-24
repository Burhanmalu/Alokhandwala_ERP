import { dbStore } from '../src/lib/db/store';
import { ProjectService } from '../src/lib/services/project-service';
import { classifyProjectColor, computeProjectFinancialSummary } from '../src/lib/formatters';
import { addProjectSchema } from '../src/lib/validations';

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error(`❌ FAIL: ${msg}`);
    process.exit(1);
  }
  console.log(`  ✓ PASS: ${msg}`);
}

export async function runWheelScaffoldingTests() {
  console.log('\n===============================================================');
  console.log('WHEEL SCAFFOLDING OPTION TEST SUITE');
  console.log('===============================================================\n');

  const parsedTrue = addProjectSchema.parse({
    customerName: 'Wheel Test Customer',
    customerPhone: '9876543210',
    siteName: 'Wheel Test Site',
    siteAddress: '123 Test Road',
    assignedSupervisorId: 'usr-sup-01',
    status: 'ACTIVE_RENTAL',
    installationDate: '2026-12-01',
    removalDate: '2026-12-29',
    totalAmount: 10000,
    paymentReceived: 2000,
    isWheelScaffolding: true,
  });
  assert(parsedTrue.isWheelScaffolding === true, 'addProjectSchema preserves isWheelScaffolding=true');

  const wheelProject = await ProjectService.createDirectProject({
    customerName: 'Wheel Scaffolding Co',
    customerPhone: '9876500001',
    siteName: 'Wheel Site 1',
    siteAddress: 'Indore',
    assignedSupervisorId: 'usr-sup-01',
    supervisorName: 'Supervisor',
    status: 'ACTIVE_RENTAL',
    installationDate: '2026-12-01',
    removalDate: '2026-12-29',
    totalAmount: 10000,
    paymentReceived: 2000,
    isWheelScaffolding: true,
    actorId: 'usr-admin-01',
    actorName: 'Admin',
  });
  assert(wheelProject.isWheelScaffolding === true, 'Created project persists isWheelScaffolding=true');

  const normalProject = await ProjectService.createDirectProject({
    customerName: 'Normal Scaffolding Co',
    customerPhone: '9876500002',
    siteName: 'Normal Site 1',
    siteAddress: 'Indore',
    assignedSupervisorId: 'usr-sup-01',
    supervisorName: 'Supervisor',
    status: 'ACTIVE_RENTAL',
    installationDate: '2026-12-01',
    removalDate: '2026-12-29',
    totalAmount: 10000,
    paymentReceived: 2000,
    actorId: 'usr-admin-01',
    actorName: 'Admin',
  });
  assert(normalProject.isWheelScaffolding === false, 'Created project defaults to isWheelScaffolding=false when omitted');

  // Verify financials and colour classification are unaffected
  const wheelFin = computeProjectFinancialSummary(wheelProject);
  const normalFin = computeProjectFinancialSummary(normalProject);
  assert(
    wheelFin.totalAgreedAmount === normalFin.totalAgreedAmount &&
      wheelFin.totalReceived === normalFin.totalReceived &&
      wheelFin.totalBalance === normalFin.totalBalance,
    'Wheel scaffolding selection does not alter project financials'
  );
  assert(
    classifyProjectColor(wheelProject).color === classifyProjectColor(normalProject).color,
    'Wheel scaffolding selection does not alter project colour classification'
  );

  // Verify toggling Normal -> Wheel -> Normal in store
  await dbStore.transaction((state) => {
    const p = state.projects.find((x) => x.id === normalProject.id);
    if (p) p.isWheelScaffolding = true;
  });
  assert(
    dbStore.getProjects().find((x) => x.id === normalProject.id)?.isWheelScaffolding === true,
    'Updating project from Normal to Wheel persists isWheelScaffolding=true'
  );
  await dbStore.transaction((state) => {
    const p = state.projects.find((x) => x.id === normalProject.id);
    if (p) p.isWheelScaffolding = false;
  });
  assert(
    dbStore.getProjects().find((x) => x.id === normalProject.id)?.isWheelScaffolding === false,
    'Updating project from Wheel to Normal persists isWheelScaffolding=false'
  );
}

if (require.main === module) {
  runWheelScaffoldingTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
