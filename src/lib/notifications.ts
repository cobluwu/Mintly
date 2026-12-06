// In-app notifications center only (no browser Push API / Notification.requestPermission prompts);
// wire native push notifications here in future mobile/native builds.
import type {
  BudgetStatus,
  LanguageCode,
  MintlyWorkspaceState,
} from '../shared/types';
import {
  computeVaultMetrics,
  daysBetweenIstDates,
  fmtINR,
  toIstDateKey,
} from '../shared/finance';

export const NOTIFICATIONS_STORAGE_KEY = 'mintly.notifications.v1';

export type NotificationKind =
  | 'bill_due'
  | 'bill_autopay'
  | 'budget_threshold'
  | 'vault_milestone'
  | 'pocket_money'
  | 'scan_verified'
  | 'circle_settled'
  | 'money_request';

export interface IncomingMoneyRequestPayload {
  requestId: string;
  fromName: string;
  fromUpiId: string;
  amountCents: number;
  note: string;
  status: 'pending' | 'paid' | 'declined';
}

export interface AppNotification {
  id: string;
  dedupeKey?: string;
  kind: NotificationKind;
  titleEn: string;
  titleHinglish: string;
  createdAtUtc: string;
  read: boolean;
  targetTab: 'home' | 'activity' | 'plans' | 'circles' | 'coach';
  requestPayload?: IncomingMoneyRequestPayload;
}

export function loadNotifications(): AppNotification[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AppNotification[]) : [];
  } catch {
    return [];
  }
}

export function saveNotifications(items: AppNotification[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearNotifications(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(NOTIFICATIONS_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function mergeNotifications(
  existing: AppNotification[],
  incoming: AppNotification[]
): AppNotification[] {
  const seenKeys = new Set<string>();
  const seenIds = new Set<string>();
  for (const item of existing) {
    seenIds.add(item.id);
    if (item.dedupeKey) seenKeys.add(item.dedupeKey);
  }

  const additions: AppNotification[] = [];
  for (const item of incoming) {
    if (seenIds.has(item.id)) continue;
    if (item.dedupeKey && seenKeys.has(item.dedupeKey)) continue;
    seenIds.add(item.id);
    if (item.dedupeKey) seenKeys.add(item.dedupeKey);
    additions.push(item);
  }

  if (additions.length === 0) return existing;
  return [...additions, ...existing]
    .sort((a, b) => new Date(b.createdAtUtc).getTime() - new Date(a.createdAtUtc).getTime())
    .slice(0, 60);
}

export function countUnreadNotifications(items: AppNotification[]): number {
  return items.reduce((count, item) => count + (item.read ? 0 : 1), 0);
}

export function groupNotificationsByRecency(
  items: AppNotification[],
  nowUtcIso: string = new Date().toISOString()
): { today: AppNotification[]; earlier: AppNotification[] } {
  const todayKey = toIstDateKey(nowUtcIso);
  const today: AppNotification[] = [];
  const earlier: AppNotification[] = [];

  for (const item of items) {
    if (toIstDateKey(item.createdAtUtc) === todayKey) {
      today.push(item);
    } else {
      earlier.push(item);
    }
  }
  return { today, earlier };
}

export function formatRelativeNotificationTime(
  createdAtUtc: string,
  nowUtcIso: string = new Date().toISOString(),
  language: LanguageCode = 'en'
): string {
  const createdMs = new Date(createdAtUtc).getTime();
  const nowMs = new Date(nowUtcIso).getTime();
  if (!Number.isFinite(createdMs) || !Number.isFinite(nowMs)) {
    return language === 'hinglish' ? 'Abhi' : 'Just now';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - createdMs) / 1000));
  if (diffSec < 60) return language === 'hinglish' ? 'Abhi' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return language === 'hinglish' ? `${diffMin} min pehle` : `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return language === 'hinglish' ? `${diffHours} ghante pehle` : `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return language === 'hinglish' ? 'Kal' : 'Yesterday';
  return language === 'hinglish' ? `${diffDays} din pehle` : `${diffDays}d ago`;
}

export function deriveStoreNotifications(params: {
  workspace: MintlyWorkspaceState;
  budgets: BudgetStatus[];
  nowUtcIso?: string;
}): AppNotification[] {
  const { workspace, budgets, nowUtcIso = new Date().toISOString() } = params;
  const todayKey = toIstDateKey(nowUtcIso);
  const derived: AppNotification[] = [];

  // 1. Bills due in 3, 2, or 1 days
  for (const rule of workspace.recurring) {
    if (!rule.active || rule.type !== 'expense') continue;
    const dueKey = rule.nextDueIso.slice(0, 10);
    const deltaDays = daysBetweenIstDates(todayKey, dueKey);
    if (deltaDays >= 0 && deltaDays <= 3) {
      const dayTextEn =
        deltaDays === 0 ? 'today' : deltaDays === 1 ? 'tomorrow' : `in ${deltaDays} days`;
      const dayTextHi =
        deltaDays === 0 ? 'aaj' : deltaDays === 1 ? 'kal' : `${deltaDays} din mein`;
      derived.push({
        id: `notif_bill_${rule.id}_${dueKey}`,
        dedupeKey: `bill_due:${rule.id}:${dueKey}`,
        kind: 'bill_due',
        titleEn: `${rule.title} (${fmtINR(rule.amountCents)}) is due ${dayTextEn}`,
        titleHinglish: `${rule.title} (${fmtINR(rule.amountCents)}) ${dayTextHi} due hai`,
        createdAtUtc: nowUtcIso,
        read: false,
        targetTab: 'plans',
      });
    }
  }

  // 2. Budgets crossed 80% / 100%
  for (const b of budgets) {
    if (b.utilizationRatio >= 0.8) {
      const pct = Math.round(b.utilizationRatio * 100);
      const level = b.utilizationRatio >= 1 ? 100 : 80;
      derived.push({
        id: `notif_budget_${b.budget.category}_${b.budget.monthKey}_${level}`,
        dedupeKey: `budget:${b.budget.category}:${b.budget.monthKey}:${level}`,
        kind: 'budget_threshold',
        titleEn:
          level === 100
            ? `${b.budget.category} budget reached ${pct}% (${fmtINR(b.spentCents)})`
            : `${b.budget.category} budget crossed 80% (${pct}% used)`,
        titleHinglish:
          level === 100
            ? `${b.budget.category} budget ${pct}% ho gaya (${fmtINR(b.spentCents)})`
            : `${b.budget.category} budget 80% cross kar gaya (${pct}% use hua)`,
        createdAtUtc: nowUtcIso,
        read: false,
        targetTab: 'plans',
      });
    }
  }

  // 3. Vault milestones (25/50/75/100%)
  for (const v of workspace.vaults) {
    const m = computeVaultMetrics(v, nowUtcIso);
    if (m.milestoneLevel >= 50) {
      const earlierIso = new Date(new Date(nowUtcIso).getTime() - 26 * 3600 * 1000).toISOString();
      derived.push({
        id: `notif_vault_${v.id}_${m.milestoneLevel}`,
        dedupeKey: `vault:${v.id}:${m.milestoneLevel}`,
        kind: 'vault_milestone',
        titleEn: `${v.title} hit its ${m.milestoneLevel}% milestone (${fmtINR(v.savedCents)})`,
        titleHinglish: `${v.title} ne ${m.milestoneLevel}% milestone hit kiya (${fmtINR(v.savedCents)})`,
        createdAtUtc: earlierIso,
        read: true,
        targetTab: 'plans',
      });
    }
  }

  // 4. Pocket money credited
  const latestPocketMoney = workspace.transactions.find(
    (tx) =>
      tx.type === 'income' &&
      tx.status === 'posted' &&
      (tx.incomeSource === 'pocket_money' || /pocket money|allowance/i.test(tx.merchant))
  );
  if (latestPocketMoney) {
    derived.push({
      id: `notif_pocket_${latestPocketMoney.id}`,
      dedupeKey: `pocket_money:${latestPocketMoney.id}`,
      kind: 'pocket_money',
      titleEn: `Pocket money credited: +${fmtINR(latestPocketMoney.amountCents)}`,
      titleHinglish: `Pocket money credit hui: +${fmtINR(latestPocketMoney.amountCents)}`,
      createdAtUtc: latestPocketMoney.occurredAtUtc,
      read: true,
      targetTab: 'home',
    });
  }

  // 5. Verified Scan & Pay transaction
  const verifiedUpi = workspace.transactions.find(
    (tx) => tx.type === 'expense' && tx.status === 'posted' && tx.upiRef && tx.paidToUpiId
  );
  if (verifiedUpi) {
    derived.push({
      id: `notif_scan_${verifiedUpi.id}`,
      dedupeKey: `scan_verified:${verifiedUpi.id}`,
      kind: 'scan_verified',
      titleEn: `Scan & Pay verified: ${verifiedUpi.merchant} (${fmtINR(verifiedUpi.amountCents)})`,
      titleHinglish: `Scan & Pay verify hua: ${verifiedUpi.merchant} (${fmtINR(verifiedUpi.amountCents)})`,
      createdAtUtc: verifiedUpi.occurredAtUtc,
      read: false,
      targetTab: 'activity',
    });
  }

  return derived;
}
