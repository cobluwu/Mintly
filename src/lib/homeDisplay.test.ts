import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractPersonalFirstName,
  isZeroDataRunwayState,
  resolveHomeGreeting,
  resolveHomeHeaderSubtitle,
} from './homeDisplay';
import { createFreshWorkspaceShell, createInitialSeedState } from '../shared/seed';
import { computeAllowanceRunway } from '../shared/finance';
import { TRANSLATIONS } from '../shared/i18n';

test('extractPersonalFirstName strips placeholder names like You and keeps real names', () => {
  assert.equal(extractPersonalFirstName('You'), null);
  assert.equal(extractPersonalFirstName('  you '), null);
  assert.equal(extractPersonalFirstName('Student'), null);
  assert.equal(extractPersonalFirstName(''), null);
  assert.equal(extractPersonalFirstName('Maya Lin'), 'Maya');
  assert.equal(extractPersonalFirstName('Aarav'), 'Aarav');
});

test('resolveHomeGreeting never renders "Welcome back, You" and adapts to time of day', () => {
  assert.equal(
    resolveHomeGreeting({ displayName: 'You', language: 'en', hourOverride: 9 }),
    'Good morning'
  );
  assert.equal(
    resolveHomeGreeting({ displayName: 'You', language: 'en', hourOverride: 14 }),
    'Good afternoon'
  );
  assert.equal(
    resolveHomeGreeting({ displayName: 'You', language: 'en', hourOverride: 20 }),
    'Good evening'
  );
  assert.equal(
    resolveHomeGreeting({ displayName: 'Maya Lin', language: 'en', hourOverride: 9 }),
    'Good morning, Maya'
  );
  assert.equal(
    resolveHomeGreeting({ displayName: 'You', language: 'hinglish', hourOverride: 8 }),
    'Subah bakhair'
  );
  assert.equal(
    resolveHomeGreeting({ displayName: 'Maya Lin', language: 'hinglish', hourOverride: 13 }),
    'Namaste, Maya'
  );
});

test('isZeroDataRunwayState is true for fresh ₹0 workspace and false once balance or spend exists', () => {
  const fresh = createFreshWorkspaceShell('2026-11-14T08:30:00.000Z');
  const freshRunway = computeAllowanceRunway({
    profile: fresh.profile,
    accounts: fresh.accounts,
    transactions: fresh.transactions,
    recurring: fresh.recurring,
    nowUtcIso: '2026-11-14T08:30:00.000Z',
  });

  assert.equal(
    isZeroDataRunwayState({
      transactions: fresh.transactions,
      liquidBalanceCents: freshRunway.liquidBalanceCents,
      spentThisCycleCents: freshRunway.spentThisCycleCents,
    }),
    true
  );

  // Adding liquid balance switches out of zero-data mode into real runway gauge
  assert.equal(
    isZeroDataRunwayState({
      transactions: fresh.transactions,
      liquidBalanceCents: 1200000,
      spentThisCycleCents: 0,
    }),
    false
  );

  // Demo seed state is never zero-data
  const demo = createInitialSeedState('2026-11-14T08:30:00.000Z');
  const demoRunway = computeAllowanceRunway({
    profile: demo.profile,
    accounts: demo.accounts,
    transactions: demo.transactions,
    recurring: demo.recurring,
    nowUtcIso: '2026-11-14T08:30:00.000Z',
  });
  assert.equal(
    isZeroDataRunwayState({
      transactions: demo.transactions,
      liquidBalanceCents: demoRunway.liquidBalanceCents,
      spentThisCycleCents: demoRunway.spentThisCycleCents,
    }),
    false
  );
});

test('resolveHomeHeaderSubtitle never shows Tight Buffer in zero-data state', () => {
  const fresh = createFreshWorkspaceShell('2026-11-14T08:30:00.000Z');
  const freshRunway = computeAllowanceRunway({
    profile: fresh.profile,
    accounts: fresh.accounts,
    transactions: fresh.transactions,
    recurring: fresh.recurring,
    nowUtcIso: '2026-11-14T08:30:00.000Z',
  });

  const budgetSub = resolveHomeHeaderSubtitle({
    homeMode: 'budget',
    isZeroData: true,
    runway: freshRunway,
    t: TRANSLATIONS.en,
    language: 'en',
  });
  assert.equal(budgetSub.includes('Tight Buffer'), false);
  assert.ok(budgetSub.toLowerCase().includes('pocket money'));
});
