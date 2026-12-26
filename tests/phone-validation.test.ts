import {
  auditAndNormalizeLegacyPhone,
  auditExcelPhoneBatch,
  resolveCanonicalCustomerPhone,
  validateIndianMobile,
} from '../src/lib/phone';
import { addProjectSchema, customerSchema } from '../src/lib/validations';

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error(`❌ FAIL: ${msg}`);
    process.exit(1);
  }
  console.log(`  ✓ PASS: ${msg}`);
}

export async function runPhoneValidationTests() {
  console.log('\n===============================================================');
  console.log('CUSTOMER MOBILE NUMBER CLEANUP & VALIDATION TEST SUITE');
  console.log('===============================================================\n');

  // 1. Valid 10-digit number remains unchanged
  const r1 = auditAndNormalizeLegacyPhone('9753119102');
  assert(r1.category === 'VALID_10_DIGIT' && r1.normalized === '9753119102' && !r1.needsManualReview, 'Valid 10-digit number remains unchanged');

  // 2. 11-digit number ending in 9 becomes 10 digits
  const r2 = auditAndNormalizeLegacyPhone('97531191029');
  assert(r2.category === 'AUTO_CORRECTED_11_ENDING_9' && r2.normalized === '9753119102' && r2.wasAutoCorrected, '11-digit number ending in 9 becomes 10 digits');

  // 3. 11-digit number not ending in 9 is flagged
  const r3 = auditAndNormalizeLegacyPhone('87704901477');
  assert(r3.category === 'AMBIGUOUS_11_NOT_ENDING_9' && r3.needsManualReview && r3.normalized === '87704901477', '11-digit number not ending in 9 is flagged without truncation');

  // 4. 9-digit number is flagged
  const r4 = auditAndNormalizeLegacyPhone('982604359');
  assert(r4.category === 'INVALID_BELOW_10' && r4.needsManualReview, '9-digit number is flagged for manual correction');

  // 5. 12-digit number is flagged
  const r5 = auditAndNormalizeLegacyPhone('999378900071');
  assert(r5.category === 'INVALID_ABOVE_11' && r5.needsManualReview, '12-digit number is flagged for manual correction');

  // 6. Missing phone number is flagged
  const r6 = auditAndNormalizeLegacyPhone('');
  assert(r6.category === 'MISSING' && r6.needsManualReview, 'Missing phone number is flagged');

  // 7 & 8. Excel batch validation + duplicate detection
  const batch = auditExcelPhoneBatch([
    { rowNumber: 2, customerName: 'Customer A', phone: '9301541015' },
    { rowNumber: 3, customerName: 'Customer B', phone: '93015410159' },
    { rowNumber: 4, customerName: 'Customer C', phone: '87704901477' },
    { rowNumber: 5, customerName: 'Customer D', phone: '982604359' },
    { rowNumber: 6, customerName: 'Customer E', phone: '' },
  ]);
  assert(batch.validCount === 1 && batch.autoCorrectedCount === 1, 'Excel batch counts valid and auto-corrected rows');
  assert(batch.flaggedCount === 3 && batch.flaggedRows[0].rowNumber === 4, 'Excel batch flags invalid/missing rows with row number and name');
  assert(batch.duplicateCount === 1 && batch.duplicates[0].phone === '9301541015', 'Excel batch detects duplicates created after normalization');

  // 9, 10, 11. Strict new-entry validation (no silent truncation)
  assert(validateIndianMobile('9753119102').valid === true, 'Strict validator accepts 10 digits');
  assert(validateIndianMobile('97531191029').valid === false, 'Strict validator rejects 11 digits without silent truncation');
  assert(validateIndianMobile('982604359').valid === false, 'Strict validator rejects 9 digits');

  const custBad = customerSchema.safeParse({
    companyName: 'Test Customer',
    phone: '97531191029',
    billingAddress: 'Indore MP',
  });
  assert(!custBad.success, 'customerSchema rejects 11-digit number on new creation');

  const projBad = addProjectSchema.safeParse({
    customerName: 'Test Customer',
    customerPhone: '12345',
    siteName: 'Site A',
    siteAddress: 'Address A',
    assignedSupervisorId: 'usr-sup-01',
    status: 'ACTIVE_RENTAL',
  });
  assert(!projBad.success, 'addProjectSchema rejects invalid customerPhone');

  // 12. Canonical customer phone resolution overrides stale project.customerPhone
  const customerMap = new Map<string, { phone?: string }>([
    ['cust-wd-bdbd2636e8', { phone: '9893545366' }],
  ]);
  const resolvedPhone = resolveCanonicalCustomerPhone(
    { customerId: 'cust-wd-bdbd2636e8', customerPhone: '98935453669' },
    customerMap
  );
  assert(
    resolvedPhone === '9893545366',
    'resolveCanonicalCustomerPhone uses linked Customer phone (9893545366) instead of stale project copy (98935453669)'
  );
}

if (require.main === module) {
  runPhoneValidationTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
