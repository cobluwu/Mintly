import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import confetti from 'canvas-confetti';
import { SPRING_BOUNCY, triggerHaptic } from '../shared/motion';
import { Mochi } from './brand/Mochi';
import { resolveMemberInitials, resolveOrbPalette } from './ui/avatarPalette';

export interface SuccessCelebrationData {
  id: string;
  headline: string;
  subline: string;
  accentColor?: string;
  variant?: 'default' | 'settle';
  fromLabel?: string;
  toLabel?: string;
  fromMemberId?: string;
  toMemberId?: string;
}

interface SuccessCelebrationProps {
  data: SuccessCelebrationData | null;
  onDismiss: () => void;
}

const BURST_PARTICLES = [
  { angle: 0, color: '#0B3B3A', dist: 62 },
  { angle: 45, color: '#A9D6B8', dist: 68 },
  { angle: 90, color: '#E8B64C', dist: 58 },
  { angle: 135, color: '#6B7F7C', dist: 66 },
  { angle: 180, color: '#E26D5C', dist: 60 },
  { angle: 225, color: '#A9D6B8', dist: 68 },
  { angle: 270, color: '#0B3B3A', dist: 58 },
  { angle: 315, color: '#E8B64C', dist: 64 },
];

export const SuccessCelebration: React.FC<SuccessCelebrationProps> = ({
  data,
  onDismiss,
}) => {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (!data) return;
    triggerHaptic([14, 30, 16]);
    if (!prefersReduced) {
      try {
        confetti({
          particleCount: data.variant === 'settle' ? 72 : 45,
          spread: data.variant === 'settle' ? 84 : 68,
          origin: { y: 0.55 },
          colors: ['#0B3B3A', '#A9D6B8', '#E8B64C', '#DDEFE3', '#E26D5C'],
        });
      } catch {
        // Ignore headless canvas errors
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    const timer = setTimeout(onDismiss, data.variant === 'settle' ? 3200 : 2500);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      clearTimeout(timer);
    };
  }, [data, onDismiss, prefersReduced]);

  const isSettle = data?.variant === 'settle';

  return (
    <AnimatePresence>
      {data && (
        <motion.div
          key={data.id}
          data-testid="success-celebration"
          data-celebration-variant={data.variant || 'default'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onDismiss}
          className="fixed inset-0 z-[70] bg-[#0E2B2B]/35 backdrop-blur-md flex items-center justify-center p-6"
        >
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ scale: 0.86, y: 20, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.92, y: 12, opacity: 0 }}
            transition={SPRING_BOUNCY}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-xs rounded-[30px] bg-[var(--surface-l2)] border border-[var(--white-border)] p-7 text-center flex flex-col items-center gap-4 shadow-[0_24px_60px_-18px_rgba(14,43,43,0.3)] overflow-hidden"
          >
            {isSettle ? (
              <div className="w-full space-y-2" data-testid="settle-coin-arc">
                <div className="relative h-24 w-full flex items-center justify-between px-4">
                  {/* Dashed Flight Arc */}
                  <svg
                    viewBox="0 0 220 76"
                    className="absolute inset-x-4 top-1 w-[calc(100%-32px)] h-20 pointer-events-none"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M 22 52 Q 110 -8 198 52"
                      stroke="#A9D6B8"
                      strokeWidth="2.5"
                      strokeDasharray="5 5"
                      strokeLinecap="round"
                    />
                  </svg>

                  {/* Animated Coins Flying Along Arc */}
                  {!prefersReduced &&
                    [0, 1, 2].map((coinIdx) => (
                      <motion.div
                        key={coinIdx}
                        initial={{ x: -66, y: 12, scale: 0.65, opacity: 0 }}
                        animate={{
                          x: [-66, 0, 68],
                          y: [12, -26, 12],
                          scale: [0.7, 1.12, 0.85],
                          opacity: [0, 1, 1, 0],
                        }}
                        transition={{
                          duration: 0.85,
                          delay: coinIdx * 0.14,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#E8B64C] border-2 border-[#0B3B3A] shadow-md flex items-center justify-center text-[11px] font-mono font-bold text-[#0E2B2B] z-20"
                        aria-hidden="true"
                      >
                        ₹
                      </motion.div>
                    ))}

                  {(() => {
                    const fromName = data.fromLabel || 'You';
                    const toName = data.toLabel || 'OK';
                    const fromPalette = resolveOrbPalette({
                      id: data.fromMemberId || fromName,
                      name: fromName,
                    });
                    const toPalette = resolveOrbPalette({
                      id: data.toMemberId || toName,
                      name: toName,
                    });
                    return (
                      <>
                        <div
                          style={{
                            background: `radial-gradient(circle at 30% 26%, ${fromPalette.from} 0%, ${fromPalette.to} 100%)`,
                            color: fromPalette.ink,
                          }}
                          className="relative z-10 w-11 h-11 rounded-full ring-2 ring-white shadow-sm flex items-center justify-center text-xs font-medium overflow-hidden"
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              background:
                                'radial-gradient(ellipse 68% 44% at 36% 20%, rgba(255,255,255,0.44) 0%, rgba(255,255,255,0) 76%)',
                            }}
                            className="pointer-events-none absolute inset-0"
                          />
                          <span className="relative z-10">
                            {resolveMemberInitials({ name: fromName })}
                          </span>
                        </div>

                        <motion.div
                          initial={{ scale: 0.82 }}
                          animate={{ scale: [0.85, 1.14, 1] }}
                          transition={{ ...SPRING_BOUNCY, delay: 0.35 }}
                          style={{
                            background: `radial-gradient(circle at 30% 26%, ${toPalette.from} 0%, ${toPalette.to} 100%)`,
                            color: toPalette.ink,
                          }}
                          className="relative z-10 w-12 h-12 rounded-full ring-2 ring-white shadow-md flex items-center justify-center text-xs font-medium overflow-hidden"
                        >
                          <span
                            aria-hidden="true"
                            style={{
                              background:
                                'radial-gradient(ellipse 68% 44% at 36% 20%, rgba(255,255,255,0.44) 0%, rgba(255,255,255,0) 76%)',
                            }}
                            className="pointer-events-none absolute inset-0"
                          />
                          <span className="relative z-10">
                            {resolveMemberInitials({ name: toName })}
                          </span>
                        </motion.div>
                      </>
                    );
                  })()}
                </div>

                {(data.fromLabel || data.toLabel) && (
                  <p className="text-[11px] font-mono text-[var(--muted)]">
                    {data.fromLabel || 'Payer'} → {data.toLabel || 'Receiver'}
                  </p>
                )}
              </div>
            ) : (
              <div className="relative w-20 h-20 flex items-center justify-center">
                {!prefersReduced &&
                  BURST_PARTICLES.map((p, idx) => {
                    const rad = (p.angle * Math.PI) / 180;
                    const tx = Math.cos(rad) * p.dist;
                    const ty = Math.sin(rad) * p.dist;
                    return (
                      <motion.span
                        key={idx}
                        initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                        animate={{ x: tx, y: ty, scale: [0, 1.2, 0], opacity: [1, 1, 0] }}
                        transition={{ duration: 0.7, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                        style={{ backgroundColor: p.color }}
                        className="absolute w-2.5 h-2.5 rounded-full"
                        aria-hidden="true"
                      />
                    );
                  })}

                <Mochi mood="celebrating" size={84} interactive={false} />
              </div>
            )}

            <motion.div
              initial={isSettle ? { scale: 0.92 } : undefined}
              animate={isSettle ? { scale: [0.92, 1.07, 1] } : undefined}
              transition={{ ...SPRING_BOUNCY, delay: 0.25 }}
              className="space-y-1"
            >
              <h2 className="font-display text-2xl font-medium tracking-[-0.02em] text-[var(--ink)]">
                {data.headline}
              </h2>
              <p className="text-sm text-[var(--muted)]">{data.subline}</p>
            </motion.div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={SPRING_BOUNCY}
              onClick={onDismiss}
              className="min-h-[44px] px-6 rounded-full bg-[var(--sage-100)] hover:opacity-90 text-xs font-medium text-[var(--ink)] cursor-pointer"
            >
              Done
            </motion.button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
