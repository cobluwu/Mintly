import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, ChevronRight, Coins, Pencil, Plus, Sparkles, X } from 'lucide-react';
import type {
  AllowanceRunwaySummary,
  BudgetStatus,
  ContextualNudge,
  MintlyWorkspaceState,
} from '../shared/types';
import type { TranslationBundle } from '../shared/i18n';
import {
  computeVaultMetrics,
  fmtINR,
  formatDateDDMMM,
} from '../shared/finance';
import {
  SPRING_BOUNCY,
  SPRING_GENTLE,
  STAGGER_CONTAINER,
  STAGGER_ITEM,
  triggerHaptic,
} from '../shared/motion';
import { validatePositiveAmountInline } from '../lib/offlineQueue';
import { CategoryGlyph } from './CategoryArt';
import { isZeroDataRunwayState } from '../lib/homeDisplay';
import { Mochi } from './brand/Mochi';
import { resolveMochiMood } from './brand/mochiLogic';
import {
  Chip,
  EmptyState,
  IconBadge,
  PageHeader,
  Pill,
  SectionHeader,
  StatBlock,
  TealFeatureCard,
  WhiteCard,
} from './ui';
import vaultLaptopArt from '../assets/images/vault_laptop_art_1794665749801.jpg';
import vaultTripArt from '../assets/images/vault_trip_art_1794665750954.jpg';
import vaultEmergencyArt from '../assets/images/mintly_mascot_celebrate_1794665748967.jpg';

interface PlansViewProps {
  workspace: MintlyWorkspaceState;
  runway: AllowanceRunwaySummary;
  budgets: BudgetStatus[];
  nudges?: ContextualNudge[];
  t: TranslationBundle;
  onOpenSettings: () => void;
  onContributeVault: (vaultId: string) => void;
  onUpdateBudgetLimit?: (budgetId: string, limitCents: number) => void;
  onToggleRoundUps: (enabled: boolean, targetVaultId?: string) => void;
  onHandleNudge?: (nudge: ContextualNudge) => void;
}

const VAULT_ART: Record<'laptop' | 'trip' | 'emergency', string> = {
  laptop: vaultLaptopArt,
  trip: vaultTripArt,
  emergency: vaultEmergencyArt,
};

const SwipeableBudgetCard: React.FC<{
  item: BudgetStatus;
  categoryLabel: string;
  ofTargetLabel: string;
  leftSuffix: string;
  overPlanSuffix: string;
  isHinglish: boolean;
  onUpdateLimit?: (budgetId: string, limitCents: number) => void;
}> = ({
  item,
  categoryLabel,
  ofTargetLabel,
  leftSuffix,
  overPlanSuffix,
  isHinglish,
  onUpdateLimit,
}) => {
  const [revealed, setRevealed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [limitRaw, setLimitRaw] = useState(() =>
    String(Math.round(item.budget.limitCents / 100))
  );
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editing) {
      setLimitRaw(String(Math.round(item.budget.limitCents / 100)));
    }
  }, [item.budget.limitCents, editing]);

  useEffect(() => {
    if (!editing) return;
    const raf = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [editing]);

  const validation = validatePositiveAmountInline(limitRaw, {
    maxRupees: 200000,
    isHinglish,
  });

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validation.valid || validation.paise < 10000 || !onUpdateLimit) return;
    triggerHaptic(10);
    onUpdateLimit(item.budget.id, validation.paise);
    setEditing(false);
    setRevealed(false);
  };

  const pct = Math.min(100, Math.round(item.utilizationRatio * 100));
  const radius = 32;
  const circ = 2 * Math.PI * radius;
  const dashOffset = circ * (1 - pct / 100);
  const strokeColor =
    item.status === 'exceeded'
      ? 'var(--coral)'
      : item.status === 'warning'
        ? 'var(--amber)'
        : 'var(--teal-900)';

  return (
    <motion.div
      variants={STAGGER_ITEM}
      data-testid={`budget-card-${item.budget.category}`}
      className="relative overflow-hidden rounded-[26px]"
    >
      {/* Revealed Swipe Action Tray (consistent with Activity swipe-left reveal) */}
      {onUpdateLimit && !editing && (
        <div className="absolute inset-y-0 right-0 flex items-center pr-4 bg-[var(--surface-tint)] rounded-r-[26px]">
          <Pill
            variant="ink"
            size="sm"
            data-testid={`budget-swipe-edit-${item.budget.category}`}
            icon={<Pencil className="w-3.5 h-3.5" />}
            onClick={() => {
              triggerHaptic(8);
              setRevealed(false);
              setEditing(true);
            }}
          >
            {isHinglish ? 'Edit' : 'Edit'}
          </Pill>
        </div>
      )}

      <motion.div
        drag={onUpdateLimit && !editing ? 'x' : false}
        dragConstraints={{ left: -96, right: 0 }}
        dragElastic={0.12}
        animate={{ x: revealed && !editing ? -92 : 0 }}
        transition={SPRING_BOUNCY}
        onDragEnd={(_, info) => {
          if (info.offset.x < -38) {
            triggerHaptic(8);
            setRevealed(true);
          } else {
            setRevealed(false);
          }
        }}
        onClick={() => {
          if (revealed) setRevealed(false);
        }}
        className="relative z-10"
      >
        <WhiteCard className="space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex items-center gap-2.5 min-w-0">
                <CategoryGlyph category={item.budget.category} size={38} />
                <h3
                  title={categoryLabel}
                  className="font-display text-base font-medium tracking-[-0.01em] text-[var(--ink)] line-clamp-2"
                >
                  {categoryLabel}
                </h3>
              </div>

              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="font-mono text-lg font-semibold text-[var(--ink)] tabular-nums">
                  {fmtINR(item.spentCents)}
                </span>
                <span className="text-xs text-[var(--muted)] font-mono tabular-nums">
                  {ofTargetLabel} {fmtINR(item.budget.limitCents)}
                </span>
              </div>

              <div>
                <Chip
                  variant={
                    item.status === 'exceeded'
                      ? 'coral'
                      : item.status === 'warning'
                        ? 'amber'
                        : 'sage'
                  }
                >
                  {item.remainingCents >= 0
                    ? `${fmtINR(item.remainingCents)} ${leftSuffix}`
                    : `${fmtINR(Math.abs(item.remainingCents))} ${overPlanSuffix}`}
                </Chip>
              </div>
            </div>

            {/* Calm Light-Mode Radial Progress Ring */}
            <div className="relative w-[76px] h-[76px] shrink-0 flex items-center justify-center">
              <svg width="76" height="76" viewBox="0 0 76 76" className="-rotate-90">
                <circle
                  cx="38"
                  cy="38"
                  r={radius}
                  fill="none"
                  stroke="var(--surface-track)"
                  strokeWidth="7.5"
                />
                <motion.circle
                  cx="38"
                  cy="38"
                  r={radius}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="7.5"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  initial={{ strokeDashoffset: circ }}
                  animate={{ strokeDashoffset: dashOffset }}
                  transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
              <span className="absolute font-mono text-xs font-semibold text-[var(--ink)] tabular-nums">
                {pct}%
              </span>
            </div>
          </div>

          {editing && (
            <form
              onSubmit={handleSave}
              data-testid={`budget-edit-form-${item.budget.category}`}
              className="pt-3 border-t border-[var(--hairline-soft)] space-y-2"
            >
              <div className="flex items-center gap-2">
                <label className="flex-1 min-w-0">
                  <span className="sr-only">Monthly limit for {categoryLabel}</span>
                  <div className="flex items-center rounded-2xl bg-[var(--surface-subtle)] border border-[var(--ink)]/14 px-3 min-h-[42px] focus-within:border-[var(--teal-900)]">
                    <span className="font-mono text-sm text-[var(--muted)] mr-1">₹</span>
                    <input
                      ref={inputRef}
                      type="text"
                      autoFocus
                      inputMode="decimal"
                      enterKeyHint="done"
                      data-testid={`budget-edit-input-${item.budget.category}`}
                      value={limitRaw}
                      onChange={(e) => setLimitRaw(e.target.value)}
                      placeholder="1500"
                      className="w-full bg-transparent font-mono text-sm font-medium text-[var(--ink)] focus:outline-none tabular-nums"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={!validation.valid || validation.paise < 10000}
                  data-testid={`budget-edit-save-${item.budget.category}`}
                  aria-label="Save budget limit"
                  className="min-h-[42px] px-3.5 rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] disabled:opacity-45 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isHinglish ? 'Save' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  aria-label="Cancel budget edit"
                  className="w-10 h-10 rounded-full bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {validation.message ? (
                <p className="text-[11px] text-[var(--coral-ink)]" role="alert">
                  {validation.message}
                </p>
              ) : validation.valid && validation.paise < 10000 ? (
                <p className="text-[11px] text-[var(--coral-ink)]" role="alert">
                  {isHinglish ? 'Kam se kam ₹100 limit rakho' : 'Minimum limit is ₹100'}
                </p>
              ) : null}
            </form>
          )}
        </WhiteCard>
      </motion.div>
    </motion.div>
  );
};

export const PlansView: React.FC<PlansViewProps> = ({
  workspace,
  runway,
  budgets,
  nudges = [],
  t,
  onOpenSettings,
  onContributeVault,
  onUpdateBudgetLimit,
  onToggleRoundUps,
  onHandleNudge,
}) => {
  const [tab, setTab] = useState<'budgets' | 'vaults'>('budgets');
  const [activeNudgeIdx, setActiveNudgeIdx] = useState(0);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const nowIso = new Date().toISOString();
  const isHi = workspace.profile.language === 'hinglish';

  const roundUp = workspace.roundUp ?? {
    enabled: false,
    targetVaultId: workspace.vaults[0]?.id ?? 'vault_goa',
    monthlySavedCents: 0,
  };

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
        nowUtcIso: nowIso,
      }).mood;

  const summary = useMemo(() => {
    const totalBudgetSpent = budgets.reduce((s, b) => s + b.spentCents, 0);
    const totalBudgetLimit = budgets.reduce((s, b) => s + b.budget.limitCents, 0);
    const healthyBudgets = budgets.filter((b) => b.status === 'healthy').length;
    const budgetRatio = totalBudgetLimit > 0 ? totalBudgetSpent / totalBudgetLimit : 0;

    const totalVaultSaved = workspace.vaults.reduce((s, v) => s + v.savedCents, 0);
    const totalVaultTarget = workspace.vaults.reduce((s, v) => s + v.targetCents, 0);
    const totalWeeklyAuto = workspace.vaults.reduce((s, v) => s + v.weeklyAutoCents, 0);
    const vaultPercent =
      totalVaultTarget > 0 ? Math.min(100, Math.round((totalVaultSaved / totalVaultTarget) * 100)) : 0;

    return {
      totalBudgetSpent,
      totalBudgetLimit,
      budgetRemaining: Math.max(0, totalBudgetLimit - totalBudgetSpent),
      budgetPct: Math.min(100, Math.round(budgetRatio * 100)),
      healthyBudgets,
      totalVaultSaved,
      totalVaultTarget,
      totalWeeklyAuto,
      vaultPercent,
    };
  }, [budgets, workspace.vaults]);

  const heroRingRadius = 46;
  const heroRingCirc = 2 * Math.PI * heroRingRadius;
  const heroRingOffset = heroRingCirc * (1 - summary.budgetPct / 100);

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || nudges.length <= 1) return;
    const stepWidth = el.clientWidth * 0.85 + 12;
    const idx = Math.min(
      nudges.length - 1,
      Math.max(0, Math.round(el.scrollLeft / Math.max(1, stepWidth)))
    );
    setActiveNudgeIdx(idx);
  };

  const scrollToNudge = (idx: number) => {
    const el = carouselRef.current;
    if (!el) return;
    const stepWidth = el.clientWidth * 0.85 + 12;
    el.scrollTo({ left: idx * stepWidth, behavior: 'smooth' });
    setActiveNudgeIdx(idx);
  };

  const renderNudgeCard = (nudge: ContextualNudge, isCarouselCard: boolean) => {
    const isUrgentFee = nudge.kind === 'fee';
    return (
      <div
        key={nudge.id}
        data-testid={`nudge-card-${nudge.kind}`}
        className={`${
          isCarouselCard ? 'w-[85%] shrink-0 snap-start' : 'w-full'
        } mintly-elevation-l2 rounded-[22px] p-5 flex flex-col justify-between gap-3`}
      >
        <div className="space-y-1 min-w-0">
          <p className="text-[14px] font-semibold text-[var(--ink)] leading-snug">
            {nudge.title}
          </p>
          <p className="text-[13px] text-[var(--muted)] leading-relaxed">
            {nudge.body}
          </p>
        </div>

        {onHandleNudge && (
          <div className="flex items-center justify-start pt-0.5">
            {isUrgentFee ? (
              <Pill
                variant="ink"
                size="sm"
                onClick={() => onHandleNudge(nudge)}
                className="min-h-[44px] px-4 text-xs"
              >
                <span>{nudge.actionLabel}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Pill>
            ) : (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onHandleNudge(nudge);
                }}
                className="min-h-[44px] px-1 -ml-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--teal-900)] dark:text-[var(--sage-300)] hover:underline underline-offset-4 cursor-pointer"
              >
                <span>{nudge.actionLabel}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const totalLimitCaption = isHi
    ? `${fmtINR(summary.totalBudgetLimit)} mein se`
    : `of ${fmtINR(summary.totalBudgetLimit)}`;

  const totalVaultTargetCaption = isHi
    ? `${fmtINR(summary.totalVaultTarget)} mein se`
    : `of ${fmtINR(summary.totalVaultTarget)}`;

  return (
    <motion.div
      variants={STAGGER_CONTAINER}
      initial="hidden"
      animate="show"
      className="space-y-8 pb-4"
    >
      {/* Shared PageHeader — no redundant subtitle echoing the hero card */}
      <PageHeader
        layoutId="plans-mode-toggle"
        title={t.plans.title}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'budgets', label: t.plans.plansToggle },
          { value: 'vaults', label: t.plans.vaultsToggle },
        ]}
        mochiMood={mochiPoseMood}
        onAvatarClick={onOpenSettings}
      />

      {tab === 'budgets' ? (
        <div className="space-y-8">
          {/* Clean Teal Hero: ring + ONE actionable headline number ("₹X left" + small "of ₹Y") + status badge */}
          <motion.div variants={STAGGER_ITEM}>
            <TealFeatureCard
              ariaLabel="Monthly budget summary"
              clean
              noPadding
            >
              <div className="px-6 py-6 flex items-center gap-5">
                {/* Large Animated Radial Ring */}
                <div
                  data-testid="plans-hero-ring"
                  className="relative w-[104px] h-[104px] shrink-0 flex items-center justify-center"
                >
                  <svg width="104" height="104" viewBox="0 0 108 108" className="-rotate-90">
                    <defs>
                      <linearGradient id="plansRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#A9D6B8" />
                        <stop offset="100%" stopColor="#FFFFFF" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="54"
                      cy="54"
                      r={heroRingRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.14)"
                      strokeWidth="9.5"
                    />
                    <motion.circle
                      cx="54"
                      cy="54"
                      r={heroRingRadius}
                      fill="none"
                      stroke="url(#plansRingGrad)"
                      strokeWidth="9.5"
                      strokeLinecap="round"
                      strokeDasharray={heroRingCirc}
                      initial={{ strokeDashoffset: heroRingCirc }}
                      animate={{ strokeDashoffset: heroRingOffset }}
                      transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-display text-2xl font-medium tracking-[-0.02em] text-white tabular-nums leading-none">
                      {summary.budgetPct}%
                    </span>
                    <span className="text-[10px] text-white/70 mt-1 leading-none">
                      {t.plans.usedLabel}
                    </span>
                  </div>
                </div>

                {/* One actionable headline number + small limit caption + category on-track badge */}
                <div className="flex-1 min-w-0 space-y-2.5">
                  <div>
                    <span
                      data-testid="plans-hero-ontrack-badge"
                      className="inline-flex items-center rounded-full px-2.5 py-0.5 bg-[var(--sage-300)]/18 border border-[var(--sage-300)]/32 text-[#DDEFE3] text-[11px] font-medium"
                    >
                      {summary.healthyBudgets}/{budgets.length} {t.plans.onTrackSuffix}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <p
                      data-testid="plans-hero-remaining"
                      className="flex items-baseline gap-1.5 flex-wrap"
                    >
                      <span className="font-display text-[32px] font-medium tracking-[-0.03em] text-white tabular-nums leading-none">
                        {fmtINR(summary.budgetRemaining)}
                      </span>
                      <span className="text-sm font-medium text-white/75">
                        {t.plans.leftSuffix}
                      </span>
                    </p>
                    <p
                      data-testid="plans-hero-limit-caption"
                      className="text-xs text-white/60 font-mono tabular-nums"
                    >
                      {totalLimitCaption}
                    </p>
                  </div>
                </div>
              </div>
            </TealFeatureCard>
          </motion.div>

          {/* Campus Calendar: plain card directly under hero when 1 item; snapping carousel + dots only for 2+ */}
          {nudges.length === 1 && (
            <motion.div variants={STAGGER_ITEM} data-testid="plans-single-nudge">
              {renderNudgeCard(nudges[0], false)}
            </motion.div>
          )}

          {nudges.length > 1 && (
            <motion.section variants={STAGGER_ITEM} className="space-y-3" aria-label={t.extras.campusNudges}>
              <SectionHeader
                title={t.extras.campusNudges}
                rightSlot={
                  <span className="text-xs font-mono text-[var(--muted)] tabular-nums">
                    {activeNudgeIdx + 1}/{nudges.length}
                  </span>
                }
              />

              <div
                ref={carouselRef}
                onScroll={handleCarouselScroll}
                aria-label={t.extras.campusNudges}
                data-testid="plans-nudge-carousel"
                className="flex gap-3 overflow-x-auto snap-x snap-mandatory mintly-no-scrollbar -mx-5 px-5 py-0.5"
              >
                {nudges.map((nudge) => renderNudgeCard(nudge, true))}
              </div>

              <div
                className="flex items-center justify-center gap-0"
                role="tablist"
                aria-label="Campus nudge pages"
              >
                {nudges.map((nudge, idx) => {
                  const active = idx === activeNudgeIdx;
                  return (
                    <button
                      key={nudge.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`Show nudge ${idx + 1}: ${nudge.title}`}
                      onClick={() => {
                        triggerHaptic(6);
                        scrollToNudge(idx);
                      }}
                      className="min-w-[44px] min-h-[44px] -mx-1.5 flex items-center justify-center cursor-pointer"
                    >
                      <span
                        className={`h-1.5 rounded-full transition-all duration-200 ${
                          active
                            ? 'w-5 bg-[var(--teal-900)] dark:bg-[var(--sage-300)]'
                            : 'w-1.5 bg-[var(--ink)]/20'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </motion.section>
          )}

          {/* Monthly Budgets (untouched three-signal card layout: spent/limit, remaining chip, ring %) */}
          <section className="space-y-3" data-testid="plans-monthly-budgets">
            <SectionHeader title={t.plans.monthlyPlans} />
            {budgets.length === 0 ? (
              <EmptyState
                title="No spending plans yet"
                description="Your category budgets will appear here once configured."
                mood="thinking"
              />
            ) : (
              <div className="grid grid-cols-1 gap-3.5">
                {budgets.map((item) => (
                  <SwipeableBudgetCard
                    key={item.budget.id}
                    item={item}
                    categoryLabel={t.categories[item.budget.category]}
                    ofTargetLabel={t.plans.ofTarget}
                    leftSuffix={t.plans.leftSuffix}
                    overPlanSuffix={t.plans.overPlanSuffix}
                    isHinglish={isHi}
                    onUpdateLimit={onUpdateBudgetLimit}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Clean Teal Hero: Saved amount + subtle target caption + funded badge + auto-pace */}
          <motion.div variants={STAGGER_ITEM}>
            <TealFeatureCard
              ariaLabel="Savings vaults summary"
              clean
              noPadding
            >
              <div className="px-6 py-6 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-[13px] font-medium text-white/75">
                      {isHi
                        ? `${workspace.vaults.length} vaults mein bachat`
                        : `Saved across ${workspace.vaults.length} ${workspace.vaults.length === 1 ? 'vault' : 'vaults'}`}
                    </p>
                    <StatBlock
                      label=""
                      valueCents={summary.totalVaultSaved}
                      tone="dark"
                      size="lg"
                      className="[&>p:first-child]:hidden"
                    />
                    {summary.totalVaultTarget > 0 && (
                      <p className="text-xs font-mono text-white/60 tabular-nums">
                        {totalVaultTargetCaption}
                      </p>
                    )}
                  </div>

                  {workspace.vaults.length > 0 && summary.totalVaultTarget > 0 && (
                    <span className="rounded-full px-2.5 py-0.5 bg-[var(--sage-300)]/18 border border-[var(--sage-300)]/32 text-[#DDEFE3] text-[11px] font-mono font-medium shrink-0 tabular-nums">
                      {summary.vaultPercent}% {t.plans.fundedSuffix}
                    </span>
                  )}
                </div>

                {workspace.vaults.length > 0 && summary.totalVaultTarget > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-white/75">
                      <span className="font-medium">
                        {isHi ? 'Kul goal progress' : 'Overall goal progress'}
                      </span>
                      <span className="font-mono tabular-nums text-white/80">
                        +{fmtINR(summary.totalWeeklyAuto)}/wk {t.plans.autoPaceSuffix}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={isHi ? 'Kul goal progress' : 'Overall goal progress'}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={summary.vaultPercent}
                      className="h-2 rounded-full bg-white/12 overflow-hidden"
                    >
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{
                          width: `${summary.vaultPercent > 0 ? Math.max(4, summary.vaultPercent) : 0}%`,
                        }}
                        transition={SPRING_GENTLE}
                        className="h-full rounded-full bg-gradient-to-r from-[var(--sage-300)] to-white"
                      />
                    </div>
                  </div>
                ) : (
                  <p className="pt-3 border-t border-white/10 text-xs text-white/75 leading-relaxed">
                    {isHi
                      ? 'Goal progress track karne ke liye apna pehla savings vault banao.'
                      : 'Create a savings vault to track your goal progress and weekly auto-pace.'}
                  </p>
                )}
              </div>
            </TealFeatureCard>
          </motion.div>

          {/* ₹10 Auto Round-Ups — concise single subtitle, no duplicate target mention or chip pill */}
          <motion.div variants={STAGGER_ITEM}>
            <WhiteCard ariaLabel={t.plans.roundUpTitle} className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <IconBadge
                    icon={<Coins className="w-4 h-4" />}
                    tone="sage"
                    size="md"
                    shape="circle"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <h2 className="font-display text-sm font-medium text-[var(--ink)]">
                      {t.plans.roundUpTitle}
                    </h2>
                    <p className="text-xs text-[var(--muted)] font-mono tabular-nums">
                      {isHi
                        ? `+${fmtINR(roundUp.monthlySavedCents)} is mahine bache`
                        : `+${fmtINR(roundUp.monthlySavedCents)} saved this month`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={roundUp.enabled}
                  aria-label="Toggle ₹10 Auto Round-Ups"
                  onClick={() => {
                    triggerHaptic(10);
                    onToggleRoundUps(!roundUp.enabled, roundUp.targetVaultId);
                  }}
                  className={`relative w-12 h-7 rounded-full transition-colors shrink-0 cursor-pointer flex items-center px-1 ${
                    roundUp.enabled ? 'bg-[var(--teal-900)]' : 'bg-[var(--surface-track)]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                      roundUp.enabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="pt-3 border-t border-[var(--hairline-soft)]">
                <label className="flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                  <span className="shrink-0">{t.plans.roundUpSaveTo}</span>
                  <select
                    aria-label="Round-up destination vault"
                    value={roundUp.targetVaultId}
                    onChange={(e) => {
                      triggerHaptic(6);
                      onToggleRoundUps(roundUp.enabled, e.target.value);
                    }}
                    className="min-h-[44px] px-3 rounded-full bg-[var(--surface-subtle)] border border-[var(--ink)]/12 text-[var(--ink)] text-xs font-medium focus:outline-none focus:border-[var(--teal-900)] cursor-pointer"
                  >
                    {workspace.vaults.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </WhiteCard>
          </motion.div>

          {/* Savings Vault Cards */}
          <section className="space-y-3">
            <SectionHeader title={t.plans.vaults} />
            {workspace.vaults.length === 0 ? (
              <EmptyState
                mood="happy"
                title={isHi ? 'Abhi koi vault nahi hai' : 'No savings vaults yet'}
                description={
                  isHi
                    ? 'Laptop, Goa trip, ya emergency ke liye ek chhota goal shuru karo.'
                    : 'Start a savings vault for your laptop, trip, or emergency cushion.'
                }
                actionLabel={isHi ? 'Setup Kholo' : 'Open Setup'}
                onAction={onOpenSettings}
              />
            ) : (
            <div className="grid grid-cols-1 gap-4">
              {workspace.vaults.map((vault) => {
                const metrics = computeVaultMetrics(vault, nowIso);
                const isDone = metrics.percent >= 100;
                const isRoundUpTarget = roundUp.enabled && roundUp.targetVaultId === vault.id;

                return (
                  <motion.div key={vault.id} variants={STAGGER_ITEM}>
                    <WhiteCard noPadding className="overflow-hidden flex flex-col">
                      <div className="relative h-40 bg-[var(--teal-900)] overflow-hidden">
                        <img
                          src={VAULT_ART[vault.artworkKey] || VAULT_ART.emergency}
                          alt={vault.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0B3B3A]/92 via-[#0B3B3A]/28 to-transparent" />
                        {isRoundUpTarget && (
                          <div className="absolute top-3 right-4">
                            <span className="px-2.5 py-1 rounded-full bg-[var(--sage-300)] text-[#0E2B2B] text-[10px] font-semibold shadow-sm">
                              ₹10 Round-Ups
                            </span>
                          </div>
                        )}
                        <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-display text-xl font-medium tracking-[-0.02em] text-white line-clamp-2">
                              {vault.title}
                            </h3>
                            <p className="text-xs font-mono text-white/80 tabular-nums">
                              {isDone
                                ? t.plans.completed
                                : metrics.projectedDateLabel
                                  ? `Est. ${metrics.projectedDateLabel} (~${metrics.estimatedWeeks}w)`
                                  : vault.targetDateIso
                                    ? `Target ${formatDateDDMMM(vault.targetDateIso)}`
                                    : 'Flexible pace'}
                            </p>
                          </div>
                          <span className="font-mono text-lg font-semibold text-[var(--sage-300)] tabular-nums shrink-0">
                            {metrics.percent}%
                          </span>
                        </div>
                      </div>

                      <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                        <div className="space-y-2.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-mono text-2xl font-semibold text-[var(--ink)] tabular-nums">
                              {fmtINR(vault.savedCents)}
                            </span>
                            <span className="font-mono text-xs text-[var(--muted)] tabular-nums">
                              {isHi
                                ? `${fmtINR(vault.targetCents)} mein se`
                                : `of ${fmtINR(vault.targetCents)}`}
                            </span>
                          </div>

                          {/* Labeled 4-segment milestone bar (25 / 50 / 75 / 100) */}
                          <div
                            role="progressbar"
                            aria-label={`${vault.title} goal progress`}
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={metrics.percent}
                            className="space-y-1"
                          >
                            <div className="grid grid-cols-4 gap-1.5">
                              {[25, 50, 75, 100].map((step) => {
                                const prevStep = step - 25;
                                const fillRatio = Math.max(
                                  0,
                                  Math.min(1, (metrics.percent - prevStep) / 25)
                                );
                                return (
                                  <div
                                    key={step}
                                    className="h-2 rounded-full bg-[var(--surface-track)] overflow-hidden"
                                  >
                                    <div
                                      style={{ width: `${Math.round(fillRatio * 100)}%` }}
                                      className="h-full bg-gradient-to-r from-[var(--teal-900)] to-[var(--sage-300)] transition-all duration-500"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                            <div className="grid grid-cols-4 gap-1.5 text-[10px] font-mono tabular-nums text-[var(--muted)] text-right">
                              <span>25%</span>
                              <span>50%</span>
                              <span>75%</span>
                              <span>100%</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--hairline-soft)]">
                          <div className="text-xs text-[var(--muted)]">
                            {vault.contributions.length}{' '}
                            {vault.contributions.length === 1 ? 'deposit' : 'deposits'} · auto{' '}
                            <span className="font-mono font-medium text-[var(--ink)]">
                              {fmtINR(vault.weeklyAutoCents)}/wk
                            </span>
                          </div>

                          <Pill
                            variant="ink"
                            size="md"
                            icon={
                              isDone ? (
                                <Sparkles className="w-3.5 h-3.5" />
                              ) : (
                                <Plus className="w-3.5 h-3.5" />
                              )
                            }
                            onClick={() => onContributeVault(vault.id)}
                          >
                            {t.plans.contribute}
                          </Pill>
                        </div>
                      </div>
                    </WhiteCard>
                  </motion.div>
                );
              })}
            </div>
            )}
          </section>

          <motion.div variants={STAGGER_ITEM}>
            <WhiteCard className="flex items-center gap-4">
              <Mochi mood="celebrating" size={56} interactive={false} />
              <p className="text-xs text-[var(--muted)] leading-relaxed">{t.plans.milestoneTip}</p>
            </WhiteCard>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
};
