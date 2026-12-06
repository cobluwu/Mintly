import {
  SEED_TX_IST_TIME_MAP,
  buildIstTimestamp,
  createFreshWorkspaceShell,
  createInitialSeedState,
} from '../shared/seed';
import { formatTimeIST12h, toIstDateKey } from '../shared/finance';
import { clearAppLockConfig } from './appLock';
import { clearNotifications } from './notifications';
import { clearExportHistory } from './statementExport';
import { clearBudgetToastDismissals } from './budgetToasts';
import { clearOfflineQueue } from './offlineQueue';
import type {
  MintlyWorkspaceState,
  MochiOrbThemeId,
  SpendingCategory,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../shared/types';

const VALID_ORB_THEMES = new Set<MochiOrbThemeId>(['mint', 'aqua', 'sunset', 'lilac']);

export const STORAGE_KEY = 'mintly.workspace.in.v1';

const VALID_TX_STATUSES = new Set<TransactionStatus>([
  'pending',
  'posted',
  'reversed',
  'failed',
]);

const VALID_TX_TYPES = new Set<TransactionType>(['expense', 'income', 'transfer']);

const VALID_CATEGORIES = new Set<SpendingCategory>([
  'dining',
  'groceries',
  'transport',
  'textbooks',
  'subscriptions',
  'fun',
  'rent',
  'health',
  'laundry',
  'festivals',
  'trips',
  'income',
  'savings',
]);

function toSafeInt(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(n);
}

function toSafePositiveInt(value: unknown, fallback: number): number {
  const n = toSafeInt(value, fallback);
  return n > 0 ? n : fallback;
}

function toSafeCategory(value: unknown, txType?: unknown): SpendingCategory {
  if (typeof value === 'string' && VALID_CATEGORIES.has(value as SpendingCategory)) {
    return value as SpendingCategory;
  }
  if (txType === 'income') return 'income';
  if (txType === 'transfer') return 'savings';
  return 'dining';
}

function toSafeTxType(value: unknown, category: SpendingCategory): TransactionType {
  if (typeof value === 'string' && VALID_TX_TYPES.has(value as TransactionType)) {
    return value as TransactionType;
  }
  if (category === 'income') return 'income';
  if (category === 'savings') return 'transfer';
  return 'expense';
}

function toSafeTxStatus(value: unknown, occurredAtUtc: string, nowMs: number): TransactionStatus {
  if (typeof value === 'string' && VALID_TX_STATUSES.has(value as TransactionStatus)) {
    // Auto-promote stale pending Scan & Pay entries (>5 min old) that missed their 2.4s timer on reload
    if (value === 'pending') {
      const txMs = new Date(occurredAtUtc).getTime();
      if (!Number.isNaN(txMs) && nowMs - txMs > 5 * 60_000) {
        return 'posted';
      }
    }
    return value as TransactionStatus;
  }
  return 'posted';
}

const CATEGORY_REALISTIC_SLOTS: Record<string, Array<{ hour: number; minute: number }>> = {
  transport: [
    { hour: 9, minute: 12 },
    { hour: 10, minute: 20 },
    { hour: 18, minute: 15 },
    { hour: 19, minute: 35 },
  ],
  dining: [
    { hour: 10, minute: 35 },
    { hour: 13, minute: 20 },
    { hour: 19, minute: 45 },
    { hour: 21, minute: 15 },
  ],
  groceries: [
    { hour: 17, minute: 15 },
    { hour: 18, minute: 40 },
    { hour: 19, minute: 50 },
  ],
  savings: [
    { hour: 14, minute: 30 },
    { hour: 15, minute: 45 },
    { hour: 16, minute: 25 },
  ],
  trips: [
    { hour: 17, minute: 50 },
    { hour: 18, minute: 35 },
    { hour: 20, minute: 10 },
  ],
  income: [
    { hour: 9, minute: 5 },
    { hour: 11, minute: 0 },
    { hour: 16, minute: 40 },
  ],
  default: [
    { hour: 11, minute: 25 },
    { hour: 14, minute: 10 },
    { hour: 16, minute: 5 },
    { hour: 20, minute: 25 },
  ],
};

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function lookupSeedSlot(tx: Transaction): { hour: number; minute: number } | null {
  if (SEED_TX_IST_TIME_MAP[tx.id]) return SEED_TX_IST_TIME_MAP[tx.id];
  const m = tx.idempotencyKey?.match(/^seed-in-tx-(\d{2})$/);
  if (m) {
    const key = `tx_${m[1]}`;
    if (SEED_TX_IST_TIME_MAP[key]) return SEED_TX_IST_TIME_MAP[key];
  }
  return null;
}

/**
 * Repairs persisted workspaces where legacy seeding or batch imports collapsed
 * multiple transactions onto a single identical clock time (e.g. 4:58 AM).
 * Already-varied timestamps are left untouched.
 */
export function repairRepeatedTransactionTimestamps(transactions: Transaction[]): Transaction[] {
  if (transactions.length < 2) return transactions;

  const globalTimeCounts = new Map<string, number>();
  const dayTimeCounts = new Map<string, number>();

  for (const tx of transactions) {
    const dayKey = toIstDateKey(tx.occurredAtUtc);
    const timeLabel = formatTimeIST12h(tx.occurredAtUtc);
    if (!timeLabel) continue;
    globalTimeCounts.set(timeLabel, (globalTimeCounts.get(timeLabel) ?? 0) + 1);
    const dayTimeKey = `${dayKey}|${timeLabel}`;
    dayTimeCounts.set(dayTimeKey, (dayTimeCounts.get(dayTimeKey) ?? 0) + 1);
  }

  const isClumped = (tx: Transaction): boolean => {
    const dayKey = toIstDateKey(tx.occurredAtUtc);
    const timeLabel = formatTimeIST12h(tx.occurredAtUtc);
    if (!timeLabel) return true;
    const globalCount = globalTimeCounts.get(timeLabel) ?? 0;
    const dayCount = dayTimeCounts.get(`${dayKey}|${timeLabel}`) ?? 0;
    return globalCount >= 4 || dayCount >= 2;
  };

  if (!transactions.some(isClumped)) {
    return transactions;
  }

  const usedSlotsByDay = new Map<string, Set<string>>();
  for (const tx of transactions) {
    if (!isClumped(tx)) {
      const dayKey = toIstDateKey(tx.occurredAtUtc);
      const timeLabel = formatTimeIST12h(tx.occurredAtUtc);
      if (!usedSlotsByDay.has(dayKey)) usedSlotsByDay.set(dayKey, new Set());
      if (timeLabel) usedSlotsByDay.get(dayKey)!.add(timeLabel);
    }
  }

  return transactions.map((tx) => {
    if (!isClumped(tx)) return tx;
    const dayKey = toIstDateKey(tx.occurredAtUtc);
    if (!usedSlotsByDay.has(dayKey)) usedSlotsByDay.set(dayKey, new Set());
    const used = usedSlotsByDay.get(dayKey)!;

    const seedSlot = lookupSeedSlot(tx);
    let hour: number;
    let minute: number;

    if (seedSlot) {
      hour = seedSlot.hour;
      minute = seedSlot.minute;
    } else {
      const slotPool =
        CATEGORY_REALISTIC_SLOTS[tx.category] ??
        (tx.type === 'transfer' ? CATEGORY_REALISTIC_SLOTS.savings : CATEGORY_REALISTIC_SLOTS.default);
      const h = stableHash(`${tx.id}:${tx.merchant}:${tx.amountCents}`);
      const baseSlot = slotPool[h % slotPool.length];
      hour = baseSlot.hour;
      minute = (baseSlot.minute + (h % 29)) % 60;
    }

    let candidateIso = buildIstTimestamp(dayKey, hour, minute);
    let candidateLabel = formatTimeIST12h(candidateIso);
    let guard = 0;
    while (used.has(candidateLabel) && guard < 40) {
      guard += 1;
      minute += 23;
      if (minute >= 60) {
        minute -= 60;
        hour += 1;
        if (hour > 22) hour = 8;
      }
      candidateIso = buildIstTimestamp(dayKey, hour, minute);
      candidateLabel = formatTimeIST12h(candidateIso);
    }

    used.add(candidateLabel);
    return {
      ...tx,
      occurredAtUtc: candidateIso,
    };
  });
}

export function sanitizeWorkspaceState(
  raw: unknown,
  fallbackInput?: MintlyWorkspaceState
): MintlyWorkspaceState {
  const nowIso = new Date().toISOString();
  const fallback = fallbackInput ?? createInitialSeedState(nowIso);

  if (!raw || typeof raw !== 'object') {
    return fallback;
  }

  const data = raw as Partial<MintlyWorkspaceState>;
  if (!data.profile || data.profile.currency !== 'INR') {
    return fallback;
  }

  const rawAccounts = Array.isArray(data.accounts) ? data.accounts : [];
  if (rawAccounts.length === 0) {
    return fallback;
  }

  const accounts = rawAccounts
    .filter((a) => a && typeof a === 'object' && typeof a.id === 'string')
    .map((acc) => ({
      ...acc,
      currency: 'INR' as const,
      name: typeof acc.name === 'string' && acc.name ? acc.name : 'Account',
      balanceCents: Math.max(0, toSafeInt(acc.balanceCents, 0)),
      dailyLimitCents:
        acc.dailyLimitCents != null
          ? Math.max(10000, toSafeInt(acc.dailyLimitCents, 250000))
          : 250000,
    }));

  if (accounts.length === 0) {
    return fallback;
  }

  const nowMs = new Date(nowIso).getTime();
  const activeMonthKey = toIstDateKey(nowIso).slice(0, 7);

  const rawTransactions: Transaction[] = Array.isArray(data.transactions)
    ? data.transactions
        .filter((tx) => tx && typeof tx === 'object' && typeof tx.id === 'string')
        .map((tx) => {
          const safeCategory = toSafeCategory(tx.category, tx.type);
          const safeType = toSafeTxType(tx.type, safeCategory);
          const safeOccurredAt =
            typeof tx.occurredAtUtc === 'string' && !Number.isNaN(new Date(tx.occurredAtUtc).getTime())
              ? tx.occurredAtUtc
              : nowIso;
          return {
            ...tx,
            type: safeType,
            status: toSafeTxStatus(tx.status, safeOccurredAt, nowMs),
            currency: 'INR' as const,
            amountCents: Math.max(0, toSafeInt(tx.amountCents, 0)),
            category: safeCategory,
            merchant:
              typeof tx.merchant === 'string' && tx.merchant.trim()
                ? tx.merchant
                : 'Merchant',
            occurredAtUtc: safeOccurredAt,
            roundUpPaise:
              tx.roundUpPaise != null && toSafeInt(tx.roundUpPaise, 0) > 0
                ? toSafeInt(tx.roundUpPaise, 0)
                : undefined,
          };
        })
    : fallback.transactions;

  const transactions = repairRepeatedTransactionTimestamps(rawTransactions);
  const hasCurrentMonthTx = transactions.some(
    (tx) => toIstDateKey(tx.occurredAtUtc).slice(0, 7) === activeMonthKey
  );

  const budgets =
    Array.isArray(data.budgets) && data.budgets.length > 0
      ? data.budgets
          .filter((b) => b && typeof b === 'object' && typeof b.id === 'string')
          .map((b) => ({
            ...b,
            currency: 'INR' as const,
            category: toSafeCategory(b.category) as MintlyWorkspaceState['budgets'][number]['category'],
            limitCents: toSafePositiveInt(b.limitCents, 100000),
            monthKey:
              hasCurrentMonthTx && b.monthKey !== activeMonthKey
                ? activeMonthKey
                : b.monthKey || activeMonthKey,
          }))
      : fallback.budgets;

  const isFreshWorkspace = data.profile.mode === 'fresh';

  const vaults = Array.isArray(data.vaults)
    ? data.vaults.length > 0 || isFreshWorkspace
      ? data.vaults
          .filter((v) => v && typeof v === 'object' && typeof v.id === 'string')
          .map((v) => ({
            ...v,
            currency: 'INR' as const,
            title: typeof v.title === 'string' && v.title ? v.title : 'Goal Vault',
            artworkKey: v.artworkKey || 'emergency',
            targetCents: toSafePositiveInt(v.targetCents, 100000),
            savedCents: Math.max(0, toSafeInt(v.savedCents, 0)),
            weeklyAutoCents: Math.max(0, toSafeInt(v.weeklyAutoCents, 0)),
            contributions: Array.isArray(v.contributions)
              ? v.contributions.map((c) => ({
                  ...c,
                  currency: 'INR' as const,
                  amountCents: Math.max(0, toSafeInt(c.amountCents, 0)),
                }))
              : [],
          }))
      : fallback.vaults
    : fallback.vaults;

  const recurring = Array.isArray(data.recurring)
    ? data.recurring
        .filter((r) => r && typeof r === 'object' && typeof r.id === 'string')
        .map((r) => {
          const fallbackRule = fallback.recurring.find((f) => f.id === r.id);
          const dayPart = Number((r.nextDueIso || '').slice(8, 10));
          return {
            ...r,
            currency: 'INR' as const,
            category: toSafeCategory(r.category, r.type),
            amountCents: Math.max(0, toSafeInt(r.amountCents, 0)),
            dayOfMonth:
              typeof r.dayOfMonth === 'number' && Number.isFinite(r.dayOfMonth)
                ? Math.min(28, Math.max(1, Math.round(r.dayOfMonth)))
                : fallbackRule?.dayOfMonth ?? (dayPart >= 1 && dayPart <= 28 ? dayPart : 1),
            autopayEnabled:
              typeof r.autopayEnabled === 'boolean'
                ? r.autopayEnabled
                : fallbackRule?.autopayEnabled ?? false,
            lastPostedCycle:
              typeof r.lastPostedCycle === 'string' ? r.lastPostedCycle : undefined,
          };
        })
    : fallback.recurring;

  const circles = Array.isArray(data.circles)
    ? data.circles.length > 0 || isFreshWorkspace
      ? data.circles
          .filter((c) => c && typeof c === 'object' && typeof c.id === 'string')
          .map((c) => ({
            ...c,
            currency: 'INR' as const,
            members: Array.isArray(c.members) ? c.members : [],
            expenses: Array.isArray(c.expenses)
              ? c.expenses.map((ex) => ({
                  ...ex,
                  currency: 'INR' as const,
                  amountCents: Math.max(0, toSafeInt(ex.amountCents, 0)),
                  splitBetweenIds: Array.isArray(ex.splitBetweenIds)
                    ? ex.splitBetweenIds
                    : [],
                }))
              : [],
          }))
      : fallback.circles
    : fallback.circles;

  const auditLogs = Array.isArray(data.auditLogs)
    ? data.auditLogs
    : fallback.auditLogs;

  const defaultVaultId = vaults[0]?.id ?? (isFreshWorkspace ? '' : fallback.vaults[0]?.id ?? 'vault_goa');
  const roundUp = {
    enabled: data.roundUp?.enabled ?? (isFreshWorkspace ? false : fallback.roundUp?.enabled ?? false),
    targetVaultId:
      data.roundUp?.targetVaultId && vaults.some((v) => v.id === data.roundUp?.targetVaultId)
        ? data.roundUp.targetVaultId
        : defaultVaultId,
    monthlySavedCents: Math.max(
      0,
      toSafeInt(
        data.roundUp?.monthlySavedCents,
        isFreshWorkspace ? 0 : fallback.roundUp?.monthlySavedCents ?? 0
      )
    ),
  };

  const rawUnlocked = Array.isArray(data.rewards?.unlockedItemIds)
    ? data.rewards.unlockedItemIds.filter((id): id is MochiOrbThemeId =>
        VALID_ORB_THEMES.has(id as MochiOrbThemeId)
      )
    : [];
  const unlockedItemIds = Array.from(new Set<string>(['mint', ...rawUnlocked]));
  const rawTheme = data.rewards?.equippedThemeId;
  const equippedThemeId: MochiOrbThemeId =
    typeof rawTheme === 'string' && VALID_ORB_THEMES.has(rawTheme as MochiOrbThemeId)
      ? (rawTheme as MochiOrbThemeId)
      : 'mint';

  const rewards = {
    coins: Math.max(0, toSafeInt(data.rewards?.coins, fallback.rewards?.coins ?? 0)),
    streakDays: Math.max(
      1,
      toSafeInt(data.rewards?.streakDays, fallback.rewards?.streakDays ?? 1)
    ),
    unlockedItemIds,
    equippedThemeId,
  };

  return {
    profile: {
      ...fallback.profile,
      ...data.profile,
      uid:
        typeof data.profile.uid === 'string' && data.profile.uid
          ? data.profile.uid
          : fallback.profile.uid,
      displayName:
        typeof data.profile.displayName === 'string' && data.profile.displayName.trim()
          ? data.profile.displayName
          : fallback.profile.displayName,
      currency: 'INR',
      language: data.profile.language === 'hinglish' ? 'hinglish' : 'en',
      allowanceAmountCents: toSafePositiveInt(
        data.profile.allowanceAmountCents,
        fallback.profile.allowanceAmountCents
      ),
      nextAllowanceIso:
        typeof data.profile.nextAllowanceIso === 'string' && data.profile.nextAllowanceIso
          ? data.profile.nextAllowanceIso
          : fallback.profile.nextAllowanceIso,
      cycleDays: toSafePositiveInt(data.profile.cycleDays, fallback.profile.cycleDays || 30),
      onboardingCompleted:
        typeof data.profile.onboardingCompleted === 'boolean'
          ? data.profile.onboardingCompleted
          : fallback.profile.onboardingCompleted,
      mode: data.profile.mode === 'fresh' ? 'fresh' : 'demo',
    },
    accounts,
    transactions,
    budgets,
    vaults,
    recurring,
    circles,
    auditLogs,
    roundUp,
    rewards,
  };
}

export function loadLocalWorkspace(options?: {
  persistIfMissing?: boolean;
}): MintlyWorkspaceState {
  const persistIfMissing = options?.persistIfMissing ?? true;
  const seed = createInitialSeedState(new Date().toISOString());
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      if (persistIfMissing) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      }
      return seed;
    }
    const parsed = JSON.parse(raw);
    return sanitizeWorkspaceState(parsed, seed);
  } catch {
    if (persistIfMissing) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      } catch {
        // ignore storage quota errors
      }
    }
    return seed;
  }
}

export function saveLocalWorkspace(state: MintlyWorkspaceState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export function resetLocalWorkspace(): MintlyWorkspaceState {
  clearAppLockConfig();
  clearNotifications();
  clearExportHistory();
  clearBudgetToastDismissals();
  clearOfflineQueue();
  const seed = createInitialSeedState(new Date().toISOString());
  saveLocalWorkspace(seed);
  return seed;
}

export function resetToFreshWorkspace(): MintlyWorkspaceState {
  clearAppLockConfig();
  clearNotifications();
  clearExportHistory();
  clearBudgetToastDismissals();
  clearOfflineQueue();
  const fresh = createFreshWorkspaceShell(new Date().toISOString());
  saveLocalWorkspace(fresh);
  return fresh;
}
