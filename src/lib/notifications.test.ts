import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../shared/seed';
import { computeBudgetStatuses } from '../shared/finance';
import {
  countUnreadNotifications,
  deriveStoreNotifications,
  formatRelativeNotificationTime,
  groupNotificationsByRecency,
  mergeNotifications,
  type AppNotification,
} from './notifications';

test('deriveStoreNotifications generates pocket money and vault milestone items cleanly', () => {
  const nowIso = '2026-11-17T08:00:00.000Z';
  const seed = createInitialSeedState(nowIso);
  const budgets = computeBudgetStatuses({
    budgets: seed.budgets,
    transactions: seed.transactions,
  });

  const derived = deriveStoreNotifications({ workspace: seed, budgets, nowUtcIso: nowIso });
  assert.ok(derived.length > 0);
  assert.ok(derived.some((n) => n.kind === 'pocket_money'));
  assert.ok(derived.some((n) => n.kind === 'vault_milestone'));
  // Nov 17 -> Nov 18 Jio recharge is 1 day away, Nov 20 Hostel Mess is 3 days away
  assert.ok(derived.some((n) => n.kind === 'bill_due'));
});

test('mergeNotifications deduplicates by dedupeKey and preserves read state', () => {
  const base: AppNotification[] = [
    {
      id: 'n1',
      dedupeKey: 'bill_due:rec_mess:2026-11-20',
      kind: 'bill_due',
      titleEn: 'Hostel Mess Fee due in 2 days',
      titleHinglish: 'Hostel Mess Fee 2 din mein due hai',
      createdAtUtc: '2026-11-18T06:00:00.000Z',
      read: true,
      targetTab: 'plans',
    },
  ];
  const incoming: AppNotification[] = [
    {
      id: 'n1_dup',
      dedupeKey: 'bill_due:rec_mess:2026-11-20',
      kind: 'bill_due',
      titleEn: 'Hostel Mess Fee due in 2 days',
      titleHinglish: 'Hostel Mess Fee 2 din mein due hai',
      createdAtUtc: '2026-11-18T08:00:00.000Z',
      read: false,
      targetTab: 'plans',
    },
    {
      id: 'n2',
      dedupeKey: 'scan_verified:tx_99',
      kind: 'scan_verified',
      titleEn: 'Scan & Pay verified: Chai Tapri',
      titleHinglish: 'Scan & Pay verify hua: Chai Tapri',
      createdAtUtc: '2026-11-18T09:00:00.000Z',
      read: false,
      targetTab: 'activity',
    },
  ];

  const merged = mergeNotifications(base, incoming);
  assert.equal(merged.length, 2);
  assert.equal(countUnreadNotifications(merged), 1);
  assert.equal(merged[0].id, 'n2');
});

test('groupNotificationsByRecency separates Today and Earlier in IST', () => {
  const nowIso = '2026-11-18T10:00:00.000Z';
  const items: AppNotification[] = [
    {
      id: 't1',
      kind: 'scan_verified',
      titleEn: 'Today item',
      titleHinglish: 'Aaj ka item',
      createdAtUtc: '2026-11-18T08:30:00.000Z',
      read: false,
      targetTab: 'activity',
    },
    {
      id: 'e1',
      kind: 'pocket_money',
      titleEn: 'Earlier item',
      titleHinglish: 'Pehle ka item',
      createdAtUtc: '2026-11-16T08:30:00.000Z',
      read: true,
      targetTab: 'home',
    },
  ];

  const grouped = groupNotificationsByRecency(items, nowIso);
  assert.equal(grouped.today.length, 1);
  assert.equal(grouped.earlier.length, 1);
  assert.equal(formatRelativeNotificationTime('2026-11-18T09:59:30.000Z', nowIso, 'en'), 'Just now');
  assert.equal(formatRelativeNotificationTime('2026-11-18T09:40:00.000Z', nowIso, 'en'), '20m ago');
  assert.equal(formatRelativeNotificationTime('2026-11-18T09:40:00.000Z', nowIso, 'hinglish'), '20 min pehle');
});
