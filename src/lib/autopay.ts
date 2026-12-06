import type {
  FinancialAccount,
  RecurringRule,
  Transaction,
} from '../shared/types';
import { daysBetweenIstDates, fmtINR, toIstDateKey } from '../shared/finance';
import type { AppNotification } from './notifications';

export function getEffectiveBillDayOfMonth(rule: RecurringRule): number {
  if (rule.dayOfMonth && Number.isInteger(rule.dayOfMonth)) {
    return Math.min(28, Math.max(1, rule.dayOfMonth));
  }
  const parts = rule.nextDueIso.slice(0, 10).split('-').map(Number);
  const d = parts[2];
  return Number.isFinite(d) && d >= 1 ? Math.min(28, d) : 1;
}

export function buildDateIsoForMonthDay(year: number, month1Based: number, day: number): string {
  const clampedDay = Math.min(28, Math.max(1, Math.round(day)));
  const dt = new Date(Date.UTC(year, month1Based - 1, clampedDay));
  return dt.toISOString().slice(0, 10);
}

export function computeNextMonthlyDueIso(
  dayOfMonth: number,
  todayIstKey: string,
  alreadyPostedCurrentMonth: boolean
): string {
  const [y, m] = todayIstKey.split('-').map(Number);
  const thisMonthDue = buildDateIsoForMonthDay(y, m, dayOfMonth);
  if (!alreadyPostedCurrentMonth && thisMonthDue >= todayIstKey) {
    return thisMonthDue;
  }
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  return buildDateIsoForMonthDay(nextYear, nextMonth, dayOfMonth);
}

export interface AutopayEvaluationResult {
  updatedRecurring: RecurringRule[];
  postedTransactions: Transaction[];
  accountDebits: Record<string, number>;
  notifications: AppNotification[];
}

export function evaluateRecurringAutopay(params: {
  recurring: RecurringRule[];
  accounts: FinancialAccount[];
  ownerId: string;
  nowUtcIso: string;
}): AutopayEvaluationResult {
  const { recurring, accounts, ownerId, nowUtcIso } = params;
  const todayIst = toIstDateKey(nowUtcIso);
  const currentCycle = todayIst.slice(0, 7); // YYYY-MM
  const [currY, currM] = currentCycle.split('-').map(Number);
  const primaryBank =
    accounts.find((a) => a.type === 'bank' || a.type === 'checking') ?? accounts[0];
  const debitAccountId = primaryBank?.id || 'acc_bank';

  const postedTransactions: Transaction[] = [];
  const accountDebits: Record<string, number> = {};
  const notifications: AppNotification[] = [];

  const updatedRecurring = recurring.map((rule) => {
    if (!rule.active || rule.type !== 'expense') return rule;

    const dayOfMonth = getEffectiveBillDayOfMonth(rule);
    const dueThisMonthIso = buildDateIsoForMonthDay(currY, currM, dayOfMonth);
    const alreadyPosted = rule.lastPostedCycle === currentCycle;

    // 2-day advance reminder before due date
    const daysUntilDue = daysBetweenIstDates(todayIst, dueThisMonthIso);
    if (!alreadyPosted && daysUntilDue === 2) {
      notifications.push({
        id: `notif_autopay_soon_${rule.id}_${dueThisMonthIso}`,
        dedupeKey: `autopay_2d:${rule.id}:${dueThisMonthIso}`,
        kind: 'bill_due',
        titleEn: `${rule.title} (${fmtINR(rule.amountCents)}) is due in 2 days${rule.autopayEnabled ? ' · Autopay armed' : ''}`,
        titleHinglish: `${rule.title} (${fmtINR(rule.amountCents)}) 2 din mein due hai${rule.autopayEnabled ? ' · Autopay on hai' : ''}`,
        createdAtUtc: nowUtcIso,
        read: false,
        targetTab: 'plans',
      });
    }

    // Auto-post on or after due date in current cycle when autopayEnabled
    if (rule.autopayEnabled && !alreadyPosted && todayIst >= dueThisMonthIso) {
      const txId = `tx_autopay_${rule.id}_${currentCycle}`;
      postedTransactions.push({
        id: txId,
        ownerId,
        accountId: debitAccountId,
        type: 'expense',
        status: 'posted',
        amountCents: rule.amountCents,
        currency: 'INR',
        category: rule.category,
        merchant: rule.title,
        note: 'Autopay fixed bill',
        paymentMode: 'bank',
        occurredAtUtc: nowUtcIso,
        idempotencyKey: `autopay-${rule.id}-${currentCycle}`,
      });

      accountDebits[debitAccountId] = (accountDebits[debitAccountId] || 0) + rule.amountCents;

      notifications.push({
        id: `notif_autopay_posted_${rule.id}_${currentCycle}`,
        dedupeKey: `autopay_posted:${rule.id}:${currentCycle}`,
        kind: 'bill_autopay',
        titleEn: `Autopay posted: ${rule.title} (${fmtINR(rule.amountCents)})`,
        titleHinglish: `Autopay kat gaya: ${rule.title} (${fmtINR(rule.amountCents)})`,
        createdAtUtc: nowUtcIso,
        read: false,
        targetTab: 'activity',
      });

      const nextDueIso = computeNextMonthlyDueIso(dayOfMonth, todayIst, true);
      return {
        ...rule,
        dayOfMonth,
        lastPostedCycle: currentCycle,
        nextDueIso,
      };
    }

    return {
      ...rule,
      dayOfMonth,
    };
  });

  return {
    updatedRecurring,
    postedTransactions,
    accountDebits,
    notifications,
  };
}
