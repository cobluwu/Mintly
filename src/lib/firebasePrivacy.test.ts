import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialSeedState } from '../shared/seed';
import { buildFirestorePreferencesPayload } from './firebase';

test('buildFirestorePreferencesPayload excludes all transactions, UPI IDs, and SMS data', () => {
  const ws = createInitialSeedState('2026-12-06T12:00:00.000Z');
  // Inject a realistic UPI QR payment and SMS-imported transaction into local state
  ws.transactions.unshift({
    id: 'tx_sensitive_upi',
    ownerId: 'uid_test_123',
    accountId: 'acc_checking',
    type: 'expense',
    status: 'posted',
    amountCents: 45000,
    currency: 'INR',
    category: 'dining',
    merchant: 'Real UPI Merchant',
    paidToUpiId: 'secretmerchant@okhdfcbank',
    upiRef: '998877665544',
    note: 'HDFC Bank: Rs.450 debited via UPI to secretmerchant@okhdfcbank Ref 998877665544',
    occurredAtUtc: '2026-12-06T12:00:00.000Z',
    paymentMode: 'upi',
  });

  const payload = buildFirestorePreferencesPayload('uid_test_123', ws);
  const serialized = JSON.stringify(payload);

  assert.equal('transactions' in payload, false);
  assert.equal('accounts' in payload, false);
  assert.equal('circles' in payload, false);
  assert.equal(serialized.includes('secretmerchant@okhdfcbank'), false);
  assert.equal(serialized.includes('998877665544'), false);
  assert.equal(serialized.includes('maya.lin@okbank'), false);
  assert.equal(serialized.includes('HDFC Bank'), false);
  assert.equal(payload.profile.uid, 'uid_test_123');
  assert.ok(payload.budgets.length > 0);
  assert.ok(payload.vaults.length > 0);
});
