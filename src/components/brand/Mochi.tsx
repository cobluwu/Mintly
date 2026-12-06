import React, { useEffect, useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react';
import {
  MOCHI_EYE_GEOMETRY,
  MOCHI_MOOD_META,
  clampGazeOffset,
  computeHighlightDotOffset,
  getMochiBodyAssetSrc,
  getMochiOrbTheme,
  getMochiRenderDetail,
  preloadMochiAssets,
  type MochiMood,
  type MochiOrbThemeId,
} from './mochiLogic';

export type { MochiMood, MochiOrbThemeId };

export interface MochiProps {
  mood?: MochiMood;
  size?: number;
  surface?: 'light' | 'dark';
  orbTheme?: MochiOrbThemeId;
  interactive?: boolean;
  trackPointer?: boolean;
  glanceOverride?: { x: number; y: number } | null;
  onTap?: () => void;
  className?: string;
}

const EYE_SPRING = {
  type: 'spring' as const,
  stiffness: 340,
  damping: 26,
  mass: 0.7,
};

const SQUASH_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 18,
};

const GAZE_SPRING = {
  stiffness: 190,
  damping: 22,
  mass: 0.45,
};

const HIGHLIGHT_SPRING = {
  stiffness: 280,
  damping: 22,
  mass: 0.35,
};

function getMoodGlanceOffset(mood: MochiMood): { x: number; y: number } {
  switch (mood) {
    case 'thinking':
      return { x: 2.35, y: -2.55 };
    case 'proud':
      return { x: 0, y: -2.35 };
    case 'worried':
      return { x: 0, y: 0.9 };
    case 'chill':
      return { x: 0, y: 0.85 };
    default:
      return { x: 0, y: 0 };
  }
}

export const Mochi: React.FC<MochiProps> = ({
  mood = 'chill',
  size = 96,
  surface = 'light',
  orbTheme,
  interactive = true,
  trackPointer = true,
  glanceOverride = null,
  onTap,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prefersReduced = Boolean(useReducedMotion());
  const [isOnScreen, setIsOnScreen] = useState(true);
  const [isBlinking, setIsBlinking] = useState(false);
  const [squashKey, setSquashKey] = useState(0);
  const [assetUnavailable, setAssetUnavailable] = useState(false);
  const prevMoodRef = useRef<MochiMood>(mood);

  const meta = MOCHI_MOOD_META[mood];
  const detail = getMochiRenderDetail(size);
  const bodySrc = getMochiBodyAssetSrc(size);
  const explicitTheme = orbTheme ? getMochiOrbTheme(orbTheme) : null;

  // Smooth spring-driven gaze tracking + inner eye white highlight tracking
  const rawGazeX = useMotionValue(0);
  const rawGazeY = useMotionValue(0);
  const gazeX = useSpring(rawGazeX, GAZE_SPRING);
  const gazeY = useSpring(rawGazeY, GAZE_SPRING);

  const pillHeight =
    mood === 'chill'
      ? 14.8
      : mood === 'worried'
        ? 16.4
        : mood === 'thinking'
          ? 17.8
          : MOCHI_EYE_GEOMETRY.heightPct;
  const pillY = mood === 'chill' ? -5.8 : -pillHeight / 2;
  const pillCenterY = pillY + pillHeight / 2;

  const restHighlight = computeHighlightDotOffset(0, 0, pillHeight, pillY, false);
  const rawHighlightX = useMotionValue(restHighlight.x);
  const rawHighlightY = useMotionValue(restHighlight.y);
  const highlightX = useSpring(rawHighlightX, HIGHLIGHT_SPRING);
  const highlightY = useSpring(rawHighlightY, HIGHLIGHT_SPRING);

  useEffect(() => {
    preloadMochiAssets();
  }, []);

  useEffect(() => {
    setAssetUnavailable(false);
  }, [bodySrc]);

  // Pause idle motion, blinking, and tracking while off-screen
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsOnScreen(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsOnScreen(entry.isIntersecting);
        }
      },
      { rootMargin: '40px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Subtle squash & stretch when mood changes
  useEffect(() => {
    if (prevMoodRef.current !== mood) {
      prevMoodRef.current = mood;
      if (!prefersReduced) {
        setSquashKey((k) => k + 1);
      }
    }
  }, [mood, prefersReduced]);

  // Random blink every 3 to 6 seconds
  useEffect(() => {
    if (prefersReduced || !isOnScreen || mood === 'sleeping') {
      setIsBlinking(false);
      return;
    }

    let timeoutId: number | undefined;
    let openId: number | undefined;

    const scheduleBlink = () => {
      const delayMs = 3000 + Math.random() * 3000;
      timeoutId = window.setTimeout(() => {
        setIsBlinking(true);
        openId = window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 145);
      }, delayMs);
    };

    scheduleBlink();
    return () => {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
      if (openId !== undefined) window.clearTimeout(openId);
    };
  }, [isOnScreen, mood, prefersReduced]);

  // Pointer & touch gaze + inner eye highlight tracking
  useEffect(() => {
    const rest = computeHighlightDotOffset(0, 0, pillHeight, pillY, false);
    if (
      !trackPointer ||
      prefersReduced ||
      !isOnScreen ||
      mood === 'sleeping' ||
      typeof window === 'undefined'
    ) {
      rawGazeX.set(0);
      rawGazeY.set(0);
      rawHighlightX.set(rest.x);
      rawHighlightY.set(rest.y);
      return;
    }

    const handlePointer = (clientX: number, clientY: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const maxInfluence = Math.max(160, rect.width * 2.6);
      const nx = (clientX - cx) / maxInfluence;
      const ny = (clientY - cy) / maxInfluence;
      const clamped = clampGazeOffset(nx, ny, detail.isMicro ? 1.4 : 2.1);
      rawGazeX.set(clamped.x);
      rawGazeY.set(clamped.y);

      const hl = computeHighlightDotOffset(nx, ny, pillHeight, pillY, true);
      rawHighlightX.set(hl.x);
      rawHighlightY.set(hl.y);
    };

    const onPointerMove = (ev: PointerEvent) => {
      handlePointer(ev.clientX, ev.clientY);
    };

    const onTouchMove = (ev: TouchEvent) => {
      const touch = ev.touches[0];
      if (touch) handlePointer(touch.clientX, touch.clientY);
    };

    const onPointerLeave = () => {
      rawGazeX.set(0);
      rawGazeY.set(0);
      rawHighlightX.set(rest.x);
      rawHighlightY.set(rest.y);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [
    detail.isMicro,
    isOnScreen,
    mood,
    pillHeight,
    pillY,
    prefersReduced,
    rawGazeX,
    rawGazeY,
    rawHighlightX,
    rawHighlightY,
    trackPointer,
  ]);

  const handleActivate = () => {
    if (!interactive) return;
    if (!prefersReduced) {
      setSquashKey((k) => k + 1);
    }
    onTap?.();
  };

  const animateIdle = !prefersReduced && isOnScreen;
  const floatAmp = Math.max(2, Math.round(size * 0.032));
  const glance = glanceOverride ?? getMoodGlanceOffset(mood);

  const isArcMood = mood === 'happy' || mood === 'celebrating';
  const isSleepMood = mood === 'sleeping';

  const glowSize = Math.round(size * 1.24);
  const glowBlur = Math.max(8, Math.round(size * 0.14));

  return (
    <div
      ref={containerRef}
      role={interactive ? 'button' : 'img'}
      tabIndex={interactive ? 0 : undefined}
      aria-label={`Mochi (${meta.label})`}
      data-testid="mochi"
      data-mochi-mood={mood}
      data-mochi-size={size}
      data-mochi-surface={surface}
      onClick={handleActivate}
      onKeyDown={(ev) => {
        if (!interactive) return;
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          handleActivate();
        }
      }}
      style={
        {
          width: size,
          height: size,
          ...(explicitTheme
            ? {
                '--mochi-orb-filter': explicitTheme.orbFilter,
                ...(explicitTheme.glowColor
                  ? { '--mochi-theme-glow': explicitTheme.glowColor }
                  : {}),
                ...(explicitTheme.glowColorDark
                  ? { '--mochi-theme-glow-dark': explicitTheme.glowColorDark }
                  : {}),
              }
            : {}),
        } as React.CSSProperties
      }
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${
        interactive
          ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--teal-900)] rounded-full'
          : ''
      } ${className}`}
    >
      {/* Mood-tinted soft blurred radial glow behind the orb */}
      <motion.div
        aria-hidden="true"
        animate={{
          opacity: meta.glowOpacity,
          scale: animateIdle ? [0.97, 1.05, 0.97] : 1,
        }}
        transition={
          animateIdle
            ? {
                opacity: { duration: 0.45 },
                scale: {
                  duration: meta.breathDurationSec,
                  repeat: Infinity,
                  ease: 'easeInOut',
                },
              }
            : { duration: 0.25 }
        }
        style={{
          width: glowSize,
          height: glowSize,
          filter: `blur(${glowBlur}px)`,
          background:
            mood === 'worried' || mood === 'celebrating'
              ? `radial-gradient(circle, ${
                  surface === 'dark' ? meta.glowColorDark : meta.glowColor
                } 0%, transparent 72%)`
              : `radial-gradient(circle, var(${
                  surface === 'dark' ? '--mochi-theme-glow-dark' : '--mochi-theme-glow'
                }, ${surface === 'dark' ? meta.glowColorDark : meta.glowColor}) 0%, transparent 72%)`,
        }}
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
      />

      {/* Soft contact shadow beneath the orb */}
      <motion.div
        aria-hidden="true"
        animate={{
          opacity: mood === 'sleeping' ? 0.16 : mood === 'proud' ? 0.2 : 0.26,
          scaleX: animateIdle ? [1, 0.92, 1] : 1,
        }}
        transition={
          animateIdle
            ? {
                duration: meta.breathDurationSec,
                repeat: Infinity,
                ease: 'easeInOut',
              }
            : { duration: 0.2 }
        }
        style={{
          width: Math.max(18, Math.round(size * 0.64)),
          height: Math.max(4, Math.round(size * 0.11)),
          bottom: -Math.max(2, Math.round(size * 0.055)),
          filter: `blur(${Math.max(2, Math.round(size * 0.045))}px)`,
          background:
            surface === 'dark'
              ? 'rgba(0, 12, 11, 0.56)'
              : 'rgba(11, 59, 58, 0.24)',
        }}
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-full"
      />

      {/* Orbiting thin light ring for 'thinking' mood (hidden at 28px) */}
      {mood === 'thinking' && detail.showOrbitRing && (
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          animate={animateIdle ? { rotate: 360 } : undefined}
          transition={
            animateIdle
              ? { duration: 5.2, repeat: Infinity, ease: 'linear' }
              : undefined
          }
          style={{ width: size * 1.16, height: size * 1.16 }}
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-visible"
        >
          <circle
            cx="60"
            cy="60"
            r="56"
            fill="none"
            stroke={surface === 'dark' ? '#BFF2DC' : '#0B3B3A'}
            strokeOpacity={surface === 'dark' ? 0.34 : 0.2}
            strokeWidth="1.4"
            strokeDasharray="62 290"
            strokeLinecap="round"
          />
          <circle
            cx="60"
            cy="4"
            r="2.4"
            fill={surface === 'dark' ? '#E4FFF4' : '#0B3B3A'}
            fillOpacity={surface === 'dark' ? 0.85 : 0.45}
          />
        </motion.svg>
      )}

      {/* Celebratory leaf, coin, and star sparkles (hidden at 28px) */}
      {mood === 'celebrating' && detail.showSparkles && (
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          animate={
            animateIdle
              ? { y: [0, -3, 0], opacity: [0.78, 1, 0.78] }
              : { opacity: 0.95 }
          }
          transition={
            animateIdle
              ? { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 0.2 }
          }
          style={{ width: size * 1.24, height: size * 1.24 }}
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 overflow-visible z-30"
        >
          {/* Tiny star (upper left) */}
          <path
            d="M18 22L20 26.8L25 28.8L20 30.8L18 35.6L16 30.8L11 28.8L16 26.8Z"
            fill="#E8B64C"
          />
          {/* Tiny coin (upper right) */}
          <circle cx="101" cy="24" r="5.5" fill="#E8B64C" />
          <circle cx="101" cy="24" r="3" fill="#FFF3C4" fillOpacity="0.65" />
          {/* Tiny mint leaf (bottom right) */}
          <path
            d="M99 91C106 86 111 91 107 98C103 102 97 97 99 91Z"
            fill="#6DC397"
          />
        </motion.svg>
      )}

      {/* Breathing & Floating Body Wrapper (transform + opacity only) */}
      <motion.div
        animate={
          animateIdle
            ? {
                y: [
                  meta.restLiftPx,
                  meta.restLiftPx - floatAmp - (mood === 'celebrating' ? 3 : 0),
                  meta.restLiftPx,
                ],
                scale: [1, 1.03, 1],
                opacity: meta.bodyOpacity,
              }
            : {
                y: prefersReduced ? 0 : meta.restLiftPx,
                scale: 1,
                opacity: meta.bodyOpacity,
              }
        }
        transition={
          animateIdle
            ? {
                y: {
                  duration:
                    mood === 'celebrating' ? 1.8 : meta.breathDurationSec,
                  repeat: Infinity,
                  ease: 'easeInOut',
                },
                scale: {
                  duration: meta.breathDurationSec,
                  repeat: Infinity,
                  ease: 'easeInOut',
                },
                opacity: { duration: 0.35 },
              }
            : { duration: 0.25 }
        }
        className="relative w-full h-full flex items-center justify-center"
      >
        {/* Tap & Mood-change Squash-and-Stretch Wrapper */}
        <motion.div
          key={squashKey}
          initial={
            squashKey > 0 && !prefersReduced
              ? { scaleX: 1.08, scaleY: 0.92 }
              : false
          }
          animate={{ scaleX: 1, scaleY: 1 }}
          transition={SQUASH_SPRING}
          className="relative w-full h-full rounded-full flex items-center justify-center"
          style={
            surface === 'dark'
              ? {
                  boxShadow:
                    '0 0 12px 1px rgba(190, 246, 224, 0.22), inset 0 0 0 1px rgba(210, 250, 234, 0.22)',
                }
              : undefined
          }
        >
          {/* User's Orb Body Asset — No redrawing; optional Orb Theme CSS variable override */}
          {!assetUnavailable ? (
            <img
              src={bodySrc}
              alt=""
              aria-hidden="true"
              decoding="async"
              draggable={false}
              onLoad={() => setAssetUnavailable(false)}
              onError={() => setAssetUnavailable(true)}
              style={{ filter: 'var(--mochi-orb-filter, none)' }}
              className="relative z-10 w-full h-full object-contain pointer-events-none select-none"
            />
          ) : (
            <div
              aria-hidden="true"
              className={`relative z-10 w-[92%] h-[92%] rounded-full border border-dashed ${
                surface === 'dark'
                  ? 'border-[#A9D6B8]/45 bg-[#6DC397]/15'
                  : 'border-[#0B3B3A]/25 bg-[#A9D6B8]/30'
              }`}
            />
          )}

          {/* SVG Eyes Overlay (percentage-based viewBox 0..100) */}
          <svg
            viewBox="0 0 100 100"
            width={size}
            height={size}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 w-full h-full overflow-visible"
          >
            {[
              {
                id: 'left',
                cx: MOCHI_EYE_GEOMETRY.left.cxPct,
                cy: MOCHI_EYE_GEOMETRY.left.cyPct,
                tiltDeg: mood === 'worried' ? -13 : 0,
              },
              {
                id: 'right',
                cx: MOCHI_EYE_GEOMETRY.right.cxPct,
                cy: MOCHI_EYE_GEOMETRY.right.cyPct,
                tiltDeg: mood === 'worried' ? 13 : 0,
              },
            ].map((eye) => (
              <g
                key={eye.id}
                transform={`translate(${eye.cx}, ${eye.cy})`}
              >
                {/* Pointer gaze offset */}
                <motion.g style={{ x: gazeX, y: gazeY }}>
                  {/* Mood glance offset + worried inward tilt */}
                  <motion.g
                    animate={{
                      x: glance.x,
                      y: glance.y,
                      rotate: eye.tiltDeg,
                    }}
                    transition={EYE_SPRING}
                  >
                    {/* Blink wrapper */}
                    <motion.g
                      animate={{
                        scaleY: isBlinking && !isSleepMood ? 0.08 : 1,
                      }}
                      transition={{ duration: 0.09, ease: 'easeInOut' }}
                      style={{ transformOrigin: '0px 0px' }}
                    >
                    {isArcMood ? (
                      <motion.path
                        d={
                          mood === 'celebrating'
                            ? 'M -5.4 2.0 Q 0 -6.2 5.4 2.0'
                            : 'M -5.1 1.6 Q 0 -4.8 5.1 1.6'
                        }
                        fill="none"
                        stroke={MOCHI_EYE_GEOMETRY.ink}
                        strokeWidth={detail.simplifiedEyes ? 3.2 : 2.8}
                        strokeLinecap="round"
                        initial={{ pathLength: 0.7, opacity: 0.6 }}
                        animate={{ pathLength: 1, opacity: 1 }}
                        transition={EYE_SPRING}
                      />
                    ) : isSleepMood ? (
                      <motion.path
                        d="M -5.0 0.8 Q 0 3.2 5.0 0.8"
                        fill="none"
                        stroke={MOCHI_EYE_GEOMETRY.ink}
                        strokeWidth={detail.simplifiedEyes ? 2.5 : 2.1}
                        strokeLinecap="round"
                        initial={{ opacity: 0.6 }}
                        animate={{ opacity: 0.92 }}
                        transition={EYE_SPRING}
                      />
                    ) : (
                      <motion.g
                        initial={{ y: pillCenterY }}
                        animate={{ y: pillCenterY }}
                        transition={EYE_SPRING}
                      >
                        <rect
                          x={-MOCHI_EYE_GEOMETRY.widthPct / 2}
                          y={-pillHeight / 2}
                          width={MOCHI_EYE_GEOMETRY.widthPct}
                          height={pillHeight}
                          rx={MOCHI_EYE_GEOMETRY.rxPct}
                          fill={MOCHI_EYE_GEOMETRY.ink}
                        />
                        {detail.showHighlightDot && (
                          <motion.g
                            data-testid={`mochi-eye-highlight-${eye.id}`}
                            style={{ x: highlightX, y: highlightY }}
                          >
                            <circle
                              cx={0}
                              cy={0}
                              r={MOCHI_EYE_GEOMETRY.highlight.rPct}
                              fill="#FFFFFF"
                              fillOpacity={mood === 'chill' ? 0.92 : 0.98}
                            />
                          </motion.g>
                        )}
                      </motion.g>
                    )}
                    </motion.g>
                  </motion.g>
                </motion.g>
              </g>
            ))}
          </svg>
        </motion.div>
      </motion.div>
    </div>
  );
};
