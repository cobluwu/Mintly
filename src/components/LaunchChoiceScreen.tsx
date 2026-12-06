import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Compass, Sparkles } from 'lucide-react';
import type { LanguageCode } from '../shared/types';
import { SPRING_BOUNCY, triggerHaptic } from '../shared/motion';
import { MintlyAppIcon } from './brand/MintlyLogo';
import { Mochi } from './brand/Mochi';

interface LaunchChoiceScreenProps {
  language?: LanguageCode;
  isDark?: boolean;
  onExploreDemo: () => void;
  onStartFresh: () => void;
}

export const LaunchChoiceScreen: React.FC<LaunchChoiceScreenProps> = ({
  language = 'en',
  isDark = false,
  onExploreDemo,
  onStartFresh,
}) => {
  const isHi = language === 'hinglish';

  return (
    <div
      data-testid="launch-choice-screen"
      className="relative min-h-screen w-full overflow-hidden mintly-atmosphere-bg text-[var(--ink)] flex flex-col"
    >
      {/* Subtle atmospheric grain matching Mintly's L0 canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 mintly-grain-overlay opacity-75"
      />

      <main className="relative z-10 flex-1 w-full max-w-[460px] mx-auto px-5 py-8 sm:py-12 flex flex-col justify-between gap-8">
        {/* Top Brand Lockup */}
        <motion.header
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={SPRING_BOUNCY}
          className="flex items-center justify-center gap-2.5 pt-2"
        >
          <MintlyAppIcon size={36} tone={isDark ? 'dark' : 'light'} />
          <span className="font-display font-extrabold tracking-tight leading-none text-xl text-[var(--ink)] whitespace-nowrap">
            Mintly
          </span>
        </motion.header>

        {/* Center Focal Anchor: Mochi (happy mood, cursor-tracking eyes) + Tagline */}
        <motion.section
          initial={{ opacity: 0, scale: 0.94, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ ...SPRING_BOUNCY, delay: 0.05 }}
          className="flex flex-col items-center text-center gap-6 my-auto"
        >
          <div className="relative flex items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute w-48 h-48 rounded-full blur-3xl pointer-events-none"
              style={{
                background:
                  'radial-gradient(circle, rgba(169, 214, 184, 0.55) 0%, rgba(11, 59, 58, 0.12) 68%, transparent 100%)',
              }}
            />
            <Mochi mood="happy" size={140} interactive={true} />
          </div>

          <div className="max-w-[320px]">
            <h1 className="font-display text-[32px] sm:text-[36px] font-semibold leading-[1.12] tracking-[-0.03em] text-[var(--ink)]">
              {isHi ? 'Aapka campus paisa, sorted' : 'Your campus money, sorted'}
            </h1>
          </div>
        </motion.section>

        {/* Bottom Thumb-Zone Actions: Start Fresh (primary) + Explore Demo (secondary) */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...SPRING_BOUNCY, delay: 0.1 }}
          aria-label="Choose how to start Mintly"
          className="space-y-3 pb-2"
        >
          <button
            type="button"
            data-testid="launch-start-fresh-btn"
            onClick={() => {
              triggerHaptic(12);
              onStartFresh();
            }}
            className="w-full min-h-[64px] px-5 py-3.5 rounded-[24px] bg-[var(--teal-900)] hover:bg-[var(--teal-800)] active:scale-[0.985] text-white shadow-[var(--shadow-teal)] transition-all flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--teal-900)]"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-full bg-white/12 text-[#A9D6B8] flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold tracking-[-0.01em] text-white">
                  Start fresh
                </p>
                <p className="text-xs text-[#DDEFE3]/85">
                  {isHi
                    ? 'Apni pocket money aur goals set karo'
                    : 'Set up your own budget & goals'}
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#A9D6B8] shrink-0" />
          </button>

          <button
            type="button"
            data-testid="launch-explore-demo-btn"
            onClick={() => {
              triggerHaptic(10);
              onExploreDemo();
            }}
            className="w-full min-h-[64px] px-5 py-3.5 rounded-[24px] mintly-white-card hover:bg-[var(--surface-l2)] active:scale-[0.985] text-[var(--ink)] transition-all flex items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--teal-900)]"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-10 h-10 rounded-full bg-[var(--sage-100)] text-[var(--teal-900)] dark:text-[var(--sage-300)] flex items-center justify-center shrink-0">
                <Compass className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
                  Explore the demo
                </p>
                <p className="text-xs text-[var(--muted)]">
                  {isHi
                    ? 'Maya ka hostel budget explore karo'
                    : "Try Maya's sample hostel budget"}
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[var(--muted)] shrink-0" />
          </button>

          <p className="text-[11px] text-center text-[var(--muted)] pt-1">
            {isHi
              ? 'Settings se kabhi bhi Demo aur Fresh ke beech switch kar sakte ho.'
              : 'You can switch between demo and fresh anytime in Settings.'}
          </p>
        </motion.section>
      </main>
    </div>
  );
};
