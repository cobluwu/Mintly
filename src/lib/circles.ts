import type {
  CircleMember,
  ExpenseCircle,
  FinancialAccount,
  UserProfile,
} from '../shared/types';
import { validateUpiVpaInline } from './offlineQueue';
import { extractPersonalFirstName } from './homeDisplay';

export type CircleIconKey =
  | 'coffee'
  | 'home'
  | 'plane'
  | 'utensils'
  | 'car'
  | 'sparkles'
  | 'book'
  | 'trophy';

export interface CircleIconOption {
  id: CircleIconKey;
  label: string;
}

export const CIRCLE_ICON_OPTIONS: readonly CircleIconOption[] = [
  { id: 'coffee', label: 'Chai & Hangouts' },
  { id: 'home', label: 'Hostel / Flat' },
  { id: 'plane', label: 'Trip' },
  { id: 'utensils', label: 'Food & Mess' },
  { id: 'car', label: 'Commute' },
  { id: 'sparkles', label: 'Fest & Outings' },
  { id: 'book', label: 'Study Group' },
  { id: 'trophy', label: 'Sports' },
] as const;

const VALID_CIRCLE_ICON_KEYS = new Set<string>(CIRCLE_ICON_OPTIONS.map((o) => o.id));

export function normalizeCircleIconKey(raw?: string | null): CircleIconKey | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (VALID_CIRCLE_ICON_KEYS.has(trimmed)) {
    return trimmed as CircleIconKey;
  }
  return null;
}

export const CIRCLE_THEME_COLORS = [
  '#0B3B3A',
  '#14504D',
  '#2D6A5B',
  '#6B7F7C',
] as const;

const MEMBER_COLOR_RING = [
  '#14504D',
  '#E8B64C',
  '#E26D5C',
  '#6B7F7C',
  '#3E728A',
  '#6A5594',
] as const;

export interface CircleMemberDraft {
  id: string;
  name: string;
  upiId?: string;
  phone?: string;
}

export function deriveCircleInitials(name: string): string {
  const clean = name.replace(/\(.*?\)/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  const letters = clean.replace(/[^a-zA-Z0-9]/g, '');
  return (letters.slice(0, 2) || 'M').toUpperCase();
}

export function deriveDisplayNameFromUpi(upiId: string): string {
  const handle = upiId.trim().split('@')[0] || '';
  const tokens = handle
    .split(/[._-]+/)
    .map((part) => part.replace(/\d+$/g, '').trim())
    .filter(Boolean);
  if (tokens.length === 0) {
    return handle.slice(0, 14) || 'Friend';
  }
  return tokens
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export interface ParsedMemberResult {
  ok: boolean;
  member?: CircleMemberDraft;
  error?: string;
}

/**
 * Parses a friend input (by name, by UPI ID, or both).
 * Also allows typing a UPI ID directly into the primary name field for fast entry.
 */
export function parseCircleMemberInput(input: {
  nameRaw: string;
  upiRaw?: string;
  isHinglish?: boolean;
}): ParsedMemberResult {
  const isHi = Boolean(input.isHinglish);
  const rawName = input.nameRaw.trim();
  const rawUpi = (input.upiRaw ?? '').trim();

  if (!rawName && !rawUpi) {
    return {
      ok: false,
      error: isHi
        ? 'Friend ka naam ya UPI ID daalo'
        : 'Enter a friend name or UPI ID',
    };
  }

  let resolvedName = rawName;
  let resolvedUpi = rawUpi;

  // Forgiving entry: if user typed a UPI ID straight into the Name field
  if (rawName.includes('@') && !rawUpi) {
    resolvedUpi = rawName;
    resolvedName = '';
  }

  if (resolvedUpi) {
    const upiCheck = validateUpiVpaInline(resolvedUpi, {
      required: true,
      isHinglish: isHi,
    });
    if (!upiCheck.valid) {
      return {
        ok: false,
        error:
          upiCheck.message ||
          (isHi
            ? 'Valid UPI ID daalo (jaise aarav@okicici)'
            : 'Enter a valid UPI ID (e.g. aarav@okicici)'),
      };
    }
    resolvedUpi = resolvedUpi.toLowerCase();
  }

  if (!resolvedName && resolvedUpi) {
    resolvedName = deriveDisplayNameFromUpi(resolvedUpi);
  }

  const slug = (resolvedUpi || resolvedName)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);

  return {
    ok: true,
    member: {
      id: `mem_${slug || 'friend'}_${Math.random().toString(36).slice(2, 6)}`,
      name: resolvedName,
      upiId: resolvedUpi || undefined,
    },
  };
}

export function isDuplicateMemberDraft(
  existing: CircleMemberDraft[],
  candidate: CircleMemberDraft
): boolean {
  const candName = candidate.name.trim().toLowerCase();
  const candUpi = candidate.upiId?.trim().toLowerCase();
  return existing.some((m) => {
    if (candUpi && m.upiId && m.upiId.trim().toLowerCase() === candUpi) {
      return true;
    }
    return m.name.trim().toLowerCase() === candName;
  });
}

export function collectKnownCircleContacts(circles: ExpenseCircle[]): CircleMember[] {
  const byKey = new Map<string, CircleMember>();
  for (const circle of circles) {
    for (const member of circle.members) {
      if (member.isSelf) continue;
      const key = (member.upiId || member.name).trim().toLowerCase();
      if (!byKey.has(key)) {
        byKey.set(key, member);
      }
    }
  }
  return Array.from(byKey.values());
}

export function buildSelfCircleMember(
  profile: UserProfile,
  accounts: FinancialAccount[]
): CircleMember {
  const firstName = extractPersonalFirstName(profile.displayName);
  const displayName = firstName ? `${firstName} (You)` : 'You';
  const selfUpi = accounts.find((a) => a.upiId)?.upiId;
  return {
    id: 'mem_self',
    name: displayName,
    initials: firstName ? deriveCircleInitials(profile.displayName) : 'ME',
    color: '#A9D6B8',
    upiId: selfUpi,
    isSelf: true,
  };
}

export interface CreateCirclePayload {
  id?: string;
  name: string;
  icon?: string;
  members: Array<{
    id?: string;
    name: string;
    upiId?: string;
    phone?: string;
  }>;
}

export function buildNewExpenseCircle(input: {
  ownerId: string;
  payload: CreateCirclePayload;
  profile: UserProfile;
  accounts: FinancialAccount[];
  existingCircleCount?: number;
}): ExpenseCircle {
  const cleanName = input.payload.name.trim();
  const selfMember = buildSelfCircleMember(input.profile, input.accounts);

  const seenKeys = new Set<string>([
    selfMember.name.replace(/\s*\(You\)/i, '').trim().toLowerCase(),
  ]);
  if (selfMember.upiId) {
    seenKeys.add(selfMember.upiId.toLowerCase());
  }

  const friendMembers: CircleMember[] = [];
  input.payload.members.forEach((raw, idx) => {
    const trimmedName = raw.name.trim();
    const trimmedUpi = raw.upiId?.trim().toLowerCase() || undefined;
    const finalName = trimmedName || (trimmedUpi ? deriveDisplayNameFromUpi(trimmedUpi) : '');
    if (!finalName) return;

    const dedupeKey = trimmedUpi || finalName.toLowerCase();
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);

    friendMembers.push({
      id: raw.id && raw.id !== 'mem_self' ? raw.id : `mem_${idx + 1}_${Date.now().toString(36)}`,
      name: finalName,
      initials: deriveCircleInitials(finalName),
      color: MEMBER_COLOR_RING[friendMembers.length % MEMBER_COLOR_RING.length],
      upiId: trimmedUpi,
      phone: raw.phone,
    });
  });

  const themeIdx = (input.existingCircleCount ?? 0) % CIRCLE_THEME_COLORS.length;

  return {
    id: input.payload.id || `cir_${Date.now().toString(36)}`,
    ownerId: input.ownerId,
    name: cleanName,
    icon: input.payload.icon?.trim() || undefined,
    themeColor: CIRCLE_THEME_COLORS[themeIdx],
    currency: 'INR',
    members: [selfMember, ...friendMembers],
    expenses: [],
  };
}

export function formatCircleToggleLabel(circle: Pick<ExpenseCircle, 'name'>): string {
  const words = circle.name.trim().split(/\s+/).filter(Boolean);
  let shortLabel = circle.name.trim();
  if (shortLabel.length > 10) {
    const twoWords = words.slice(0, 2).join(' ');
    shortLabel = twoWords.length <= 10 ? twoWords : words[0].slice(0, 10);
  }
  return shortLabel;
}
