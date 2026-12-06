import type { AllowanceRunwaySummary, LanguageCode, Transaction } from '../shared/types';
import type { TranslationBundle } from '../shared/i18n';

const PLACEHOLDER_NAMES = new Set(['you', 'user', 'student', 'guest', 'me', 'anonymous']);

/**
 * Resolves the current hour in IST (0-23) with a safe fallback to local clock.
 */
export function getIstHour(nowDate: Date = new Date()): number {
  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      hour12: false,
    }).format(nowDate);
    const parsed = Number(formatted);
    if (Number.isFinite(parsed)) return parsed % 24;
  } catch {
    // Fallback to local clock if Intl timeZone is unavailable
  }
  return nowDate.getHours();
}

/**
 * Extracts a usable first name, or returns null when the displayName is blank
 * or a generic placeholder such as "You".
 */
export function extractPersonalFirstName(displayName?: string | null): string | null {
  if (!displayName) return null;
  const trimmed = displayName.trim();
  if (!trimmed) return null;
  const first = trimmed.split(/\s+/)[0] ?? '';
  if (!first || PLACEHOLDER_NAMES.has(first.toLowerCase())) {
    return null;
  }
  return first;
}

/**
 * Time-of-day Home greeting that omits the name slot whenever no personal name
 * has been captured yet (avoiding broken placeholders like "Welcome back, You").
 */
export function resolveHomeGreeting(params: {
  displayName?: string | null;
  language?: LanguageCode;
  nowDate?: Date;
  hourOverride?: number;
}): string {
  const hour =
    typeof params.hourOverride === 'number'
      ? ((Math.floor(params.hourOverride) % 24) + 24) % 24
      : getIstHour(params.nowDate ?? new Date());
  const isHi = params.language === 'hinglish';
  const firstName = extractPersonalFirstName(params.displayName);

  let baseGreeting: string;
  if (hour >= 5 && hour < 12) {
    baseGreeting = isHi ? 'Subah bakhair' : 'Good morning';
  } else if (hour >= 12 && hour < 17) {
    baseGreeting = isHi ? 'Namaste' : 'Good afternoon';
  } else {
    baseGreeting = isHi ? 'Good evening' : 'Good evening';
  }

  return firstName ? `${baseGreeting}, ${firstName}` : baseGreeting;
}

/**
 * Detects a true zero-data fresh workspace where no balance or transaction history
 * exists yet. Used so Allowance Runway renders a calm getting-started state instead
 * of an alarming ₹0 "Tight Buffer" warning computed from empty data.
 */
export function isZeroDataRunwayState(params: {
  transactions: Transaction[];
  liquidBalanceCents: number;
  spentThisCycleCents: number;
}): boolean {
  const hasActiveTx = params.transactions.some((tx) => tx.status !== 'reversed');
  return !hasActiveTx && params.liquidBalanceCents <= 0 && params.spentThisCycleCents <= 0;
}

/**
 * Builds the 1-line subtitle under the Home greeting without leaking alarming
 * zero-data warnings in fresh workspaces.
 */
export function resolveHomeHeaderSubtitle(params: {
  homeMode: 'overview' | 'budget';
  isZeroData: boolean;
  runway: AllowanceRunwaySummary;
  t: TranslationBundle;
  language?: LanguageCode;
}): string {
  const isHi = params.language === 'hinglish';
  if (params.isZeroData) {
    return params.homeMode === 'overview'
      ? isHi
        ? 'Shuru karne ke liye pocket money ya pehla kharch add karo'
        : 'Add your pocket money or first expense to get started'
      : isHi
        ? 'Pocket money add karke apna daily safe-to-spend dekho'
        : 'Add your pocket money to unlock your daily budget pace';
  }

  if (params.homeMode === 'overview') {
    return params.t.home.overviewSubtitle;
  }

  return `${params.t.home.paceLabels[params.runway.pace]} · ${params.runway.daysRemaining} ${params.t.home.daysLeft} (${params.runway.nextAllowanceLabel})`;
}
