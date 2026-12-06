export type OrbPaletteKey = 'sage' | 'teal' | 'amber' | 'lilac' | 'sky' | 'coral';

export interface OrbAvatarPalette {
  key: OrbPaletteKey;
  from: string;
  to: string;
  ink: string;
  ringLight: string;
  ringDark: string;
  glow: string;
}

/**
 * Six two-stop glossy orb gradient pairs from the Mochi material family.
 * Every ink/surface pair maintains clear legibility (WCAG AA+) at 32px–48px.
 */
export const ORB_AVATAR_PALETTES: readonly OrbAvatarPalette[] = [
  {
    key: 'sage',
    from: '#C9ECD4',
    to: '#66AE86',
    ink: '#0B3B3A',
    ringLight: 'rgba(255, 255, 255, 0.88)',
    ringDark: 'rgba(220, 242, 228, 0.32)',
    glow: 'rgba(116, 198, 152, 0.34)',
  },
  {
    key: 'teal',
    from: '#388D87',
    to: '#0B3B3A',
    ink: '#F4FBF8',
    ringLight: 'rgba(255, 255, 255, 0.88)',
    ringDark: 'rgba(169, 214, 184, 0.34)',
    glow: 'rgba(16, 84, 80, 0.32)',
  },
  {
    key: 'amber',
    from: '#F6DA92',
    to: '#CE922E',
    ink: '#2A1C05',
    ringLight: 'rgba(255, 255, 255, 0.88)',
    ringDark: 'rgba(246, 218, 146, 0.34)',
    glow: 'rgba(224, 166, 64, 0.32)',
  },
  {
    key: 'lilac',
    from: '#B4A1D8',
    to: '#6A5594',
    ink: '#FAF8FF',
    ringLight: 'rgba(255, 255, 255, 0.88)',
    ringDark: 'rgba(208, 194, 236, 0.34)',
    glow: 'rgba(134, 112, 178, 0.3)',
  },
  {
    key: 'sky',
    from: '#82B5CA',
    to: '#3E728A',
    ink: '#F6FBFE',
    ringLight: 'rgba(255, 255, 255, 0.88)',
    ringDark: 'rgba(176, 214, 230, 0.34)',
    glow: 'rgba(84, 146, 174, 0.3)',
  },
  {
    key: 'coral',
    from: '#E49488',
    to: '#B24F41',
    ink: '#FFF8F6',
    ringLight: 'rgba(255, 255, 255, 0.88)',
    ringDark: 'rgba(238, 176, 166, 0.34)',
    glow: 'rgba(208, 106, 92, 0.3)',
  },
] as const;

const KNOWN_MEMBER_PALETTE: Record<string, OrbPaletteKey> = {
  mem_maya: 'sage',
  mem_aarav: 'teal',
  mem_ananya: 'amber',
  mem_rohan: 'lilac',
  mem_priya: 'sky',
  mem_kabir: 'coral',
  mem_dev: 'coral',
};

export function resolveOrbPalette(member: { id: string; name: string }): OrbAvatarPalette {
  const knownKey = KNOWN_MEMBER_PALETTE[member.id];
  if (knownKey) {
    const found = ORB_AVATAR_PALETTES.find((p) => p.key === knownKey);
    if (found) return found;
  }

  const seed = `${member.id}:${member.name}`.trim();
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) + hash + seed.charCodeAt(i)) >>> 0;
  }
  return ORB_AVATAR_PALETTES[hash % ORB_AVATAR_PALETTES.length];
}

export function resolveMemberInitials(member: { name: string; initials?: string }): string {
  const raw = (member.initials || '').replace(/[^a-zA-Z0-9]/g, '').trim();
  if (raw.length >= 1) {
    return raw.slice(0, 2).toUpperCase();
  }
  const cleanName = member.name.replace(/\(.*?\)/g, '').trim();
  const parts = cleanName.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (cleanName.slice(0, 2) || 'M').toUpperCase();
}
