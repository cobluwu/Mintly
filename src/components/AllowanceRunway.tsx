import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowDownLeft, CalendarClock, ChevronDown, ChevronUp, Plus, ShieldCheck } from 'lucide-react';
import type { AllowanceRunwaySummary, CurrencyCode, LanguageCode, RecurringRule, RunwayPace } from '../shared/types';
import { fmtINR, formatDateDDMMM, roundRupeePaise } from '../shared/finance';
import { SPRING_BOUNCY, SPRING_GENTLE, triggerHaptic } from '../shared/motion';
import { EditorialAmount } from './ui/EditorialAmount';
import { WhiteCard } from './ui/Surfaces';
import type { TranslationBundle } from '../shared/i18n';

interface AllowanceRunwayProps {
  runway: AllowanceRunwaySummary;
  currency: CurrencyCode;
  recurring: RecurringRule[];
  t: TranslationBundle;
  onEditCycle: () => void;
  isZeroData?: boolean;
  language?: LanguageCode;
  onAddIncome?: () => void;
  onAddExpense?: () => void;
}

const PACE_COLORS: Record<RunwayPace, { stroke: string; track: string; badgeBg: string; text: string }> = {
  ahead: {
    stroke: 'var(--teal-900)',
    track: 'var(--sage-100)',
    badgeBg: 'var(--sage-100)',
    text: 'var(--teal-900)',
  },
  on_track: {
    stroke: 'var(--teal-800)',
    track: 'var(--sage-100)',
    badgeBg: 'var(--sage-100)',
    text: 'var(--ink)',
  },
  caution: {
    stroke: 'var(--amber)',
    track: 'var(--amber-tint)',
    badgeBg: 'var(--amber-tint)',
    text: 'var(--amber-ink)',
  },
  over: {
    stroke: 'var(--coral)',
    track: 'var(--coral-tint)',
    badgeBg: 'var(--coral-tint)',
    text: 'var(--coral-ink)',
  },
};

export const AllowanceRunway: React.FC<AllowanceRunwayProps> = ({
  runway,
  currency,
  recurring,
  t,
  onEditCycle,
  isZeroData = false,
  language = 'en',
  onAddIncome,
  onAddExpense,
}) => {
  const [showBills, setShowBills] = useState(false);
  const paceColor = PACE_COLORS[runway.pace];
  const roundedDailySafeCents = roundRupeePaise(runway.dailySafeSpendCents);
  const isHi = language === 'hinglish';

  const radius = 98;
  const circumference = Math.PI * radius;
  const remainingRatio = Math.max(0.06, Math.min(1, 1 - runway.cycleProgressRatio));
  const strokeOffset = circumference * (1 - remainingRatio);

  const upcomingExpenses = recurring.filter((r) => r.active && r.type === 'expense');

  if (isZeroData) {
    return (
      <WhiteCard
        ariaLabel={t.home.runwayTitle}
        className="space-y-4"
      >
        <div data-testid="runway-empty-state" className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-medium tracking-[-0.02em] text-[var(--ink)]">
                {t.home.runwayTitle}
              </h2>
              <p className="text-xs text-[var(--muted)] mt-0.5 tabular-nums">
                {isHi ? 'Agla cycle' : 'Next cycle'} · {runway.daysRemaining}d ({runway.nextAllowanceLabel})
              </p>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SPRING_BOUNCY}
              onClick={() => {
                triggerHaptic(8);
                onEditCycle();
              }}
              className="min-h-[40px] px-3 rounded-full border border-[var(--ink)]/12 hover:bg-[var(--sage-100)]/50 text-xs font-medium text-[var(--ink)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CalendarClock className="w-3.5 h-3.5 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />
              <span>{t.home.cycleBadge}</span>
            </motion.button>
          </div>

          <div className="pt-3 border-t border-[var(--hairline-soft)] space-y-1.5">
            <p className="text-sm font-medium text-[var(--ink)] leading-snug">
              {isHi
                ? 'Daily safe-to-spend dekhne ke liye pocket money add karo'
                : 'Add your pocket money to see your daily safe-to-spend'}
            </p>
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              {isHi
                ? 'Balance aate hi Mintly aapke fixed bills alag rakh kar har din ka safe budget nikaal dega.'
                : 'Mintly sets aside fixed bills and calculates what is safe to spend each day once you have a balance.'}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {onAddIncome && (
              <motion.button
                type="button"
                data-testid="runway-add-pocket-money-btn"
                whileTap={{ scale: 0.97 }}
                transition={SPRING_BOUNCY}
                onClick={() => {
                  triggerHaptic(10);
                  onAddIncome();
                }}
                className="flex-1 min-h-[44px] px-4 rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <ArrowDownLeft className="w-3.5 h-3.5 text-[#A9D6B8] shrink-0" />
                <span>{isHi ? 'Pocket money add karo' : 'Add pocket money'}</span>
              </motion.button>
            )}
            {onAddExpense && (
              <motion.button
                type="button"
                data-testid="runway-add-expense-btn"
                whileTap={{ scale: 0.97 }}
                transition={SPRING_BOUNCY}
                onClick={() => {
                  triggerHaptic(8);
                  onAddExpense();
                }}
                className="min-h-[44px] px-4 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--sage-100)]/60 border border-[var(--ink)]/10 text-xs font-medium text-[var(--ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>{t.home.addExpense}</span>
              </motion.button>
            )}
          </div>
        </div>
      </WhiteCard>
    );
  }

  return (
    <WhiteCard
      ariaLabel={t.home.runwayTitle}
      className="flex flex-col justify-between space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-medium tracking-[-0.02em] text-[var(--ink)]">
            {t.home.runwayTitle}
          </h2>
          <p className="text-xs text-[var(--muted)] mt-0.5 truncate">
            <span style={{ color: paceColor.text }} className="font-medium dark:brightness-125">
              {t.home.paceLabels[runway.pace]}
            </span>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">
              {t.home.pocketMoneyIn} {runway.daysRemaining}d ({runway.nextAllowanceLabel})
            </span>
          </p>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.95 }}
          transition={SPRING_BOUNCY}
          onClick={() => {
            triggerHaptic(8);
            onEditCycle();
          }}
          className="min-h-[44px] px-3.5 rounded-full border border-[var(--ink)]/12 hover:bg-[var(--sage-100)]/50 text-xs font-medium text-[var(--ink)] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CalendarClock className="w-3.5 h-3.5 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />
          <span>{t.home.cycleBadge}</span>
        </motion.button>
      </div>

      {/* Semi-circle Arc Gauge in Sage & Teal */}
      <div className="flex flex-col items-center pt-1 pb-2">
        <div className="relative w-[244px] h-[132px] flex items-end justify-center">
          <svg
            width="244"
            height="130"
            viewBox="0 0 244 130"
            className="overflow-visible"
            aria-hidden="true"
          >
            <path
              d="M 24 118 A 98 98 0 0 1 220 118"
              fill="none"
              stroke={paceColor.track}
              strokeWidth="14"
              strokeLinecap="round"
            />
            <motion.path
              d="M 24 118 A 98 98 0 0 1 220 118"
              fill="none"
              stroke={paceColor.stroke}
              strokeWidth="14"
              strokeLinecap="round"
              strokeDasharray={circumference}
              initial={{ strokeDashoffset: circumference }}
              animate={{ strokeDashoffset: strokeOffset }}
              transition={SPRING_GENTLE}
            />
          </svg>

          <div className="absolute bottom-0 px-3 flex flex-col items-center text-center">
            <span className="text-[11px] text-[var(--muted)] whitespace-nowrap">
              {t.home.dailySafe}
            </span>
            <EditorialAmount
              valueCents={roundedDailySafeCents}
              currency={currency}
              countUp
              showZeroPaise={false}
              className="font-display text-[36px] font-medium tracking-[-0.03em] text-[var(--ink)] mt-1"
            />
            <span className="text-[11px] text-[var(--muted)] mt-1">{t.home.perDay}</span>
          </div>
        </div>
      </div>

      {/* Clean 3-metric strip separated by hairline */}
      <div className="grid grid-cols-3 gap-2 pt-3.5 border-t border-[var(--hairline-soft)]">
        <div>
          <p className="text-[11px] text-[var(--muted)] truncate">{t.home.liquidCash}</p>
          <p className="font-mono text-sm font-medium text-[var(--ink)] tabular-nums mt-0.5">
            {fmtINR(runway.liquidBalanceCents)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[var(--muted)] truncate">{t.home.upcomingBills}</p>
          <p className="font-mono text-sm font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] tabular-nums mt-0.5">
            {fmtINR(runway.upcomingBillsCents)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-[var(--muted)] truncate">{t.home.spentCycle}</p>
          <p className="font-mono text-sm font-medium text-[var(--ink)] tabular-nums mt-0.5">
            {fmtINR(runway.spentThisCycleCents)}
          </p>
        </div>
      </div>

      {/* Expandable upcoming recurring bills drawer */}
      {upcomingExpenses.length > 0 && (
        <div className="pt-2.5 border-t border-[var(--hairline-soft)]">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setShowBills((v) => !v);
            }}
            aria-expanded={showBills}
            className="w-full min-h-[44px] flex items-center justify-between text-xs font-medium text-[var(--ink)] hover:text-[var(--teal-900)] dark:hover:text-[var(--sage-300)] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />
              <span>
                {upcomingExpenses.length} {t.home.fixedBillsProtected}
              </span>
            </span>
            {showBills ? <ChevronUp className="w-4 h-4 text-[var(--muted)]" /> : <ChevronDown className="w-4 h-4 text-[var(--muted)]" />}
          </button>

          <AnimatePresence initial={false}>
            {showBills && (
              <motion.ul
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={SPRING_GENTLE}
                className="overflow-hidden space-y-1.5 pt-2"
              >
                {upcomingExpenses.map((bill) => (
                  <li
                    key={bill.id}
                    className="flex items-center justify-between text-xs py-2.5 px-3 rounded-2xl bg-[var(--surface-subtle)]"
                  >
                    <div>
                      <span className="text-[var(--ink)] font-medium">{bill.title}</span>
                      <span className="text-[var(--muted)] ml-2 font-mono text-[11px]">
                        {t.home.duePrefix} {formatDateDDMMM(bill.nextDueIso)}
                      </span>
                    </div>
                    <span className="font-mono font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] tabular-nums">
                      {fmtINR(bill.amountCents)}
                    </span>
                  </li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      )}
    </WhiteCard>
  );
};
