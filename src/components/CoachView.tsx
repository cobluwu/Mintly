import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import type {
  AllowanceRunwaySummary,
  CoachMiniBar,
  CoachMessage,
  CoachVerdict,
  MintlyWorkspaceState,
} from '../shared/types';
import type { TranslationBundle } from '../shared/i18n';
import {
  computeTotalBalanceCents,
  computeVaultMetrics,
  fmtINR,
  roundRupeePaise,
} from '../shared/finance';
import { STAGGER_CONTAINER, STAGGER_ITEM, triggerHaptic } from '../shared/motion';
import { Mochi } from './brand/Mochi';
import { resolveCoachReplyMood, type MochiMood } from './brand/mochiLogic';
import {
  ChatComposer,
  Chip,
  GlassCard,
  PageHeader,
  Pill,
  TealFeatureCard,
  WhiteCard,
} from './ui';

interface CoachViewProps {
  workspace: MintlyWorkspaceState;
  runway: AllowanceRunwaySummary;
  t: TranslationBundle;
  onSuggestedAction?: (vaultId: string, amountCents: number, label: string) => void;
  onViewPlan?: () => void;
  onOpenSettings?: () => void;
  onOpenImport?: () => void;
}

const VerdictCard: React.FC<{ verdict: CoachVerdict; label: string }> = ({ verdict, label }) => {
  const toneStyles =
    verdict.status === 'green'
      ? {
          bg: 'bg-[var(--sage-100)]/75 border-[var(--sage-300)]/55',
          iconColor: 'text-[var(--positive-ink)]',
          Icon: CheckCircle2,
        }
      : verdict.status === 'amber'
        ? {
            bg: 'bg-[var(--amber-tint)]/85 border-[var(--amber)]/45',
            iconColor: 'text-[var(--amber-ink)]',
            Icon: AlertTriangle,
          }
        : {
            bg: 'bg-[var(--coral-tint)]/85 border-[var(--coral)]/40',
            iconColor: 'text-[var(--coral-ink)]',
            Icon: ShieldAlert,
          };

  const StatusIcon = toneStyles.Icon;

  return (
    <div
      data-testid="coach-verdict-card"
      className={`rounded-[16px] border p-3.5 space-y-1.5 ${toneStyles.bg}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${toneStyles.iconColor}`}>
          <StatusIcon className="w-4 h-4 shrink-0" />
          <span>{verdict.title}</span>
        </span>
        <span className="text-[11px] font-medium text-[var(--muted)]">{label}</span>
      </div>
      <p className="text-xs font-mono text-[var(--ink)] tabular-nums leading-snug">
        {verdict.math}
      </p>
    </div>
  );
};

const MiniBarChartCard: React.FC<{ bars: CoachMiniBar[]; title: string }> = ({ bars, title }) => {
  const maxCents = Math.max(100, ...bars.map((b) => Math.max(0, b.amountCents)));

  return (
    <div
      data-testid="coach-mini-bars"
      className="mt-2.5 rounded-[16px] bg-[var(--surface-subtle)] border border-[var(--hairline-soft)] p-3.5 space-y-2.5"
    >
      <p className="text-[11px] font-medium text-[var(--muted)]">{title}</p>
      <div className="space-y-2">
        {bars.map((bar, idx) => {
          const widthPct = Math.max(8, Math.min(100, Math.round((bar.amountCents / maxCents) * 100)));
          const barFill =
            bar.tone === 'coral'
              ? 'bg-[var(--coral)]'
              : bar.tone === 'amber'
                ? 'bg-[var(--amber)]'
                : 'bg-[var(--teal-900)] dark:bg-[var(--sage-300)]';

          return (
            <div key={`${bar.label}-${idx}`} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-medium text-[var(--ink)] truncate">{bar.label}</span>
                <span className="font-mono text-[var(--muted)] tabular-nums shrink-0">
                  {fmtINR(roundRupeePaise(bar.amountCents))}
                </span>
              </div>
              <div className="h-2 rounded-full bg-[var(--surface-track)] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${widthPct}%` }}
                  transition={{ duration: 0.45, delay: idx * 0.06 }}
                  className={`h-full rounded-full ${barFill}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const CoachView: React.FC<CoachViewProps> = ({
  workspace,
  runway,
  t,
  onSuggestedAction,
  onViewPlan,
  onOpenSettings,
  onOpenImport,
}) => {
  const [tab, setTab] = useState<'chat' | 'context'>('chat');
  const totalBalancePaise = useMemo(
    () => computeTotalBalanceCents(workspace.accounts),
    [workspace.accounts]
  );

  // Empty-first conversation so editorial state shows until user sends a prompt
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [reactiveMood, setReactiveMood] = useState<MochiMood | null>(null);
  const [glanceTarget, setGlanceTarget] = useState<{ x: number; y: number } | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const glanceTimerRef = useRef<number | null>(null);
  const moodTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (glanceTimerRef.current !== null) window.clearTimeout(glanceTimerRef.current);
      if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
    };
  }, []);

  const triggerGlanceDown = useCallback((durationMs = 850) => {
    if (glanceTimerRef.current !== null) window.clearTimeout(glanceTimerRef.current);
    setGlanceTarget({ x: 0, y: 3.4 });
    glanceTimerRef.current = window.setTimeout(() => {
      setGlanceTarget(null);
      glanceTimerRef.current = null;
    }, durationMs);
  }, []);

  const triggerBriefMoodShift = useCallback((nextMood: MochiMood, durationMs = 3200) => {
    if (moodTimerRef.current !== null) window.clearTimeout(moodTimerRef.current);
    setReactiveMood(nextMood);
    moodTimerRef.current = window.setTimeout(() => {
      setReactiveMood(null);
      moodTimerRef.current = null;
    }, durationMs);
  }, []);

  const roundedDailySafeCents = roundRupeePaise(runway.dailySafeSpendCents);
  const roundedDailySafeLabel = fmtINR(roundedDailySafeCents);

  const baseHeroMood: MochiMood =
    runway.pace === 'over' ? 'worried' : runway.pace === 'ahead' ? 'chill' : 'happy';
  const heroMood: MochiMood = loading ? 'thinking' : (reactiveMood ?? baseHeroMood);

  const sendQuestion = async (questionText: string, options?: { isRetry?: boolean }) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setTab('chat');
    setErrorMsg(null);
    setLastFailedQuestion(null);
    setReactiveMood(null);

    let nextHistory = messages;
    if (!options?.isRetry) {
      const userMsg: CoachMessage = {
        id: `u_${Date.now()}`,
        role: 'user',
        content: trimmed,
        createdAtUtc: new Date().toISOString(),
      };
      nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setInput('');
    }
    setLoading(true);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 14000);

    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        throw new Error(
          workspace.profile.language === 'hinglish'
            ? 'Abhi offline ho — connection aane par Retry dabao.'
            : "You're offline — reconnect and tap Retry."
        );
      }

      const res = await fetch('/api/v1/coach/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          question: trimmed,
          workspace,
          history: nextHistory,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Coach request failed');
      }

      const botMsg: CoachMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        content: data.answer,
        verdict: data.verdict,
        miniBars: data.miniBars,
        confirmedFacts: data.confirmedFacts,
        forecastNote: data.forecastNote,
        suggestedAction: data.suggestedAction,
        createdAtUtc: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, botMsg]);

      // Personality in motion: quick downward glance at the arriving reply + brief mood shift
      triggerGlanceDown(950);
      const replyMood = resolveCoachReplyMood(botMsg);
      if (replyMood) {
        triggerBriefMoodShift(replyMood, 3200);
      }
    } catch (err) {
      setLastFailedQuestion(trimmed);
      if (err instanceof Error && err.name === 'AbortError') {
        setErrorMsg(
          workspace.profile.language === 'hinglish'
            ? 'Mochi ko thoda time lag gaya. Dobara try karo.'
            : 'Mochi timed out. Tap Retry to ask again.'
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Mochi right now.');
      }
    } finally {
      clearTimeout(timeoutId);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (messages.length > 0 || loading) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [messages.length, loading]);

  const hasConversation = messages.length > 0 || loading || Boolean(errorMsg);

  return (
    <motion.div
      variants={STAGGER_CONTAINER}
      initial="hidden"
      animate="show"
      className="space-y-8 pb-4"
    >
      {/* Shared PageHeader — zero redundant subtitle under Mochi Coach */}
      <PageHeader
        layoutId="coach-mode-toggle"
        title={t.coach.title}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'chat', label: t.coach.chatToggle },
          { value: 'context', label: t.coach.ledgerToggle },
        ]}
        mochiMood={heroMood}
        onAvatarClick={() => onOpenSettings?.()}
      />

      {/* Clean Teal Hero Card: gradient base + Mochi's soft mood glow (no dot grid, no grain, no badge) */}
      <motion.div variants={STAGGER_ITEM} className="pt-9">
        <TealFeatureCard
          ariaLabel="Mochi Coach status summary"
          clean
          overflowVisible
          noPadding
          className="px-6 pt-6 pb-6 space-y-6"
        >
          <div className="relative flex items-end gap-4">
            <div className="-mt-16 relative shrink-0" data-testid="coach-hero-mascot">
              <Mochi
                mood={heroMood}
                size={96}
                surface="dark"
                interactive={false}
                glanceOverride={glanceTarget}
              />
              {/* Tiny pulsing live-ledger dot perched subtly beside Mochi */}
              <span
                aria-label="Live ledger connected"
                title="Live ledger"
                data-testid="coach-live-dot"
                className="absolute right-1 bottom-2 w-2.5 h-2.5 rounded-full bg-[var(--sage-300)] ring-2 ring-[#0B3B3A] animate-pulse"
              />
            </div>

            <div className="flex-1 min-w-0 space-y-1 pb-1">
              <p className="text-[15px] font-medium text-white tracking-[-0.01em] truncate">
                {loading ? t.coach.thinkingBadge : 'Mochi'}
              </p>
              <p className="text-xs text-white/65 tabular-nums">
                {workspace.accounts.length} {t.coach.readingAccounts} {workspace.vaults.length}{' '}
                {t.plans.vaultsToggle.toLowerCase()}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 pt-5 border-t border-white/10">
            <div className="min-w-0 space-y-1">
              <p className="text-xs text-white/60 truncate">{t.coach.confirmedLabel}</p>
              <p className="font-mono text-base font-medium text-white tabular-nums truncate">
                {fmtINR(runway.liquidBalanceCents)}
              </p>
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-xs text-white/60 truncate">{t.coach.estimateLabel}</p>
              <p
                data-testid="coach-hero-daily-safe"
                className="font-mono text-base font-medium text-white tabular-nums truncate"
              >
                {roundedDailySafeLabel}
                {t.home.perDay.replace(/\s+/g, '')}{' '}
                <span className="text-white/55 font-normal">({runway.daysRemaining}d)</span>
              </p>
            </div>
          </div>
        </TealFeatureCard>
      </motion.div>

      {tab === 'chat' ? (
        <>
          {!hasConversation ? (
            /* Editorial Empty State — generous negative space, one concise line per section */
            <motion.section
              variants={STAGGER_ITEM}
              data-testid="coach-empty-editorial"
              className="space-y-8 pt-2"
            >
              <div className="space-y-4 px-1">
                <div className="space-y-2">
                  <h2 className="font-display text-[26px] sm:text-[28px] font-medium tracking-[-0.025em] leading-[1.15] text-[var(--ink)]">
                    {t.coach.emptyInsightPrefix}{' '}
                    <span className="font-mono font-semibold text-[var(--teal-900)] dark:text-[var(--sage-300)] tabular-nums">
                      {roundedDailySafeLabel}
                    </span>
                  </h2>
                  <p className="text-sm text-[var(--muted)] leading-relaxed">
                    {t.coach.emptySubline}
                  </p>
                </div>

                {onViewPlan && (
                  <div className="pt-1">
                    <Pill
                      variant="ink"
                      size="md"
                      onClick={() => onViewPlan()}
                      className="min-h-[44px]"
                    >
                      <span>{t.coach.viewMyPlan}</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </Pill>
                  </div>
                )}
              </div>

              {/* Prompt List — section label only, zero helper sub-caption */}
              <div className="space-y-3">
                <h3 className="px-1 text-xs font-medium text-[var(--muted)]">
                  {t.coach.recentConversations}
                </h3>

                <div
                  className="divide-y divide-[var(--hairline-soft)] border-t border-b border-[var(--hairline-soft)]"
                  role="list"
                >
                  {t.coach.suggestions.map((suggestion) => (
                    <button
                      key={suggestion}
                      type="button"
                      role="listitem"
                      onClick={() => {
                        triggerHaptic(6);
                        setInput(suggestion);
                        triggerGlanceDown(700);
                        setTimeout(() => composerInputRef.current?.focus(), 20);
                      }}
                      className="w-full min-h-[52px] py-3.5 px-1 flex items-center justify-between gap-4 text-left hover:bg-white/35 dark:hover:bg-white/[0.04] transition-colors cursor-pointer group"
                    >
                      <span className="text-[14px] font-medium text-[var(--ink)] leading-snug">
                        {suggestion}
                      </span>
                      <ArrowUpRight className="w-4 h-4 text-[var(--muted)] group-hover:text-[var(--ink)] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </button>
                  ))}
                </div>
              </div>
            </motion.section>
          ) : (
            <div className="space-y-6">
              {/* Quick Prompt Chips once thread is active */}
              <motion.div variants={STAGGER_ITEM}>
                <div className="flex items-center gap-2.5 overflow-x-auto mintly-no-scrollbar pb-1 -mx-1 px-1">
                  {t.coach.suggestions.map((suggestion) => (
                    <Chip
                      key={suggestion}
                      onClick={() => sendQuestion(suggestion)}
                      className={loading ? 'opacity-50 pointer-events-none' : ''}
                    >
                      {suggestion}
                    </Chip>
                  ))}
                </div>
              </motion.div>

              {/* Conversation Thread */}
              <motion.div variants={STAGGER_ITEM}>
                <GlassCard ariaLabel="Mochi conversation" className="p-5 space-y-5">
                  <div aria-live="polite" className="space-y-5">
                    {messages.map((msg) => {
                      const isUser = msg.role === 'user';
                      const replyMood: MochiMood =
                        msg.verdict?.status === 'green'
                          ? 'happy'
                          : msg.verdict?.status === 'red'
                            ? 'worried'
                            : 'chill';
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[92%] sm:max-w-[85%] px-4 py-3.5 text-sm leading-relaxed ${
                              isUser
                                ? 'rounded-[22px] rounded-tr-[8px] bg-[var(--teal-900)] text-white'
                                : 'rounded-[22px] rounded-tl-[8px] bg-[var(--surface-l2)] text-[var(--ink)] border border-[var(--ink)]/[0.08] space-y-3'
                            }`}
                          >
                            {!isUser && (
                              <div className="flex items-center gap-2">
                                <Mochi mood={replyMood} size={28} interactive={false} />
                                <span className="text-xs font-medium text-[var(--muted)]">
                                  Mochi
                                </span>
                              </div>
                            )}

                            {/* Rich Verdict Card (semantic budget status only) */}
                            {!isUser && msg.verdict && (
                              <VerdictCard verdict={msg.verdict} label={t.coach.verdictLabel} />
                            )}

                            <p className="whitespace-pre-wrap">{msg.content}</p>

                            {/* Mini Bar Chart */}
                            {!isUser && msg.miniBars && msg.miniBars.length > 0 && (
                              <MiniBarChartCard
                                bars={msg.miniBars}
                                title={t.coach.breakdownLabel}
                              />
                            )}

                            {msg.confirmedFacts && msg.confirmedFacts.length > 0 && (
                              <div className="p-3 rounded-[16px] bg-[var(--surface-subtle)] border border-[var(--hairline-soft)] space-y-1.5">
                                <p className="text-[11px] font-medium text-[var(--muted)]">
                                  {t.coach.ledgerToggle}
                                </p>
                                <ul className="space-y-1 text-xs text-[var(--ink)] font-mono tabular-nums">
                                  {msg.confirmedFacts.map((fact, idx) => (
                                    <li key={idx}>· {fact}</li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {msg.forecastNote && (
                              <div className="p-3 rounded-[16px] bg-[var(--surface-subtle)] border border-[var(--hairline-soft)] space-y-1">
                                <p className="text-[11px] font-medium text-[var(--muted)]">
                                  {workspace.profile.language === 'hinglish' ? 'Andaza' : 'Outlook'}
                                </p>
                                <p className="text-xs text-[var(--ink)] leading-relaxed">
                                  {msg.forecastNote}
                                </p>
                              </div>
                            )}

                            {msg.suggestedAction && (
                              <div className="pt-1">
                                {msg.suggestedAction.kind === 'plans' && onViewPlan ? (
                                  <Pill
                                    variant="ink"
                                    size="md"
                                    icon={<ArrowUpRight className="w-3.5 h-3.5" />}
                                    onClick={() => onViewPlan()}
                                  >
                                    {msg.suggestedAction.label}
                                  </Pill>
                                ) : (
                                  onSuggestedAction &&
                                  msg.suggestedAction.vaultId && (
                                    <Pill
                                      variant="ink"
                                      size="md"
                                      icon={<Plus className="w-3.5 h-3.5" />}
                                      onClick={() => {
                                        triggerHaptic(10);
                                        onSuggestedAction(
                                          msg.suggestedAction!.vaultId!,
                                          msg.suggestedAction!.amountCents || 20000,
                                          msg.suggestedAction!.label
                                        );
                                      }}
                                    >
                                      {msg.suggestedAction.label}
                                    </Pill>
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Content-Shaped Mochi Thinking Skeleton */}
                    {loading && (
                      <div className="flex flex-col items-start" data-testid="coach-thinking-state">
                        <div className="w-[88%] rounded-[22px] rounded-tl-[8px] bg-[var(--surface-l2)] border border-[var(--ink)]/[0.08] p-4 space-y-3">
                          <div className="flex items-center gap-2.5">
                            <Mochi mood="thinking" size={28} interactive={false} />
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-medium text-[var(--ink)]">
                                {t.coach.thinkingCopy}
                              </span>
                              <span className="inline-flex items-center gap-1" aria-hidden="true">
                                {[0, 1, 2].map((dot) => (
                                  <motion.span
                                    key={dot}
                                    animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
                                    transition={{
                                      duration: 0.9,
                                      repeat: Infinity,
                                      delay: dot * 0.16,
                                    }}
                                    className="w-1.5 h-1.5 rounded-full bg-[var(--teal-900)] dark:bg-[var(--sage-300)]"
                                  />
                                ))}
                              </span>
                            </div>
                          </div>

                          {/* Verdict & answer shape placeholders */}
                          <div className="rounded-[14px] bg-[var(--surface-subtle)] p-3 space-y-2 animate-pulse" aria-hidden="true">
                            <div className="h-3 w-2/5 rounded-full bg-[var(--ink)]/10" />
                            <div className="h-2.5 w-4/5 rounded-full bg-[var(--ink)]/8" />
                          </div>
                          <div className="space-y-2 animate-pulse" aria-hidden="true">
                            <div className="h-2.5 w-full rounded-full bg-[var(--ink)]/8" />
                            <div className="h-2.5 w-5/6 rounded-full bg-[var(--ink)]/8" />
                          </div>
                        </div>
                      </div>
                    )}

                    {errorMsg && (
                      <div
                        role="alert"
                        data-testid="coach-error-card"
                        className="rounded-[18px] bg-[var(--coral-tint)] border border-[var(--coral)]/25 px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <p className="text-xs font-medium text-[var(--coral-ink)] leading-snug">
                          {errorMsg}
                        </p>
                        {lastFailedQuestion && (
                          <button
                            type="button"
                            data-testid="coach-retry-button"
                            onClick={() => {
                              triggerHaptic(8);
                              void sendQuestion(lastFailedQuestion, { isRetry: true });
                            }}
                            className="min-h-[34px] px-3 rounded-full bg-[var(--coral)] text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer hover:opacity-90"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{workspace.profile.language === 'hinglish' ? 'Retry' : 'Retry'}</span>
                          </button>
                        )}
                      </div>
                    )}
                    <div ref={threadEndRef} />
                  </div>
                </GlassCard>
              </motion.div>
            </div>
          )}

          {/* Clean ChatComposer — disclaimer moved to Settings, zero persistent clutter */}
          <motion.div variants={STAGGER_ITEM} className="pt-1">
            <ChatComposer
              value={input}
              onChange={setInput}
              onSubmit={() => sendQuestion(input)}
              onInputFocus={() => triggerGlanceDown(650)}
              inputRef={composerInputRef}
              showCreditsBar={false}
              showAuxActions={false}
              mochiMood={heroMood}
              placeholder={t.coach.askPlaceholder}
              onAttachClick={onOpenImport}
              disabled={loading}
            />
          </motion.div>
        </>
      ) : (
        /* Clean Ledger Context View — zero decorative pills or icons */
        <motion.div variants={STAGGER_ITEM} className="space-y-6">
          <WhiteCard ariaLabel={t.coach.groundedAccountsTitle} className="space-y-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-medium text-[var(--ink)]">
                {t.coach.groundedAccountsTitle}
              </h2>
              <span className="text-xs text-[var(--muted)] tabular-nums">
                {workspace.accounts.length} {t.plans.activeNudges}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[16px] bg-[var(--surface-subtle)] p-3.5 space-y-1">
                <p className="text-xs text-[var(--muted)]">{t.coach.totalAcrossAccounts}</p>
                <p className="font-mono text-base font-medium text-[var(--ink)] tabular-nums">
                  {fmtINR(totalBalancePaise)}
                </p>
              </div>
              <div className="rounded-[16px] bg-[var(--surface-subtle)] p-3.5 space-y-1">
                <p className="text-xs text-[var(--muted)]">{t.coach.billsProtected}</p>
                <p className="font-mono text-base font-medium text-[var(--ink)] tabular-nums">
                  {fmtINR(runway.upcomingBillsCents)}
                </p>
              </div>
            </div>

            <div className="divide-y divide-[var(--hairline-soft)]">
              {workspace.accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--ink)] truncate">{acc.name}</p>
                    <p className="text-xs text-[var(--muted)] truncate">{acc.institution}</p>
                  </div>
                  <span className="font-mono text-sm font-medium text-[var(--ink)] tabular-nums shrink-0">
                    {fmtINR(acc.balanceCents)}
                  </span>
                </div>
              ))}
            </div>
          </WhiteCard>

          <WhiteCard ariaLabel={t.coach.vaultsTrackedTitle} className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-medium text-[var(--ink)]">
                {t.coach.vaultsTrackedTitle}
              </h2>
              <span className="text-xs font-mono text-[var(--muted)] tabular-nums">
                {workspace.vaults.length}
              </span>
            </div>

            <div className="divide-y divide-[var(--hairline-soft)]">
              {workspace.vaults.map((v) => {
                const metrics = computeVaultMetrics(v);
                return (
                  <div
                    key={v.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--ink)] truncate">
                        {v.title}
                      </p>
                      <p className="text-xs font-mono text-[var(--muted)] tabular-nums mt-0.5">
                        {fmtINR(v.savedCents)} / {fmtINR(v.targetCents)}
                      </p>
                    </div>
                    <span className="text-xs font-mono font-medium text-[var(--ink)] tabular-nums shrink-0">
                      {metrics.percent}%
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 flex justify-end">
              <Pill
                variant="ink"
                size="md"
                onClick={() =>
                  sendQuestion(
                    workspace.profile.language === 'hinglish'
                      ? 'Is hafte main apne top vault mein kitna safely save kar sakti hoon?'
                      : 'How much can I safely save into my top vault this week?'
                  )
                }
              >
                <span>{t.coach.askSavingsPlan}</span>
                <ArrowUpRight className="w-4 h-4" />
              </Pill>
            </div>
          </WhiteCard>
        </motion.div>
      )}
    </motion.div>
  );
};
