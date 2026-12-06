import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Mochi } from '../brand/Mochi';
import { SPRING_BOUNCY, triggerHaptic } from '../../shared/motion';

interface PullToRefreshProps {
  onRefresh: () => void | Promise<void>;
  isHinglish?: boolean;
  children: React.ReactNode;
}

const PULL_THRESHOLD = 62;
const MAX_PULL = 92;

/**
 * Tactile pull-to-refresh container with a Mochi-themed refresh indicator.
 * Activates only when scrolled to the top of the page (window.scrollY <= 2).
 */
export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  onRefresh,
  isHinglish = false,
  children,
}) => {
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startYRef = useRef<number | null>(null);
  const startXRef = useRef<number | null>(null);
  const engagedRef = useRef(false);
  const thresholdHapticRef = useRef(false);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshing) return;
    if (typeof window !== 'undefined' && window.scrollY > 2) return;
    const touch = e.touches[0];
    if (!touch) return;
    startYRef.current = touch.clientY;
    startXRef.current = touch.clientX;
    engagedRef.current = false;
    thresholdHapticRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (refreshing || startYRef.current === null || startXRef.current === null) return;
    if (typeof window !== 'undefined' && window.scrollY > 2) {
      startYRef.current = null;
      return;
    }
    const touch = e.touches[0];
    if (!touch) return;
    const dy = touch.clientY - startYRef.current;
    const dx = Math.abs(touch.clientX - startXRef.current);

    if (!engagedRef.current) {
      if (dy < 8 || dx > dy) return;
      engagedRef.current = true;
    }

    if (dy <= 0) {
      setPullPx(0);
      return;
    }

    // Rubber-band resistance curve
    const damped = Math.min(MAX_PULL, Math.round(dy * 0.52));
    setPullPx(damped);

    if (damped >= PULL_THRESHOLD && !thresholdHapticRef.current) {
      thresholdHapticRef.current = true;
      triggerHaptic(10);
    }
  };

  const handleTouchEnd = async () => {
    if (startYRef.current === null) return;
    startYRef.current = null;
    startXRef.current = null;
    engagedRef.current = false;

    if (pullPx >= PULL_THRESHOLD) {
      setRefreshing(true);
      setPullPx(52);
      triggerHaptic([8, 20, 10]);
      try {
        await Promise.resolve(onRefresh());
      } finally {
        window.setTimeout(() => {
          setRefreshing(false);
          setPullPx(0);
        }, 320);
      }
    } else {
      setPullPx(0);
    }
  };

  const ready = pullPx >= PULL_THRESHOLD;
  const indicatorVisible = pullPx > 6 || refreshing;
  const progress = Math.min(1, pullPx / PULL_THRESHOLD);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="relative"
    >
      {/* Mochi Pull Indicator */}
      <div
        aria-live="polite"
        data-testid="mochi-pull-refresh-indicator"
        style={{
          height: indicatorVisible ? `${Math.max(refreshing ? 48 : 0, pullPx)}px` : '0px',
          opacity: indicatorVisible ? Math.max(0.25, progress) : 0,
        }}
        className="overflow-hidden flex items-center justify-center transition-[height,opacity] duration-150 ease-out pointer-events-none select-none"
      >
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 dark:bg-[#122120]/85 border border-white/85 dark:border-white/14 shadow-sm">
          <motion.div
            animate={
              refreshing
                ? { rotate: [0, -10, 10, 0], scale: [1, 1.08, 1] }
                : { rotate: progress * 18, scale: 0.85 + progress * 0.2 }
            }
            transition={
              refreshing
                ? { duration: 0.55, repeat: Infinity, ease: 'easeInOut' }
                : SPRING_BOUNCY
            }
          >
            <Mochi
              mood={refreshing ? 'celebrating' : ready ? 'happy' : 'chill'}
              size={22}
              interactive={false}
            />
          </motion.div>
          <span className="text-[11px] font-medium text-[var(--ink)]">
            {refreshing
              ? isHinglish
                ? 'Hisaab update ho raha...'
                : 'Refreshing...'
              : ready
                ? isHinglish
                  ? 'Chhodo refresh ke liye'
                  : 'Release to refresh'
                : isHinglish
                  ? 'Neeche kheecho'
                  : 'Pull to refresh'}
          </span>
        </div>
      </div>

      {children}
    </div>
  );
};
