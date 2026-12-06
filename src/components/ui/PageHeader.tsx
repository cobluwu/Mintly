import React, { createContext, useContext, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Bell } from 'lucide-react';
import { SegmentedToggle, type SegmentedOption } from './SegmentedToggle';
import { Mochi, type MochiMood } from '../brand/Mochi';
import { SPRING_BOUNCY, triggerHaptic } from '../../shared/motion';

export interface HeaderNotificationsContextValue {
  unreadCount: number;
  onOpen: () => void;
}

export const HeaderNotificationsContext = createContext<HeaderNotificationsContextValue | null>(
  null
);

interface PageHeaderProps<T extends string> {
  title: string;
  subtitle?: string;
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  mochiMood?: MochiMood;
  onAvatarClick: () => void;
  avatarLabel?: string;
  rightAction?: React.ReactNode;
  titleRightAction?: React.ReactNode;
  enableStickyCollapse?: boolean;
  /** Optional scroll threshold (px) before compact sticky bar appears */
  collapseThreshold?: number;
}

/**
 * Shared PageHeader matching Home's exact header grammar:
 * 1) Top row: frosted SegmentedToggle left + optional rightAction + Notifications bell + circular Mochi avatar right
 * 2) Editorial display heading (36-40px, weight 500, tracking -0.03em) + muted subtext
 * 3) On scroll past threshold, smoothly reveals a compact blurred sticky top bar.
 */
export function PageHeader<T extends string>({
  title,
  subtitle,
  options,
  value,
  onChange,
  layoutId,
  mochiMood = 'chill',
  onAvatarClick,
  avatarLabel = 'Open workspace settings',
  rightAction,
  titleRightAction,
  enableStickyCollapse = true,
  collapseThreshold = 96,
}: PageHeaderProps<T>) {
  const [scrolled, setScrolled] = useState(false);
  const notificationsCtx = useContext(HeaderNotificationsContext);

  useEffect(() => {
    if (!enableStickyCollapse || typeof window === 'undefined') return;
    const onScroll = () => {
      const next = window.scrollY > collapseThreshold;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [enableStickyCollapse, collapseThreshold]);

  const unreadCount = notificationsCtx?.unreadCount ?? 0;

  const headerActions = (
    <div className="flex items-center gap-1.5 shrink-0">
      {rightAction}

      {notificationsCtx && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.93 }}
          transition={SPRING_BOUNCY}
          onClick={() => {
            triggerHaptic(8);
            notificationsCtx.onOpen();
          }}
          aria-label={
            unreadCount > 0
              ? `Open notifications (${unreadCount} unread)`
              : 'Open notifications'
          }
          className="relative w-11 h-11 rounded-full bg-white/75 dark:bg-[#122120]/80 backdrop-blur-xl border border-white/80 dark:border-white/14 shadow-[0_8px_20px_-8px_rgba(14,43,43,0.18)] flex items-center justify-center text-[var(--ink)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--teal-900)]"
        >
          <Bell className="w-[18px] h-[18px]" />
          {unreadCount > 0 && (
            <span
              data-testid="notifications-badge"
              className="absolute top-1.5 right-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#D94E3D] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow-sm"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </motion.button>
      )}

      <motion.button
        type="button"
        whileTap={{ scale: 0.93 }}
        transition={SPRING_BOUNCY}
        onClick={() => {
          triggerHaptic(8);
          onAvatarClick();
        }}
        aria-label={avatarLabel}
        className="w-11 h-11 rounded-full bg-white/80 dark:bg-[#122120]/85 backdrop-blur-xl border border-white/85 dark:border-white/14 shadow-[0_8px_20px_-8px_rgba(14,43,43,0.22)] flex items-center justify-center overflow-hidden cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--teal-900)]"
      >
        <Mochi mood={mochiMood} size={36} interactive={false} />
      </motion.button>
    </div>
  );

  return (
    <>
      {/* Compact Sticky Blurred Header Bar (compositor opacity/transform on scroll) */}
      {enableStickyCollapse && (
        <div
          aria-hidden={!scrolled}
          className={`fixed top-3 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-32px)] max-w-[398px] transition-[opacity,transform] duration-200 ease-out ${
            scrolled
              ? 'opacity-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 -translate-y-3 pointer-events-none'
          }`}
        >
          <div className="rounded-full bg-white/75 dark:bg-[#102120]/85 backdrop-blur-xl border border-white/80 dark:border-white/14 shadow-[0_14px_32px_-12px_rgba(14,43,43,0.18)] pl-4 pr-1.5 py-1.5 flex items-center justify-between gap-2">
            <span className="font-display text-sm font-medium tracking-[-0.02em] text-[var(--ink)] truncate">
              {title}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {rightAction}
              {notificationsCtx && (
                <button
                  type="button"
                  tabIndex={scrolled ? 0 : -1}
                  onClick={() => {
                    triggerHaptic(8);
                    notificationsCtx.onOpen();
                  }}
                  aria-label={
                    unreadCount > 0
                      ? `Open notifications (${unreadCount} unread)`
                      : 'Open notifications'
                  }
                  className="relative w-9 h-9 rounded-full bg-white/80 dark:bg-white/10 border border-white dark:border-white/15 flex items-center justify-center text-[var(--ink)] cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D94E3D] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                tabIndex={scrolled ? 0 : -1}
                onClick={() => {
                  triggerHaptic(8);
                  onAvatarClick();
                }}
                aria-label={avatarLabel}
                className="w-9 h-9 rounded-full bg-white/85 dark:bg-[#122120]/85 border border-white dark:border-white/20 flex items-center justify-center overflow-hidden cursor-pointer"
              >
                <Mochi mood={mochiMood} size={28} interactive={false} />
              </button>
            </div>
          </div>
        </div>
      )}

      {options.length > 0 ? (
        <>
          {/* Main Header Row with SegmentedToggle */}
          <header className="flex items-center justify-between gap-2 pt-1 pb-2">
            <div className="min-w-0 overflow-x-auto mintly-no-scrollbar">
              <SegmentedToggle
                options={options}
                value={value}
                onChange={onChange}
                layoutId={layoutId}
              />
            </div>
            {headerActions}
          </header>

          {/* Large Editorial Display Heading + Optional Action + Muted 1-line Subtext */}
          <section className="space-y-1 pt-1">
            <div className="flex items-center justify-between gap-3">
              <h1 className="font-display text-[36px] sm:text-[40px] font-medium tracking-[-0.03em] leading-[1.08] text-[var(--ink)]">
                {title}
              </h1>
              {titleRightAction && <div className="shrink-0">{titleRightAction}</div>}
            </div>
            {subtitle ? <p className="text-sm text-[var(--muted)]">{subtitle}</p> : null}
          </section>
        </>
      ) : (
        /* Plain Header Row when there are zero items to toggle between */
        <header className="pt-1 pb-1 space-y-1.5" data-testid="page-header-plain">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-[36px] sm:text-[40px] font-medium tracking-[-0.03em] leading-[1.08] text-[var(--ink)]">
              {title}
            </h1>
            {headerActions}
          </div>
          {(subtitle || titleRightAction) && (
            <div className="flex items-center justify-between gap-3">
              {subtitle ? <p className="text-sm text-[var(--muted)]">{subtitle}</p> : <span />}
              {titleRightAction && <div className="shrink-0">{titleRightAction}</div>}
            </div>
          )}
        </header>
      )}
    </>
  );
}
