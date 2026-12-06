import type {
  AllowanceRunwaySummary,
  BudgetStatus,
  MochiOrbThemeId,
  SavingsVault,
} from '../../shared/types';
import { computeVaultMetrics } from '../../shared/finance';

export type { MochiOrbThemeId };

export type MochiMood =
  | 'chill'
  | 'happy'
  | 'worried'
  | 'thinking'
  | 'celebrating'
  | 'proud'
  | 'sleeping';

export const MOCHI_MOODS: readonly MochiMood[] = [
  'chill',
  'happy',
  'worried',
  'thinking',
  'celebrating',
  'proud',
  'sleeping',
] as const;

export const MOCHI_SHOWCASE_SIZES = [28, 40, 96, 160] as const;

export const MOCHI_ASSETS = {
  body256: '/assets/mochi/mochi-body-256.webp',
  body1024: '/assets/mochi/mochi-body.png',
  master256: '/assets/mochi/mochi-master-256.webp',
  master1024: '/assets/mochi/mochi-master.png',
} as const;

export const MOCHI_EYE_GEOMETRY = {
  ink: '#0B3B3A',
  left: { cxPct: 40.6, cyPct: 46.3 },
  right: { cxPct: 59.8, cyPct: 46.3 },
  widthPct: 10.4,
  heightPct: 19.1,
  rxPct: 5.2,
  highlight: {
    dxPct: -1.75,
    dyPct: -4.3,
    rPct: 1.65,
  },
} as const;

export interface MochiMoodMeta {
  mood: MochiMood;
  label: string;
  caption: string;
  autoTrigger: string;
  glowColor: string;
  glowColorDark: string;
  glowOpacity: number;
  breathDurationSec: number;
  bodyOpacity: number;
  restLiftPx: number;
}

export const MOCHI_MOOD_META: Record<MochiMood, MochiMoodMeta> = {
  chill: {
    mood: 'chill',
    label: 'Chill',
    caption: 'Slightly lowered lids · calm default',
    autoTrigger: 'Ahead of Pace',
    glowColor: 'rgba(109, 195, 151, 0.36)',
    glowColorDark: 'rgba(169, 214, 184, 0.34)',
    glowOpacity: 0.72,
    breathDurationSec: 4,
    bodyOpacity: 1,
    restLiftPx: 0,
  },
  happy: {
    mood: 'happy',
    label: 'Happy',
    caption: 'Upward arc eyes · bright mint aura',
    autoTrigger: 'Steady on-track pace',
    glowColor: 'rgba(130, 214, 174, 0.42)',
    glowColorDark: 'rgba(169, 214, 184, 0.4)',
    glowOpacity: 0.8,
    breathDurationSec: 3.8,
    bodyOpacity: 1,
    restLiftPx: -1,
  },
  worried: {
    mood: 'worried',
    label: 'Worried',
    caption: 'Inward tilt · soft amber aura',
    autoTrigger: 'Over budget',
    glowColor: 'rgba(232, 182, 76, 0.44)',
    glowColorDark: 'rgba(232, 182, 76, 0.38)',
    glowOpacity: 0.85,
    breathDurationSec: 3.6,
    bodyOpacity: 1,
    restLiftPx: 1,
  },
  thinking: {
    mood: 'thinking',
    label: 'Thinking',
    caption: 'Glance up-right · orbiting light ring',
    autoTrigger: 'Coach waiting for a reply',
    glowColor: 'rgba(107, 180, 178, 0.38)',
    glowColorDark: 'rgba(147, 220, 218, 0.34)',
    glowOpacity: 0.78,
    breathDurationSec: 4.2,
    bodyOpacity: 1,
    restLiftPx: -1,
  },
  celebrating: {
    mood: 'celebrating',
    label: 'Celebrating',
    caption: 'Arc eyes · bounce · leaf, coin & star sparkles',
    autoTrigger: 'Vault milestone',
    glowColor: 'rgba(232, 182, 76, 0.46)',
    glowColorDark: 'rgba(245, 206, 108, 0.44)',
    glowOpacity: 0.92,
    breathDurationSec: 3.4,
    bodyOpacity: 1,
    restLiftPx: -3,
  },
  proud: {
    mood: 'proud',
    label: 'Proud',
    caption: 'Eyes look up · brighter glow · small lift',
    autoTrigger: 'Goal 100% funded',
    glowColor: 'rgba(169, 214, 184, 0.62)',
    glowColorDark: 'rgba(190, 240, 210, 0.56)',
    glowOpacity: 1,
    breathDurationSec: 3.8,
    bodyOpacity: 1,
    restLiftPx: -4,
  },
  sleeping: {
    mood: 'sleeping',
    label: 'Sleeping',
    caption: 'Thin line eyes · dimmed · slower breath',
    autoTrigger: 'Late night (11 PM – 5 AM IST)',
    glowColor: 'rgba(107, 180, 178, 0.18)',
    glowColorDark: 'rgba(130, 195, 192, 0.18)',
    glowOpacity: 0.45,
    breathDurationSec: 6.4,
    bodyOpacity: 0.76,
    restLiftPx: 2,
  },
};

export function getMochiBodyAssetSrc(size: number): string {
  return size <= 96 ? MOCHI_ASSETS.body256 : MOCHI_ASSETS.body1024;
}

export function getMochiMasterAssetSrc(size: number): string {
  return size <= 96 ? MOCHI_ASSETS.master256 : MOCHI_ASSETS.master1024;
}

export interface MochiRenderDetail {
  isMicro: boolean;
  simplifiedEyes: boolean;
  showHighlightDot: boolean;
  showSparkles: boolean;
  showOrbitRing: boolean;
}

export function getMochiRenderDetail(size: number): MochiRenderDetail {
  const isMicro = size <= 28;
  return {
    isMicro,
    simplifiedEyes: isMicro,
    showHighlightDot: !isMicro,
    showSparkles: !isMicro,
    showOrbitRing: !isMicro,
  };
}

export function clampGazeOffset(
  normX: number,
  normY: number,
  maxRangePct = 2.1
): { x: number; y: number } {
  const safeX = Number.isFinite(normX) ? Math.max(-1, Math.min(1, normX)) : 0;
  const safeY = Number.isFinite(normY) ? Math.max(-1, Math.min(1, normY)) : 0;
  return {
    x: Number((safeX * maxRangePct).toFixed(3)),
    y: Number((safeY * maxRangePct * 0.82).toFixed(3)),
  };
}

/**
 * Computes the white highlight dot offset relative to the eye pill center (0, pillCenterY),
 * strictly bounded inside the rounded pill capsule so it never clips outside the dark ink eye.
 * When pointer tracking is idle, settles back to the signature upper-left specular position.
 */
export function computeHighlightDotOffset(
  normX: number,
  normY: number,
  pillHeight: number,
  pillY: number,
  pointerActive = true
): { x: number; y: number } {
  const pillCenterY = pillY + pillHeight / 2;
  if (!pointerActive) {
    return {
      x: MOCHI_EYE_GEOMETRY.highlight.dxPct,
      y: Number((pillY + 5.1 - pillCenterY).toFixed(3)),
    };
  }

  const safeX = Number.isFinite(normX) ? Math.max(-1, Math.min(1, normX)) : 0;
  const safeY = Number.isFinite(normY) ? Math.max(-1, Math.min(1, normY)) : 0;

  const halfWidth = MOCHI_EYE_GEOMETRY.widthPct / 2;
  const dotRadius = MOCHI_EYE_GEOMETRY.highlight.rPct;
  const innerMargin = 1.35;
  const innerRadius = Math.max(0.6, halfWidth - dotRadius - innerMargin);
  const halfStraight = Math.max(0, pillHeight / 2 - halfWidth);
  const maxVertical = halfStraight + innerRadius;

  let tx = safeX * innerRadius;
  let ty = safeY * maxVertical;

  // Project onto the inner rounded-capsule so diagonal corners stay neatly inside the pill
  const clampedSegY = Math.max(-halfStraight, Math.min(halfStraight, ty));
  const dyFromCap = ty - clampedSegY;
  const distFromAxis = Math.hypot(tx, dyFromCap);
  if (distFromAxis > innerRadius && distFromAxis > 0) {
    const scale = innerRadius / distFromAxis;
    tx *= scale;
    ty = clampedSegY + dyFromCap * scale;
  }

  return {
    x: Number(tx.toFixed(3)),
    y: Number(ty.toFixed(3)),
  };
}

export function getIstHour(utcIso: string): number {
  const dt = new Date(utcIso);
  if (Number.isNaN(dt.getTime())) return 12;
  const formatted = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    hour12: false,
  }).format(dt);
  const parsed = Number(formatted);
  return Number.isFinite(parsed) ? parsed % 24 : 12;
}

export function isLateNightIst(utcIso: string): boolean {
  const hour = getIstHour(utcIso);
  return hour >= 23 || hour < 5;
}

export interface ResolveMochiMoodInput {
  runway?: AllowanceRunwaySummary;
  budgets?: BudgetStatus[];
  vaults?: SavingsVault[];
  recentMilestoneTitle?: string | null;
  coachWaiting?: boolean;
  nowUtcIso?: string;
}

export function resolveMochiMood(input: ResolveMochiMoodInput): {
  mood: MochiMood;
  reason: string;
} {
  const {
    runway,
    budgets = [],
    vaults = [],
    recentMilestoneTitle,
    coachWaiting = false,
    nowUtcIso = new Date().toISOString(),
  } = input;

  if (coachWaiting) {
    return { mood: 'thinking', reason: 'Coach waiting for a reply' };
  }

  if (recentMilestoneTitle) {
    return { mood: 'celebrating', reason: `Milestone · ${recentMilestoneTitle}` };
  }

  const completedVault = vaults.find((v) => computeVaultMetrics(v, nowUtcIso).percent >= 100);
  if (completedVault) {
    return { mood: 'celebrating', reason: `${completedVault.title} milestone reached` };
  }

  const exceededBudget = budgets.find((b) => b.status === 'exceeded');
  if (runway?.pace === 'over' || exceededBudget) {
    return {
      mood: 'worried',
      reason: exceededBudget ? `Over ${exceededBudget.budget.category} budget` : 'Over budget pace',
    };
  }

  if (isLateNightIst(nowUtcIso)) {
    return { mood: 'sleeping', reason: 'Late night calm hours' };
  }

  if (runway?.pace === 'ahead') {
    return { mood: 'chill', reason: 'Ahead of pace' };
  }

  const warningBudget = budgets.find((b) => b.status === 'warning');
  if (runway?.pace === 'caution' || warningBudget) {
    return {
      mood: 'worried',
      reason: warningBudget ? `${warningBudget.budget.category} nearing limit` : 'Runway tightening',
    };
  }

  const milestoneVault = vaults.find((v) => computeVaultMetrics(v, nowUtcIso).percent >= 75);
  if (milestoneVault) {
    return {
      mood: 'celebrating',
      reason: `${milestoneVault.title} · ${computeVaultMetrics(milestoneVault, nowUtcIso).percent}% milestone`,
    };
  }

  return { mood: 'chill', reason: 'Steady semester pace' };
}

let preloadedInSession = false;

export function preloadMochiAssets(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || preloadedInSession) {
    return;
  }
  preloadedInSession = true;

  const urls = [MOCHI_ASSETS.body256, MOCHI_ASSETS.body1024];
  for (const href of urls) {
    try {
      if (!document.head.querySelector(`link[data-mochi-preload="${href}"]`)) {
        const link = document.createElement('link');
        link.rel = 'preload';
        link.as = 'image';
        link.href = href;
        if (href.endsWith('.webp')) link.type = 'image/webp';
        link.setAttribute('data-mochi-preload', href);
        document.head.appendChild(link);
      }
      const img = new Image();
      img.decoding = 'async';
      img.src = href;
    } catch {
      // Ignore preload errors in non-browser or restricted environments
    }
  }
}

export interface MochiOrbThemeSpec {
  id: MochiOrbThemeId;
  label: string;
  hinglishLabel: string;
  description: string;
  descriptionHinglish: string;
  costCoins: number;
  swatchGradient: string;
  orbFilter: string;
  glowColor?: string;
  glowColorDark?: string;
}

export const MOCHI_ORB_THEMES: readonly MochiOrbThemeSpec[] = [
  {
    id: 'mint',
    label: 'Mint',
    hinglishLabel: 'Mint (Default)',
    description: 'Signature glossy mint-teal orb gradient.',
    descriptionHinglish: 'Classic mint-teal orb gradient.',
    costCoins: 0,
    swatchGradient: 'linear-gradient(135deg, #A9D6B8 0%, #3E9D83 55%, #0B3B3A 100%)',
    orbFilter: 'none',
  },
  {
    id: 'aqua',
    label: 'Aqua',
    hinglishLabel: 'Aqua Glow',
    description: 'Cool glacial cyan-teal shimmer for calm focus.',
    descriptionHinglish: 'Cool cyan-teal shimmer, calm vibe ke liye.',
    costCoins: 90,
    swatchGradient: 'linear-gradient(135deg, #8EEAF2 0%, #24A6BD 55%, #0B4D61 100%)',
    orbFilter: 'hue-rotate(30deg) saturate(1.12)',
    glowColor: 'rgba(64, 200, 224, 0.4)',
    glowColorDark: 'rgba(116, 228, 244, 0.36)',
  },
  {
    id: 'sunset',
    label: 'Sunset',
    hinglishLabel: 'Sunset Amber',
    description: 'Warm peach-coral gradient inspired by golden hour.',
    descriptionHinglish: 'Warm peach-coral gradient, evening vibe ke liye.',
    costCoins: 140,
    swatchGradient: 'linear-gradient(135deg, #FFD29D 0%, #F08A5D 55%, #A64236 100%)',
    orbFilter: 'hue-rotate(-118deg) saturate(1.22) brightness(1.04)',
    glowColor: 'rgba(242, 154, 96, 0.42)',
    glowColorDark: 'rgba(250, 178, 122, 0.38)',
  },
  {
    id: 'lilac',
    label: 'Lilac',
    hinglishLabel: 'Lilac Mist',
    description: 'Soft lavender-violet orb tint for late-night sprints.',
    descriptionHinglish: 'Soft lavender-violet tint, late-night focus ke liye.',
    costCoins: 180,
    swatchGradient: 'linear-gradient(135deg, #DFCAFF 0%, #9E7DE6 55%, #4A3382 100%)',
    orbFilter: 'hue-rotate(122deg) saturate(1.1) brightness(1.03)',
    glowColor: 'rgba(178, 144, 240, 0.4)',
    glowColorDark: 'rgba(202, 174, 250, 0.36)',
  },
] as const;

export function getMochiOrbTheme(id?: MochiOrbThemeId | string | null): MochiOrbThemeSpec {
  return MOCHI_ORB_THEMES.find((t) => t.id === id) ?? MOCHI_ORB_THEMES[0];
}

export function applyMochiOrbThemeToRoot(themeId?: MochiOrbThemeId | null): void {
  if (typeof document === 'undefined') return;
  const theme = getMochiOrbTheme(themeId);
  const root = document.documentElement;
  root.style.setProperty('--mochi-orb-filter', theme.orbFilter);
  if (theme.glowColor) {
    root.style.setProperty('--mochi-theme-glow', theme.glowColor);
  } else {
    root.style.removeProperty('--mochi-theme-glow');
  }
  if (theme.glowColorDark) {
    root.style.setProperty('--mochi-theme-glow-dark', theme.glowColorDark);
  } else {
    root.style.removeProperty('--mochi-theme-glow-dark');
  }
}

/**
 * Determines whether a fresh Coach assistant reply should trigger a brief
 * expressive mood shift in Mochi (e.g., happy on a green verdict or helpful answer).
 */
export function resolveCoachReplyMood(reply: {
  verdict?: { status: 'green' | 'amber' | 'red' };
  content?: string;
  suggestedAction?: unknown;
}): MochiMood | null {
  if (reply.verdict?.status === 'green') return 'happy';
  if (reply.verdict?.status === 'red') return 'worried';
  if (reply.verdict?.status === 'amber') return null;
  if ((reply.content && reply.content.trim().length >= 24) || reply.suggestedAction) {
    return 'happy';
  }
  return null;
}
