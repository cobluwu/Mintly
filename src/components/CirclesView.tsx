import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  MessageCircle,
  Plus,
  Smartphone,
  UserPlus,
  Users,
} from 'lucide-react';
import type { CircleDebtTransfer, MintlyWorkspaceState, SplitMode } from '../shared/types';
import type { TranslationBundle } from '../shared/i18n';
import {
  buildWhatsAppRemindUrl,
  computeCircleSettlements,
  fmtINR,
  formatDateDDMMM,
} from '../shared/finance';
import { SPRING_BOUNCY, STAGGER_CONTAINER, STAGGER_ITEM, triggerHaptic } from '../shared/motion';
import { formatCircleToggleLabel } from '../lib/circles';
import { CircleIcon } from './CircleIcon';
import {
  AvatarStack,
  EmptyState,
  IconBadge,
  OrbAvatar,
  PageHeader,
  Pill,
  SectionHeader,
  StatBlock,
  TealFeatureCard,
  WhiteCard,
} from './ui';
import type { MochiMood } from './brand/Mochi';

interface CirclesViewProps {
  workspace: MintlyWorkspaceState;
  t: TranslationBundle;
  preferredCircleId?: string | null;
  onOpenCreateCircle: () => void;
  onOpenAddSplit: (circleId: string) => void;
  onSettleTransfer: (circleId: string, transfer: CircleDebtTransfer) => void;
  onOpenSettings?: () => void;
}

const SPLIT_MODE_LABEL: Record<SplitMode, string> = {
  equal: 'Equal',
  exact: 'Exact',
  percent: 'Percent',
  shares: 'Shares',
};

const SwipeableSettlementRow: React.FC<{
  idx: number;
  tr: CircleDebtTransfer;
  fromMember: MintlyWorkspaceState['circles'][number]['members'][number] | undefined;
  toMember: MintlyWorkspaceState['circles'][number]['members'][number] | undefined;
  fromDisplay: string;
  toDisplay: string;
  fromInvolvesSelf: boolean;
  toInvolvesSelf: boolean;
  directionLabel: string;
  whatsappHref: string;
  remindLabel: string;
  settleLabel: string;
  onSettle: () => void;
}> = ({
  idx,
  tr,
  fromMember,
  toMember,
  fromDisplay,
  toDisplay,
  fromInvolvesSelf,
  toInvolvesSelf,
  directionLabel,
  whatsappHref,
  remindLabel,
  settleLabel,
  onSettle,
}) => {
  const [revealed, setRevealed] = useState(false);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: -6 }}
      transition={SPRING_BOUNCY}
      data-testid={`settlement-row-${idx}`}
      className="relative overflow-hidden"
    >
      {/* Revealed Swipe Action Tray (consistent with Activity & Plans) */}
      <div className="absolute inset-y-0 right-0 flex items-center gap-1.5 pr-4 bg-[var(--surface-tint)]">
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => {
            triggerHaptic(6);
            setRevealed(false);
          }}
          className="min-h-[36px] px-3 rounded-full bg-[var(--sage-100)] text-[var(--ink)] text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap"
        >
          <MessageCircle className="w-3 h-3" />
          <span>{remindLabel}</span>
        </a>
        <Pill
          variant="ink"
          size="sm"
          data-testid={`settlement-swipe-settle-${idx}`}
          icon={<Smartphone className="w-3 h-3" />}
          onClick={() => {
            triggerHaptic(10);
            setRevealed(false);
            onSettle();
          }}
        >
          {settleLabel}
        </Pill>
      </div>

      {/* Foreground Draggable Settlement Row */}
      <motion.div
        drag="x"
        dragConstraints={{ left: -176, right: 0 }}
        dragElastic={0.12}
        animate={{ x: revealed ? -172 : 0 }}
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
        className="relative z-10 bg-[var(--surface-l2)] px-5 py-4 space-y-3"
      >
        {/* Row 1: Orb pair + concise names + amount */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="inline-flex items-center gap-1 shrink-0">
              {fromMember && <OrbAvatar member={fromMember} size={30} />}
              <ArrowRight
                aria-hidden="true"
                className="w-3 h-3 text-[var(--muted)] shrink-0"
              />
              {toMember && <OrbAvatar member={toMember} size={30} />}
            </div>

            <div className="flex items-center gap-1.5 text-[14px] font-medium text-[var(--ink)] min-w-0">
              <span className="truncate">{fromDisplay}</span>
              <span aria-hidden="true" className="text-[var(--muted)] shrink-0">
                →
              </span>
              <span className="truncate">{toDisplay}</span>
            </div>
          </div>

          <span
            className={`font-mono text-[15px] font-semibold tabular-nums shrink-0 ${
              fromInvolvesSelf
                ? 'text-[var(--coral-ink)]'
                : toInvolvesSelf
                  ? 'text-[var(--positive-ink)]'
                  : 'text-[var(--ink)]'
            }`}
          >
            {fmtINR(tr.amountCents)}
          </span>
        </div>

        {/* Row 2: UPI ID on its own clean, dedicated line */}
        <div
          data-testid={`settlement-upi-line-${idx}`}
          className="flex items-center gap-1.5 text-xs text-[var(--muted)] min-w-0"
        >
          <span className="shrink-0">{directionLabel}</span>
          {tr.toUpiId && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono truncate">{tr.toUpiId}</span>
            </>
          )}
        </div>

        {/* Row 3: Ghost text Remind action + single filled Settle CTA */}
        <div className="flex items-center justify-end gap-3 pt-0.5">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Remind ${tr.fromName} on WhatsApp for ${fmtINR(tr.amountCents)}`}
            onClick={() => triggerHaptic(6)}
            className="min-h-[44px] px-2.5 rounded-full text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{remindLabel}</span>
          </a>

          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.92 }}
            transition={SPRING_BOUNCY}
            aria-label={`Settle ${tr.fromName} to ${tr.toName} ${fmtINR(tr.amountCents)} via UPI`}
            onClick={() => {
              triggerHaptic(8);
              onSettle();
            }}
            className="min-h-[44px] px-4 rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] text-white text-[13px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-[0_8px_18px_-8px_rgba(11,59,58,0.4)] focus-visible:outline-2 focus-visible:outline-[var(--teal-900)]"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>{settleLabel}</span>
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};

export const CirclesView: React.FC<CirclesViewProps> = ({
  workspace,
  t,
  preferredCircleId,
  onOpenCreateCircle,
  onOpenAddSplit,
  onSettleTransfer,
  onOpenSettings,
}) => {
  const isHi = workspace.profile.language === 'hinglish';
  const [selectedCircleId, setSelectedCircleId] = useState<string>(
    preferredCircleId || workspace.circles[0]?.id || ''
  );

  useEffect(() => {
    if (
      preferredCircleId &&
      workspace.circles.some((c) => c.id === preferredCircleId)
    ) {
      setSelectedCircleId(preferredCircleId);
    }
  }, [preferredCircleId, workspace.circles]);

  const activeCircle =
    workspace.circles.find((c) => c.id === selectedCircleId) || workspace.circles[0];

  const circleOptions = useMemo(
    () =>
      workspace.circles.map((circle) => ({
        value: circle.id,
        label: formatCircleToggleLabel(circle),
        icon: circle.icon ? (
          <CircleIcon iconKey={circle.icon} className="w-3.5 h-3.5 shrink-0" />
        ) : undefined,
      })),
    [workspace.circles]
  );

  if (!activeCircle) {
    return (
      <motion.div
        variants={STAGGER_CONTAINER}
        initial="hidden"
        animate="show"
        className="space-y-8 pb-4"
      >
        {/* Shared PageHeader: plain title instead of empty toggle, bell + Mochi avatar right */}
        <PageHeader
          layoutId="circles-group-toggle"
          title={t.circles.title}
          subtitle={`0 circles · ${t.circles.poolPrefix} ₹0`}
          value=""
          onChange={() => {}}
          options={[]}
          mochiMood="chill"
          onAvatarClick={() => onOpenSettings?.()}
        />

        <motion.div variants={STAGGER_ITEM}>
          <EmptyState
            testId="circles-empty-state"
            mood="chill"
            title={isHi ? 'Abhi koi circle nahi' : 'No circles yet'}
            description={
              isHi
                ? 'Doston ke saath chai, cab aur mess bills split karne ke liye ek circle banao.'
                : 'Create a circle to split chai, cabs, and mess bills with friends.'
            }
            actionLabel={isHi ? 'Circle Banao' : 'Create a Circle'}
            actionIcon={<Plus className="w-4 h-4" />}
            actionSize="md"
            actionTestId="circles-empty-create-btn"
            onAction={onOpenCreateCircle}
          />
        </motion.div>
      </motion.div>
    );
  }

  const settlement = computeCircleSettlements(activeCircle);
  const memberById = new Map(activeCircle.members.map((m) => [m.id, m]));
  const selfMember = activeCircle.members.find((m) => m.isSelf);
  const selfNetCents = selfMember ? (settlement.netBalances[selfMember.id] ?? 0) : 0;
  const hasExpenses = activeCircle.expenses.length > 0;
  const primarySettleTransfer =
    settlement.transfers.find(
      (tr) => tr.fromMemberId === selfMember?.id || tr.toMemberId === selfMember?.id
    ) ?? settlement.transfers[0];

  const mochiMood: MochiMood = !hasExpenses
    ? 'happy'
    : settlement.transfers.length === 0
      ? 'celebrating'
      : selfNetCents < 0
        ? 'thinking'
        : 'happy';

  // Single concise hero label — never paired with a redundant status badge
  const heroLabel = !hasExpenses
    ? isHi
      ? 'Pehla split add karo'
      : 'Ready for first split'
    : selfNetCents > 0
      ? t.circles.netOwedToYou
      : selfNetCents < 0
        ? t.circles.netShareOwed
        : t.circles.circleBalance;

  const heroGlow =
    selfNetCents < 0
      ? 'radial-gradient(circle at 82% 16%, rgba(226, 109, 92, 0.22) 0%, rgba(226, 109, 92, 0) 64%)'
      : 'radial-gradient(circle at 82% 16%, rgba(124, 218, 162, 0.24) 0%, rgba(124, 218, 162, 0) 66%)';

  const shortDisplayName = (memberId: string, fallbackName: string) => {
    const member = memberById.get(memberId);
    if (member?.isSelf) {
      return workspace.profile.language === 'hinglish' ? 'Aap' : 'You';
    }
    return fallbackName.replace(/\s*\(You\)/i, '').trim();
  };

  return (
    <motion.div
      variants={STAGGER_CONTAINER}
      initial="hidden"
      animate="show"
      className="space-y-8 pb-4"
    >
      {/* Shared PageHeader */}
      <PageHeader
        layoutId="circles-group-toggle"
        title={t.circles.title}
        subtitle={`${activeCircle.members.length} ${t.circles.inCircle} · ${t.circles.poolPrefix} ${fmtINR(settlement.totalSpendCents)}`}
        value={activeCircle.id}
        onChange={setSelectedCircleId}
        options={
          circleOptions.length > 0
            ? circleOptions
            : [
                {
                  value: activeCircle.id,
                  label: formatCircleToggleLabel(activeCircle),
                  icon: activeCircle.icon ? (
                    <CircleIcon iconKey={activeCircle.icon} className="w-3.5 h-3.5 shrink-0" />
                  ) : undefined,
                },
              ]
        }
        mochiMood={mochiMood}
        onAvatarClick={() => onOpenSettings?.()}
        titleRightAction={
          <div className="flex items-center gap-1.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              transition={SPRING_BOUNCY}
              data-testid="circles-new-circle-btn"
              aria-label={isHi ? 'Naya circle banao' : 'Create a new circle'}
              title={isHi ? 'Naya circle banao' : 'Create a new circle'}
              onClick={() => {
                triggerHaptic(8);
                onOpenCreateCircle();
              }}
              className="w-11 h-11 rounded-full bg-[var(--surface-l2)] hover:bg-[var(--surface-subtle)] border border-[var(--ink)]/12 text-[var(--ink)] flex items-center justify-center shrink-0 cursor-pointer shadow-[0_6px_16px_-8px_rgba(14,43,43,0.12)] focus-visible:outline-2 focus-visible:outline-[var(--teal-900)]"
            >
              <UserPlus className="w-[18px] h-[18px]" />
            </motion.button>
            <Pill
              variant="ink"
              size="md"
              data-testid="circles-header-add-split-btn"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => onOpenAddSplit(activeCircle.id)}
            >
              {t.circles.addSplit}
            </Pill>
          </div>
        }
      />

      {/* Clean Teal Hero Card: base gradient + full-bleed contextual soft glow + top highlight arc */}
      <motion.div variants={STAGGER_ITEM}>
        <TealFeatureCard
          ariaLabel={`${activeCircle.name} net summary`}
          clean
          noPadding
          className="relative overflow-hidden"
        >
          {/* Full-bleed edge-to-edge glow + delicate top arc — zero grain, zero dot grid */}
          <div
            aria-hidden="true"
            style={{ background: heroGlow }}
            className="pointer-events-none absolute inset-0 rounded-[28px]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
          />

          <div className="relative z-10 px-6 py-6 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <p
                  data-testid="circles-hero-label"
                  className="text-[13px] font-medium text-white/75"
                >
                  {heroLabel}
                </p>

                <motion.div
                  key={selfNetCents}
                  initial={{ scale: 0.94, opacity: 0.85 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={SPRING_BOUNCY}
                  className="origin-left"
                >
                  <StatBlock
                    label=""
                    valueCents={Math.abs(selfNetCents)}
                    tone="dark"
                    size="lg"
                    className="[&>p:first-child]:hidden"
                  />
                </motion.div>
              </div>

              <div className="shrink-0 pt-1">
                <AvatarStack
                  members={activeCircle.members}
                  max={4}
                  size={42}
                  surface="dark"
                  overlapClassName="-space-x-2.5"
                />
              </div>
            </div>

            {primarySettleTransfer && (
              <div className="flex items-center justify-end pt-1">
                <motion.button
                  type="button"
                  data-testid="circles-hero-settle-btn"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.92 }}
                  transition={SPRING_BOUNCY}
                  onClick={() => {
                    triggerHaptic(8);
                    onSettleTransfer(activeCircle.id, primarySettleTransfer);
                  }}
                  className="min-h-[44px] px-5 rounded-full bg-[var(--sage-300)] hover:bg-[#9BD0AE] text-[#0B3B3A] text-[13px] font-medium inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shadow-[0_8px_20px_-10px_rgba(0,0,0,0.45)] focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Smartphone className="w-4 h-4 shrink-0" />
                  <span>{t.circles.settleUp}</span>
                </motion.button>
              </div>
            )}
          </div>
        </TealFeatureCard>
      </motion.div>

      {/* Squad Balances — Glossy gradient orb avatars, calm single-line settled state */}
      <motion.section variants={STAGGER_ITEM} className="space-y-3" aria-label={t.circles.squadBalances}>
        <SectionHeader title={t.circles.squadBalances} />

        <WhiteCard ariaLabel={t.circles.squadBalances} className="p-4 sm:p-5">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
            {activeCircle.members.map((m) => {
              const net = settlement.netBalances[m.id] ?? 0;
              const isSettled = net === 0;
              const statusTone =
                net > 0
                  ? 'text-[var(--positive-ink)]'
                  : 'text-[var(--coral-ink)]';
              const directionLabel =
                net > 0
                  ? m.isSelf
                    ? t.circles.netOwedToYou
                    : t.circles.getsBack
                  : m.isSelf
                    ? t.circles.netShareOwed
                    : t.circles.owesPool;

              return (
                <motion.div
                  key={m.id}
                  layout
                  transition={SPRING_BOUNCY}
                  data-testid={`squad-card-${m.id}`}
                  className={`flex items-center gap-2.5 p-3 rounded-[18px] min-w-0 transition-colors ${
                    isSettled
                      ? 'bg-[var(--surface-subtle)]/75'
                      : 'bg-[var(--surface-subtle)]'
                  }`}
                >
                  <motion.div
                    key={`${m.id}-${isSettled ? 'settled' : 'open'}`}
                    initial={isSettled ? { scale: 0.9 } : false}
                    animate={{ scale: 1 }}
                    transition={SPRING_BOUNCY}
                    className="shrink-0"
                  >
                    <OrbAvatar member={m} size={36} />
                  </motion.div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-[13px] font-medium text-[var(--ink)] truncate">
                      {m.isSelf &&
                      !/^you$/i.test(m.name.trim()) &&
                      !m.name.includes('(You)')
                        ? `${m.name} (You)`
                        : m.name}
                    </p>

                    {isSettled ? (
                      <p
                        data-testid={`squad-settled-${m.id}`}
                        className="text-xs text-[var(--muted)] truncate"
                      >
                        {t.circles.settledShort}
                      </p>
                    ) : (
                      <>
                        <p className={`text-xs font-mono tabular-nums font-semibold ${statusTone}`}>
                          {fmtINR(net, { sign: true })}
                        </p>
                        <p className="text-[11px] text-[var(--muted)] truncate">
                          {directionLabel}
                        </p>
                      </>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </WhiteCard>
      </motion.section>

      {/* Who Owes Whom — shown once the circle has at least one split */}
      {hasExpenses && (
        <motion.section variants={STAGGER_ITEM} className="space-y-3" aria-label={t.circles.whoOwesWhom}>
          <SectionHeader
            title={t.circles.whoOwesWhom}
            rightSlot={
              <span className="text-xs font-mono text-[var(--muted)] tabular-nums">
                {settlement.transfers.length === 0
                  ? t.circles.settledShort
                  : `${settlement.transfers.length} ${t.circles.pendingSuffix}`}
              </span>
            }
          />

          <WhiteCard noPadding ariaLabel={t.circles.whoOwesWhom}>
            {settlement.transfers.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={SPRING_BOUNCY}
                className="px-5 py-5 flex items-center gap-3.5"
              >
                <IconBadge
                  icon={<CheckCircle2 className="w-5 h-5" />}
                  tone="sage"
                  size="md"
                  shape="circle"
                />
                <p className="text-sm font-medium text-[var(--ink)]">{t.circles.allSettled}</p>
              </motion.div>
            ) : (
              <div className="divide-y divide-[var(--hairline-soft)]">
                <AnimatePresence mode="popLayout">
                  {settlement.transfers.map((tr, idx) => {
                    const fromMember = memberById.get(tr.fromMemberId);
                    const toMember = memberById.get(tr.toMemberId);
                    const fromInvolvesSelf = tr.fromMemberId === selfMember?.id;
                    const toInvolvesSelf = tr.toMemberId === selfMember?.id;
                    const fromDisplay = shortDisplayName(tr.fromMemberId, tr.fromName);
                    const toDisplay = shortDisplayName(tr.toMemberId, tr.toName);
                    const whatsappHref = buildWhatsAppRemindUrl({
                      phone: tr.fromPhone,
                      fromName: tr.fromName,
                      toName: tr.toName,
                      circleName: activeCircle.name,
                      amountCents: tr.amountCents,
                      toUpiId: tr.toUpiId,
                    });

                    const directionLabel = fromInvolvesSelf
                      ? t.circles.youOweBadge
                      : toInvolvesSelf
                        ? t.circles.owesYouBadge
                        : t.circles.transferBadge;

                    return (
                      <SwipeableSettlementRow
                        key={`${tr.fromMemberId}-${tr.toMemberId}`}
                        idx={idx}
                        tr={tr}
                        fromMember={fromMember}
                        toMember={toMember}
                        fromDisplay={fromDisplay}
                        toDisplay={toDisplay}
                        fromInvolvesSelf={fromInvolvesSelf}
                        toInvolvesSelf={toInvolvesSelf}
                        directionLabel={directionLabel}
                        whatsappHref={whatsappHref}
                        remindLabel={t.circles.remind}
                        settleLabel={t.circles.settleUp}
                        onSettle={() => onSettleTransfer(activeCircle.id, tr)}
                      />
                    );
                  })}
                </AnimatePresence>
              </div>
            )}
          </WhiteCard>
        </motion.section>
      )}

      {/* Shared Ledger Feed — clean unboxed metadata, orb avatars */}
      <motion.section variants={STAGGER_ITEM} className="space-y-3" aria-label={t.circles.sharedLedger}>
        <SectionHeader
          title={t.circles.sharedLedger}
          rightSlot={
            <span className="text-xs font-mono text-[var(--muted)] tabular-nums">
              {activeCircle.expenses.length} {t.circles.entriesLabel}
            </span>
          }
        />

        {activeCircle.expenses.length === 0 ? (
          <EmptyState
            testId="circles-ledger-empty-state"
            mood="happy"
            title={isHi ? 'Is circle mein abhi koi split nahi' : 'No splits in this circle yet'}
            description={
              isHi
                ? 'Chai, cab ya mess bill add karo — Mintly khud hisaab simple kar dega.'
                : 'Add a chai, cab, or mess bill to track who owes whom.'
            }
            actionLabel={t.circles.addSplit}
            actionIcon={<Plus className="w-4 h-4" />}
            actionSize="md"
            actionTestId="circles-empty-add-split-btn"
            onAction={() => onOpenAddSplit(activeCircle.id)}
          />
        ) : (
          <WhiteCard noPadding divideY ariaLabel={t.circles.sharedLedger}>
            {activeCircle.expenses.map((exp) => {
              const payer = memberById.get(exp.paidByMemberId);
              const payerShort = payer
                ? shortDisplayName(payer.id, payer.name)
                : 'Member';
              const targetMemberId = exp.splitBetweenIds[0];
              const targetShort = targetMemberId
                ? shortDisplayName(
                    targetMemberId,
                    memberById.get(targetMemberId)?.name || 'Member'
                  )
                : 'Member';
              const splitModeText = SPLIT_MODE_LABEL[exp.splitMode || 'equal'];

              return (
                <div
                  key={exp.id}
                  className="px-5 py-4 flex items-center justify-between gap-3.5"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {exp.settledRef ? (
                      <IconBadge
                        icon={<CheckCircle2 className="w-4 h-4" />}
                        tone="sage"
                        size="md"
                        shape="circle"
                      />
                    ) : payer ? (
                      <OrbAvatar member={payer} size={38} />
                    ) : (
                      <IconBadge
                        icon={<Users className="w-4 h-4" />}
                        tone="neutral"
                        size="md"
                        shape="circle"
                      />
                    )}

                    <div className="min-w-0 space-y-0.5">
                      <p
                        className={`text-[14px] font-medium truncate ${
                          exp.settled
                            ? 'line-through text-[var(--muted)]'
                            : 'text-[var(--ink)]'
                        }`}
                      >
                        {exp.title}
                      </p>
                      <p className="text-xs text-[var(--muted)] leading-snug truncate">
                        {exp.settledRef
                          ? `${payerShort} → ${targetShort} · UPI`
                          : `${payerShort} · ${exp.splitBetweenIds.length} ${t.circles.splitWaysSuffix}${exp.splitMode && exp.splitMode !== 'equal' ? ` (${splitModeText})` : ''}`}
                        <span aria-hidden="true"> · </span>
                        {formatDateDDMMM(exp.occurredAtUtc)}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                      exp.settledRef ? 'text-[var(--positive-ink)]' : 'text-[var(--ink)]'
                    }`}
                  >
                    {fmtINR(exp.amountCents)}
                  </span>
                </div>
              );
            })}
          </WhiteCard>
        )}
      </motion.section>
    </motion.div>
  );
};
