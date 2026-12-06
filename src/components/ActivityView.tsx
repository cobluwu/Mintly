import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Download,
  MessageSquarePlus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AllowanceRunwaySummary,
  BudgetStatus,
  MintlyWorkspaceState,
  MonthlyMoneyReport,
  SpendingCategory,
  Transaction,
} from '../shared/types';
import type { TranslationBundle } from '../shared/i18n';
import {
  computeMonthlyLedgerTotals,
  convertMinorUnits,
  fmtINR,
  formatActivityDayHeader,
  formatTimeIST12h,
  isCountableActivityTransaction,
  toIstDateKey,
  verifyMonthlySpendSanity,
} from '../shared/finance';
import {
  SPRING_BOUNCY,
  SPRING_GENTLE,
  STAGGER_CONTAINER,
  STAGGER_ITEM,
  triggerHaptic,
} from '../shared/motion';
import { CategoryGlyph } from './CategoryArt';
import { isZeroDataRunwayState } from '../lib/homeDisplay';
import { resolveActivityHeroPresentation } from '../lib/activityHero';
import { Mochi } from './brand/Mochi';
import { resolveMochiMood } from './brand/mochiLogic';
import {
  Chip,
  EmptyState,
  GlassCard,
  PageHeader,
  Pill,
  Skeleton,
  StatBlock,
  TealFeatureCard,
  WhiteCard,
} from './ui';
import {
  ActivityFilterSheet,
  DEFAULT_ACTIVITY_FILTERS,
  countActiveActivityFilters,
  resolveTransactionTrustStatus,
  type ActivityFilters,
} from './ActivityFilterSheet';

interface ActivityViewProps {
  workspace: MintlyWorkspaceState;
  runway: AllowanceRunwaySummary;
  budgets: BudgetStatus[];
  monthlyReport: MonthlyMoneyReport;
  isImporting?: boolean;
  t: TranslationBundle;
  onOpenImport: () => void;
  onOpenExport: () => void;
  onOpenReport: () => void;
  onOpenSettings: () => void;
  onReverseTransaction: (txId: string) => void;
  onDismissPending?: (txId: string) => void;
  onVerifyTransaction?: (txId: string) => void;
  onChangeCategory: (txId: string, category: SpendingCategory) => void;
  onUpdateNote: (txId: string, note: string) => void;
  onSplitTransaction: (tx: Transaction) => void;
}

const EXPENSE_CATEGORY_OPTIONS: SpendingCategory[] = [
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
];

const MODE_LABEL: Record<string, string> = {
  upi: 'UPI',
  upi_lite: 'UPI Lite',
  cash: 'Cash',
  card: 'Mess Card',
  bank: 'Bank Transfer',
};

const SEGMENT_PALETTE = [
  '#A9D6B8',
  '#6DC397',
  '#F3EFDC',
  '#E8B64C',
  'rgba(255, 255, 255, 0.45)',
];

const TRUST_LABEL = {
  verified: 'Verified',
  self_reported: 'Self-reported',
  pending: 'Pending',
} as const;

interface CategorySegment {
  key: SpendingCategory;
  label: string;
  amountCents: number;
  percent: number;
  color: string;
}

interface ActivityRowProps {
  tx: Transaction;
  categoryLabel: string;
  accountName: string;
  isOpen: boolean;
  onToggleExpand: () => void;
  onReverse: (txId: string) => void;
  onDismissPending?: (txId: string) => void;
  onVerify?: (txId: string) => void;
  onChangeCategory: (txId: string, category: SpendingCategory) => void;
  onUpdateNote: (txId: string, note: string) => void;
  onSplit: (tx: Transaction) => void;
  t: TranslationBundle;
}

const SwipeableActivityRow: React.FC<ActivityRowProps> = ({
  tx,
  categoryLabel,
  accountName,
  isOpen,
  onToggleExpand,
  onReverse,
  onDismissPending,
  onVerify,
  onChangeCategory,
  onUpdateNote,
  onSplit,
  t,
}) => {
  const [revealed, setRevealed] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(tx.note || '');

  const isVaultTransfer = tx.category === 'savings';
  const modeStr = isVaultTransfer
    ? t.activity.transferMode
    : tx.paymentMode
      ? MODE_LABEL[tx.paymentMode] || tx.paymentMode
      : 'UPI';
  const trustStatus = resolveTransactionTrustStatus(tx);
  const canReverse = tx.status === 'posted';
  const canDismissPending = tx.status === 'pending' && Boolean(onDismissPending);
  const canSplit = tx.type === 'expense' && tx.status === 'posted' && !isVaultTransfer;
  const trayWidth =
    canReverse && canSplit ? 128 : canReverse || canSplit || canDismissPending ? 78 : 0;
  const timeStr = formatTimeIST12h(tx.occurredAtUtc);

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateNote(tx.id, noteDraft);
    setEditingNote(false);
  };

  return (
    <div className="relative overflow-hidden bg-[var(--surface-l2)]">
      {/* Swipe Left Quick Action Tray */}
      {trayWidth > 0 && (
        <div className="absolute inset-y-0 right-0 flex items-center gap-1.5 pr-3 bg-[var(--surface-tint)]">
          {canSplit && (
            <Pill
              variant="sage-soft"
              size="sm"
              onClick={() => {
                setRevealed(false);
                onSplit(tx);
              }}
            >
              {t.home.splitBill}
            </Pill>
          )}
          {canReverse && (
            <Pill
              variant="danger"
              size="sm"
              ariaLabel={`${t.activity.reverse} ${tx.merchant}`}
              icon={<RotateCcw className="w-3 h-3" />}
              onClick={() => {
                triggerHaptic(14);
                setRevealed(false);
                onReverse(tx.id);
              }}
            >
              {t.activity.reverse}
            </Pill>
          )}
          {canDismissPending && onDismissPending && (
            <Pill
              variant="danger"
              size="sm"
              data-testid={`activity-swipe-dismiss-${tx.id}`}
              ariaLabel={`Dismiss ${tx.merchant}`}
              icon={<X className="w-3 h-3" />}
              onClick={() => {
                triggerHaptic(12);
                setRevealed(false);
                onDismissPending(tx.id);
              }}
            >
              Dismiss
            </Pill>
          )}
        </div>
      )}

      {/* Draggable Foreground Row */}
      <motion.div
        drag={trayWidth > 0 ? 'x' : false}
        dragConstraints={{ left: -trayWidth, right: 0 }}
        dragElastic={0.12}
        animate={{ x: revealed ? -trayWidth : 0 }}
        transition={SPRING_BOUNCY}
        onDragEnd={(_, info) => {
          if (trayWidth === 0) return;
          if (info.offset.x < -42) {
            triggerHaptic(8);
            setRevealed(true);
          } else {
            setRevealed(false);
          }
        }}
        className="relative z-10 bg-[var(--surface-l2)]"
      >
        <button
          type="button"
          onClick={() => {
            if (revealed) {
              setRevealed(false);
              return;
            }
            triggerHaptic(6);
            onToggleExpand();
          }}
          aria-expanded={isOpen}
          className="w-full min-h-[68px] py-3.5 px-4 flex items-start justify-between gap-3 text-left cursor-pointer hover:bg-[var(--surface-subtle)]/60 transition-colors"
        >
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div className="pt-0.5 shrink-0">
              <CategoryGlyph category={tx.category} size={40} />
            </div>

            <div className="flex-1 min-w-0 space-y-0.5">
              <p
                title={tx.merchant}
                className={`text-sm font-medium leading-snug line-clamp-2 ${
                  tx.status === 'reversed'
                    ? 'line-through text-[var(--muted)]'
                    : isVaultTransfer
                      ? 'text-[var(--ink)]'
                      : 'text-[var(--ink)]'
                }`}
              >
                {tx.merchant}
              </p>

              {/* Line 1: Category · Payment Mode */}
              <p className="text-xs text-[var(--muted)] leading-snug truncate">
                <span>{categoryLabel}</span>
                <span aria-hidden="true"> · </span>
                <span className={isVaultTransfer ? 'font-medium text-[var(--ink)]/75' : ''}>
                  {modeStr}
                </span>
              </p>

              {/* Line 2: Time (never wraps alone) · Account */}
              <p className="text-[11px] text-[var(--muted)] leading-snug flex items-center gap-1.5 min-w-0">
                <span className="whitespace-nowrap shrink-0 tabular-nums">{timeStr}</span>
                <span aria-hidden="true" className="shrink-0">·</span>
                <span className="truncate min-w-0">{accountName}</span>
              </p>

              {/* Show Pending and Self-reported inline trust badges cleanly */}
              {!isVaultTransfer &&
                (trustStatus === 'pending' || trustStatus === 'self_reported') && (
                  <div className="pt-1 flex flex-wrap items-center gap-1.5">
                    {trustStatus === 'pending' ? (
                      <Chip variant="amber" className="text-[10px] px-2 py-0.5">
                        {TRUST_LABEL.pending}
                      </Chip>
                    ) : (
                      <Chip variant="neutral" className="text-[10px] px-2 py-0.5">
                        {TRUST_LABEL.self_reported}
                      </Chip>
                    )}
                  </div>
                )}
            </div>
          </div>

          <div className="flex items-start gap-1.5 shrink-0 pt-0.5">
            <div className="flex flex-col items-end gap-1">
              {isVaultTransfer && tx.status !== 'reversed' ? (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--ink)]/10 text-[var(--muted)] font-mono text-[13px] font-medium tabular-nums">
                  {fmtINR(tx.amountCents)}
                </span>
              ) : tx.type === 'income' && tx.status !== 'reversed' ? (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--sage-100)] text-[var(--sage-ink)] font-mono text-[13px] font-semibold tabular-nums">
                  +{fmtINR(tx.amountCents)}
                </span>
              ) : (
                <span
                  className={`font-mono text-sm font-medium tabular-nums ${
                    tx.status === 'reversed'
                      ? 'text-[var(--muted)] line-through'
                      : 'text-[var(--ink)]'
                  }`}
                >
                  {tx.type === 'income' ? '+' : '-'}
                  {fmtINR(tx.amountCents)}
                </span>
              )}

              {tx.roundUpPaise ? (
                <Chip variant="sage" className="font-mono text-[10px] tabular-nums px-2 py-0.5">
                  +{fmtINR(tx.roundUpPaise)} {t.activity.saved.toLowerCase()}
                </Chip>
              ) : null}
            </div>

            <ChevronDown
              className={`w-4 h-4 text-[var(--muted)] mt-1 transition-transform duration-200 ${
                isOpen ? 'rotate-180 text-[var(--sage-ink)]' : ''
              }`}
            />
          </div>
        </button>

        {/* Spring Expandable Detail & Actions Drawer */}
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={SPRING_GENTLE}
              className="overflow-hidden"
            >
              <div className="pb-4 pt-1 pl-[64px] pr-4 space-y-3 text-xs text-[var(--muted)]">
                {/* Note display */}
                {tx.note && !editingNote && (
                  <p className="text-[var(--ink)] bg-[var(--sage-100)]/45 border border-[var(--sage-300)]/35 rounded-[12px] px-3 py-2 leading-relaxed">
                    {tx.note}
                  </p>
                )}

                {/* Transaction Metadata Card */}
                <div className="rounded-[16px] bg-[var(--surface-subtle)] border border-[var(--hairline-soft)] p-3 space-y-1.5 text-[11px] font-mono">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words">
                      {tx.type === 'income' ? t.activity.fromPrefix : t.activity.paidToPrefix}:{' '}
                      <span className="text-[var(--ink)] font-medium">
                        {tx.merchant}
                        {tx.paidToUpiId ? ` (${tx.paidToUpiId})` : ''}
                      </span>
                    </span>
                    <span>
                      {t.activity.modeLabel}:{' '}
                      <span className="text-[var(--ink)] font-medium">{modeStr}</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {t.activity.accountLabel}:{' '}
                      <span className="text-[var(--ink)] font-medium">{accountName}</span>
                    </span>
                    <span>
                      {formatActivityDayHeader(tx.occurredAtUtc)} · {timeStr} IST
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span>
                      {t.activity.trustLabel}:{' '}
                      <span className="text-[var(--ink)] font-medium">
                        {tx.status === 'reversed' ? 'Reversed' : TRUST_LABEL[trustStatus]}
                      </span>
                    </span>
                    {tx.upiRef && (
                      <span>
                        UPI Ref: <span className="text-[var(--ink)] font-medium">{tx.upiRef}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Inline Note Editor */}
                {editingNote ? (
                  <form onSubmit={handleSaveNote} className="space-y-2">
                    <label className="block">
                      <span className="sr-only">Transaction note</span>
                      <input
                        type="text"
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder="Add a note (e.g., Mess extra thali with Aarav)..."
                        autoFocus
                        maxLength={120}
                        className="w-full min-h-[44px] px-3 rounded-[14px] bg-[var(--surface-subtle)] border border-[var(--teal-900)]/30 text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--teal-900)]"
                      />
                    </label>
                    <div className="flex items-center justify-end gap-2">
                      <Pill
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setNoteDraft(tx.note || '');
                          setEditingNote(false);
                        }}
                      >
                        Cancel
                      </Pill>
                      <Pill type="submit" variant="ink" size="sm">
                        Save note
                      </Pill>
                    </div>
                  </form>
                ) : null}

                {/* Row Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {tx.type === 'expense' && !isVaultTransfer && (
                      <label className="flex items-center gap-1.5 text-[11px]">
                        <span className="text-[var(--muted)]">Category:</span>
                        <select
                          aria-label={`Change category for ${tx.merchant}`}
                          value={tx.category}
                          onChange={(e) =>
                            onChangeCategory(tx.id, e.target.value as SpendingCategory)
                          }
                          className="min-h-[44px] px-3 rounded-full bg-[var(--surface-subtle)] border border-[var(--ink)]/14 text-[var(--ink)] text-xs font-medium focus:outline-none focus:border-[var(--teal-900)] cursor-pointer"
                        >
                          {EXPENSE_CATEGORY_OPTIONS.map((cat) => (
                            <option key={cat} value={cat}>
                              {t.categories[cat]}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {!editingNote && (
                      <Pill
                        variant="ghost"
                        size="sm"
                        icon={<MessageSquarePlus className="w-3.5 h-3.5" />}
                        onClick={() => {
                          setNoteDraft(tx.note || '');
                          setEditingNote(true);
                        }}
                      >
                        {tx.note ? t.activity.editNote : t.activity.addNote}
                      </Pill>
                    )}
                  </div>

                  <div className="flex items-center gap-2 ml-auto">
                    {tx.status === 'pending' && tx.type === 'income' && onVerify && (
                      <Pill
                        variant="ink"
                        size="sm"
                        icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                        onClick={() => {
                          triggerHaptic(12);
                          onVerify(tx.id);
                        }}
                      >
                        Mark as received
                      </Pill>
                    )}
                    {canSplit && (
                      <Pill
                        variant="sage-soft"
                        size="sm"
                        icon={<Users className="w-3.5 h-3.5" />}
                        onClick={() => onSplit(tx)}
                      >
                        {t.activity.splitThis}
                      </Pill>
                    )}
                    {(canReverse || tx.status === 'pending') && (
                      <Pill
                        variant="danger"
                        size="sm"
                        icon={<RotateCcw className="w-3.5 h-3.5" />}
                        onClick={() => {
                          if (tx.status === 'pending' && onDismissPending) {
                            onDismissPending(tx.id);
                          } else {
                            onReverse(tx.id);
                          }
                        }}
                      >
                        {tx.status === 'pending' ? 'Dismiss' : t.activity.reverse}
                      </Pill>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};

const CategoryBreakdownSheet: React.FC<{
  open: boolean;
  allCategories: CategorySegment[];
  totalSpentCents: number;
  t: TranslationBundle;
  onSelectCategory: (cat: SpendingCategory) => void;
  onClose: () => void;
}> = ({ open, allCategories, totalSpentCents, t, onSelectCategory, onClose }) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={t.activity.categoryBreakdownTitle}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#0E2B2B]/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 36, opacity: 0 }}
            transition={SPRING_GENTLE}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[84vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-[var(--surface-sheet)] border border-[var(--white-border)] p-5 sm:p-6 shadow-[0_-18px_48px_-14px_rgba(14,43,43,0.24)] space-y-4 text-[var(--ink)]"
          >
            <div className="w-10 h-1 rounded-full bg-[var(--ink)]/15 mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-medium tracking-[-0.02em] text-[var(--ink)]">
                  {t.activity.categoryBreakdownTitle}
                </h2>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  {t.activity.categoryBreakdownSubtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close category breakdown"
                className="min-h-[44px] min-w-[44px] rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/10 flex items-center justify-center text-[var(--ink)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="divide-y divide-[var(--hairline-soft)] rounded-[20px] bg-[var(--surface-l2)] border border-[var(--hairline-soft)] overflow-hidden">
              {allCategories.map((item) => {
                const share =
                  totalSpentCents > 0 ? Math.round((item.amountCents / totalSpentCents) * 100) : 0;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      onSelectCategory(item.key);
                      onClose();
                    }}
                    className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <CategoryGlyph category={item.key} size={36} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--ink)] truncate">
                          {item.label}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--muted)] tabular-nums">
                          {share}% of spend
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[var(--ink)] tabular-nums shrink-0">
                      {fmtINR(item.amountCents)}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const ActivityView: React.FC<ActivityViewProps> = ({
  workspace,
  runway,
  budgets,
  monthlyReport,
  isImporting = false,
  t,
  onOpenImport,
  onOpenExport,
  onOpenReport,
  onOpenSettings,
  onReverseTransaction,
  onDismissPending,
  onVerifyTransaction,
  onChangeCategory,
  onUpdateNote,
  onSplitTransaction,
}) => {
  const [filter, setFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<ActivityFilters>(DEFAULT_ACTIVITY_FILTERS);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [breakdownSheetOpen, setBreakdownSheetOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const accountMap = useMemo(
    () => new Map(workspace.accounts.map((a) => [a.id, a.name])),
    [workspace.accounts]
  );

  const isZeroData = isZeroDataRunwayState({
    transactions: workspace.transactions,
    liquidBalanceCents: runway.liquidBalanceCents,
    spentThisCycleCents: runway.spentThisCycleCents,
  });

  const mochiPoseMood = isZeroData
    ? 'chill'
    : resolveMochiMood({
        runway,
        budgets,
        vaults: workspace.vaults,
      }).mood;

  // Monthly category shares + Today day-of-month marker for TealFeatureCard Hero
  const heroAnalytics = useMemo(() => {
    const nowIso = new Date().toISOString();
    const todayIst = toIstDateKey(nowIso);
    const currentMonthKey = monthlyReport.monthKey;
    const [yr, mo, dy] = todayIst.split('-').map(Number);
    const daysInMonth = yr && mo ? new Date(Date.UTC(yr, mo, 0)).getUTCDate() : 30;
    const dayOfMonth = dy || 15;
    const todayPercent = Math.max(8, Math.min(94, Math.round((dayOfMonth / daysInMonth) * 100)));

    const totals = new Map<SpendingCategory, number>();
    for (const tx of workspace.transactions) {
      if (!isCountableActivityTransaction(tx) || tx.type !== 'expense') continue;
      if (tx.category === 'savings') continue;
      if (toIstDateKey(tx.occurredAtUtc).slice(0, 7) !== currentMonthKey) continue;
      const amt = convertMinorUnits(tx.amountCents);
      totals.set(tx.category, (totals.get(tx.category) ?? 0) + amt);
    }

    const sorted = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
    const total = sorted.reduce((acc, [, v]) => acc + v, 0);

    // Load-time sanity check: Activity hero & stat row must always match workspace.transactions
    const ledgerTotals = computeMonthlyLedgerTotals(workspace.transactions, currentMonthKey);
    const sanity = verifyMonthlySpendSanity(workspace.transactions, monthlyReport);
    if (!sanity.ok) {
      console.error('[ActivityView sanity check]', sanity.error);
    }

    const allCategories: CategorySegment[] = sorted.map(([cat, amountCents], idx) => ({
      key: cat,
      label: t.categories[cat],
      amountCents,
      percent: total > 0 ? Math.max(3, Math.round((amountCents / total) * 100)) : 25,
      color: idx < 4 ? SEGMENT_PALETTE[idx] : SEGMENT_PALETTE[4],
    }));

    const topFour = allCategories.slice(0, 4);
    const remainingCategories = allCategories.slice(4);
    const remainingAmount = remainingCategories.reduce((acc, c) => acc + c.amountCents, 0);

    const barSegments = [...topFour];
    if (remainingAmount > 0 && total > 0) {
      barSegments.push({
        key: 'festivals',
        label: `+${remainingCategories.length} ${t.activity.moreCategories}`,
        amountCents: remainingAmount,
        percent: Math.max(4, Math.round((remainingAmount / total) * 100)),
        color: SEGMENT_PALETTE[4],
      });
    }

    const authoritativeSpentCents = ledgerTotals.totalSpentCents;
    const authoritativeIncomeCents = ledgerTotals.totalIncomeCents;
    const authoritativeSavedCents = ledgerTotals.savedCents;

    const deltaCents =
      monthlyReport.previousMonthSpentCents > 0
        ? authoritativeSpentCents - monthlyReport.previousMonthSpentCents
        : 0;

    return {
      dayOfMonth,
      daysInMonth,
      todayPercent,
      barSegments,
      topFourLegend: topFour,
      remainingCount: remainingCategories.length,
      allCategories,
      totalSpentInHeroCents: authoritativeSpentCents,
      totalIncomeInHeroCents: authoritativeIncomeCents,
      totalSavedInHeroCents: authoritativeSavedCents,
      deltaCents,
      hasPrevMonth: monthlyReport.previousMonthSpentCents > 0,
    };
  }, [workspace.transactions, monthlyReport, t.categories, t.activity.moreCategories]);

  const heroPresentation = useMemo(
    () =>
      resolveActivityHeroPresentation({
        totalSpentCents: heroAnalytics.totalSpentInHeroCents,
        totalIncomeCents: heroAnalytics.totalIncomeInHeroCents,
        totalSavedCents: heroAnalytics.totalSavedInHeroCents,
        previousMonthSpentCents: monthlyReport.previousMonthSpentCents,
        daysRemaining: runway.daysRemaining,
        dayOfMonth: heroAnalytics.dayOfMonth,
        daysInMonth: heroAnalytics.daysInMonth,
        language: workspace.profile.language,
        thisMonthLabel: t.activity.thisMonthSoFar,
        vsLastMonthLabel: t.activity.vsLastMonth,
      }),
    [
      heroAnalytics.totalSpentInHeroCents,
      heroAnalytics.totalIncomeInHeroCents,
      heroAnalytics.totalSavedInHeroCents,
      heroAnalytics.dayOfMonth,
      heroAnalytics.daysInMonth,
      monthlyReport.previousMonthSpentCents,
      runway.daysRemaining,
      workspace.profile.language,
      t.activity.thisMonthSoFar,
      t.activity.vsLastMonth,
    ]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = new Date();
    const todayKey = toIstDateKey(now.toISOString());
    const sevenDaysAgoMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const currentMonthKey = todayKey.slice(0, 7);

    return workspace.transactions.filter((tx) => {
      if (filter !== 'all' && tx.type !== filter) return false;
      if (filters.category !== 'all' && tx.category !== filters.category) return false;
      if (filters.accountId !== 'all' && tx.accountId !== filters.accountId) return false;
      if (filters.paymentMode !== 'all' && (tx.paymentMode || 'upi') !== filters.paymentMode) {
        return false;
      }
      if (filters.trustStatus !== 'all') {
        const trust = resolveTransactionTrustStatus(tx);
        if (trust !== filters.trustStatus) return false;
      }
      if (filters.dateRange === '7d') {
        if (new Date(tx.occurredAtUtc).getTime() < sevenDaysAgoMs) return false;
      } else if (filters.dateRange === 'month') {
        if (toIstDateKey(tx.occurredAtUtc).slice(0, 7) !== currentMonthKey) return false;
      }

      if (!q) return true;
      return (
        tx.merchant.toLowerCase().includes(q) ||
        (tx.note || '').toLowerCase().includes(q) ||
        (tx.upiRef || '').toLowerCase().includes(q) ||
        (tx.paidToUpiId || '').toLowerCase().includes(q) ||
        t.categories[tx.category].toLowerCase().includes(q)
      );
    });
  }, [workspace.transactions, filter, query, filters, t.categories]);

  // Group chronologically by IST calendar date and sort by time within each day
  const grouped = useMemo(() => {
    const nowIso = new Date().toISOString();
    const sorted = [...filtered].sort(
      (a, b) => new Date(b.occurredAtUtc).getTime() - new Date(a.occurredAtUtc).getTime()
    );
    const byDate = new Map<
      string,
      { label: string; items: Transaction[]; netCents: number; spentCents: number }
    >();

    for (const tx of sorted) {
      const dateKey = toIstDateKey(tx.occurredAtUtc);
      const isTransfer = tx.category === 'savings';
      const amt = isCountableActivityTransaction(tx) ? convertMinorUnits(tx.amountCents) : 0;
      const signed = tx.type === 'income' ? amt : tx.type === 'expense' && !isTransfer ? -amt : 0;
      const bucket = byDate.get(dateKey);
      if (bucket) {
        bucket.items.push(tx);
        bucket.netCents += signed;
        if (tx.type === 'expense' && !isTransfer) bucket.spentCents += amt;
      } else {
        byDate.set(dateKey, {
          label: formatActivityDayHeader(tx.occurredAtUtc, nowIso),
          items: [tx],
          netCents: signed,
          spentCents: tx.type === 'expense' && !isTransfer ? amt : 0,
        });
      }
    }

    return Array.from(byDate.entries()).map(([dateKey, group]) => ({
      dateKey,
      ...group,
    }));
  }, [filtered]);

  const activeFilterCount = countActiveActivityFilters(filters);

  return (
    <motion.div
      variants={STAGGER_CONTAINER}
      initial="hidden"
      animate="show"
      className="space-y-5"
    >
      {/* Shared PageHeader: Segmented Toggle (All | Expenses | Income), Ghost Import Pill + Mochi Avatar */}
      <PageHeader
        layoutId="activity-mode-toggle"
        title={t.activity.title}
        subtitle={`${filtered.length} ${filtered.length === 1 ? 'entry' : 'entries'} ${t.activity.entriesAcrossAccounts} ${workspace.accounts.length} accounts`}
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: t.activity.all },
          { value: 'expense', label: t.activity.expenses },
          { value: 'income', label: t.activity.income },
        ]}
        mochiMood={mochiPoseMood}
        onAvatarClick={onOpenSettings}
        titleRightAction={
          <div className="flex items-center gap-1.5">
            <Pill
              variant="ghost"
              size="sm"
              icon={<Download className="w-3.5 h-3.5 text-[var(--sage-ink)]" />}
              onClick={onOpenExport}
              className="bg-white/60 hover:bg-white/85 dark:bg-[#122120]/75 dark:hover:bg-[#172B29] border-[var(--ink)]/12"
            >
              {workspace.profile.language === 'hinglish' ? 'Export' : 'Export'}
            </Pill>
            <Pill
              variant="ghost"
              size="sm"
              icon={<Upload className="w-3.5 h-3.5 text-[var(--sage-ink)]" />}
              onClick={onOpenImport}
              className="bg-white/60 hover:bg-white/85 dark:bg-[#122120]/75 dark:hover:bg-[#172B29] border-[var(--ink)]/12"
            >
              {t.activity.importCsv}
            </Pill>
          </div>
        }
      />

      {/* HERO (L3): Shared clean TealFeatureCard aligned with Coach, Plans, and Circles */}
      <motion.div variants={STAGGER_ITEM}>
        <TealFeatureCard
          ariaLabel="Monthly activity summary"
          testId="activity-hero-card"
          clean
          className="space-y-4"
        >
          {heroPresentation.mode === 'empty' ? (
            <div
              data-testid="activity-hero-empty"
              className="flex items-center gap-4 py-1"
            >
              <Mochi mood="chill" size={56} surface="dark" interactive={false} />
              <div className="min-w-0 space-y-1">
                <p className="font-display text-lg font-medium tracking-[-0.02em] text-white">
                  {heroPresentation.eyebrow}
                </p>
                <p className="text-xs leading-relaxed text-white/75">
                  {heroPresentation.lowDataNote}
                </p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <p
                    data-testid="activity-hero-eyebrow"
                    className="text-[13px] font-medium text-white/75"
                  >
                    {heroPresentation.eyebrow}
                  </p>
                  <StatBlock
                    label=""
                    valueCents={heroPresentation.headlineAmountCents}
                    signed={heroPresentation.headlineSigned}
                    tone="dark"
                    size="lg"
                    className="[&>p:first-child]:hidden"
                  />
                </div>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  transition={SPRING_BOUNCY}
                  onClick={() => {
                    triggerHaptic(8);
                    onOpenReport();
                  }}
                  aria-label={t.extras.moneyReport}
                  title={t.extras.moneyReport}
                  className="w-11 h-11 rounded-full border border-white/18 bg-white/[0.06] hover:bg-white/[0.12] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                >
                  <BarChart3 className="w-4 h-4" />
                </motion.button>
              </div>

              {/* Informative Status Badge (Delta vs Last Month OR Cycle Days Left — never placeholder copy) */}
              {(heroPresentation.statusBadge ||
                (heroPresentation.mode === 'active_spending' && monthlyReport.topCategory)) && (
                <div className="flex flex-wrap items-center gap-2">
                  {heroPresentation.statusBadge && (
                    <span
                      data-testid="activity-hero-badge"
                      className={`rounded-full text-[11px] font-medium px-2.5 py-1 inline-flex items-center gap-1 font-mono tabular-nums ${
                        heroPresentation.statusBadge.tone === 'coral'
                          ? 'bg-[var(--coral)]/22 text-[#FFDAD4] border border-[var(--coral)]/35'
                          : 'bg-[var(--sage-300)]/20 text-[#DDEFE3] border border-[var(--sage-300)]/30'
                      }`}
                    >
                      {heroPresentation.statusBadge.kind === 'delta' &&
                        (heroPresentation.statusBadge.direction === 'down' ? (
                          <ArrowDown className="w-3 h-3 shrink-0" aria-hidden="true" />
                        ) : (
                          <ArrowUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                        ))}
                      <span>{heroPresentation.statusBadge.label}</span>
                    </span>
                  )}
                  {heroPresentation.mode === 'active_spending' && monthlyReport.topCategory && (
                    <span className="text-[11px] text-white/70">
                      {t.activity.topPrefix}: {t.categories[monthlyReport.topCategory]}
                    </span>
                  )}
                </div>
              )}

              {/* Labeled Category Share Bar + Today Pin + Legend (only when real spend exists) */}
              {heroPresentation.showCategoryBar && heroAnalytics.barSegments.length > 0 ? (
                <div className="pt-1 pb-0.5 space-y-3" data-testid="activity-category-bar-section">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-white/75">
                    <span className="font-medium">{heroPresentation.barCaptionLeft}</span>
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-white/80">
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full bg-white shrink-0"
                      />
                      <span>{heroPresentation.barCaptionRight}</span>
                    </span>
                  </div>

                  <div className="relative pt-2.5">
                    <div
                      aria-hidden="true"
                      style={{ left: `${heroAnalytics.todayPercent}%` }}
                      className="absolute top-0 -translate-x-1/2 flex flex-col items-center z-20 pointer-events-none"
                    >
                      <span className="w-2 h-2 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)]" />
                      <span className="w-[2px] h-9 bg-white rounded-full" />
                    </div>

                    <div
                      role="img"
                      aria-label={`${heroPresentation.barCaptionLeft}: ${heroAnalytics.barSegments
                        .map((seg) => `${seg.label} ${fmtINR(seg.amountCents)}`)
                        .join(', ')}. ${heroPresentation.barCaptionRight}.`}
                      className="relative h-7 rounded-lg overflow-hidden bg-white/[0.08] flex gap-[3px] p-[2px]"
                    >
                      {heroAnalytics.barSegments.map((seg, idx) => (
                        <div
                          key={`${seg.key}-${idx}`}
                          title={`${seg.label}: ${fmtINR(seg.amountCents)}`}
                          style={{
                            width: `${seg.percent}%`,
                            backgroundColor: seg.color,
                          }}
                          className="h-full rounded-[5px] transition-all"
                        />
                      ))}
                    </div>
                  </div>

                  {/* Top-4 Category Legend + "+N more" Breakdown Sheet Trigger */}
                  {heroAnalytics.topFourLegend.length > 0 && (
                    <div
                      data-testid="activity-category-legend"
                      className="flex flex-wrap items-center gap-x-3.5 gap-y-2 text-[11px] leading-snug text-white/85"
                    >
                      {heroAnalytics.topFourLegend.map((seg) => (
                        <span
                          key={seg.key}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span
                            style={{ backgroundColor: seg.color }}
                            className="w-2 h-2 rounded-full shrink-0"
                          />
                          <span>{seg.label}</span>
                          <span className="font-mono text-white/70 tabular-nums">
                            {fmtINR(seg.amountCents)}
                          </span>
                        </span>
                      ))}

                      {heroAnalytics.remainingCount > 0 && (
                        <button
                          type="button"
                          data-testid="activity-more-categories"
                          onClick={() => {
                            triggerHaptic(6);
                            setBreakdownSheetOpen(true);
                          }}
                          className="min-h-[36px] inline-flex items-center gap-1 rounded-full bg-white/14 hover:bg-white/22 border border-white/25 px-3 text-[11px] font-medium text-white cursor-pointer transition-colors whitespace-nowrap"
                        >
                          +{heroAnalytics.remainingCount} {t.activity.moreCategories}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                heroPresentation.lowDataNote && (
                  <p
                    data-testid="activity-low-data-note"
                    className="pt-3 border-t border-white/10 text-xs text-white/75 leading-relaxed"
                  >
                    {heroPresentation.lowDataNote}
                  </p>
                )
              )}
            </>
          )}
        </TealFeatureCard>
      </motion.div>

      {/* Separate L2 WhiteCard 3-Stat Summary Strip directly beneath Hero */}
      <motion.div variants={STAGGER_ITEM}>
        <WhiteCard className="grid grid-cols-3 gap-2 py-4 px-4 divide-x divide-[var(--hairline-soft)]">
          <div className="min-w-0 pr-1">
            <p className="text-[11px] text-[var(--muted)] truncate">{t.activity.moneyIn}</p>
            <p className="font-mono text-sm font-semibold text-[var(--positive-ink)] tabular-nums mt-0.5">
              +{fmtINR(heroAnalytics.totalIncomeInHeroCents)}
            </p>
          </div>
          <div className="min-w-0 px-2.5">
            <p className="text-[11px] text-[var(--muted)] truncate">{t.activity.moneyOut}</p>
            <p className="font-mono text-sm font-semibold text-[var(--ink)] tabular-nums mt-0.5">
              -{fmtINR(heroAnalytics.totalSpentInHeroCents)}
            </p>
          </div>
          <div className="min-w-0 pl-2.5">
            <p className="text-[11px] text-[var(--muted)] truncate">{t.activity.saved}</p>
            <p className="font-mono text-sm font-semibold text-[var(--sage-ink)] tabular-nums mt-0.5">
              {fmtINR(heroAnalytics.totalSavedInHeroCents)}
            </p>
          </div>
        </WhiteCard>
      </motion.div>

      {/* Sticky Glass Search Field + Filter Bottom Sheet Trigger */}
      <motion.div variants={STAGGER_ITEM} className="sticky top-[68px] z-20 space-y-2">
        <GlassCard variant="shell" padded={false} className="p-1.5 flex items-center gap-2">
          <label className="relative flex-1 min-w-0 flex items-center">
            <span className="sr-only">{t.activity.searchPlaceholder}</span>
            <Search className="w-4 h-4 text-[var(--muted)] ml-3 shrink-0 pointer-events-none" />
            <input
              type="search"
              enterKeyHint="search"
              autoCapitalize="none"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.activity.searchPlaceholder}
              className="w-full min-w-0 min-h-[44px] pl-2.5 pr-2 bg-transparent text-[13px] text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="min-w-[44px] min-h-[44px] rounded-full hover:bg-[var(--ink)]/10 text-[var(--muted)] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </label>

          <Pill
            variant={activeFilterCount > 0 ? 'ink' : 'white'}
            size="md"
            icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
            onClick={() => setFilterSheetOpen(true)}
            className="min-h-[44px] px-3.5"
          >
            {activeFilterCount > 0 ? `${t.activity.filter} (${activeFilterCount})` : t.activity.filter}
          </Pill>
        </GlassCard>

        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 px-1">
            {filters.category !== 'all' && (
              <Chip
                variant="teal"
                label={`${t.categories[filters.category]} ×`}
                onClick={() => setFilters({ ...filters, category: 'all' })}
              />
            )}
            {filters.accountId !== 'all' && (
              <Chip
                variant="teal"
                label={`${accountMap.get(filters.accountId) || 'Account'} ×`}
                onClick={() => setFilters({ ...filters, accountId: 'all' })}
              />
            )}
            {filters.paymentMode !== 'all' && (
              <Chip
                variant="teal"
                label={`${MODE_LABEL[filters.paymentMode] || filters.paymentMode} ×`}
                onClick={() => setFilters({ ...filters, paymentMode: 'all' })}
              />
            )}
            {filters.dateRange !== 'all' && (
              <Chip
                variant="teal"
                label={`${filters.dateRange === '7d' ? 'Last 7 days' : 'This month'} ×`}
                onClick={() => setFilters({ ...filters, dateRange: 'all' })}
              />
            )}
            {filters.trustStatus !== 'all' && (
              <Chip
                variant="teal"
                label={`${TRUST_LABEL[filters.trustStatus]} ×`}
                onClick={() => setFilters({ ...filters, trustStatus: 'all' })}
              />
            )}
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_ACTIVITY_FILTERS)}
              className="text-xs font-medium text-[var(--sage-ink)] underline underline-offset-2 px-3 min-h-[44px] cursor-pointer"
            >
              {t.activity.reset}
            </button>
          </div>
        )}
      </motion.div>

      {/* Importing Skeleton Shimmer */}
      {isImporting && (
        <div className="space-y-3" aria-label="Importing transactions">
          <WhiteCard noPadding divideY>
            <Skeleton variant="row" />
            <Skeleton variant="row" />
            <Skeleton variant="row" />
          </WhiteCard>
        </div>
      )}

      {/* Day-Grouped Activity Stream */}
      {grouped.length === 0 ? (
        <motion.div variants={STAGGER_ITEM}>
          <EmptyState
            mood="thinking"
            title={t.activity.empty}
            description={t.activity.emptyDesc}
            actionLabel={query || activeFilterCount > 0 || filter !== 'all' ? t.activity.reset : undefined}
            onAction={
              query || activeFilterCount > 0 || filter !== 'all'
                ? () => {
                    setFilter('all');
                    setQuery('');
                    setFilters(DEFAULT_ACTIVITY_FILTERS);
                  }
                : undefined
            }
          />
        </motion.div>
      ) : (
        <div className="space-y-5">
          {grouped.map((group) => {
            const totalText =
              group.netCents > 0
                ? `+${fmtINR(group.netCents)}`
                : group.spentCents > 0
                  ? `-${fmtINR(group.spentCents)}`
                  : fmtINR(0);

            return (
              <section
                key={group.dateKey}
                className="space-y-2"
              >
                <div className="flex items-center justify-between gap-2 px-1">
                  <h2 className="text-xs font-medium text-[var(--muted)]">{group.label}</h2>
                  <span
                    className={`font-mono text-xs font-medium tabular-nums ${
                      group.netCents > 0 ? 'text-[var(--positive-ink)]' : 'text-[var(--ink)]'
                    }`}
                  >
                    {totalText}
                  </span>
                </div>

                <WhiteCard noPadding divideY>
                  {group.items.map((tx) => (
                    <SwipeableActivityRow
                      key={tx.id}
                      tx={tx}
                      categoryLabel={t.categories[tx.category]}
                      accountName={accountMap.get(tx.accountId) || 'Student Savings'}
                      isOpen={expandedId === tx.id}
                      onToggleExpand={() =>
                        setExpandedId((curr) => (curr === tx.id ? null : tx.id))
                      }
                      onReverse={onReverseTransaction}
                      onDismissPending={onDismissPending}
                      onVerify={onVerifyTransaction}
                      onChangeCategory={onChangeCategory}
                      onUpdateNote={onUpdateNote}
                      onSplit={onSplitTransaction}
                      t={t}
                    />
                  ))}
                </WhiteCard>
              </section>
            );
          })}
        </div>
      )}

      {/* Full Category Breakdown Sheet opened from "+N more" */}
      <CategoryBreakdownSheet
        open={breakdownSheetOpen}
        allCategories={heroAnalytics.allCategories}
        totalSpentCents={heroAnalytics.totalSpentInHeroCents}
        t={t}
        onSelectCategory={(cat) => setFilters((prev) => ({ ...prev, category: cat }))}
        onClose={() => setBreakdownSheetOpen(false)}
      />

      {/* Multi-Facet Filter Bottom Sheet */}
      <ActivityFilterSheet
        open={filterSheetOpen}
        filters={filters}
        accounts={workspace.accounts}
        t={t}
        onChange={setFilters}
        onReset={() => setFilters(DEFAULT_ACTIVITY_FILTERS)}
        onClose={() => setFilterSheetOpen(false)}
      />
    </motion.div>
  );
};
