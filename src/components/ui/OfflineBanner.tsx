import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CloudOff, CheckCircle2, RefreshCw } from 'lucide-react';
import { SPRING_BOUNCY } from '../../shared/motion';

interface OfflineBannerProps {
  isOnline: boolean;
  pendingCount: number;
  isSyncing: boolean;
  recentlySyncedCount: number;
  isHinglish?: boolean;
  onRetrySync?: () => void;
}

/**
 * Compact, non-blocking offline status pill.
 * Never blocks user interaction; displays cached-data mode and queued write count while offline,
 * and shows a brief confirmation once queued changes flush back online.
 */
export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  isOnline,
  pendingCount,
  isSyncing,
  recentlySyncedCount,
  isHinglish = false,
  onRetrySync,
}) => {
  const showOffline = !isOnline;
  const showSyncing = isOnline && isSyncing;
  const showSynced = isOnline && !isSyncing && recentlySyncedCount > 0;
  const visible = showOffline || showSyncing || showSynced;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="status"
          aria-live="polite"
          data-testid="offline-status-banner"
          initial={{ opacity: 0, y: -14, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.96 }}
          transition={SPRING_BOUNCY}
          className="sticky top-2 z-[45] mb-3 rounded-full px-3.5 py-2 bg-[var(--surface-sheet)]/95 backdrop-blur-xl border border-[var(--ink)]/12 shadow-[0_8px_20px_-10px_rgba(14,43,43,0.18)] flex items-center justify-between gap-2 text-xs text-[var(--ink)]"
        >
          <div className="flex items-center gap-2 min-w-0">
            {showOffline ? (
              <CloudOff className="w-3.5 h-3.5 text-[var(--amber)] shrink-0" />
            ) : showSyncing ? (
              <RefreshCw className="w-3.5 h-3.5 text-[var(--teal-900)] dark:text-[var(--sage-300)] animate-spin shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-[var(--teal-900)] dark:text-[var(--sage-300)] shrink-0" />
            )}
            <span className="truncate font-medium">
              {showOffline
                ? pendingCount > 0
                  ? isHinglish
                    ? `Offline · Cached data · ${pendingCount} sync ke liye queued`
                    : `Offline · Cached data · ${pendingCount} queued to sync`
                  : isHinglish
                    ? 'Offline · Cached data chal raha hai'
                    : 'Offline · Showing cached data'
                : showSyncing
                  ? isHinglish
                    ? 'Online aa gaye · Sync ho raha hai...'
                    : 'Back online · Syncing changes...'
                  : isHinglish
                    ? `Online · ${recentlySyncedCount} offline update sync ho gaye`
                    : `Back online · Synced ${recentlySyncedCount} change${recentlySyncedCount === 1 ? '' : 's'}`}
            </span>
          </div>

          {showOffline && pendingCount > 0 && (
            <span
              data-testid="offline-pending-count"
              className="px-2 py-0.5 rounded-full bg-[var(--amber-tint)] text-[var(--amber-ink)] font-mono text-[10px] font-semibold tabular-nums shrink-0"
            >
              {pendingCount}
            </span>
          )}

          {showSyncing && onRetrySync && (
            <button
              type="button"
              onClick={onRetrySync}
              className="text-[11px] font-semibold text-[var(--teal-900)] dark:text-[var(--sage-300)] shrink-0 cursor-pointer"
            >
              Sync
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
