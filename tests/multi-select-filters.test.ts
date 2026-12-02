import assert from 'node:assert';
import { matchesMultiFilter, parseMultiParam } from '../src/lib/filter-utils';

function runTests() {
  console.log('=== Running Global Multi-Select Filter Tests ===');

  // 1. parseMultiParam handles comma-separated, repeated, and ALL values
  const params1 = new URLSearchParams('status=ACTIVE_RENTAL,CLOSED&status=EXTENDED');
  assert.deepStrictEqual(parseMultiParam(params1, 'status'), [
    'ACTIVE_RENTAL',
    'CLOSED',
    'EXTENDED',
  ]);

  const paramsAll = new URLSearchParams('status=ALL');
  assert.deepStrictEqual(parseMultiParam(paramsAll, 'status'), []);

  const paramsEmpty = new URLSearchParams('');
  assert.deepStrictEqual(parseMultiParam(paramsEmpty, 'customerId'), []);

  // 2. OR logic within a single filter; empty = no restriction
  assert.strictEqual(matchesMultiFilter([], 'CLOSED'), true);
  assert.strictEqual(matchesMultiFilter(['ACTIVE_RENTAL', 'CLOSED'], 'CLOSED'), true);
  assert.strictEqual(matchesMultiFilter(['ACTIVE_RENTAL', 'CLOSED'], 'ACTIVE_RENTAL'), true);
  assert.strictEqual(matchesMultiFilter(['ACTIVE_RENTAL', 'CLOSED'], 'CANCELLED'), false);
  assert.strictEqual(matchesMultiFilter(['ACTIVE_RENTAL'], undefined), false);

  // 3. AND logic across multiple filter categories (Status AND Supervisor AND Customer)
  const sampleProjects = [
    { id: '1', status: 'ACTIVE_RENTAL', supervisor: 'ALI', customer: 'C1' },
    { id: '2', status: 'CLOSED', supervisor: 'ABDEALI', customer: 'C1' },
    { id: '3', status: 'CLOSED', supervisor: 'MAMA', customer: 'C2' },
    { id: '4', status: 'RETURNED_RECONCILIATION', supervisor: 'ALI', customer: 'C1' },
  ];

  const statusFilter = ['ACTIVE_RENTAL', 'CLOSED'];
  const supervisorFilter = ['ALI', 'ABDEALI'];
  const customerFilter = ['C1'];

  const filtered = sampleProjects.filter(
    (p) =>
      matchesMultiFilter(statusFilter, p.status) &&
      matchesMultiFilter(supervisorFilter, p.supervisor) &&
      matchesMultiFilter(customerFilter, p.customer)
  );

  assert.deepStrictEqual(
    filtered.map((p) => p.id),
    ['1', '2'],
    'Expected OR within each filter and AND across filters'
  );

  // 4. Clearing one filter does not clear other filters
  const afterClearStatus = sampleProjects.filter(
    (p) =>
      matchesMultiFilter([], p.status) &&
      matchesMultiFilter(supervisorFilter, p.supervisor) &&
      matchesMultiFilter(customerFilter, p.customer)
  );
  assert.deepStrictEqual(
    afterClearStatus.map((p) => p.id),
    ['1', '2', '4']
  );

  console.log('✅ All multi-select filter tests passed!');
}

runTests();
