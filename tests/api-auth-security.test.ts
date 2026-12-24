import { createSessionToken, verifySessionToken } from '../src/lib/auth/session';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`  ✓ PASS: ${message}`);
}

export async function runApiAuthSecurityTests() {
  console.log('\n===============================================================');
  console.log('API AUTHENTICATION & RBAC SECURITY TEST SUITE');
  console.log('===============================================================\n');

  // 1. Valid signed token verification
  const adminToken = await createSessionToken('usr-admin-01', 'ADMIN', 3600);
  const verified = await verifySessionToken(adminToken);
  assert(!!verified && verified.uid === 'usr-admin-01' && verified.role === 'ADMIN', 'Valid signed session token verifies cleanly');

  // 2. Tampered token rejection
  const tampered = adminToken.slice(0, -4) + 'XXXX';
  assert((await verifySessionToken(tampered)) === null, 'Tampered session token is rejected');

  // 3. Forged raw user ID rejection (legacy cookie attack)
  assert((await verifySessionToken('usr-admin-01')) === null, 'Raw unsigned userId cookie is rejected');

  // 4. Expired token rejection
  const expiredToken = await createSessionToken('usr-admin-01', 'ADMIN', -10);
  assert((await verifySessionToken(expiredToken)) === null, 'Expired session token is rejected');
}

if (require.main === module) {
  runApiAuthSecurityTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
