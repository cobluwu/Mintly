import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMyQrSharePayload,
  buildMyUpiCollectUri,
  reconcileImportedTransactionsWithPendingCredits,
} from './myQr';
import { parseUpiQrUri } from '../shared/finance';
import type { Transaction } from '../shared/types';

test('buildMyUpiCollectUri encodes static VPA-only QR without am or tn', () => {
  const uri = buildMyUpiCollectUri({
    vpa: 'maya.lin@okbank',
    name: 'Maya Lin',
  });
  assert.ok(uri.startsWith('upi://pay?'));
  const parsed = parseUpiQrUri(uri);
  assert.ok(parsed);
  assert.equal(parsed.vpa, 'maya.lin@okbank');
  assert.equal(parsed.merchant, 'Maya Lin');
  assert.equal(parsed.amountCents, null);
  assert.equal(parsed.note, undefined);
  assert.equal(uri.includes('am='), false);
  assert.equal(uri.includes('tn='), false);
});

test('buildMyUpiCollectUri bakes am and tn when amount and note are supplied', () => {
  const uri = buildMyUpiCollectUri({
    vpa: 'maya.lin@okbank',
    name: 'Maya Lin',
    amountCents: 45500,
    note: 'Canteen lunch split',
  });
  const parsed = parseUpiQrUri(uri);
  assert.ok(parsed);
  assert.equal(parsed.vpa, 'maya.lin@okbank');
  assert.equal(parsed.amountCents, 45500);
  assert.equal(parsed.note, 'Canteen lunch split');
  assert.ok(uri.includes('am=455.00'));
});

test('buildMyQrSharePayload builds WhatsApp fallback URL containing the UPI URI', () => {
  const uri = buildMyUpiCollectUri({
    vpa: 'maya.lin@okbank',
    name: 'Maya Lin',
    amountCents: 60000,
    note: 'Goa bus booking',
  });
  const payload = buildMyQrSharePayload({
    vpa: 'maya.lin@okbank',
    name: 'Maya Lin',
    amountCents: 60000,
    note: 'Goa bus booking',
    payerName: 'Aarav',
    payerPhone: '+91 98765 43210',
    uri,
  });

  assert.ok(payload.text.includes(uri));
  assert.ok(payload.text.includes('maya.lin@okbank'));
  assert.ok(payload.whatsappUrl.startsWith('https://wa.me/919876543210?text='));
  assert.ok(decodeURIComponent(payload.whatsappUrl).includes(uri));
});

test('reconcileImportedTransactionsWithPendingCredits verifies matching credit SMS and ignores debit SMS', () => {
  const nowIso = '2026-11-14T10:00:00.000Z';
  const pendingIncoming: Transaction = {
    id: 'tx_qr_pending_1',
    ownerId: 'student_demo',
    accountId: 'acc_bank',
    type: 'income',
    status: 'pending',
    amountCents: 60000,
    currency: 'INR',
    category: 'income',
    merchant: 'Aarav Sharma',
    note: 'Goa bus booking',
    paymentMode: 'upi',
    occurredAtUtc: '2026-11-14T09:30:00.000Z',
    idempotencyKey: 'myqr-tx_qr_pending_1',
  };

  // A debit of the exact same amount MUST NOT verify the pending incoming QR entry
  const debitSmsTx: Transaction = {
    id: 'tx_sms_debit',
    ownerId: 'student_demo',
    accountId: 'acc_bank',
    type: 'expense',
    status: 'posted',
    amountCents: 60000,
    currency: 'INR',
    category: 'dining',
    merchant: 'Swiggy',
    paymentMode: 'upi',
    upiRef: '431999112233',
    occurredAtUtc: nowIso,
    idempotencyKey: 'sms_debit_600',
  };

  const afterDebit = reconcileImportedTransactionsWithPendingCredits(
    [pendingIncoming],
    [debitSmsTx]
  );
  assert.deepEqual(afterDebit.verifiedPendingIds, []);
  assert.equal(afterDebit.addedCount, 1);
  const stillPending = afterDebit.merged.find((t) => t.id === 'tx_qr_pending_1');
  assert.equal(stillPending?.status, 'pending');

  // A matching CREDIT SMS transitions the pending incoming entry to posted without duplicating it
  const creditSmsTx: Transaction = {
    id: 'tx_sms_credit',
    ownerId: 'student_demo',
    accountId: 'acc_bank',
    type: 'income',
    status: 'posted',
    amountCents: 60000,
    currency: 'INR',
    category: 'income',
    merchant: 'Aarav Sharma',
    paymentMode: 'upi',
    upiRef: '431988776655',
    paidToUpiId: 'aarav@okicici',
    occurredAtUtc: nowIso,
    idempotencyKey: 'sms_credit_600',
  };

  const afterCredit = reconcileImportedTransactionsWithPendingCredits(
    afterDebit.merged,
    [creditSmsTx]
  );
  assert.deepEqual(afterCredit.verifiedPendingIds, ['tx_qr_pending_1']);
  assert.equal(afterCredit.addedCount, 0);
  assert.equal(afterCredit.creditedAccountDeltas.acc_bank, 60000);
  const verified = afterCredit.merged.find((t) => t.id === 'tx_qr_pending_1');
  assert.equal(verified?.status, 'posted');
  assert.equal(verified?.upiRef, '431988776655');
  assert.equal(verified?.paidToUpiId, 'aarav@okicici');
});
