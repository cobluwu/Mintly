// In-app notifications drawer only (no browser Push API / Notification.requestPermission prompts);
// native push registration can hook into this center in a future mobile wrapper.
import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDownLeft,
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Coins,
  Handshake,
  QrCode,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import type { LanguageCode } from '../shared/types';
import {
  formatRelativeNotificationTime,
  groupNotificationsByRecency,
  type AppNotification,
  type NotificationKind,
} from '../lib/notifications';
import { SPRING_BOUNCY, triggerHaptic } from '../shared/motion';
import { Mochi } from './brand/Mochi';

interface NotificationsDrawerProps {
  open: boolean;
  notifications: AppNotification[];
  language: LanguageCode;
  onClose: () => void;
  onSelectNotification: (notification: AppNotification) => void;
  onMarkAllRead: () => void;
  onSimulateIncomingRequest: () => void;
  onSimulateScanVerified: () => void;
  onSimulateAutopayCheck: () => void;
}

function renderNotificationIcon(kind: NotificationKind): {
  icon: React.ReactNode;
  toneClass: string;
} {
  switch (kind) {
    case 'bill_due':
      return {
        icon: <CalendarClock className="w-4 h-4" />,
        toneClass: 'bg-[var(--amber-tint)] text-[var(--amber-ink)]',
      };
    case 'bill_autopay':
      return {
        icon: <CheckCircle2 className="w-4 h-4" />,
        toneClass: 'bg-[var(--sage-100)] text-[var(--teal-900)] dark:text-[var(--sage-300)]',
      };
    case 'budget_threshold':
      return {
        icon: <AlertTriangle className="w-4 h-4" />,
        toneClass: 'bg-[var(--coral-tint)] text-[var(--coral-ink)]',
      };
    case 'vault_milestone':
      return {
        icon: <Sparkles className="w-4 h-4" />,
        toneClass: 'bg-[var(--sage-100)] text-[var(--teal-900)] dark:text-[var(--sage-300)]',
      };
    case 'pocket_money':
      return {
        icon: <Wallet className="w-4 h-4" />,
        toneClass: 'bg-[var(--sage-100)] text-[var(--positive-ink)]',
      };
    case 'scan_verified':
      return {
        icon: <QrCode className="w-4 h-4" />,
        toneClass: 'bg-[var(--sage-100)] text-[var(--teal-900)] dark:text-[var(--sage-300)]',
      };
    case 'circle_settled':
      return {
        icon: <Handshake className="w-4 h-4" />,
        toneClass: 'bg-[var(--sage-100)] text-[var(--teal-900)] dark:text-[var(--sage-300)]',
      };
    case 'money_request':
      return {
        icon: <ArrowDownLeft className="w-4 h-4" />,
        toneClass: 'bg-[var(--amber-tint)] text-[var(--amber-ink)]',
      };
    default:
      return {
        icon: <Coins className="w-4 h-4" />,
        toneClass: 'bg-[var(--surface-subtle)] text-[var(--ink)]',
      };
  }
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  notifications,
  language,
  onClose,
  onSelectNotification,
  onMarkAllRead,
  onSimulateIncomingRequest,
  onSimulateScanVerified,
  onSimulateAutopayCheck,
}) => {
  const isHi = language === 'hinglish';
  const nowIso = new Date().toISOString();
  const { today, earlier } = groupNotificationsByRecency(notifications, nowIso);
  const unreadCount = notifications.filter((n) => !n.read).length;

  const renderGroup = (label: string, items: AppNotification[]) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)] px-1">
          {label}
        </h3>
        <div className="rounded-[22px] bg-[var(--surface-l2)] border border-[var(--hairline-soft)] divide-y divide-[var(--hairline-soft)] overflow-hidden">
          {items.map((item) => {
            const { icon, toneClass } = renderNotificationIcon(item.kind);
            const text = isHi ? item.titleHinglish : item.titleEn;
            const relTime = formatRelativeNotificationTime(item.createdAtUtc, nowIso, language);
            const pendingRequest =
              item.kind === 'money_request' && item.requestPayload?.status === 'pending';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onSelectNotification(item);
                }}
                className={`w-full px-3.5 py-3 flex items-start gap-3 text-left transition-colors cursor-pointer hover:bg-[var(--surface-subtle)] ${
                  !item.read ? 'bg-[var(--sage-100)]/25 dark:bg-[var(--sage-300)]/[0.06]' : ''
                }`}
              >
                <span
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${toneClass}`}
                >
                  {icon}
                </span>

                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-[13px] font-medium text-[var(--ink)] leading-snug line-clamp-2">
                    {text}
                  </p>
                  <div className="flex items-center gap-2 text-[11px] text-[var(--muted)]">
                    <span>{relTime}</span>
                    {pendingRequest && (
                      <span className="rounded-full px-2 py-0.5 bg-[var(--teal-900)] text-white text-[10px] font-medium">
                        {isHi ? 'Pay / Decline' : 'Pay or Decline'}
                      </span>
                    )}
                    {item.kind === 'money_request' &&
                      item.requestPayload?.status === 'paid' && (
                        <span className="rounded-full px-2 py-0.5 bg-[var(--sage-100)] text-[var(--teal-900)] text-[10px] font-medium">
                          {isHi ? 'Paid' : 'Paid'}
                        </span>
                      )}
                    {item.kind === 'money_request' &&
                      item.requestPayload?.status === 'declined' && (
                        <span className="rounded-full px-2 py-0.5 bg-[var(--surface-subtle)] text-[var(--muted)] text-[10px] font-medium">
                          {isHi ? 'Declined' : 'Declined'}
                        </span>
                      )}
                  </div>
                </div>

                {!item.read && (
                  <span
                    aria-label="Unread"
                    className="w-2 h-2 rounded-full bg-[#0B3B3A] dark:bg-[#A9D6B8] shrink-0 mt-2"
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-[#0E2B2B]/40 backdrop-blur-sm flex justify-end"
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={isHi ? 'Notifications Center' : 'Notifications'}
            data-testid="notifications-drawer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={SPRING_BOUNCY}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] h-full bg-[var(--surface-sheet)] border-l border-[var(--white-border)] shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="px-5 pt-5 pb-3.5 border-b border-[var(--hairline-soft)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-full bg-[var(--sage-100)] text-[var(--teal-900)] dark:text-[var(--sage-300)] flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-medium text-[var(--ink)] truncate">
                    {isHi ? 'Notifications' : 'Notifications'}
                  </h2>
                  <p className="text-[11px] text-[var(--muted)]">
                    {unreadCount > 0
                      ? isHi
                        ? `${unreadCount} unread updates`
                        : `${unreadCount} unread`
                      : isHi
                        ? 'Sab clear hai'
                        : 'All caught up'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(8);
                      onMarkAllRead();
                    }}
                    className="min-h-[38px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--hairline-soft)] text-[11px] font-medium text-[var(--ink)] inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--surface-subtle)]"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>{isHi ? 'Sab Read' : 'Mark all read'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close notifications"
                  className="w-10 h-10 rounded-full bg-[var(--surface-l2)] border border-[var(--hairline-soft)] flex items-center justify-center text-[var(--ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
              {notifications.length === 0 ? (
                <div className="py-12 px-4 text-center flex flex-col items-center gap-3">
                  <Mochi mood="chill" size={64} interactive={false} />
                  <p className="font-display text-base font-medium text-[var(--ink)]">
                    {isHi ? 'Koi naya alert nahi' : 'No notifications yet'}
                  </p>
                  <p className="text-xs text-[var(--muted)] max-w-[240px]">
                    {isHi
                      ? 'Bills due, budget thresholds, vault milestones aur incoming requests yahan dikhenge.'
                      : 'Bill reminders, budget thresholds, vault milestones, and incoming requests will appear here.'}
                  </p>
                </div>
              ) : (
                <>
                  {renderGroup(isHi ? 'Aaj' : 'Today', today)}
                  {renderGroup(isHi ? 'Pehle' : 'Earlier', earlier)}
                </>
              )}
            </div>

            {/* Simulate Dev Strip (in-app testing controls) */}
            <div className="px-4 py-3.5 border-t border-[var(--hairline-soft)] bg-[var(--surface-l2)]/70 space-y-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
                {isHi ? 'Simulate Demo Events' : 'Simulate Demo Events'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    onSimulateIncomingRequest();
                  }}
                  className="min-h-[36px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--sage-100)]/60 cursor-pointer transition-colors"
                >
                  {isHi ? '+ Incoming Request' : '+ Incoming Request'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    onSimulateScanVerified();
                  }}
                  className="min-h-[36px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--sage-100)]/60 cursor-pointer transition-colors"
                >
                  {isHi ? '+ Scan Verified' : '+ Scan Verified'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(8);
                    onSimulateAutopayCheck();
                  }}
                  className="min-h-[36px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-[11px] font-medium text-[var(--ink)] hover:bg-[var(--sage-100)]/60 cursor-pointer transition-colors"
                >
                  {isHi ? '+ Run Autopay' : '+ Run Autopay'}
                </button>
              </div>
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
