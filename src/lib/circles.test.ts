import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNewExpenseCircle,
  collectKnownCircleContacts,
  deriveDisplayNameFromUpi,
  formatCircleToggleLabel,
  isDuplicateMemberDraft,
  parseCircleMemberInput,
} from './circles';
import { createFreshWorkspaceShell, createInitialSeedState } from '../shared/seed';
import { mintlyWorkspaceReducer } from './store';

test('parseCircleMemberInput handles name only, UPI only, and name + UPI', () => {
  const byName = parseCircleMemberInput({ nameRaw: 'Aarav Sharma' });
  assert.equal(byName.ok, true);
  assert.equal(byName.member?.name, 'Aarav Sharma');
  assert.equal(byName.member?.upiId, undefined);

  const byUpiInNameField = parseCircleMemberInput({ nameRaw: 'priya.nair@okaxis' });
  assert.equal(byUpiInNameField.ok, true);
  assert.equal(byUpiInNameField.member?.name, 'Priya Nair');
  assert.equal(byUpiInNameField.member?.upiId, 'priya.nair@okaxis');

  const byBoth = parseCircleMemberInput({
    nameRaw: 'Kabir',
    upiRaw: 'KABIR@YBL',
  });
  assert.equal(byBoth.ok, true);
  assert.equal(byBoth.member?.name, 'Kabir');
  assert.equal(byBoth.member?.upiId, 'kabir@ybl');

  const badUpi = parseCircleMemberInput({
    nameRaw: 'Rohan',
    upiRaw: 'not-a-upi',
  });
  assert.equal(badUpi.ok, false);
  assert.ok(badUpi.error);
});

test('deriveDisplayNameFromUpi extracts readable names', () => {
  assert.equal(deriveDisplayNameFromUpi('rohan.verma99@okicici'), 'Rohan Verma');
  assert.equal(deriveDisplayNameFromUpi('ananya@okhdfc'), 'Ananya');
});

test('isDuplicateMemberDraft detects matching names or UPI IDs case-insensitively', () => {
  const existing = [{ id: 'm1', name: 'Priya', upiId: 'priya@okaxis' }];
  assert.equal(isDuplicateMemberDraft(existing, { id: 'm2', name: 'priya' }), true);
  assert.equal(
    isDuplicateMemberDraft(existing, { id: 'm3', name: 'P. Nair', upiId: 'PRIYA@OKAXIS' }),
    true
  );
  assert.equal(isDuplicateMemberDraft(existing, { id: 'm4', name: 'Dev' }), false);
});

test('buildNewExpenseCircle includes self member first, deduplicates friends, and starts with empty ledger', () => {
  const fresh = createFreshWorkspaceShell('2026-12-06T12:00:00.000Z');
  const circle = buildNewExpenseCircle({
    ownerId: fresh.profile.uid,
    payload: {
      id: 'cir_hostel',
      name: 'Hostel Wing 4',
      icon: '☕',
      members: [
        { name: 'Aarav', upiId: 'aarav@okicici' },
        { name: 'Priya', upiId: 'priya@okaxis' },
        { name: 'Aarav', upiId: 'aarav@okicici' }, // duplicate ignored
      ],
    },
    profile: fresh.profile,
    accounts: fresh.accounts,
    existingCircleCount: 0,
  });

  assert.equal(circle.id, 'cir_hostel');
  assert.equal(circle.name, 'Hostel Wing 4');
  assert.equal(circle.icon, '☕');
  assert.equal(circle.expenses.length, 0);
  assert.equal(circle.members.length, 3);
  assert.equal(circle.members[0].isSelf, true);
  assert.equal(circle.members[0].name, 'You');
  assert.equal(circle.members[1].name, 'Aarav');
  assert.equal(circle.members[1].upiId, 'aarav@okicici');
  assert.equal(circle.members[2].name, 'Priya');
});

test('mintlyWorkspaceReducer CREATE_CIRCLE appends circle with ₹0 pool and logs audit entry', () => {
  const fresh = createFreshWorkspaceShell('2026-12-06T12:00:00.000Z');
  assert.equal(fresh.circles.length, 0);

  const next = mintlyWorkspaceReducer(fresh, {
    type: 'CREATE_CIRCLE',
    payload: {
      id: 'cir_mess_new',
      name: 'Mess Squad',
      icon: '🍕',
      members: [{ name: 'Dev', upiId: 'dev@okbank' }],
    },
  });

  assert.equal(next.circles.length, 1);
  assert.equal(next.circles[0].id, 'cir_mess_new');
  assert.equal(next.circles[0].name, 'Mess Squad');
  assert.equal(next.circles[0].icon, '🍕');
  assert.equal(next.circles[0].members.length, 2);
  assert.equal(next.circles[0].expenses.length, 0);
  assert.equal(next.auditLogs[0]?.action, 'CIRCLE_CREATED');
});

test('collectKnownCircleContacts deduplicates non-self friends across demo circles', () => {
  const demo = createInitialSeedState('2026-12-06T12:00:00.000Z');
  const contacts = collectKnownCircleContacts(demo.circles);
  assert.ok(contacts.length >= 5);
  assert.equal(
    contacts.some((c) => c.isSelf),
    false
  );
  const aaravCount = contacts.filter((c) => c.name === 'Aarav').length;
  assert.equal(aaravCount, 1);
});

test('formatCircleToggleLabel keeps short labels clean with optional icon', () => {
  assert.equal(formatCircleToggleLabel({ name: 'Goa Trip Gang' }), 'Goa Trip');
  assert.equal(
    formatCircleToggleLabel({ name: 'Hostel Wing 4', icon: '☕' }),
    '☕ Hostel'
  );
  assert.equal(formatCircleToggleLabel({ name: 'Chai', icon: '☕' }), '☕ Chai');
});
