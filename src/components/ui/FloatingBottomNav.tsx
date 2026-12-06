import React from 'react';
import { motion } from 'motion/react';
import { ScanLine } from 'lucide-react';
import { triggerHaptic } from '../../shared/motion';

export type NavTabKey = 'home' | 'activity' | 'plans' | 'circles' | 'coach';

interface FloatingBottomNavProps {
  activeTab: NavTabKey;
  onSelectTab: (tab: NavTabKey) => void;
  onOpenScanner?: () => void;
  labels: Record<NavTabKey, string>;
  coachPrefix?: string;
}

const NavLineIcon: React.FC<{ tab: NavTabKey; active: boolean }> = ({
  tab,
  active,
}) => {
  const strokeColor = active
    ? 'var(--ink)'
    : 'currentColor';
  const common = {
    stroke: strokeColor,
    strokeWidth: active ? 1.9 : 1.7,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  switch (tab) {
    case 'home':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M4.5 10.5L12 4.5L19.5 10.5V18.5C19.5 19.3 18.8 20 18 20H6C5.2 20 4.5 19.3 4.5 18.5V10.5Z"
            {...common}
          />
          <path d="M9.5 15.2H14.5" {...common} />
        </svg>
      );
    case 'activity':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="4" y="4.5" width="16" height="15" rx="4" {...common} />
          <path d="M7.5 13L10.3 10.2L13.1 13L16.5 9.4" {...common} />
        </svg>
      );
    case 'plans':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 3.8L19.2 8V16L12 20.2L4.8 16V8L12 3.8Z"
            {...common}
          />
          <circle cx="12" cy="12" r="2.7" {...common} />
        </svg>
      );
    case 'circles':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <rect x="3.5" y="6" width="17" height="12" rx="3" {...common} />
          <path d="M3.5 10.2H20.5" {...common} />
          <path d="M7.5 14.5H11" {...common} />
        </svg>
      );
    case 'coach':
      return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M6.5 18.5C5.1 17.1 4.2 15.1 4.2 12.8C4.2 8.2 7.7 4.8 12 4.8C16.3 4.8 19.8 8.2 19.8 12.8C19.8 17.4 16.3 20 12 20C10.5 20 9.1 19.6 7.9 19L5.2 19.7L6.5 18.5Z"
            {...common}
          />
          <path d="M9.5 11.2V11.3M14.5 11.2V11.3" strokeWidth="2.2" strokeLinecap="round" stroke={strokeColor} />
          <path d="M9.8 14.2C10.8 15.1 13.2 15.1 14.2 14.2" {...common} />
        </svg>
      );
  }
};

const TAB_ORDER: NavTabKey[] = ['home', 'activity', 'plans', 'circles', 'coach'];

export const FloatingBottomNav: React.FC<FloatingBottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenScanner,
  labels,
  coachPrefix = 'Ask',
}) => {
  return (
    <nav
      aria-label="Primary navigation"
      className="pointer-events-auto flex items-center justify-evenly gap-0.5 w-full max-w-[390px] p-1 rounded-full bg-white/60 dark:bg-[#0D1E1D]/80 backdrop-blur-2xl border border-white/75 dark:border-white/14 shadow-[0_18px_42px_-12px_rgba(14,43,43,0.16),inset_0_1px_0_rgba(255,255,255,0.85)] dark:shadow-[0_20px_44px_-14px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(232,242,237,0.1)]"
    >
      {TAB_ORDER.map((tab) => {
        const active = activeTab === tab;
        const isCoach = tab === 'coach';
        const label = isCoach ? `${coachPrefix} ${labels[tab]}` : labels[tab];

        return (
          <React.Fragment key={tab}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
              onClick={() => {
                triggerHaptic(8);
                onSelectTab(tab);
              }}
              aria-label={labels[tab]}
              aria-current={active ? 'page' : undefined}
              className={`relative min-h-[44px] min-w-[44px] h-11 px-0.5 rounded-full flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--teal-900)] transition-colors duration-150 ${
                active
                  ? 'bg-white/85 dark:bg-white/14 border border-white dark:border-white/25 shadow-[0_8px_20px_-8px_rgba(14,43,43,0.16)] dark:shadow-none text-[#0E2B2B] dark:text-[#E8F2ED]'
                  : 'bg-white/35 dark:bg-white/[0.05] hover:bg-white/65 dark:hover:bg-white/[0.12] border border-white/55 dark:border-white/10 text-[#0E2B2B]/80 dark:text-[#D5E6DE]'
              }`}
            >
              <motion.span
                aria-hidden={!active}
                initial={false}
                animate={{
                  width: active ? 'auto' : 0,
                  opacity: active ? 1 : 0,
                }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                className="inline-flex items-center overflow-hidden shrink-0"
              >
                <span
                  className={`whitespace-nowrap font-medium text-[#0E2B2B] dark:text-[#E8F2ED] select-none ${
                    isCoach ? 'pl-2 pr-1 text-[11.5px]' : 'pl-2 pr-1 text-[12px]'
                  }`}
                >
                  {label}
                </span>
              </motion.span>

              <span
                className={`flex items-center justify-center w-9 h-9 rounded-full shrink-0 transition-colors duration-150 ${
                  active
                    ? 'bg-[#E9F3EC] dark:bg-[#A9D6B8] text-[#0E2B2B] shadow-[inset_0_1px_2px_rgba(14,43,43,0.06)] dark:shadow-none'
                    : ''
                }`}
              >
                <NavLineIcon tab={tab} active={active} />
              </span>
            </motion.button>

            {tab === 'home' && onOpenScanner && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
                onClick={() => {
                  triggerHaptic(10);
                  onOpenScanner();
                }}
                aria-label="Scan QR"
                data-testid="bottom-nav-scan-button"
                className="min-h-[44px] min-w-[44px] h-11 w-11 rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] dark:bg-[#A9D6B8] dark:hover:bg-[#95CAA7] text-white dark:text-[#0E2B2B] flex items-center justify-center shrink-0 cursor-pointer shadow-[0_8px_18px_-6px_rgba(11,59,58,0.45)] focus-visible:outline-2 focus-visible:outline-[var(--teal-900)] transition-colors duration-150"
              >
                <ScanLine className="w-[18px] h-[18px]" strokeWidth={2} />
              </motion.button>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
};
