import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../shared/seed';
import { evaluateRecurringAutopay } from './autopay';

test('evaluateRecurringAutopay posts due autopay bills idempotently and fires 2-day advance warnings', () => {
  const seed = createInitialSeedState('2026-11-18T08:00:00.000Z');
  const rules = seed.recurring.map((r) => ({
    ...r,
    autopayEnabled: r.id === 'rec_recharge' || r.id === 'rec_mess',
    dayOfMonth: r.id === 'rec_recharge' ? 18 : r.id === 'rec_mess' ? 20 : 24,
  }));

  // On Nov 18: rec_recharge (day 18) should auto-post; rec_mess (day 20) is 2 days away -> reminder
  const firstRun = evaluateRecurringAutopay({
    recurring: rules,
    accounts: seed.accounts,
    ownerId: seed.profile.uid,
    nowUtcIso: '2026-11-18T08:00:00.000Z',
  });

  assert.equal(firstRun.postedTransactions.length, 1);
  assert.equal(firstRun.postedTransactions[0].merchant, 'Mobile Recharge');
  assert.ok(firstRun.notifications.some((n) => n.kind === 'bill_autopay'));
  assert.ok(firstRun.notifications.some((n) => n.kind === 'bill_due' && n.titleEn.includes('Hostel Mess Fee')));

  const postedRule = firstRun.updatedRecurring.find((r) => r.id === 'rec_recharge');
  assert.equal(postedRule?.lastPostedCycle, '2026-11');
  assert.equal(postedRule?.nextDueIso, '2026-12-18');

  // Re-running on same day must not double-post
  const secondRun = evaluateRecurringAutopay({
    recurring: firstRun.updatedRecurring,
    accounts: seed.accounts,
    ownerId: seed.profile.uid,
    nowUtcIso: '2026-11-18T12:00:00.000Z',
  });
  assert.equal(secondRun.postedTransactions.length, 0);
});
