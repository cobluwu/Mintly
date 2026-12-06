import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineWrite,
  flushOfflineQueue,
  validatePositiveAmountInline,
  validateUpiVpaInline,
} from './offlineQueue';

describe('offline write queue', () => {
  it('enqueues offline mutations in order and caps history safely', () => {
    let queue = enqueueOfflineWrite([], {
      kind: 'add_transaction',
      summary: 'Chai Tapri (-₹40)',
      nowUtcIso: '2026-12-05T10:00:00.000Z',
    });
    queue = enqueueOfflineWrite(queue, {
      kind: 'update_budget_limit',
      summary: 'Food & Chai limit -> ₹4,000',
      nowUtcIso: '2026-12-05T10:05:00.000Z',
    });
    assert.equal(queue.length, 2);
    assert.equal(queue[0].kind, 'add_transaction');
    assert.equal(queue[1].kind, 'update_budget_limit');
  });

  it('flushes queue when sync succeeds and preserves queue on sync failure', async () => {
    const queue = enqueueOfflineWrite([], {
      kind: 'contribute_vault',
      summary: 'Goa Trip (+₹500)',
    });

    const failed = await flushOfflineQueue(queue, async () => {
      throw new Error('offline');
    });
    assert.equal(failed.flushedCount, 0);
    assert.equal(failed.remaining.length, 1);

    let syncedIds: string[] = [];
    const ok = await flushOfflineQueue(queue, async (items) => {
      syncedIds = items.map((i) => i.id);
    });
    assert.equal(ok.flushedCount, 1);
    assert.equal(ok.remaining.length, 0);
    assert.deepEqual(syncedIds, [queue[0].id]);
  });
});

describe('live inline validation helpers', () => {
  it('validates UPI VPAs smoothly as the user types', () => {
    assert.equal(validateUpiVpaInline('', { required: true }).valid, false);
    assert.equal(validateUpiVpaInline('', { required: true }).message, null);

    const missingHandle = validateUpiVpaInline('priya', { required: true });
    assert.equal(missingHandle.valid, false);
    assert.ok(missingHandle.message?.includes('@bank'));

    const badHandle = validateUpiVpaInline('priya@!', { required: true });
    assert.equal(badHandle.valid, false);
    assert.ok(badHandle.message);

    const good = validateUpiVpaInline('priya.mehta@okicici', { required: true });
    assert.equal(good.valid, true);
    assert.equal(good.message, null);
  });

  it('validates positive INR amounts into exact integer paise', () => {
    assert.equal(validatePositiveAmountInline('0').valid, false);
    assert.equal(validatePositiveAmountInline('').valid, false);
    assert.equal(validatePositiveAmountInline('abc').valid, false);
    assert.ok(validatePositiveAmountInline('abc').message);

    const valid = validatePositiveAmountInline('249.50');
    assert.equal(valid.valid, true);
    assert.equal(valid.paise, 24950);

    const overMax = validatePositiveAmountInline('2000000', { maxRupees: 1000000 });
    assert.equal(overMax.valid, false);
    assert.ok(overMax.message);
  });
});
