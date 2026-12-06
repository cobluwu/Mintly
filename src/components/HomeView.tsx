import React, { useContext, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Bell,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Coins,
  Laptop,
  PiggyBank,
  Plus,
  RotateCcw,
  ScanLine,
  Users,
} from 'lucide-react';
import type {
  AllowanceRunwaySummary,
  BudgetStatus,
  ContextualNudge,
  MintlyWorkspaceState,
  MonthlyMoneyReport,
  Transaction,
} from '../shared/types';
import type { TranslationBundle } from '../shared/i18n';
import {
  computeTotalBalanceCents,
  computeVaultMetrics,
  computeWeeklySpendingSeries,
  fmtINR,
  formatActivityDayHeader,
  formatTimeIST12h,
} from '../shared/finance';
import {
  SPRING_BOUNCY,
  SPRING_GENTLE,
  STAGGER_CONTAINER,
  triggerHaptic,
} from '../shared/motion';
import {
  Chip,
  EmptyState,
  IconBadge,
  Pill,
  SectionHeader,
  SegmentedToggle,
  WhiteCard,
} from './ui';
import { HeaderNotificationsContext } from './ui/PageHeader';
import { CardCarousel, type CardControlState } from './CardCarousel';
import { PromoProgressCard } from './ui/PromoProgressCard';
import { TealChallengeCard } from './ui/TealChallengeCard';
import { AllowanceRunway } from './AllowanceRunway';
import { SpendingPulseChart } from './SpendingPulseChart';
import { CategoryGlyph } from './CategoryArt';
import { Mochi } from './brand/Mochi';
import { resolveMochiMood } from './brand/mochiLogic';
import {
  isZeroDataRunwayState,
  resolveHomeGreeting,
  resolveHomeHeaderSubtitle,
} from '../lib/homeDisplay';

interface HomeViewProps {
  workspace: MintlyWorkspaceState;
  runway: AllowanceRunwaySummary;
  budgets: BudgetStatus[];
  monthlyReport: MonthlyMoneyReport;
  nudges: ContextualNudge[];
  cardControls: Record<string, CardControlState>;
  recentMilestoneTitle?: string | null;
  t: TranslationBundle;
  onQuickAction: (action: 'scan' | 'expense' | 'income' | 'split' | 'request' | 'vault' | 'my_qr') => void;
  onOpenSettings: () => void;
  onOpenReport: () => void;
  onOpenRewards: () => void;
  onHandleNudge: (nudge: ContextualNudge) => void;
  onNavigateTab: (tab: 'activity' | 'plans' | 'circles' | 'coach') => void;
  onToggleCardFreeze: (accountId: string) => void;
  onChangeCardLimit: (accountId: string, nextLimitCents: number) => void;
  onReverseTransaction: (txId: string) => void;
}

const SwipeableActivityRow: React.FC<{
  tx: Transaction;
  categoryLabel: string;
  splitLabel: string;
  reverseLabel: string;
  savedLabel: string;
  onReverse: (id: string) => void;
  onSplit: () => void;
}> = ({ tx, categoryLabel, splitLabel, reverseLabel, savedLabel, onReverse, onSplit }) => {
  const [revealed, setRevealed] = useState(false);
  const canReverse = tx.status === 'posted';
  const isTransfer = tx.category === 'savings';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={SPRING_BOUNCY}
      className="relative overflow-hidden"
    >
      {/* Revealed Swipe Action Tray */}
      <div className="absolute inset-y-0 right-0 flex items-center gap-1.5 pr-3 bg-[var(--surface-tint)]">
        <Pill
          variant="sage-soft"
          size="sm"
          onClick={() => {
            setRevealed(false);
            onSplit();
          }}
        >
          {splitLabel}
        </Pill>
        {canReverse && (
          <Pill
            variant="danger"
            size="sm"
            aria-label={`${reverseLabel} ${tx.merchant}`}
            icon={<RotateCcw className="w-3 h-3" />}
            onClick={() => {
              triggerHaptic(14);
              setRevealed(false);
              onReverse(tx.id);
            }}
          >
            {reverseLabel}
          </Pill>
        )}
      </div>

      {/* Foreground Draggable Row */}
      <motion.div
        drag="x"
        dragConstraints={{ left: canReverse ? -128 : -68, right: 0 }}
        dragElastic={0.12}
        animate={{ x: revealed ? (canReverse ? -124 : -64) : 0 }}
        transition={SPRING_BOUNCY}
        onDragEnd={(_, info) => {
          if (info.offset.x < -44) {
            triggerHaptic(8);
            setRevealed(true);
          } else {
            setRevealed(false);
          }
        }}
        onClick={() => {
          if (revealed) setRevealed(false);
        }}
        className="relative z-10 flex items-center justify-between gap-3 py-3.5 px-4 bg-[var(--surface-l2)]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <CategoryGlyph category={tx.category} size={40} />
          <div className="min-w-0">
            <p className="text-sm font-medium text-[var(--ink)] truncate">{tx.merchant}</p>
            <p className="text-xs text-[var(--muted)] truncate">
              {categoryLabel}
              <span aria-hidden="true"> · </span>
              <span>{formatActivityDayHeader(tx.occurredAtUtc)}</span>
              <span aria-hidden="true"> · </span>
              <span className="whitespace-nowrap">{formatTimeIST12h(tx.occurredAtUtc)}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-col items-end gap-0.5 shrink-0">
          <span
            className={`text-sm font-medium tabular-nums ${
              tx.status === 'reversed'
                ? 'text-[var(--muted)] line-through'
                : isTransfer
                  ? 'text-[var(--muted)]'
                  : tx.type === 'income'
                    ? 'text-[var(--teal-900)] dark:text-[var(--sage-300)]'
                    : 'text-[var(--ink)]'
            }`}
          >
            {isTransfer ? '' : tx.type === 'income' ? '+' : '-'}
            {fmtINR(tx.amountCents)}
          </span>
          {tx.roundUpPaise ? (
            <Chip variant="sage" className="font-mono text-[10px] tabular-nums px-2 py-0.5">
              +{fmtINR(tx.roundUpPaise)} {savedLabel.toLowerCase()}
            </Chip>
          ) : null}
        </div>
      </motion.div>
    </motion.div>
  );
};

export const HomeView: React.FC<HomeViewProps> = ({
  workspace,
  runway,
  budgets,
  monthlyReport,
  nudges,
  cardControls,
  recentMilestoneTitle,
  t,
  onQuickAction,
  onOpenSettings,
  onOpenReport,
  onOpenRewards,
  onHandleNudge,
  onNavigateTab,
  onToggleCardFreeze,
  onChangeCardLimit,
  onReverseTransaction,
}) => {
  const [homeMode, setHomeMode] = useState<'overview' | 'budget'>('overview');
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const notificationsCtx = useContext(HeaderNotificationsContext);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => {
      const next = window.scrollY > 96;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const isHi = workspace.profile.language === 'hinglish';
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
        recentMilestoneTitle,
        nowUtcIso: nowIso,
      }).mood;
  const weeklySeries = computeWeeklySpendingSeries({
    transactions: workspace.transactions,
    nowUtcIso: nowIso,
  });

  const totalBalancePaise = computeTotalBalanceCents(workspace.accounts);
  const greetingTitle = resolveHomeGreeting({
    displayName: workspace.profile.displayName,
    language: workspace.profile.language,
    nowDate,
  });
  const primaryVault = workspace.vaults[0];
  const primaryVaultMetrics = primaryVault ? computeVaultMetrics(primaryVault, nowIso) : null;
  const featuredBudget = budgets[0];
  const recentTx = workspace.transactions.slice(0, 4);
  const unreadCount = notificationsCtx?.unreadCount ?? 0;

  const headerSubtitle = resolveHomeHeaderSubtitle({
    homeMode,
    isZeroData,
    runway,
    t,
    language: workspace.profile.language,
  });

  return (
    <motion.div
      variants={STAGGER_CONTAINER}
      initial="hidden"
      animate="show"
      className="space-y-5"
    >
      {/* Compact Sticky Blurred Top Bar on scroll */}
      <div
        aria-hidden={!scrolled}
        className={`fixed top-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-32px)] max-w-[398px] transition-[opacity,transform] duration-200 ease-out ${
          scrolled
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 -translate-y-3 pointer-events-none'
        }`}
      >
        <div className="rounded-full bg-white/75 dark:bg-[#102120]/85 backdrop-blur-xl border border-white/80 dark:border-white/14 shadow-[0_14px_32px_-12px_rgba(14,43,43,0.18)] pl-4 pr-1.5 py-1.5 flex items-center justify-between gap-2">
          <span className="font-display text-sm font-medium tracking-[-0.02em] text-[var(--ink)] truncate">
            {greetingTitle}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            {notificationsCtx && (
              <button
                type="button"
                tabIndex={scrolled ? 0 : -1}
                onClick={() => {
                  triggerHaptic(8);
                  notificationsCtx.onOpen();
                }}
                aria-label={
                  unreadCount > 0
                    ? `Open notifications (${unreadCount} unread)`
                    : 'Open notifications'
                }
                className="relative w-9 h-9 rounded-full bg-white/80 dark:bg-white/10 border border-white dark:border-white/15 flex items-center justify-center text-[var(--ink)] cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D94E3D] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              tabIndex={scrolled ? 0 : -1}
              onClick={() => {
                triggerHaptic(8);
                onOpenSettings();
              }}
              aria-label="Open workspace settings"
              className="w-9 h-9 rounded-full bg-white/85 dark:bg-[#122120]/85 border border-white dark:border-white/20 flex items-center justify-center overflow-hidden cursor-pointer"
            >
              <Mochi mood={mochiPoseMood} size={28} interactive={false} />
            </button>
          </div>
        </div>
      </div>

      {/* Renovated 2-Tier Home Header: Greeting + Compact Utility Cluster above Prominent Mode Toggle */}
      <header data-testid="home-header" className="space-y-3 pt-1">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5 pt-0.5">
            <h1
              data-testid="home-greeting-title"
              className="font-display text-[24px] sm:text-[26px] font-medium tracking-[-0.025em] leading-[1.15] text-[var(--ink)]"
            >
              {greetingTitle}
            </h1>
            <p className="text-[13px] text-[var(--muted)] leading-snug">
              {headerSubtitle}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-full bg-white/55 dark:bg-[#122120]/70 backdrop-blur-xl border border-white/75 dark:border-white/12 shadow-[0_8px_20px_-10px_rgba(14,43,43,0.16)] shrink-0">
            {notificationsCtx && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.93 }}
                transition={SPRING_BOUNCY}
                onClick={() => {
                  triggerHaptic(8);
                  notificationsCtx.onOpen();
                }}
                aria-label={
                  unreadCount > 0
                    ? `Open notifications (${unreadCount} unread)`
                    : 'Open notifications'
                }
                className="relative w-10 h-10 rounded-full hover:bg-white/80 dark:hover:bg-white/10 flex items-center justify-center text-[var(--ink)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[var(--teal-900)]"
              >
                <Bell className="w-[18px] h-[18px]" />
                {unreadCount > 0 && (
                  <span
                    data-testid="notifications-badge"
                    className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D94E3D] text-white text-[9.5px] font-bold flex items-center justify-center tabular-nums shadow-sm"
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </motion.button>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.93 }}
              transition={SPRING_BOUNCY}
              onClick={() => {
                triggerHaptic(8);
                onOpenSettings();
              }}
              aria-label="Open workspace settings"
              className="w-10 h-10 rounded-full bg-white/80 dark:bg-white/10 border border-white/90 dark:border-white/15 flex items-center justify-center overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--teal-900)]"
            >
              <Mochi mood={mochiPoseMood} size={32} interactive={false} />
            </motion.button>
          </div>
        </div>

        {/* Dedicated Prominent Segmented Toggle Row */}
        <div className="flex items-center">
          <SegmentedToggle
            layoutId="home-mode-pill"
            value={homeMode}
            onChange={setHomeMode}
            options={[
              { value: 'overview', label: t.home.overviewToggle },
              { value: 'budget', label: t.home.budgetToggle },
            ]}
          />
        </div>
      </header>

      <AnimatePresence initial={false} mode="popLayout">
        {homeMode === 'overview' ? (
          <motion.div
            key="home-overview"
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-5"
          >
            {/* Signature Glass Account Shell Carousel (unchanged visually) */}
            <CardCarousel
              accounts={workspace.accounts}
              cardControls={cardControls}
              holderName={workspace.profile.displayName}
              totalBalancePaise={totalBalancePaise}
              totalLabel={t.home.totalBalance}
              primaryActionLabel={t.home.addExpense}
              onPrimaryAction={() => onQuickAction('expense')}
              onOpenMyQr={() => onQuickAction('my_qr')}
              onToggleFreeze={onToggleCardFreeze}
              onChangeDailyLimit={onChangeCardLimit}
            />

            {/* Streamlined Lightweight Quick Actions (Scan, Add Expense, More overflow) */}
            <div aria-label={t.home.quickActions} className="space-y-2.5">
              <div className="grid grid-cols-[1fr_1.35fr_1fr] gap-2">
                <motion.button
                  type="button"
                  data-testid="home-scan-button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_BOUNCY}
                  onClick={() => {
                    triggerHaptic(8);
                    onQuickAction('scan');
                  }}
                  className="min-h-[48px] px-2.5 rounded-2xl bg-[var(--sage-100)]/85 hover:bg-[var(--sage-100)] dark:bg-[#142C2A] dark:hover:bg-[#193532] border border-[var(--teal-900)]/10 dark:border-white/12 text-[var(--teal-900)] dark:text-[var(--sage-300)] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
                >
                  <ScanLine className="w-4 h-4 shrink-0" />
                  <span>{isHi ? 'Scan' : 'Scan'}</span>
                </motion.button>

                <motion.button
                  type="button"
                  data-testid="home-quick-expense-button"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_BOUNCY}
                  onClick={() => {
                    triggerHaptic(8);
                    onQuickAction('expense');
                  }}
                  className="min-h-[48px] px-2.5 rounded-2xl bg-white/70 hover:bg-white/95 dark:bg-[#122120]/75 dark:hover:bg-[#172B29] border border-white/80 dark:border-white/12 text-[var(--ink)] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 text-[var(--teal-900)] dark:text-[var(--sage-300)] shrink-0" />
                  <span>{t.home.addExpense}</span>
                </motion.button>

                <motion.button
                  type="button"
                  data-testid="home-quick-more-button"
                  aria-expanded={moreActionsOpen}
                  aria-controls="home-more-actions-tray"
                  whileTap={{ scale: 0.97 }}
                  transition={SPRING_BOUNCY}
                  onClick={() => {
                    triggerHaptic(6);
                    setMoreActionsOpen((open) => !open);
                  }}
                  className={`min-h-[48px] px-2.5 rounded-2xl border flex items-center justify-center gap-1 text-xs font-medium cursor-pointer transition-colors whitespace-nowrap ${
                    moreActionsOpen
                      ? 'bg-white/95 dark:bg-[#172B29] border-[var(--teal-900)]/20 dark:border-white/20 text-[var(--ink)]'
                      : 'bg-white/55 hover:bg-white/85 dark:bg-[#122120]/60 dark:hover:bg-[#172B29] border-white/75 dark:border-white/10 text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span>{isHi ? 'Aur' : 'More'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 shrink-0 ${
                      moreActionsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </motion.button>
              </div>

              <AnimatePresence initial={false}>
                {moreActionsOpen && (
                  <motion.div
                    id="home-more-actions-tray"
                    data-testid="home-more-actions-tray"
                    initial={{ opacity: 0, height: 0, y: -4 }}
                    animate={{ opacity: 1, height: 'auto', y: 0 }}
                    exit={{ opacity: 0, height: 0, y: -4 }}
                    transition={SPRING_GENTLE}
                    className="overflow-hidden"
                  >
                    <div className="grid grid-cols-4 gap-2 pt-0.5">
                      {(
                        [
                          {
                            key: 'income',
                            label: t.home.addIncome,
                            icon: <ArrowDownLeft className="w-4 h-4 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />,
                          },
                          {
                            key: 'split',
                            label: t.home.splitBill,
                            icon: <Users className="w-4 h-4 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />,
                          },
                          {
                            key: 'request',
                            label: isHi ? 'Maango' : 'Request',
                            icon: <ArrowUpRight className="w-4 h-4 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />,
                          },
                          {
                            key: 'vault',
                            label: t.home.addVault,
                            icon: <PiggyBank className="w-4 h-4 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />,
                          },
                        ] as const
                      ).map((action) => (
                        <motion.button
                          key={action.key}
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          transition={SPRING_BOUNCY}
                          onClick={() => {
                            triggerHaptic(8);
                            setMoreActionsOpen(false);
                            onQuickAction(action.key);
                          }}
                          className="min-h-[54px] rounded-2xl px-2 py-2 bg-white/60 hover:bg-white/95 dark:bg-[#122120]/65 dark:hover:bg-[#172B29] border border-white/75 dark:border-white/10 text-[var(--ink)] flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
                        >
                          {action.icon}
                          <span className="truncate max-w-full">{action.label}</span>
                        </motion.button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* White Promo/Progress Card: Primary Goal Vault (Laptop Fund) */}
            {primaryVault && primaryVaultMetrics && (
              <PromoProgressCard
                icon={<Laptop className="w-4 h-4" />}
                title={primaryVault.title}
                description={t.home.laptopGoalDesc}
                progressLeft={`${fmtINR(primaryVault.savedCents)} / ${fmtINR(primaryVault.targetCents)}`}
                progressRight={`${primaryVaultMetrics.percent}% · ${primaryVaultMetrics.projectedDateLabel || `${runway.daysRemaining}d ${t.plans.leftSuffix}`}`}
                ratio={primaryVaultMetrics.percent / 100}
                actionLabel={`${t.home.boostPrefix} ${primaryVault.title}`}
                onAction={() => onQuickAction('vault')}
              />
            )}

            {/* Allowance Runway White Card (neutral getting-started state when zero-data) */}
            <AllowanceRunway
              runway={runway}
              currency="INR"
              recurring={workspace.recurring}
              t={t}
              onEditCycle={onOpenSettings}
              isZeroData={isZeroData}
              language={workspace.profile.language}
              onAddIncome={() => onQuickAction('income')}
              onAddExpense={() => onQuickAction('expense')}
            />

            {/* 7-Day Spending Pulse White Card */}
            <WhiteCard className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-medium tracking-[-0.02em] text-[var(--ink)]">
                  {t.home.weeklyPulse}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    onNavigateTab('plans');
                  }}
                  className="text-xs font-medium text-[var(--ink)] underline underline-offset-4 hover:text-[var(--teal-900)] cursor-pointer min-h-[44px] px-2 inline-flex items-center"
                >
                  {t.nav.plans}
                </button>
              </div>

              <SpendingPulseChart
                data={weeklySeries}
                currency="INR"
                dailyBudgetCents={runway.expectedDailyBudgetCents}
                selectedDayKey={selectedDayKey}
                onSelectDay={setSelectedDayKey}
              />

              <div className="pt-3 border-t border-[var(--hairline-soft)] space-y-2">
                {budgets.slice(0, 2).map((b) => {
                  const pct = Math.min(100, Math.round(b.utilizationRatio * 100));
                  return (
                    <div
                      key={b.budget.id}
                      className="flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="text-[var(--ink)] font-medium truncate">
                        {t.categories[b.budget.category]}
                      </span>
                      <span className="text-[var(--muted)] tabular-nums shrink-0">
                        {fmtINR(b.spentCents)} / {fmtINR(b.budget.limitCents)} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </WhiteCard>

            {/* Recent Activity Stream with Hairline Dividers & View All */}
            <section className="space-y-3">
              <SectionHeader
                title={t.nav.activity}
                actionLabel={t.home.viewAll}
                onAction={() => onNavigateTab('activity')}
              />

              {recentTx.length === 0 ? (
                <EmptyState
                  mood="chill"
                  title={
                    workspace.profile.language === 'hinglish'
                      ? 'Abhi tak koi kharcha nahi'
                      : 'No activity yet'
                  }
                  description={
                    workspace.profile.language === 'hinglish'
                      ? 'Pehla chai ya canteen expense log karo.'
                      : 'Log your first campus spend to start tracking.'
                  }
                  actionLabel={t.home.addExpense}
                  onAction={() => onQuickAction('expense')}
                />
              ) : (
                <WhiteCard noPadding divideY>
                  <AnimatePresence initial={false}>
                    {recentTx.map((tx) => (
                      <SwipeableActivityRow
                        key={tx.id}
                        tx={tx}
                        categoryLabel={t.categories[tx.category]}
                        splitLabel={t.home.splitBill}
                        reverseLabel={t.activity.reverse}
                        savedLabel={t.activity.saved}
                        onReverse={onReverseTransaction}
                        onSplit={() => onQuickAction('split')}
                      />
                    ))}
                  </AnimatePresence>
                </WhiteCard>
              )}
            </section>
          </motion.div>
        ) : (
          <motion.div
            key="home-budget"
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 8 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-5"
          >
            {featuredBudget && (
              <TealChallengeCard
                title={`${t.categories[featuredBudget.budget.category]} ${t.home.challengeSuffix}`}
                spentCents={featuredBudget.spentCents}
                limitCents={featuredBudget.budget.limitCents}
                currency="INR"
                streakTitle={t.home.streakDayLabel}
                ctaLabel={t.home.viewPlanDetails}
                onCtaClick={() => onNavigateTab('plans')}
              />
            )}

            {/* Quick Budget Tools: Monthly Report + Mint Coins */}
            <div className="grid grid-cols-2 gap-2.5">
              <WhiteCard
                onClick={onOpenReport}
                className="p-3.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[var(--muted)] truncate">
                    {t.extras.moneyReport}
                  </p>
                  <p className="font-mono text-sm font-semibold text-[var(--ink)] tabular-nums mt-0.5">
                    {monthlyReport.deltaPercent > 0 ? '+' : ''}
                    {monthlyReport.deltaPercent}% MoM
                  </p>
                </div>
                <IconBadge
                  icon={<BarChart3 className="w-4 h-4" />}
                  tone="sage"
                  size="sm"
                  shape="circle"
                />
              </WhiteCard>

              <WhiteCard
                onClick={onOpenRewards}
                className="p-3.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-[var(--muted)] truncate">
                    {t.extras.mintCoins}
                  </p>
                  <p className="font-mono text-sm font-semibold text-[var(--ink)] tabular-nums mt-0.5">
                    {workspace.rewards?.coins ?? 0} Coins
                  </p>
                </div>
                <IconBadge
                  icon={<Coins className="w-4 h-4" />}
                  tone="cream"
                  size="sm"
                  shape="circle"
                />
              </WhiteCard>
            </div>

            <AllowanceRunway
              runway={runway}
              currency="INR"
              recurring={workspace.recurring}
              t={t}
              onEditCycle={onOpenSettings}
              isZeroData={isZeroData}
              language={workspace.profile.language}
              onAddIncome={() => onQuickAction('income')}
              onAddExpense={() => onQuickAction('expense')}
            />

            {/* Contextual Indian Campus Calendar Nudges */}
            {nudges.length > 0 && (
              <WhiteCard className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-[var(--sage-ink)]" />
                    <h2 className="text-sm font-medium text-[var(--ink)]">
                      {t.extras.campusNudges}
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--muted)]">
                    {nudges.length} {t.plans.activeNudges}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {nudges.map((nudge) => (
                    <div
                      key={nudge.id}
                      className="rounded-2xl bg-[var(--surface-tint)] border border-[var(--hairline-soft)] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-xs font-semibold text-[var(--ink)]">{nudge.title}</p>
                        <p className="text-[11px] text-[var(--muted)] leading-relaxed">{nudge.body}</p>
                      </div>
                      <Pill
                        variant={nudge.kind === 'fee' ? 'ink' : 'ghost'}
                        size="sm"
                        onClick={() => onHandleNudge(nudge)}
                        className="min-h-[44px] px-3.5 text-xs"
                      >
                        <span>{nudge.actionLabel}</span>
                        <ChevronRight className="w-3 h-3" />
                      </Pill>
                    </div>
                  ))}
                </div>
              </WhiteCard>
            )}

            <WhiteCard className="space-y-4">
              <SectionHeader
                title={t.home.categoryBudgets}
                actionLabel={t.home.viewAll}
                onAction={() => onNavigateTab('plans')}
                className="px-0"
              />

              <div className="space-y-3.5">
                {budgets.map((b) => {
                  const pct = Math.min(100, Math.round(b.utilizationRatio * 100));
                  const barColor =
                    b.utilizationRatio >= 1
                      ? 'var(--coral)'
                      : b.utilizationRatio >= 0.75
                        ? 'var(--amber)'
                        : 'var(--sage-ink)';
                  return (
                    <div key={b.budget.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--ink)]">
                          {t.categories[b.budget.category]}
                        </span>
                        <span className="text-[var(--muted)] tabular-nums">
                          {fmtINR(b.spentCents)} / {fmtINR(b.budget.limitCents)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--surface-track)] overflow-hidden">
                        <div
                          style={{ width: `${pct}%`, backgroundColor: barColor }}
                          className="h-full rounded-full transition-all"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </WhiteCard>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
