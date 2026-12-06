import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveInitialLaunchMode } from './launchMode';
import { createFreshWorkspaceShell, createInitialSeedState } from '../shared/seed';
import { sanitizeWorkspaceState } from './storage';

test('resolveInitialLaunchMode shows Launch Choice on brand-new browser with no stored state', () => {
  assert.equal(
    resolveInitialLaunchMode({
      storedMode: null,
      hasStoredWorkspace: false,
      search: '',
    }),
    null
  );
});

test('resolveInitialLaunchMode respects stored choice and autostart query parameter', () => {
  assert.equal(
    resolveInitialLaunchMode({
      storedMode: 'demo',
      hasStoredWorkspace: false,
      search: '',
    }),
    'demo'
  );
  assert.equal(
    resolveInitialLaunchMode({
      storedMode: 'fresh',
      hasStoredWorkspace: true,
      search: '',
    }),
    'fresh'
  );
  assert.equal(
    resolveInitialLaunchMode({
      storedMode: null,
      hasStoredWorkspace: true,
      search: '',
    }),
    'demo'
  );
  assert.equal(
    resolveInitialLaunchMode({
      storedMode: null,
      hasStoredWorkspace: false,
      search: '?autostart=1',
    }),
    'demo'
  );
});

test('createFreshWorkspaceShell creates genuinely empty ₹0 workspace with zero demo data', () => {
  const fresh = createFreshWorkspaceShell('2026-12-06T12:00:00.000Z');

  assert.equal(fresh.profile.mode, 'fresh');
  assert.equal(fresh.profile.onboardingCompleted, false);
  assert.equal(fresh.transactions.length, 0);
  assert.equal(fresh.circles.length, 0);
  assert.equal(fresh.vaults.length, 0);
  assert.equal(fresh.recurring.length, 0);
  assert.equal(fresh.accounts.length, 4);
  for (const acc of fresh.accounts) {
    assert.equal(acc.balanceCents, 0);
  }
  assert.equal(fresh.budgets.length, 6);
});

test('sanitizeWorkspaceState preserves empty fresh circles/vaults/transactions without demo bleed-through', () => {
  const nowIso = '2026-12-06T12:00:00.000Z';
  const fresh = createFreshWorkspaceShell(nowIso);
  const demoFallback = createInitialSeedState(nowIso);

  const sanitized = sanitizeWorkspaceState(JSON.parse(JSON.stringify(fresh)), demoFallback);

  assert.equal(sanitized.profile.mode, 'fresh');
  assert.equal(sanitized.transactions.length, 0);
  assert.equal(sanitized.circles.length, 0);
  assert.equal(sanitized.vaults.length, 0);
  assert.equal(sanitized.recurring.length, 0);
  assert.equal(
    sanitized.accounts.reduce((sum, acc) => sum + acc.balanceCents, 0),
    0
  );
});
