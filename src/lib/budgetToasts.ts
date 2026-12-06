import type { BudgetCategory, BudgetStatus } from '../shared/types';

export const BUDGET_TOAST_DISMISSALS_KEY = 'mintly.budgetToastDismissals.v1';

export interface BudgetThresholdCrossing {
  category: BudgetCategory;
  monthKey: string;
  level: 80 | 100;
  spentCents: number;
  limitCents: number;
  percent: number;
}

export function detectBudgetThresholdCrossing(
  prevBudgets: BudgetStatus[],
  nextBudgets: BudgetStatus[],
  category: BudgetCategory
): BudgetThresholdCrossing | null {
  const prev = prevBudgets.find((b) => b.budget.category === category);
  const next = nextBudgets.find((b) => b.budget.category === category);
  if (!prev || !next) return null;

  if (prev.utilizationRatio < 1 && next.utilizationRatio >= 1) {
    return {
      category,
      monthKey: next.budget.monthKey,
      level: 100,
      spentCents: next.spentCents,
      limitCents: next.budget.limitCents,
      percent: Math.round(next.utilizationRatio * 100),
    };
  }

  if (prev.utilizationRatio < 0.8 && next.utilizationRatio >= 0.8) {
    return {
      category,
      monthKey: next.budget.monthKey,
      level: 80,
      spentCents: next.spentCents,
      limitCents: next.budget.limitCents,
      percent: Math.round(next.utilizationRatio * 100),
    };
  }

  return null;
}

export function loadBudgetToastDismissals(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(BUDGET_TOAST_DISMISSALS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function makeDismissalKey(monthKey: string, category: BudgetCategory): string {
  return `${monthKey}:${category}`;
}

export function isBudgetToastMutedForCycle(
  monthKey: string,
  category: BudgetCategory,
  dismissals: Record<string, number> = loadBudgetToastDismissals()
): boolean {
  return (dismissals[makeDismissalKey(monthKey, category)] ?? 0) >= 2;
}

export function recordBudgetToastDismissal(
  monthKey: string,
  category: BudgetCategory
): { count: number; muted: boolean } {
  const dismissals = loadBudgetToastDismissals();
  const key = makeDismissalKey(monthKey, category);
  const nextCount = (dismissals[key] ?? 0) + 1;
  dismissals[key] = nextCount;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(BUDGET_TOAST_DISMISSALS_KEY, JSON.stringify(dismissals));
    } catch {
      // Ignore storage errors
    }
  }
  return { count: nextCount, muted: nextCount >= 2 };
}

export function clearBudgetToastDismissals(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(BUDGET_TOAST_DISMISSALS_KEY);
  } catch {
    // Ignore storage errors
  }
}
