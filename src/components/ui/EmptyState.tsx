import React from 'react';
import { Mochi, type MochiMood } from '../brand/Mochi';
import { WhiteCard } from './Surfaces';
import { Pill, type PillSize } from './Pill';

interface EmptyStateProps {
  title: string;
  description: string;
  mood?: MochiMood;
  actionLabel?: string;
  actionIcon?: React.ReactNode;
  actionSize?: PillSize;
  actionTestId?: string;
  testId?: string;
  onAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  mood = 'sleeping',
  actionLabel,
  actionIcon,
  actionSize = 'md',
  actionTestId,
  testId,
  onAction,
  className = '',
}) => {
  return (
    <WhiteCard
      testId={testId}
      className={`flex flex-col items-center text-center py-9 px-6 gap-3.5 ${className}`}
    >
      <div className="w-20 h-20 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center">
        <Mochi mood={mood} size={64} interactive={false} />
      </div>
      <div className="space-y-1.5 max-w-[280px]">
        <h3 className="font-display text-lg font-medium tracking-[-0.015em] text-[var(--ink)]">
          {title}
        </h3>
        <p className="text-[13px] text-[var(--muted)] leading-relaxed">
          {description}
        </p>
      </div>
      {actionLabel && onAction && (
        <Pill
          variant="ink"
          size={actionSize}
          icon={actionIcon}
          data-testid={actionTestId}
          onClick={onAction}
          className="mt-1.5 px-5"
        >
          {actionLabel}
        </Pill>
      )}
    </WhiteCard>
  );
};
