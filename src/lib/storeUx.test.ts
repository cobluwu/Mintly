import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../shared/seed';
import { mintlyWorkspaceReducer } from './store';

describe('UX store actions (optimistic edits & undo snapshots)', () => {
  it('updates a monthly budget limit optimistically and clamps below ₹100', () => {
    const initial = createInitialSeedState('2026-12-05T10:00:00.000Z');
    const firstBudget = initial.budgets[0];

    const updated = mintlyWorkspaceReducer(initial, {
      type: 'UPDATE_BUDGET_LIMIT',
      budgetId: firstBudget.id,
      limitCents: 450000,
    });
    assert.equal(updated.budgets[0].limitCents, 450000);

    const clamped = mintlyWorkspaceReducer(initial, {
      type: 'UPDATE_BUDGET_LIMIT',
      budgetId: firstBudget.id,
      limitCents: 500,
    });
    assert.equal(clamped.budgets[0].limitCents, 10000);
  });

  it('reverses a transaction and restores exact previous state via RESTORE_SNAPSHOT', () => {
    const initial = createInitialSeedState('2026-12-05T10:00:00.000Z');
    const targetTx = initial.transactions.find((t) => t.status === 'posted' && t.type === 'expense')!;
    const accBefore = initial.accounts.find((a) => a.id === targetTx.accountId)!.balanceCents;

    const reversed = mintlyWorkspaceReducer(initial, {
      type: 'REVERSE_TRANSACTION',
      txId: targetTx.id,
    });
    const accAfter = reversed.accounts.find((a) => a.id === targetTx.accountId)!.balanceCents;
    assert.ok(accAfter > accBefore);
    assert.equal(reversed.transactions.find((t) => t.id === targetTx.id)?.status, 'reversed');

    const undone = mintlyWorkspaceReducer(reversed, {
      type: 'RESTORE_SNAPSHOT',
      snapshot: initial,
    });
    assert.equal(undone.accounts.find((a) => a.id === targetTx.accountId)!.balanceCents, accBefore);
    assert.equal(undone.transactions.find((t) => t.id === targetTx.id)?.status, 'posted');
  });

  it('dismisses a pending transaction cleanly and refunds pending expense debit', () => {
    const initial = createInitialSeedState('2026-12-05T10:00:00.000Z');
    const accId = initial.accounts[0].id;
    const balanceBefore = initial.accounts[0].balanceCents;

    const withPending = mintlyWorkspaceReducer(initial, {
      type: 'ADD_TRANSACTION',
      payload: {
        txId: 'tx_pending_test',
        txType: 'expense',
        accountId: accId,
        amountCents: 15000,
        category: 'dining',
        merchant: 'Chai Tapri',
        initialStatus: 'pending',
      },
    });
    assert.ok(withPending.transactions.some((t) => t.id === 'tx_pending_test'));

    const dismissed = mintlyWorkspaceReducer(withPending, {
      type: 'DISMISS_PENDING_TRANSACTION',
      txId: 'tx_pending_test',
    });
    assert.ok(!dismissed.transactions.some((t) => t.id === 'tx_pending_test'));
    assert.equal(dismissed.accounts[0].balanceCents, balanceBefore);
  });

  it('clears a vault back to bank account and restores on Undo', () => {
    const initial = createInitialSeedState('2026-12-05T10:00:00.000Z');
    const vault = initial.vaults.find((v) => v.savedCents > 0)!;
    const accId = initial.accounts[0].id;
    const balBefore = initial.accounts[0].balanceCents;

    const cleared = mintlyWorkspaceReducer(initial, {
      type: 'CLEAR_VAULT_SAVINGS',
      vaultId: vault.id,
      accountId: accId,
    });
    assert.equal(cleared.vaults.find((v) => v.id === vault.id)?.savedCents, 0);
    assert.equal(cleared.accounts[0].balanceCents, balBefore + vault.savedCents);

    const undone = mintlyWorkspaceReducer(cleared, {
      type: 'RESTORE_SNAPSHOT',
      snapshot: initial,
    });
    assert.equal(undone.vaults.find((v) => v.id === vault.id)?.savedCents, vault.savedCents);
    assert.equal(undone.accounts[0].balanceCents, balBefore);
  });
});
