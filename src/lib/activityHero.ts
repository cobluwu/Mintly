import type { LanguageCode } from '../shared/types';
import { fmtINR } from '../shared/finance';

export type ActivityHeroMode = 'empty' | 'income_only' | 'active_spending';

export interface ActivityHeroStatusBadge {
  kind: 'delta' | 'cycle';
  tone: 'sage' | 'coral';
  direction?: 'down' | 'up';
  label: string;
}

export interface ActivityHeroPresentation {
  mode: ActivityHeroMode;
  eyebrow: string;
  headlineAmountCents: number;
  headlineSigned: boolean;
  statusBadge: ActivityHeroStatusBadge | null;
  showCategoryBar: boolean;
  barCaptionLeft: string;
  barCaptionRight: string;
  lowDataNote: string | null;
}

export interface ActivityHeroInput {
  totalSpentCents: number;
  totalIncomeCents: number;
  totalSavedCents: number;
  previousMonthSpentCents: number;
  daysRemaining: number;
  dayOfMonth: number;
  daysInMonth: number;
  language?: LanguageCode;
  thisMonthLabel?: string;
  vsLastMonthLabel?: string;
}

/**
 * Pure presentation resolver for Activity's hero card.
 * Prevents misleading "₹0 spent" framing when only income exists, avoids vague
 * placeholder badges ("Active monthly cycle"), and suppresses bare unlabeled bars
 * whenever no expense data exists to segment.
 */
export function resolveActivityHeroPresentation(
  input: ActivityHeroInput
): ActivityHeroPresentation {
  const isHi = input.language === 'hinglish';
  const spent = Math.max(0, Math.round(input.totalSpentCents));
  const income = Math.max(0, Math.round(input.totalIncomeCents));
  const saved = Math.max(0, Math.round(input.totalSavedCents));
  const prevSpent = Math.max(0, Math.round(input.previousMonthSpentCents));
  const daysLeft = Math.max(0, Math.round(input.daysRemaining));
  const safeDaysInMonth = Math.max(28, Math.min(31, Math.round(input.daysInMonth || 30)));
  const safeDay = Math.max(1, Math.min(safeDaysInMonth, Math.round(input.dayOfMonth || 1)));

  const barCaptionLeft = isHi ? 'Category hissa' : 'Category share';
  const barCaptionRight = isHi
    ? `Aaj · Din ${safeDay}/${safeDaysInMonth}`
    : `Today · Day ${safeDay} of ${safeDaysInMonth}`;
  const cycleBadgeLabel = isHi
    ? `Cycle mein ${daysLeft} din baaki`
    : `${daysLeft}d left in cycle`;

  // 1. Truly empty month: no spending, no income, no vault transfers
  if (spent === 0 && income === 0 && saved === 0) {
    return {
      mode: 'empty',
      eyebrow: isHi ? 'Abhi koi kharch nahi' : 'No spending logged yet',
      headlineAmountCents: 0,
      headlineSigned: false,
      statusBadge: null,
      showCategoryBar: false,
      barCaptionLeft,
      barCaptionRight,
      lowDataNote: isHi
        ? 'Monthly summary aur category breakdown dekhne ke liye pehla kharch ya pocket money add karo.'
        : 'Add an expense or pocket money to see your monthly summary and category breakdown.',
    };
  }

  // 2. Income-only / savings-only month (₹0 spent, but real money moved in)
  if (spent === 0) {
    const leadsWithIncome = income > 0;
    return {
      mode: 'income_only',
      eyebrow: leadsWithIncome
        ? isHi
          ? 'Is mahine aaye'
          : 'Money in this month'
        : isHi
          ? 'Is mahine bachat'
          : 'Saved this month',
      headlineAmountCents: leadsWithIncome ? income : saved,
      headlineSigned: leadsWithIncome,
      statusBadge: {
        kind: 'cycle',
        tone: 'sage',
        label: cycleBadgeLabel,
      },
      showCategoryBar: false,
      barCaptionLeft,
      barCaptionRight,
      lowDataNote: isHi
        ? 'Abhi ₹0 kharch — category breakdown dekhne ke liye koi expense add karo.'
        : '₹0 spent so far — add an expense to see your category breakdown.',
    };
  }

  // 3. Active spending month: show spend hero, real delta or cycle days badge, and labeled category bar
  const hasPrevMonth = prevSpent > 0;
  const deltaCents = hasPrevMonth ? spent - prevSpent : 0;
  const vsLabel = input.vsLastMonthLabel || (isHi ? 'pichle mahine se' : 'vs last month');

  const statusBadge: ActivityHeroStatusBadge = hasPrevMonth
    ? {
        kind: 'delta',
        tone: deltaCents <= 0 ? 'sage' : 'coral',
        direction: deltaCents <= 0 ? 'down' : 'up',
        label: `${fmtINR(Math.abs(deltaCents))} ${vsLabel}`,
      }
    : {
        kind: 'cycle',
        tone: 'sage',
        label: cycleBadgeLabel,
      };

  return {
    mode: 'active_spending',
    eyebrow: input.thisMonthLabel || (isHi ? 'Is mahine ab tak' : 'This month so far'),
    headlineAmountCents: spent,
    headlineSigned: false,
    statusBadge,
    showCategoryBar: true,
    barCaptionLeft,
    barCaptionRight,
    lowDataNote: null,
  };
}
