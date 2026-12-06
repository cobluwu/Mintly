import React from 'react';
import { motion } from 'motion/react';
import { SPRING_BOUNCY } from '../../shared/motion';
import { resolveMemberInitials, resolveOrbPalette } from './avatarPalette';

export interface StackMember {
  id: string;
  name: string;
  initials: string;
  color?: string;
}

export type AvatarMember = StackMember;

interface IllustratedAvatarProps {
  member: StackMember;
  index?: number;
  size?: number;
  surface?: 'light' | 'dark';
  className?: string;
}

/**
 * Glossy two-stop gradient orb avatar from the Mochi material family.
 * Renders medium-weight sans initials, a soft top-left specular highlight,
 * and a thin light ring — zero animal faces, emojis, or clip-art.
 */
export const IllustratedAvatar: React.FC<IllustratedAvatarProps> = ({
  member,
  size = 34,
  surface = 'light',
  className = '',
}) => {
  const palette = resolveOrbPalette(member);
  const initials = resolveMemberInitials(member);
  const fontSize = Math.max(10, Math.round(size * 0.34));
  const ringColor = surface === 'dark' ? palette.ringDark : palette.ringLight;

  return (
    <motion.span
      layout
      transition={SPRING_BOUNCY}
      role="img"
      aria-label={`${member.name} (${initials})`}
      title={member.name}
      data-testid={`orb-avatar-${member.id}`}
      data-orb-palette={palette.key}
      style={{
        width: size,
        height: size,
        background: `radial-gradient(circle at 30% 26%, ${palette.from} 0%, ${palette.to} 100%)`,
        color: palette.ink,
        boxShadow:
          surface === 'dark'
            ? `0 4px 12px -4px rgba(5, 24, 23, 0.55), inset 0 1px 1px rgba(255, 255, 255, 0.42), 0 0 0 1.5px ${ringColor}`
            : `0 4px 10px -4px ${palette.glow}, inset 0 1px 1px rgba(255, 255, 255, 0.55), 0 0 0 1.5px ${ringColor}`,
        fontSize,
      }}
      className={`relative rounded-full inline-flex items-center justify-center overflow-hidden select-none shrink-0 font-sans font-medium tracking-[-0.015em] leading-none ${className}`}
    >
      {/* Subtle glossy inner specular highlight matching Mochi's orb material */}
      <span
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(ellipse 68% 44% at 36% 20%, rgba(255, 255, 255, 0.44) 0%, rgba(255, 255, 255, 0) 76%)',
        }}
        className="pointer-events-none absolute inset-0 rounded-full"
      />
      <span className="relative z-10">{initials}</span>
    </motion.span>
  );
};

export const OrbAvatar = IllustratedAvatar;

interface AvatarStackProps {
  members: StackMember[];
  max?: number;
  size?: number;
  surface?: 'light' | 'dark';
  overlapClassName?: string;
  className?: string;
}

/**
 * AvatarStack: Overlapping glossy gradient orb avatars for student circles & shared splits.
 */
export const AvatarStack: React.FC<AvatarStackProps> = ({
  members,
  max = 4,
  size = 36,
  surface = 'light',
  overlapClassName = '-space-x-2.5',
  className = '',
}) => {
  const visible = members.slice(0, max);
  const overflow = Math.max(0, members.length - visible.length);

  return (
    <div
      className={`inline-flex items-center ${overlapClassName} ${className}`}
      aria-label={`${members.length} members: ${members.map((m) => `${m.name} (${resolveMemberInitials(m)})`).join(', ')}`}
    >
      {visible.map((m, idx) => (
        <IllustratedAvatar
          key={m.id}
          member={m}
          index={idx}
          size={size}
          surface={surface}
        />
      ))}

      {overflow > 0 && (
        <span
          style={{ width: size, height: size }}
          className={`rounded-full inline-flex items-center justify-center text-[11px] font-mono font-semibold shrink-0 ${
            surface === 'dark'
              ? 'bg-white/14 text-white ring-[1.5px] ring-white/30'
              : 'bg-[var(--sage-100)] text-[var(--sage-ink)] ring-[1.5px] ring-white dark:ring-[#122120]'
          }`}
        >
          +{overflow}
        </span>
      )}
    </div>
  );
};
