import test from 'node:test';
import assert from 'node:assert/strict';
import type { BudgetStatus } from '../shared/types';
import {
  detectBudgetThresholdCrossing,
  isBudgetToastMutedForCycle,
  makeDismissalKey,
} from './budgetToasts';

function makeBudget(ratio: number): BudgetStatus {
  const limitCents = 100000;
  const spentCents = Math.round(limitCents * ratio);
  return {
    budget: {
      id: 'b_dining',
      ownerId: 'u1',
      category: 'dining',
      limitCents,
      currency: 'INR',
      monthKey: '2026-12',
    },
    spentCents,
    remainingCents: limitCents - spentCents,
    utilizationRatio: ratio,
    status: ratio > 1 ? 'exceeded' : ratio >= 0.8 ? 'warning' : 'healthy',
  };
}

test('detectBudgetThresholdCrossing fires at 80% and 100% crossings only', () => {
  const cross80 = detectBudgetThresholdCrossing([makeBudget(0.72)], [makeBudget(0.84)], 'dining');
  assert.equal(cross80?.level, 80);

  const already80 = detectBudgetThresholdCrossing([makeBudget(0.84)], [makeBudget(0.92)], 'dining');
  assert.equal(already80, null);

  const cross100 = detectBudgetThresholdCrossing([makeBudget(0.92)], [makeBudget(1.05)], 'dining');
  assert.equal(cross100?.level, 100);
});

test('isBudgetToastMutedForCycle mutes a category after 2 dismissals in the same cycle', () => {
  const key = makeDismissalKey('2026-12', 'dining');
  assert.equal(isBudgetToastMutedForCycle('2026-12', 'dining', { [key]: 1 }), false);
  assert.equal(isBudgetToastMutedForCycle('2026-12', 'dining', { [key]: 2 }), true);
  assert.equal(isBudgetToastMutedForCycle('2027-01', 'dining', { [key]: 2 }), false);
});
