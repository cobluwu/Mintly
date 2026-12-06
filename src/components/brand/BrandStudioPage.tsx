import React, { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import {
  DEFAULT_LOGO_CONCEPT,
  LOGO_CONCEPT_META,
  MintlyAppIcon,
  MintlyLogoLockup,
  MintlyLogomark,
  MintlySplashMark,
  type LogoConcept,
} from './MintlyLogo';
import { Mochi, type MochiMood } from './Mochi';
import {
  MOCHI_ASSETS,
  MOCHI_MOODS,
  MOCHI_MOOD_META,
  MOCHI_SHOWCASE_SIZES,
  resolveMochiMood,
} from './mochiLogic';
import { ALL_MINTLY_ICONS, CategoryBadgeIcon, Icon } from './Icon';
import { PageShell, Pill, TealFeatureCard, WhiteCard } from '../ui';

interface BrandStudioPageProps {
  onBackToApp: () => void;
}

const CONCEPTS: LogoConcept[] = ['A', 'B', 'C'];

const AUTO_SCENARIOS: Array<{
  id: string;
  label: string;
  expectedMood: MochiMood;
}> = [
  { id: 'ahead', label: 'Ahead of Pace', expectedMood: 'chill' },
  { id: 'over', label: 'Over Budget', expectedMood: 'worried' },
  { id: 'milestone', label: 'Vault Milestone', expectedMood: 'celebrating' },
  { id: 'coach', label: 'Coach Waiting', expectedMood: 'thinking' },
  { id: 'night', label: 'Late Night', expectedMood: 'sleeping' },
];

export const BrandStudioPage: React.FC<BrandStudioPageProps> = ({
  onBackToApp,
}) => {
  const [selectedConcept, setSelectedConcept] = useState<LogoConcept>(
    DEFAULT_LOGO_CONCEPT
  );
  const [previewMood, setPreviewMood] = useState<MochiMood>('chill');
  const [masterMissing, setMasterMissing] = useState(false);

  const handleScenarioClick = (scenarioId: string) => {
    if (scenarioId === 'coach') {
      setPreviewMood(resolveMochiMood({ coachWaiting: true }).mood);
    } else if (scenarioId === 'milestone') {
      setPreviewMood(
        resolveMochiMood({ recentMilestoneTitle: 'Laptop Upgrade' }).mood
      );
    } else if (scenarioId === 'over') {
      setPreviewMood(
        resolveMochiMood({
          runway: {
            daysRemaining: 8,
            cycleDays: 30,
            cycleProgressRatio: 0.73,
            liquidBalanceCents: 120000,
            upcomingBillsCents: 150000,
            spendableAfterBillsCents: 0,
            dailySafeSpendCents: 0,
            expectedDailyBudgetCents: 50000,
            pace: 'over',
            spentThisCycleCents: 820000,
            incomeThisCycleCents: 800000,
            nextAllowanceLabel: '1 Dec',
          },
        }).mood
      );
    } else if (scenarioId === 'night') {
      setPreviewMood(
        resolveMochiMood({
          nowUtcIso: '2026-11-14T18:30:00.000Z', // 12:00 AM IST
        }).mood
      );
    } else {
      setPreviewMood(
        resolveMochiMood({
          nowUtcIso: '2026-11-14T08:30:00.000Z', // 2:00 PM IST
          runway: {
            daysRemaining: 14,
            cycleDays: 30,
            cycleProgressRatio: 0.53,
            liquidBalanceCents: 980000,
            upcomingBillsCents: 80000,
            spendableAfterBillsCents: 900000,
            dailySafeSpendCents: 64200,
            expectedDailyBudgetCents: 50000,
            pace: 'ahead',
            spentThisCycleCents: 410000,
            incomeThisCycleCents: 1500000,
            nextAllowanceLabel: '1 Dec',
          },
        }).mood
      );
    }
  };

  return (
    <PageShell
      bottomNavPadding={false}
      maxWidthClass="max-w-6xl"
      contentClassName="space-y-8 pb-16"
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-3 min-w-0">
          <Pill
            variant="glass"
            size="sm"
            icon={<ArrowLeft className="w-3.5 h-3.5" />}
            onClick={onBackToApp}
          >
            Back to Mintly
          </Pill>
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-medium tracking-[-0.03em] text-[var(--ink)] truncate">
              Mintly Brand Studio
            </h1>
            <p className="text-xs sm:text-sm text-[var(--muted)]">
              Logo System · New Asset-Backed &lt;Mochi /&gt; (7 Moods × 4 Sizes) · {ALL_MINTLY_ICONS.length}-Icon Family
            </p>
          </div>
        </div>

        <TealFeatureCard padded={false} className="px-4 py-2.5 rounded-full">
          <MintlyLogoLockup concept={selectedConcept} tone="dark" compact />
        </TealFeatureCard>
      </header>

      {/* PART 1: NEW <MOCHI /> — ALL 7 MOODS AT ALL 4 SIZES ON LIGHT & DARK SURFACES */}
      <section aria-labelledby="mochi-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2
              id="mochi-heading"
              className="font-display text-xl sm:text-2xl font-medium tracking-[-0.02em] text-[var(--ink)]"
            >
              1. New Mochi Mascot · 7 Moods × 4 Sizes (Light &amp; Dark Teal)
            </h2>
            <p className="text-xs sm:text-sm text-[var(--muted)]">
              Glossy mint-teal orb body asset with percentage SVG eyes (#0B3B3A), spring mood states, 3–6s blink, and pointer gaze.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {AUTO_SCENARIOS.map((sc) => (
              <Pill
                key={sc.id}
                size="sm"
                variant={previewMood === sc.expectedMood ? 'ink' : 'glass'}
                onClick={() => handleScenarioClick(sc.id)}
              >
                {sc.label} → {sc.expectedMood}
              </Pill>
            ))}
          </div>
        </div>

        {/* Interactive Stage + Master Reference */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <WhiteCard className="lg:col-span-2 p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Light Surface Preview */}
            <div className="rounded-[22px] bg-[#F4F7F4] border border-[#0E2B2B]/8 p-5 flex flex-col items-center justify-between gap-4 min-h-[260px]">
              <div className="w-full flex items-center justify-between">
                <span className="text-xs font-medium text-[#0E2B2B]">
                  Light Surface · {MOCHI_MOOD_META[previewMood].label}
                </span>
                <span className="font-mono text-[11px] text-[#5F7370]">160px PNG</span>
              </div>
              <Mochi mood={previewMood} size={160} surface="light" />
              <p className="text-xs text-[#5F7370] text-center">
                {MOCHI_MOOD_META[previewMood].caption}
              </p>
            </div>

            {/* Dark Teal Surface Preview */}
            <div className="rounded-[22px] bg-[#0B3B3A] border border-white/10 p-5 flex flex-col items-center justify-between gap-4 min-h-[260px] text-white">
              <div className="w-full flex items-center justify-between">
                <span className="text-xs font-medium text-white">
                  Dark Teal Surface · {MOCHI_MOOD_META[previewMood].label}
                </span>
                <span className="font-mono text-[11px] text-[#DDEFE3]">Faint rim glow</span>
              </div>
              <Mochi mood={previewMood} size={160} surface="dark" />
              <p className="text-xs text-[#DDEFE3]/85 text-center">
                Tap Mochi or hover/move pointer to test spring squash &amp; gaze
              </p>
            </div>
          </WhiteCard>

          {/* Master Static Reference */}
          <WhiteCard className="p-5 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-medium text-[var(--ink)]">
                Master Asset Reference
              </h3>
              <p className="text-xs text-[var(--muted)] mt-0.5">
                Static master with baked eyes for brand page, README, app icon, favicon &amp; splash only.
              </p>
            </div>

            <div className="flex items-center justify-center gap-5 py-2">
              <div className="flex flex-col items-center gap-1.5">
                {!masterMissing ? (
                  <img
                    src={MOCHI_ASSETS.master1024}
                    alt="Mochi master reference 1024px"
                    width={96}
                    height={96}
                    decoding="async"
                    onError={() => setMasterMissing(true)}
                    className="w-24 h-24 object-contain"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full border border-dashed border-[#0B3B3A]/30 bg-[#A9D6B8]/25 flex items-center justify-center text-[11px] font-mono text-[var(--muted)] text-center px-2">
                    master PNG missing
                  </div>
                )}
                <span className="font-mono text-[10px] text-[var(--muted)]">
                  mochi-master.png
                </span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                {!masterMissing ? (
                  <img
                    src={MOCHI_ASSETS.master256}
                    alt="Mochi master reference 256px WebP"
                    width={64}
                    height={64}
                    decoding="async"
                    onError={() => setMasterMissing(true)}
                    className="w-16 h-16 object-contain"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full border border-dashed border-[#0B3B3A]/30 bg-[#A9D6B8]/25 flex items-center justify-center text-[10px] font-mono text-[var(--muted)] text-center px-1">
                    256.webp
                  </div>
                )}
                <span className="font-mono text-[10px] text-[var(--muted)]">
                  -256.webp
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface-subtle)] p-3 text-[11px] font-mono text-[var(--muted)] space-y-1">
              <p>Eye L: 40.6% x / 46.3% y · R: 59.8% x / 46.3% y</p>
              <p>Pill: 10.4% × 19.1% · Ink #0B3B3A</p>
              <p>≤96px → 256.webp · ≥160px → 1024.png</p>
            </div>
          </WhiteCard>
        </div>

        {/* MATRIX A: ALL 7 MOODS × ALL 4 SIZES ON LIGHT SURFACE */}
        <WhiteCard className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-medium text-[var(--ink)]">
              Light Surface Matrix · 7 Moods × 4 Sizes (28px, 40px, 96px, 160px)
            </h3>
            <span className="font-mono text-[11px] text-[var(--muted)]">
              28px simplifies eyes &amp; hides sparkles
            </span>
          </div>

          <div className="space-y-4">
            {MOCHI_MOODS.map((mood) => {
              const info = MOCHI_MOOD_META[mood];
              return (
                <div
                  key={`light-${mood}`}
                  data-testid={`brand-mochi-light-${mood}`}
                  className="rounded-[20px] bg-[#F4F7F4] border border-[#0E2B2B]/8 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-[180px] space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-semibold text-[#0E2B2B]">
                        {info.label}
                      </span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[#DDEFE3] text-[#0B3B3A]">
                        {info.autoTrigger}
                      </span>
                    </div>
                    <p className="text-xs text-[#5F7370]">{info.caption}</p>
                  </div>

                  <div className="flex flex-wrap items-end gap-5 sm:gap-7">
                    {MOCHI_SHOWCASE_SIZES.map((sz) => (
                      <div
                        key={`light-${mood}-${sz}`}
                        data-testid={`mochi-sample-light-${mood}-${sz}`}
                        className="flex flex-col items-center gap-2"
                      >
                        <Mochi mood={mood} size={sz} surface="light" />
                        <span className="font-mono text-[11px] text-[#5F7370]">
                          {sz}px
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </WhiteCard>

        {/* MATRIX B: ALL 7 MOODS × ALL 4 SIZES ON DARK TEAL SURFACE */}
        <TealFeatureCard className="p-5 sm:p-6 space-y-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-medium text-white">
              Dark Teal Surface Matrix (#0B3B3A) · 7 Moods × 4 Sizes (28px, 40px, 96px, 160px)
            </h3>
            <span className="font-mono text-[11px] text-[#DDEFE3]">
              Includes faint light rim glow
            </span>
          </div>

          <div className="space-y-4">
            {MOCHI_MOODS.map((mood) => {
              const info = MOCHI_MOOD_META[mood];
              return (
                <div
                  key={`dark-${mood}`}
                  data-testid={`brand-mochi-dark-${mood}`}
                  className="rounded-[20px] bg-[#0B3B3A] border border-white/12 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="min-w-[180px] space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-semibold text-white">
                        {info.label}
                      </span>
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-white/12 text-[#DDEFE3]">
                        {info.autoTrigger}
                      </span>
                    </div>
                    <p className="text-xs text-[#DDEFE3]/80">{info.caption}</p>
                  </div>

                  <div className="flex flex-wrap items-end gap-5 sm:gap-7">
                    {MOCHI_SHOWCASE_SIZES.map((sz) => (
                      <div
                        key={`dark-${mood}-${sz}`}
                        data-testid={`mochi-sample-dark-${mood}-${sz}`}
                        className="flex flex-col items-center gap-2"
                      >
                        <Mochi mood={mood} size={sz} surface="dark" />
                        <span className="font-mono text-[11px] text-[#DDEFE3]/85">
                          {sz}px
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </TealFeatureCard>
      </section>

      {/* PART 2: 3 LOGO CONCEPTS SIDE BY SIDE (LIGHT + DARK TEAL) */}
      <section aria-labelledby="logo-heading" className="space-y-4">
        <div>
          <h2
            id="logo-heading"
            className="font-display text-xl sm:text-2xl font-medium tracking-[-0.02em] text-[var(--ink)]"
          >
            2. Logo Directions (Light &amp; Deep Teal)
          </h2>
          <p className="text-xs sm:text-sm text-[var(--muted)]">
            Concept A is wired as the default direction. Tap any direction to preview it live.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {CONCEPTS.map((concept) => {
            const isActive = selectedConcept === concept;
            const meta = LOGO_CONCEPT_META[concept];

            return (
              <WhiteCard
                key={concept}
                as="article"
                ariaLabel={meta.title}
                className={`space-y-4 flex flex-col justify-between transition-all ${
                  isActive
                    ? 'ring-2 ring-[var(--teal-900)]'
                    : 'ring-1 ring-[var(--hairline-soft)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-medium tracking-[-0.01em] text-[var(--ink)]">
                      {meta.title}
                    </h3>
                    <p className="text-xs text-[var(--muted)] mt-0.5">{meta.subtitle}</p>
                  </div>
                  <Pill
                    variant={isActive ? 'ink' : 'sageTint'}
                    size="sm"
                    icon={isActive ? <Check className="w-3.5 h-3.5" /> : undefined}
                    onClick={() => setSelectedConcept(concept)}
                  >
                    {isActive ? 'Active' : 'Preview'}
                  </Pill>
                </div>

                {/* Deep Teal Canvas Lockup, 16px Micro & App Icon */}
                <div className="rounded-[22px] bg-[#0B3B3A] p-4 space-y-4 border border-white/10 text-white">
                  <div className="flex items-center justify-between gap-3">
                    <MintlyLogoLockup concept={concept} tone="dark" />
                    <div className="flex items-center gap-2 text-[11px] font-mono text-[#DDEFE3]">
                      <span>16px</span>
                      <span className="p-1.5 rounded-lg bg-white/10">
                        <MintlyLogomark concept={concept} size={16} animateOnLoad={false} />
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <MintlyAppIcon concept={concept} size={56} tone="dark" />
                    <div className="flex-1 min-w-0">
                      <MintlySplashMark concept={concept} tone="dark" />
                    </div>
                  </div>
                </div>

                {/* Light Canvas Lockup, 16px Micro & App Icon */}
                <div className="rounded-[22px] bg-[#F4F7F4] p-4 space-y-4 border border-[#0E2B2B]/8 text-[#0E2B2B]">
                  <div className="flex items-center justify-between gap-3">
                    <MintlyLogoLockup concept={concept} tone="light" />
                    <div className="flex items-center gap-2 text-[11px] font-mono text-[#6B7F7C]">
                      <span>16px</span>
                      <span className="p-1.5 rounded-lg bg-[#DDEFE3]">
                        <MintlyLogomark concept={concept} size={16} animateOnLoad={false} />
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <MintlyAppIcon concept={concept} size={56} tone="light" />
                    <div className="flex-1 min-w-0">
                      <MintlySplashMark concept={concept} tone="light" />
                    </div>
                  </div>
                </div>
              </WhiteCard>
            );
          })}
        </div>
      </section>

      {/* PART 3: CUSTOM 24PX DUOTONE ICON FAMILY */}
      <section aria-labelledby="icons-heading" className="space-y-4">
        <div>
          <h2
            id="icons-heading"
            className="font-display text-xl sm:text-2xl font-medium tracking-[-0.02em] text-[var(--ink)]"
          >
            3. Custom Icon Family ({ALL_MINTLY_ICONS.length} Icons)
          </h2>
          <p className="text-xs sm:text-sm text-[var(--muted)]">
            24px grid · Chunky rounded strokes · Duotone CSS tokens · Tinted category badges
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-3">
          {ALL_MINTLY_ICONS.map((item) => (
            <WhiteCard
              key={item.name}
              padded={false}
              className="p-3.5 flex flex-col items-center text-center gap-2.5"
            >
              <div
                data-testid={`brand-icon-${item.name}`}
                className="flex flex-col items-center gap-2 w-full"
              >
                <div className="flex items-center gap-2.5">
                  <CategoryBadgeIcon name={item.name} color={item.color} size={44} />
                  <Icon
                    name={item.name}
                    size={22}
                    color="var(--ink)"
                    accentColor={item.color}
                  />
                </div>
                <div className="min-w-0 w-full">
                  <p className="text-xs font-medium text-[var(--ink)] truncate">
                    {item.label}
                  </p>
                  <p className="font-mono text-[10px] text-[var(--muted)] truncate">
                    {item.name}
                  </p>
                </div>
              </div>
            </WhiteCard>
          ))}
        </div>
      </section>
    </PageShell>
  );
};
