import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { X } from 'lucide-react';
import type {
  BudgetCategory,
  CircleDebtTransfer,
  ContextualNudge,
  CurrencyCode,
  IncomeSource,
  LanguageCode,
  PaymentMode,
  SpendingCategory,
  SplitMode,
  Transaction,
} from './shared/types';
import {
  computeBudgetStatuses,
  computeCircleSettlements,
  computeVaultMetrics,
  fmtINR,
  mergeIdempotentTransactions,
  parseImportTextFallback,
} from './shared/finance';
import { TRANSLATIONS } from './shared/i18n';
import { SPRING_BOUNCY, triggerHaptic } from './shared/motion';
import { MintlyStoreProvider, useMintlyStore } from './lib/store';
import {
  loadLocalWorkspace,
  resetLocalWorkspace,
  resetToFreshWorkspace,
  saveLocalWorkspace,
} from './lib/storage';
import {
  hasStoredMintlyIndexedDb,
  hasStoredWorkspaceInLocalStorage,
  readStoredLaunchMode,
  resolveInitialLaunchMode,
  saveStoredLaunchMode,
  type LaunchMode,
} from './lib/launchMode';
import {
  auth,
  loadOrSeedFirestoreWorkspace,
  persistFullWorkspaceToFirestore,
  signInWithGoogle,
  signOutFirebase,
} from './lib/firebase';
import { HomeView } from './components/HomeView';
import { ActivityView } from './components/ActivityView';
import { PlansView } from './components/PlansView';
import { CirclesView } from './components/CirclesView';
import { CoachView } from './components/CoachView';
import { ActionSheets, type ActiveSheet, type ThemeMode } from './components/ActionSheets';
import type { CardControlState } from './components/CardCarousel';
import {
  SuccessCelebration,
  type SuccessCelebrationData,
} from './components/SuccessCelebration';
import { BrandStudioPage } from './components/brand/BrandStudioPage';
import { StyleGuidePage } from './components/StyleGuidePage';
import { Mochi } from './components/brand/Mochi';
import { MOCHI_ORB_THEMES, applyMochiOrbThemeToRoot } from './components/brand/mochiLogic';
import { PageShell } from './components/ui';
import { OfflineBanner } from './components/ui/OfflineBanner';
import { PullToRefresh } from './components/ui/PullToRefresh';
import { HeaderNotificationsContext } from './components/ui/PageHeader';
import { FloatingBottomNav, type NavTabKey } from './components/ui/FloatingBottomNav';
import { OnboardingModal } from './components/OnboardingModal';
import { LaunchChoiceScreen } from './components/LaunchChoiceScreen';
import { AppLockScreen } from './components/AppLockScreen';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { QrScannerOverlay } from './components/QrScannerOverlay';
import type { ValidatedUpiQrPayload } from './lib/upiScanner';
import {
  DEFAULT_APP_LOCK_CONFIG,
  clearAppLockConfig,
  isAppLockActive,
  loadAppLockConfig,
  saveAppLockConfig,
  shouldRelockAfterBackground,
  type AppLockConfig,
} from './lib/appLock';
import {
  clearNotifications,
  countUnreadNotifications,
  deriveStoreNotifications,
  loadNotifications,
  mergeNotifications,
  saveNotifications,
  type AppNotification,
  type IncomingMoneyRequestPayload,
} from './lib/notifications';
import { evaluateRecurringAutopay, getEffectiveBillDayOfMonth } from './lib/autopay';
import {
  clearBudgetToastDismissals,
  detectBudgetThresholdCrossing,
  isBudgetToastMutedForCycle,
  recordBudgetToastDismissal,
  type BudgetThresholdCrossing,
} from './lib/budgetToasts';
import { clearExportHistory } from './lib/statementExport';
import {
  clearOfflineQueue,
  enqueueOfflineWrite,
  flushOfflineQueue,
  loadOfflineQueue,
  saveOfflineQueue,
  type OfflineQueuedWrite,
  type OfflineWriteKind,
} from './lib/offlineQueue';

import type { CreateCirclePayload } from './lib/circles';

const THEME_STORAGE_KEY = 'mintly_theme_v1';
const TAB_ORDER: NavTabKey[] = ['home', 'activity', 'plans', 'circles', 'coach'];

interface ToastNoticeState {
  id: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

function readInitialThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {
    // Ignore storage read errors
  }
  return 'light';
}

function MintlyApp({
  onLaunchModeChange,
}: {
  onLaunchModeChange: (mode: LaunchMode) => void;
}) {
  const {
    state: workspace,
    dispatch,
    runway,
    budgets,
    monthlyReport,
    nudges,
    resetDemoData,
    startFreshWorkspace,
  } = useMintlyStore();

  const [activeTab, setActiveTab] = useState<NavTabKey>('home');
  const [tabDirection, setTabDirection] = useState<1 | -1>(1);
  const [sheet, setSheet] = useState<ActiveSheet>({ kind: 'none' });
  const [preferredCircleId, setPreferredCircleId] = useState<string | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('autostart=1')) {
      return false;
    }
    return !workspace.profile.onboardingCompleted;
  });
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [authUid, setAuthUid] = useState<string | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [isImportingBatch, setIsImportingBatch] = useState(false);
  const [toast, setToast] = useState<ToastNoticeState | null>(null);
  const [celebration, setCelebration] = useState<SuccessCelebrationData | null>(null);
  const [recentMilestoneTitle, setRecentMilestoneTitle] = useState<string | null>(null);
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(readInitialThemeMode);
  const [appLockConfig, setAppLockConfig] = useState<AppLockConfig>(() => loadAppLockConfig());
  const [isLocked, setIsLocked] = useState<boolean>(() => isAppLockActive(loadAppLockConfig()));
  const [notifications, setNotifications] = useState<AppNotification[]>(() => loadNotifications());
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [budgetToast, setBudgetToast] = useState<BudgetThresholdCrossing | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedWrite[]>(() => loadOfflineQueue());
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);
  const [recentlySyncedCount, setRecentlySyncedCount] = useState(0);
  const hiddenAtRef = useRef<number | null>(null);
  const autopayCheckedRef = useRef(false);
  const pendingVerifyTimersRef = useRef<number[]>([]);
  const toastTimerRef = useRef<number | null>(null);
  const syncedBannerTimerRef = useRef<number | null>(null);
  const tabHistoryRef = useRef<NavTabKey[]>([]);
  const offlineQueueRef = useRef<OfflineQueuedWrite[]>(offlineQueue);
  const workspaceRef = useRef(workspace);

  useEffect(() => {
    offlineQueueRef.current = offlineQueue;
  }, [offlineQueue]);

  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);

  const selectTab = useCallback((nextTab: NavTabKey) => {
    setActiveTab((curr) => {
      if (curr === nextTab) return curr;
      const currIdx = TAB_ORDER.indexOf(curr);
      const nextIdx = TAB_ORDER.indexOf(nextTab);
      setTabDirection(nextIdx >= currIdx ? 1 : -1);
      tabHistoryRef.current = [...tabHistoryRef.current.slice(-9), curr];
      return nextTab;
    });
  }, []);

  useEffect(() => {
    return () => {
      pendingVerifyTimersRef.current.forEach((id) => window.clearTimeout(id));
      pendingVerifyTimersRef.current = [];
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (syncedBannerTimerRef.current) window.clearTimeout(syncedBannerTimerRef.current);
    };
  }, []);

  // Apply equipped Mochi Orb Theme CSS variables to document root
  useEffect(() => {
    applyMochiOrbThemeToRoot(workspace.rewards?.equippedThemeId ?? 'mint');
  }, [workspace.rewards?.equippedThemeId]);

  // Derive & persist in-app notifications from live store events
  useEffect(() => {
    const derived = deriveStoreNotifications({ workspace, budgets });
    setNotifications((prev) => mergeNotifications(prev, derived));
  }, [workspace, budgets]);

  useEffect(() => {
    saveNotifications(notifications);
  }, [notifications]);

  // Evaluate recurring fixed-bill autopay once on load against the current demo clock
  useEffect(() => {
    if (autopayCheckedRef.current) return;
    autopayCheckedRef.current = true;
    const res = evaluateRecurringAutopay({
      recurring: workspace.recurring,
      accounts: workspace.accounts,
      ownerId: workspace.profile.uid,
      nowUtcIso: new Date().toISOString(),
    });
    if (res.postedTransactions.length > 0) {
      dispatch({
        type: 'APPLY_AUTOPAY_BATCH',
        updatedRecurring: res.updatedRecurring,
        postedTransactions: res.postedTransactions,
        accountDebits: res.accountDebits,
      });
    }
    if (res.notifications.length > 0) {
      setNotifications((prev) => mergeNotifications(prev, res.notifications));
    }
  }, [dispatch, workspace.accounts, workspace.profile.uid, workspace.recurring]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage write errors
    }

    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const useDark = themeMode === 'dark' || (themeMode === 'system' && Boolean(media?.matches));
      document.documentElement.classList.toggle('dark', useDark);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) {
        metaTheme.setAttribute('content', useDark ? '#0B1B1A' : '#E8F1EB');
      }
    };

    applyTheme();
    if (themeMode === 'system' && media) {
      media.addEventListener?.('change', applyTheme);
      return () => media.removeEventListener?.('change', applyTheme);
    }
  }, [themeMode]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeTab, pathname]);

  // Re-lock Mintly after 2 minutes in the background when App Lock is enabled
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible') {
        if (
          isAppLockActive(appLockConfig) &&
          shouldRelockAfterBackground(hiddenAtRef.current, Date.now())
        ) {
          setIsLocked(true);
        }
        hiddenAtRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [appLockConfig]);

  const handleSaveAppLockConfig = (next: AppLockConfig) => {
    saveAppLockConfig(next);
    setAppLockConfig(next);
    if (!isAppLockActive(next)) {
      setIsLocked(false);
    }
  };

  const clearAuxiliaryLocalState = () => {
    pendingVerifyTimersRef.current.forEach((id) => window.clearTimeout(id));
    pendingVerifyTimersRef.current = [];
    clearAppLockConfig();
    clearNotifications();
    clearExportHistory();
    clearBudgetToastDismissals();
    clearOfflineQueue();
    setOfflineQueue([]);
    setRecentlySyncedCount(0);
    setAppLockConfig({ ...DEFAULT_APP_LOCK_CONFIG });
    setIsLocked(false);
    setNotifications([]);
    setBudgetToast(null);
    applyMochiOrbThemeToRoot('mint');
    autopayCheckedRef.current = false;
  };

  const handleFullDemoReset = (toastMsg = 'Demo data reset') => {
    clearAuxiliaryLocalState();
    saveStoredLaunchMode('demo');
    onLaunchModeChange('demo');
    resetDemoData();
    setOnboardingOpen(false);
    selectTab('home');
    showToast(toastMsg);
  };

  const handleStartOverFresh = () => {
    clearAuxiliaryLocalState();
    saveStoredLaunchMode('fresh');
    onLaunchModeChange('fresh');
    startFreshWorkspace();
    selectTab('home');
    setOnboardingOpen(true);
    showToast("Starting fresh — let's set up your workspace");
  };

  const cardControls = useMemo<Record<string, CardControlState>>(() => {
    const map: Record<string, CardControlState> = {};
    for (const acc of workspace.accounts) {
      map[acc.id] = {
        frozen: Boolean(acc.frozen),
        dailyLimitCents: acc.dailyLimitCents ?? 250000,
      };
    }
    return map;
  }, [workspace.accounts]);

  const navigateRoute = (nextPath: string) => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
  };

  const showToast = useCallback(
    (
      msg: string,
      options?: {
        actionLabel?: string;
        onAction?: () => void;
        durationMs?: number;
      }
    ) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToast({
        id,
        message: msg,
        actionLabel: options?.actionLabel,
        onAction: options?.onAction,
      });
      const duration = options?.durationMs ?? (options?.actionLabel ? 5000 : 3200);
      toastTimerRef.current = window.setTimeout(() => {
        setToast((curr) => (curr?.id === id ? null : curr));
        toastTimerRef.current = null;
      }, duration);
    },
    []
  );

  const recordOfflineMutation = useCallback((kind: OfflineWriteKind, summary: string) => {
    if (typeof navigator !== 'undefined' && navigator.onLine) return;
    setOfflineQueue((prev) => {
      const next = enqueueOfflineWrite(prev, { kind, summary });
      saveOfflineQueue(next);
      return next;
    });
  }, []);

  const handleToggleCardFreeze = (accountId: string) => {
    const curr = workspace.accounts.find((a) => a.id === accountId);
    const nextFrozen = !curr?.frozen;
    dispatch({ type: 'TOGGLE_ACCOUNT_FREEZE', accountId });
    showToast(nextFrozen ? 'Account frozen safely' : 'Account unfrozen & ready');
  };

  const handleChangeCardLimit = (accountId: string, nextLimitCents: number) => {
    dispatch({ type: 'SET_ACCOUNT_LIMIT', accountId, dailyLimitCents: nextLimitCents });
  };

  const cloudHydratedRef = useRef(false);
  const lastSyncedSnapshotRef = useRef<string>('');

  const flushQueuedOfflineWrites = useCallback(async () => {
    const pending = offlineQueueRef.current;
    if (pending.length === 0) return;
    setIsSyncingOffline(true);
    try {
      const result = await flushOfflineQueue(pending, async () => {
        saveLocalWorkspace(workspaceRef.current);
        if (authUid && cloudHydratedRef.current) {
          await persistFullWorkspaceToFirestore(authUid, workspaceRef.current);
          lastSyncedSnapshotRef.current = JSON.stringify(workspaceRef.current);
        }
      });
      setOfflineQueue(result.remaining);
      saveOfflineQueue(result.remaining);
      if (result.flushedCount > 0) {
        setRecentlySyncedCount(result.flushedCount);
        if (syncedBannerTimerRef.current) {
          window.clearTimeout(syncedBannerTimerRef.current);
        }
        syncedBannerTimerRef.current = window.setTimeout(() => {
          setRecentlySyncedCount(0);
          syncedBannerTimerRef.current = null;
        }, 3600);
      }
    } finally {
      setIsSyncingOffline(false);
    }
  }, [authUid]);

  // Network online/offline listeners + automatic queue flush on reconnect
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onOffline = () => {
      setIsOnline(false);
      setRecentlySyncedCount(0);
    };
    const onOnline = () => {
      setIsOnline(true);
      void flushQueuedOfflineWrites();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [flushQueuedOfflineWrites]);

  // Global left-edge swipe-back gesture: closes scanner/drawer/sheet or pops previous tab
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let startX: number | null = null;
    let startY: number | null = null;
    let startTime = 0;

    const onTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (!touch || touch.clientX > 28) {
        startX = null;
        return;
      }
      startX = touch.clientX;
      startY = touch.clientY;
      startTime = Date.now();
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (startX === null || startY === null) return;
      const touch = e.changedTouches[0];
      const dx = touch ? touch.clientX - startX : 0;
      const dy = touch ? Math.abs(touch.clientY - startY) : 0;
      const elapsed = Date.now() - startTime;
      startX = null;
      startY = null;

      if (dx > 64 && dx > dy * 1.4 && elapsed < 700) {
        if (scannerOpen) {
          triggerHaptic(8);
          setScannerOpen(false);
        } else if (notificationsOpen) {
          triggerHaptic(8);
          setNotificationsOpen(false);
        } else if (sheet.kind !== 'none') {
          triggerHaptic(8);
          setSheet({ kind: 'none' });
        } else if (tabHistoryRef.current.length > 0) {
          triggerHaptic(8);
          const prevTab = tabHistoryRef.current.pop()!;
          setTabDirection(-1);
          setActiveTab(prevTab);
        } else if (activeTab !== 'home') {
          triggerHaptic(8);
          setTabDirection(-1);
          setActiveTab('home');
        }
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [activeTab, notificationsOpen, scannerOpen, sheet.kind]);

  // Idle preloading: warm derived route calculations & vault metrics while user is on Home
  useEffect(() => {
    if (activeTab !== 'home' || typeof window === 'undefined') return;
    const warmNextRoutes = () => {
      for (const circle of workspaceRef.current.circles) {
        computeCircleSettlements(circle);
      }
      for (const vault of workspaceRef.current.vaults) {
        computeVaultMetrics(vault);
      }
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(warmNextRoutes, { timeout: 1200 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(warmNextRoutes, 350);
    return () => window.clearTimeout(timer);
  }, [activeTab]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        cloudHydratedRef.current = false;
        setAuthUid(null);
        setAuthEmail(null);
        return;
      }
      setAuthEmail(user.email || user.displayName || 'Connected');
      setCloudBusy(true);
      try {
        const synced = await loadOrSeedFirestoreWorkspace(user.uid, loadLocalWorkspace());
        lastSyncedSnapshotRef.current = JSON.stringify(synced);
        dispatch({ type: 'HYDRATE', payload: synced });
        saveLocalWorkspace(synced);
        cloudHydratedRef.current = true;
        setAuthUid(user.uid);
      } catch (err) {
        console.warn('Firestore workspace load skipped:', err);
        cloudHydratedRef.current = false;
      } finally {
        setCloudBusy(false);
      }
    });
    return () => unsub();
  }, [dispatch]);

  useEffect(() => {
    if (!authUid || !cloudHydratedRef.current) return;
    const serialized = JSON.stringify(workspace);
    if (serialized === lastSyncedSnapshotRef.current) return;

    const timer = window.setTimeout(() => {
      lastSyncedSnapshotRef.current = serialized;
      void persistFullWorkspaceToFirestore(authUid, workspace).catch((err) => {
        console.warn('Background Firestore sync skipped:', err);
      });
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [authUid, workspace]);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const t = TRANSLATIONS[workspace.profile.language] || TRANSLATIONS.en;

  const pushNotifications = (items: AppNotification[]) => {
    if (items.length === 0) return;
    setNotifications((prev) => mergeNotifications(prev, items));
  };

  const unreadNotificationCount = useMemo(
    () => countUnreadNotifications(notifications),
    [notifications]
  );

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleSelectNotification = (item: AppNotification) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
    );
    setNotificationsOpen(false);
    if (item.kind === 'money_request' && item.requestPayload?.status === 'pending') {
      setSheet({ kind: 'incoming_request', request: item.requestPayload });
      return;
    }
    selectTab(item.targetTab);
  };

  const handleSimulateIncomingRequest = () => {
    const requestId = `req_${Date.now()}`;
    const payload: IncomingMoneyRequestPayload = {
      requestId,
      fromName: 'Aarav Sharma',
      fromUpiId: 'aarav@okicici',
      amountCents: 28000,
      note: 'Canteen chai & maggi split',
      status: 'pending',
    };
    pushNotifications([
      {
        id: `notif_${requestId}`,
        kind: 'money_request',
        titleEn: `${payload.fromName} requested ${fmtINR(payload.amountCents)} · ${payload.note}`,
        titleHinglish: `${payload.fromName} ne ${fmtINR(payload.amountCents)} maange · ${payload.note}`,
        createdAtUtc: new Date().toISOString(),
        read: false,
        targetTab: 'circles',
        requestPayload: payload,
      },
    ]);
    showToast(`Incoming request from ${payload.fromName} (${fmtINR(payload.amountCents)})`);
  };

  const handleSimulateScanVerified = () => {
    const nowIso = new Date().toISOString();
    pushNotifications([
      {
        id: `notif_scan_sim_${Date.now()}`,
        kind: 'scan_verified',
        titleEn: 'Scan & Pay verified: Chai Tapri (₹60) moved from Pending to Verified',
        titleHinglish: 'Scan & Pay verify hua: Chai Tapri (₹60) Pending se Verified ho gaya',
        createdAtUtc: nowIso,
        read: false,
        targetTab: 'activity',
      },
    ]);
    showToast('Scan & Pay moved from Pending to Verified');
  };

  const handlePayIncomingRequest = (req: IncomingMoneyRequestPayload) => {
    setSheet({
      kind: 'transaction',
      defaultType: 'expense',
      prefill: {
        merchant: req.fromName,
        amountCents: req.amountCents,
        paidToUpiId: req.fromUpiId,
        note: req.note,
        fromScanOrRequest: true,
        requestId: req.requestId,
      },
    });
  };

  const handleDeclineIncomingRequest = (requestId: string) => {
    setNotifications((prev) =>
      prev.map((n) =>
        n.requestPayload && n.requestPayload.requestId === requestId
          ? {
              ...n,
              read: true,
              requestPayload: { ...n.requestPayload, status: 'declined' as const },
            }
          : n
      )
    );
    showToast('Money request declined');
  };

  const handleUpdateRecurringRule = (
    ruleId: string,
    patch: {
      amountCents?: number;
      dayOfMonth?: number;
      autopayEnabled?: boolean;
      nextDueIso?: string;
    }
  ) => {
    dispatch({ type: 'UPDATE_RECURRING_RULE', ruleId, patch });
    showToast('Fixed bill updated');
  };

  const handleSimulateAutopayCheck = () => {
    const nowIso = new Date().toISOString();
    const immediate = evaluateRecurringAutopay({
      recurring: workspace.recurring,
      accounts: workspace.accounts,
      ownerId: workspace.profile.uid,
      nowUtcIso: nowIso,
    });

    if (immediate.postedTransactions.length > 0) {
      dispatch({
        type: 'APPLY_AUTOPAY_BATCH',
        updatedRecurring: immediate.updatedRecurring,
        postedTransactions: immediate.postedTransactions,
        accountDebits: immediate.accountDebits,
      });
      pushNotifications(immediate.notifications);
      showToast(`Autopay posted ${immediate.postedTransactions.length} due bill(s)`);
      return;
    }

    // Demo simulator: advance clock to the next unposted autopay-enabled bill's due date
    const todayCycle = nowIso.slice(0, 7);
    const candidate = workspace.recurring.find(
      (r) =>
        r.active &&
        r.type === 'expense' &&
        r.autopayEnabled &&
        r.lastPostedCycle !== todayCycle
    );
    if (!candidate) {
      showToast('All autopay bills are already posted for this cycle');
      return;
    }

    const day = getEffectiveBillDayOfMonth(candidate);
    const [y, m] = todayCycle.split('-').map(Number);
    const simulatedDueUtc = new Date(Date.UTC(y, m - 1, day, 8, 30, 0)).toISOString();
    const simulated = evaluateRecurringAutopay({
      recurring: workspace.recurring,
      accounts: workspace.accounts,
      ownerId: workspace.profile.uid,
      nowUtcIso: simulatedDueUtc,
    });

    if (simulated.postedTransactions.length > 0) {
      dispatch({
        type: 'APPLY_AUTOPAY_BATCH',
        updatedRecurring: simulated.updatedRecurring,
        postedTransactions: simulated.postedTransactions,
        accountDebits: simulated.accountDebits,
      });
      const stamped = simulated.notifications.map((n) => ({ ...n, createdAtUtc: nowIso }));
      pushNotifications(stamped);
      showToast(
        `Autopay posted: ${simulated.postedTransactions[0].merchant} (${fmtINR(
          simulated.postedTransactions[0].amountCents
        )})`
      );
    }
  };

  const handleAddTransaction = (payload: {
    type: 'expense' | 'income';
    merchant: string;
    amountCents: number;
    category: SpendingCategory;
    accountId: string;
    note: string;
    paymentMode?: PaymentMode;
    paidToUpiId?: string;
    incomeSource?: IncomeSource;
    fromScanOrRequest?: boolean;
    requestId?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const txId = `tx_${Date.now()}`;
    const isScanFlow = payload.type === 'expense' && Boolean(payload.fromScanOrRequest);

    // Detect 80% / 100% category budget threshold crossings immediately on expense log
    if (
      payload.type === 'expense' &&
      payload.category !== 'income' &&
      payload.category !== 'savings'
    ) {
      const simulatedNextTxs = [
        {
          id: txId,
          ownerId: workspace.profile.uid,
          accountId: payload.accountId,
          type: 'expense' as const,
          status: 'posted' as const,
          amountCents: payload.amountCents,
          currency: 'INR' as const,
          category: payload.category,
          merchant: payload.merchant,
          occurredAtUtc: nowIso,
        },
        ...workspace.transactions,
      ];
      const nextBudgets = computeBudgetStatuses({
        budgets: workspace.budgets,
        transactions: simulatedNextTxs,
      });
      const crossing = detectBudgetThresholdCrossing(
        budgets,
        nextBudgets,
        payload.category as BudgetCategory
      );
      if (crossing) {
        const catLabel = t.categories[crossing.category] || crossing.category;
        pushNotifications([
          {
            id: `notif_budget_${crossing.category}_${crossing.monthKey}_${crossing.level}_${Date.now()}`,
            dedupeKey: `budget:${crossing.category}:${crossing.monthKey}:${crossing.level}`,
            kind: 'budget_threshold',
            titleEn:
              crossing.level === 100
                ? `${catLabel} budget crossed 100% (${crossing.percent}% used)`
                : `${catLabel} budget crossed 80% (${crossing.percent}% used)`,
            titleHinglish:
              crossing.level === 100
                ? `${catLabel} budget 100% cross ho gaya (${crossing.percent}% use hua)`
                : `${catLabel} budget 80% cross ho gaya (${crossing.percent}% use hua)`,
            createdAtUtc: nowIso,
            read: false,
            targetTab: 'plans',
          },
        ]);
        if (!isBudgetToastMutedForCycle(crossing.monthKey, crossing.category)) {
          setBudgetToast(crossing);
        }
      }
    }

    dispatch({
      type: 'ADD_TRANSACTION',
      payload: {
        txId,
        txType: payload.type,
        accountId: payload.accountId,
        amountCents: payload.amountCents,
        category: payload.category,
        merchant: payload.merchant,
        note: payload.note,
        paymentMode: payload.paymentMode,
        paidToUpiId: payload.paidToUpiId,
        incomeSource: payload.incomeSource,
        initialStatus: isScanFlow ? 'pending' : 'posted',
      },
    });
    recordOfflineMutation(
      'add_transaction',
      `${payload.type === 'income' ? '+' : '-'}${fmtINR(payload.amountCents)} ${payload.merchant}`
    );

    if (payload.requestId) {
      setNotifications((prev) =>
        prev.map((n) =>
          n.requestPayload && n.requestPayload.requestId === payload.requestId
            ? {
                ...n,
                read: true,
                requestPayload: { ...n.requestPayload, status: 'paid' as const },
              }
            : n
        )
      );
    }

    if (isScanFlow) {
      const timerId = window.setTimeout(() => {
        dispatch({ type: 'VERIFY_TRANSACTION', txId });
        pushNotifications([
          {
            id: `notif_scan_verified_${txId}`,
            dedupeKey: `scan_verified:${txId}`,
            kind: 'scan_verified',
            titleEn: `Scan & Pay verified: ${payload.merchant} (${fmtINR(payload.amountCents)})`,
            titleHinglish: `Scan & Pay verify hua: ${payload.merchant} (${fmtINR(payload.amountCents)})`,
            createdAtUtc: new Date().toISOString(),
            read: false,
            targetTab: 'activity',
          },
        ]);
        showToast(`Verified: ${payload.merchant} (${fmtINR(payload.amountCents)})`);
      }, 2400);
      pendingVerifyTimersRef.current.push(timerId);
    }

    if (payload.type === 'income' && payload.incomeSource === 'pocket_money') {
      pushNotifications([
        {
          id: `notif_pocket_${txId}`,
          dedupeKey: `pocket_money:${txId}`,
          kind: 'pocket_money',
          titleEn: `Pocket money credited: +${fmtINR(payload.amountCents)}`,
          titleHinglish: `Pocket money credit hui: +${fmtINR(payload.amountCents)}`,
          createdAtUtc: nowIso,
          read: false,
          targetTab: 'home',
        },
      ]);
    }

    const formattedAmt = fmtINR(payload.amountCents);
    setCelebration({
      id: `cel_${Date.now()}`,
      headline:
        payload.type === 'income'
          ? `Added ${formattedAmt}`
          : isScanFlow
            ? `Paid ${formattedAmt}`
            : `Logged ${formattedAmt}`,
      subline:
        payload.type === 'income'
          ? `${payload.merchant} added to your balance`
          : isScanFlow
            ? `${payload.merchant} · Pending UPI verification`
            : `${payload.merchant} · Runway updated`,
      accentColor: '#0B3B3A',
    });
  };

  const handleQrScanSuccess = (payload: ValidatedUpiQrPayload) => {
    setScannerOpen(false);
    setSheet({
      kind: 'transaction',
      defaultType: 'expense',
      prefill: {
        merchant: payload.pn,
        amountCents: payload.amCents ?? undefined,
        paidToUpiId: payload.pa,
        note: payload.tn,
        txnRef: payload.tr,
        merchantCode: payload.mc,
        fromScanOrRequest: true,
        autoFocusAmount: payload.amCents === null,
      },
    });
  };

  const handleReverseTransaction = (txId: string) => {
    const snapshot = workspace;
    dispatch({ type: 'REVERSE_TRANSACTION', txId });
    recordOfflineMutation('reverse_transaction', `Reverse ${txId}`);
    showToast(
      workspace.profile.language === 'hinglish' ? 'Transaction reverse ho gaya' : 'Transaction reversed',
      {
        actionLabel: workspace.profile.language === 'hinglish' ? 'Undo' : 'Undo',
        durationMs: 5000,
        onAction: () => {
          triggerHaptic(8);
          dispatch({ type: 'RESTORE_SNAPSHOT', snapshot });
          showToast(
            workspace.profile.language === 'hinglish' ? 'Wapas restore ho gaya' : 'Restored transaction'
          );
        },
      }
    );
  };

  const handleDismissPendingTransaction = (txId: string) => {
    const snapshot = workspace;
    dispatch({ type: 'DISMISS_PENDING_TRANSACTION', txId });
    recordOfflineMutation('dismiss_pending', `Dismiss ${txId}`);
    showToast(
      workspace.profile.language === 'hinglish'
        ? 'Pending payment hata diya'
        : 'Pending payment dismissed',
      {
        actionLabel: 'Undo',
        durationMs: 5000,
        onAction: () => {
          triggerHaptic(8);
          dispatch({ type: 'RESTORE_SNAPSHOT', snapshot });
          showToast(
            workspace.profile.language === 'hinglish'
              ? 'Pending payment wapas aa gaya'
              : 'Pending payment restored'
          );
        },
      }
    );
  };

  const handleUpdateBudgetLimit = (budgetId: string, limitCents: number) => {
    const snapshot = workspace;
    dispatch({ type: 'UPDATE_BUDGET_LIMIT', budgetId, limitCents });
    recordOfflineMutation('update_budget_limit', `Budget ${budgetId} -> ${fmtINR(limitCents)}`);
    showToast(
      workspace.profile.language === 'hinglish'
        ? `Limit ${fmtINR(limitCents)} set ho gayi`
        : `Budget updated to ${fmtINR(limitCents)}`,
      {
        actionLabel: 'Undo',
        durationMs: 5000,
        onAction: () => {
          triggerHaptic(8);
          dispatch({ type: 'RESTORE_SNAPSHOT', snapshot });
          showToast(
            workspace.profile.language === 'hinglish'
              ? 'Pichli limit wapas aa gayi'
              : 'Previous budget restored'
          );
        },
      }
    );
  };

  const handleClearVault = (vaultId: string) => {
    const targetVault = workspace.vaults.find((v) => v.id === vaultId);
    if (!targetVault || targetVault.savedCents <= 0) return;
    const snapshot = workspace;
    const targetAccountId =
      workspace.accounts.find((a) => a.type === 'bank' || a.type === 'checking')?.id ||
      workspace.accounts[0]?.id ||
      'acc_bank';
    dispatch({ type: 'CLEAR_VAULT_SAVINGS', vaultId, accountId: targetAccountId });
    recordOfflineMutation('clear_vault', `Cleared ${targetVault.title}`);
    showToast(
      workspace.profile.language === 'hinglish'
        ? `${targetVault.title} clear ho gaya`
        : `Cleared ${targetVault.title}`,
      {
        actionLabel: 'Undo',
        durationMs: 5000,
        onAction: () => {
          triggerHaptic(8);
          dispatch({ type: 'RESTORE_SNAPSHOT', snapshot });
          showToast(
            workspace.profile.language === 'hinglish'
              ? `${targetVault.title} wapas restore ho gaya`
              : `Restored ${targetVault.title}`
          );
        },
      }
    );
  };

  const handlePullToRefresh = useCallback(async () => {
    const res = evaluateRecurringAutopay({
      recurring: workspaceRef.current.recurring,
      accounts: workspaceRef.current.accounts,
      ownerId: workspaceRef.current.profile.uid,
      nowUtcIso: new Date().toISOString(),
    });
    if (res.postedTransactions.length > 0) {
      dispatch({
        type: 'APPLY_AUTOPAY_BATCH',
        updatedRecurring: res.updatedRecurring,
        postedTransactions: res.postedTransactions,
        accountDebits: res.accountDebits,
      });
    }
    if (res.notifications.length > 0) {
      setNotifications((prev) => mergeNotifications(prev, res.notifications));
    }
    if (typeof navigator !== 'undefined' && navigator.onLine && offlineQueueRef.current.length > 0) {
      await flushQueuedOfflineWrites();
    }
  }, [dispatch, flushQueuedOfflineWrites]);

  const handleUpsertPendingIncoming = (payload: {
    txId: string;
    amountCents: number;
    merchant: string;
    note?: string;
    paidToUpiId?: string;
  }) => {
    const targetAccountId =
      workspace.accounts.find((a) => a.type === 'bank' || a.type === 'checking')?.id ||
      workspace.accounts[0]?.id ||
      'acc_bank';
    dispatch({
      type: 'UPSERT_PENDING_INCOMING',
      payload: {
        txId: payload.txId,
        accountId: targetAccountId,
        amountCents: payload.amountCents,
        merchant: payload.merchant,
        note: payload.note,
        paidToUpiId: payload.paidToUpiId,
      },
    });
  };

  const handleConfirmIncomingPayment = (payload: {
    txId: string;
    amountCents: number;
    merchant: string;
    note?: string;
    paidToUpiId?: string;
  }) => {
    const targetAccountId =
      workspace.accounts.find((a) => a.type === 'bank' || a.type === 'checking')?.id ||
      workspace.accounts[0]?.id ||
      'acc_bank';

    // Ensure the pending entry exists with the latest amount/note before verifying
    dispatch({
      type: 'UPSERT_PENDING_INCOMING',
      payload: {
        txId: payload.txId,
        accountId: targetAccountId,
        amountCents: payload.amountCents,
        merchant: payload.merchant,
        note: payload.note,
        paidToUpiId: payload.paidToUpiId,
      },
    });
    dispatch({ type: 'VERIFY_TRANSACTION', txId: payload.txId });

    const formattedAmt = fmtINR(payload.amountCents);
    pushNotifications([
      {
        id: `notif_myqr_recv_${payload.txId}`,
        dedupeKey: `myqr_recv:${payload.txId}`,
        kind: 'scan_verified',
        titleEn: `Payment received: +${formattedAmt} from ${payload.merchant} verified`,
        titleHinglish: `Paise mil gaye: ${payload.merchant} se +${formattedAmt} verify ho gaya`,
        createdAtUtc: new Date().toISOString(),
        read: false,
        targetTab: 'activity',
      },
    ]);
    setCelebration({
      id: `cel_${Date.now()}`,
      headline: `Received ${formattedAmt}`,
      subline: `${payload.merchant} · Added to your balance`,
      accentColor: '#0B3B3A',
    });
  };

  const handleVerifyPendingTransaction = (txId: string) => {
    const target = workspace.transactions.find((tx) => tx.id === txId);
    if (!target || target.status !== 'pending') return;
    dispatch({ type: 'VERIFY_TRANSACTION', txId });
    recordOfflineMutation('verify_transaction', `Verified ${target.merchant}`);
    const formattedAmt = fmtINR(target.amountCents);
    pushNotifications([
      {
        id: `notif_verify_${txId}`,
        dedupeKey: `verify:${txId}`,
        kind: 'scan_verified',
        titleEn:
          target.type === 'income'
            ? `Payment received: +${formattedAmt} (${target.merchant}) verified`
            : `Verified: ${target.merchant} (${formattedAmt})`,
        titleHinglish:
          target.type === 'income'
            ? `Paise mil gaye: ${target.merchant} (+${formattedAmt}) verify ho gaya`
            : `Verify hua: ${target.merchant} (${formattedAmt})`,
        createdAtUtc: new Date().toISOString(),
        read: false,
        targetTab: 'activity',
      },
    ]);
    showToast(
      target.type === 'income'
        ? `Received +${formattedAmt} · Balance updated`
        : `Verified: ${target.merchant}`
    );
  };

  const handleChangeCategory = (txId: string, category: SpendingCategory) => {
    dispatch({ type: 'UPDATE_TRANSACTION_CATEGORY', txId, category });
    showToast(`Category updated to ${t.categories[category]}`);
  };

  const handleUpdateTransactionNote = (txId: string, note: string) => {
    dispatch({ type: 'UPDATE_TRANSACTION_NOTE', txId, note });
    showToast(note.trim() ? 'Note saved' : 'Note cleared');
  };

  const handleContributeVault = (vaultId: string, amountCents: number, note: string) => {
    const targetVault = workspace.vaults.find((v) => v.id === vaultId);
    const beforeLevel = targetVault ? computeVaultMetrics(targetVault).milestoneLevel : 0;
    const afterLevel = targetVault
      ? computeVaultMetrics({ ...targetVault, savedCents: targetVault.savedCents + amountCents })
          .milestoneLevel
      : 0;
    const unlockedMilestoneTitle =
      targetVault && afterLevel > beforeLevel ? targetVault.title : null;

    const sourceAccountId =
      workspace.accounts.find((a) => a.type === 'bank' || a.type === 'checking')?.id ||
      workspace.accounts[0]?.id ||
      'acc_bank';

    dispatch({
      type: 'CONTRIBUTE_VAULT',
      vaultId,
      accountId: sourceAccountId,
      amountCents,
      note,
    });
    recordOfflineMutation('contribute_vault', `Vault +${fmtINR(amountCents)}`);

    const formattedSaved = fmtINR(amountCents);
    if (unlockedMilestoneTitle && targetVault) {
      setRecentMilestoneTitle(unlockedMilestoneTitle);
      setTimeout(() => {
        setRecentMilestoneTitle((curr) => (curr === unlockedMilestoneTitle ? null : curr));
      }, 15000);
      pushNotifications([
        {
          id: `notif_vault_${targetVault.id}_${afterLevel}_${Date.now()}`,
          dedupeKey: `vault:${targetVault.id}:${afterLevel}`,
          kind: 'vault_milestone',
          titleEn: `${targetVault.title} hit its ${afterLevel}% milestone!`,
          titleHinglish: `${targetVault.title} ne ${afterLevel}% milestone hit kiya!`,
          createdAtUtc: new Date().toISOString(),
          read: false,
          targetTab: 'plans',
        },
      ]);
    }

    setCelebration({
      id: `cel_${Date.now()}`,
      headline: `Saved ${formattedSaved}`,
      subline: unlockedMilestoneTitle
        ? `Milestone unlocked on ${unlockedMilestoneTitle}`
        : 'Tucked straight into your vault',
      accentColor: '#0B3B3A',
    });
  };

  const handleToggleRoundUps = (enabled: boolean, targetVaultId?: string) => {
    dispatch({ type: 'TOGGLE_ROUND_UPS', enabled, targetVaultId });
    recordOfflineMutation('toggle_round_ups', enabled ? 'Round-ups ON' : 'Round-ups OFF');
    const vaultTitle = workspace.vaults.find((v) => v.id === targetVaultId)?.title;
    showToast(
      enabled
        ? `₹10 round-ups ON${vaultTitle ? ` -> ${vaultTitle}` : ''}`
        : '₹10 round-ups paused'
    );
  };

  const handleCreateCircle = (payload: CreateCirclePayload) => {
    const circleId = payload.id || `cir_${Date.now().toString(36)}`;
    dispatch({
      type: 'CREATE_CIRCLE',
      payload: { ...payload, id: circleId },
    });
    recordOfflineMutation('create_circle', `Created circle ${payload.name}`);
    setPreferredCircleId(circleId);
    selectTab('circles');
    showToast(
      workspace.profile.language === 'hinglish'
        ? `"${payload.name}" circle ban gaya`
        : `Created "${payload.name}"`
    );
  };

  const handleAddCircleSplit = (payload: {
    circleId: string;
    title: string;
    amountCents: number;
    paidByMemberId: string;
    splitBetweenIds: string[];
    splitMode: SplitMode;
    customSplits?: Record<string, number>;
  }) => {
    dispatch({
      type: 'ADD_CIRCLE_EXPENSE',
      circleId: payload.circleId,
      title: payload.title,
      amountCents: payload.amountCents,
      paidByMemberId: payload.paidByMemberId,
      splitBetweenIds: payload.splitBetweenIds,
      splitMode: payload.splitMode,
      customSplits: payload.customSplits,
    });
    recordOfflineMutation('add_circle_split', `Split ${payload.title} (${fmtINR(payload.amountCents)})`);
    showToast(`Split "${payload.title}" added (${payload.splitMode})`);
  };

  const handleConfirmCircleSettle = (payload: {
    circleId: string;
    fromMemberId: string;
    toMemberId: string;
    amountCents: number;
    upiApp: string;
    accountId?: string;
  }) => {
    const upiRef = String(Math.floor(431900000000 + Math.random() * 99999999));
    dispatch({
      type: 'SETTLE_CIRCLE_TRANSFER',
      circleId: payload.circleId,
      fromMemberId: payload.fromMemberId,
      toMemberId: payload.toMemberId,
      amountCents: payload.amountCents,
      upiRef,
      upiApp: payload.upiApp,
      accountId: payload.accountId,
    });
    recordOfflineMutation('settle_circle', `Settled ${fmtINR(payload.amountCents)}`);

    const circle = workspace.circles.find((c) => c.id === payload.circleId);
    const fromName =
      circle?.members.find((m) => m.id === payload.fromMemberId)?.name || 'Member';
    const toName =
      circle?.members.find((m) => m.id === payload.toMemberId)?.name || 'Member';

    const remainingTransfersAfterSettle = circle
      ? computeCircleSettlements({
          ...circle,
          expenses: [
            {
              id: `ce_preview_${upiRef}`,
              title: `UPI Settlement (${payload.upiApp})`,
              amountCents: payload.amountCents,
              currency: circle.currency,
              paidByMemberId: payload.fromMemberId,
              splitBetweenIds: [payload.toMemberId],
              splitMode: 'exact',
              customSplits: { [payload.toMemberId]: payload.amountCents },
              occurredAtUtc: new Date().toISOString(),
              settledRef: upiRef,
            },
            ...circle.expenses,
          ],
        }).transfers
      : [];
    const isFullCircleSettled = Boolean(circle) && remainingTransfersAfterSettle.length === 0;
    const isHi = workspace.profile.language === 'hinglish';

    pushNotifications([
      {
        id: `notif_settle_${upiRef}`,
        kind: 'circle_settled',
        titleEn: `Circles settlement received: ${fromName} → ${toName} (${fmtINR(payload.amountCents)})`,
        titleHinglish: `Circles settlement ho gaya: ${fromName} → ${toName} (${fmtINR(payload.amountCents)})`,
        createdAtUtc: new Date().toISOString(),
        read: false,
        targetTab: 'circles',
      },
    ]);
    setCelebration({
      id: `cel_${Date.now()}`,
      headline: isFullCircleSettled
        ? isHi
          ? 'Sab hisaab barabar!'
          : 'All squared up!'
        : `Settled ${fmtINR(payload.amountCents)}`,
      subline: isFullCircleSettled
        ? `${fmtINR(payload.amountCents)} settled · ${circle?.name || 'Circle'} is all clear`
        : `${fromName} → ${toName} via ${payload.upiApp} · UPI Ref ${upiRef}`,
      accentColor: '#0B3B3A',
      variant: 'settle',
      fromLabel: fromName,
      toLabel: toName,
      fromMemberId: payload.fromMemberId,
      toMemberId: payload.toMemberId,
    });
  };

  const handleImportBatch = async (
    rawText: string
  ): Promise<{
    addedCount: number;
    duplicateCount: number;
    verifiedPendingCount?: number;
    parserUsed?: string;
  }> => {
    const runOfflineImportFallback = () => {
      const nowIso = new Date().toISOString();
      const accountId = workspace.accounts[0]?.id || 'acc_bank';
      const parsed = parseImportTextFallback(rawText, nowIso);
      if (parsed.length === 0) {
        throw new Error('Could not parse any valid SMS or CSV lines. Try "Merchant, Amount, Category".');
      }
      const incoming: Transaction[] = parsed.map((row, idx) => ({
        id: `tx_offline_${Date.now()}_${idx}`,
        ownerId: workspace.profile.uid,
        accountId,
        type: row.type,
        status: 'posted',
        amountCents: row.amountCents,
        currency: 'INR',
        category: row.category,
        merchant: row.merchant,
        note: 'Imported offline',
        paymentMode: row.paymentMode ?? 'upi',
        paidToUpiId: row.paidToUpiId,
        upiRef: row.upiRef,
        occurredAtUtc: row.dateIso,
        idempotencyKey: `offline_${row.upiRef || row.merchant.toLowerCase()}_${row.amountCents}_${row.dateIso.slice(0, 10)}`,
      }));
      const mergedRes = mergeIdempotentTransactions(workspace.transactions, incoming);
      dispatch({ type: 'IMPORT_TRANSACTIONS', transactions: incoming });
      recordOfflineMutation('import_batch', `Imported ${mergedRes.addedCount} rows`);
      return {
        addedCount: mergedRes.addedCount,
        duplicateCount: mergedRes.duplicateCount,
        verifiedPendingCount: 0,
        parserUsed: 'offline',
      };
    };

    setIsImportingBatch(true);
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return runOfflineImportFallback();
      }
      const response = await fetch('/api/v1/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId: workspace.profile.uid,
          accountId: workspace.accounts[0]?.id || 'acc_bank',
          existing: workspace.transactions,
          rawText,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Import failed');
      }

      const incomingRows = Array.isArray(data.incoming) ? data.incoming : data.merged;
      dispatch({ type: 'IMPORT_TRANSACTIONS', transactions: incomingRows });

      const verifiedCount = Array.isArray(data.verifiedPendingIds)
        ? data.verifiedPendingIds.length
        : 0;
      if (verifiedCount > 0) {
        pushNotifications([
          {
            id: `notif_sms_verify_${Date.now()}`,
            kind: 'scan_verified',
            titleEn: `Credit SMS verified ${verifiedCount} pending incoming payment${verifiedCount === 1 ? '' : 's'}`,
            titleHinglish: `Credit SMS se ${verifiedCount} pending payment verify ho gayi`,
            createdAtUtc: new Date().toISOString(),
            read: false,
            targetTab: 'activity',
          },
        ]);
        showToast(`Verified ${verifiedCount} pending incoming payment via credit SMS`);
      }

      return {
        addedCount: data.addedCount,
        duplicateCount: data.duplicateCount,
        verifiedPendingCount: verifiedCount,
        parserUsed: data.parserUsed,
      };
    } catch (err) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return runOfflineImportFallback();
      }
      throw err;
    } finally {
      setIsImportingBatch(false);
    }
  };

  const handleUpdateSettings = (patch: {
    language?: LanguageCode;
    currency?: CurrencyCode;
    allowanceAmountCents?: number;
    nextAllowanceIso?: string;
  }) => {
    dispatch({
      type: 'UPDATE_PROFILE',
      patch: {
        ...patch,
        currency: 'INR',
      },
    });
    recordOfflineMutation('update_profile', 'Updated settings');
  };

  const handleUnlockReward = (itemId: string, costCoins: number, equip = true) => {
    const spec = MOCHI_ORB_THEMES.find((theme) => theme.id === itemId);
    const alreadyUnlocked =
      itemId === 'mint' || workspace.rewards?.unlockedItemIds.includes(itemId);
    dispatch({ type: 'UNLOCK_REWARD', itemId, costCoins, equip });
    if (alreadyUnlocked) {
      showToast(`Applied ${spec?.label || 'orb'} theme!`);
    } else {
      showToast(`Unlocked & applied ${spec?.label || 'orb'} theme!`);
    }
  };

  const handleNudgeAction = (nudge: ContextualNudge) => {
    if (nudge.kind === 'month_end') {
      selectTab('plans');
    } else if (nudge.kind === 'fee') {
      setSheet({ kind: 'report' });
    } else if (nudge.kind === 'exam') {
      const target =
        workspace.vaults.find((v) => v.goalTheme === 'placement') ?? workspace.vaults[0];
      if (target) setSheet({ kind: 'vault', vaultId: target.id });
    } else if (nudge.kind === 'diwali') {
      const target =
        workspace.vaults.find((v) => v.goalTheme === 'festivals') ?? workspace.vaults[0];
      if (target) setSheet({ kind: 'vault', vaultId: target.id });
    }
  };

  const handleGoogleSignIn = async () => {
    setCloudBusy(true);
    try {
      await signInWithGoogle();
      showToast('Synced with Google Cloud');
    } catch (err) {
      console.error('Sign in failed:', err);
      showToast('Sign in cancelled');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setCloudBusy(true);
    try {
      await signOutFirebase();
      showToast('Signed out');
    } finally {
      setCloudBusy(false);
    }
  };

  if (pathname === '/brand') {
    return (
      <MotionConfig reducedMotion="user">
        <BrandStudioPage onBackToApp={() => navigateRoute('/')} />
      </MotionConfig>
    );
  }

  if (pathname === '/styleguide' || pathname === '/style-guide') {
    return (
      <MotionConfig reducedMotion="user">
        <StyleGuidePage onBackToApp={() => navigateRoute('/')} />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <HeaderNotificationsContext.Provider
        value={{
          unreadCount: unreadNotificationCount,
          onOpen: () => setNotificationsOpen(true),
        }}
      >
      <PageShell>
        <OfflineBanner
          isOnline={isOnline}
          pendingCount={offlineQueue.length}
          isSyncing={isSyncingOffline}
          recentlySyncedCount={recentlySyncedCount}
          isHinglish={workspace.profile.language === 'hinglish'}
          onRetrySync={() => void flushQueuedOfflineWrites()}
        />

        <AnimatePresence initial={false} mode="popLayout">
          {activeTab === 'home' && (
              <motion.div
                key="tab-home"
                initial={{ opacity: 0, x: tabDirection * 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.13, ease: [0.16, 1, 0.3, 1] }}
              >
                <PullToRefresh
                  onRefresh={handlePullToRefresh}
                  isHinglish={workspace.profile.language === 'hinglish'}
                >
                  <HomeView
                    workspace={workspace}
                    runway={runway}
                    budgets={budgets}
                    monthlyReport={monthlyReport}
                    nudges={nudges}
                    cardControls={cardControls}
                    recentMilestoneTitle={recentMilestoneTitle}
                    t={t}
                    onQuickAction={(action) => {
                      if (action === 'scan') setScannerOpen(true);
                      else if (action === 'expense') setSheet({ kind: 'transaction', defaultType: 'expense' });
                      else if (action === 'income') setSheet({ kind: 'transaction', defaultType: 'income' });
                      else if (action === 'split')
                        setSheet(
                          workspace.circles.length > 0
                            ? { kind: 'split', circleId: workspace.circles[0].id }
                            : { kind: 'create_circle' }
                        );
                      else if (action === 'request') setSheet({ kind: 'request' });
                      else if (action === 'my_qr') setSheet({ kind: 'my_qr' });
                      else if (action === 'vault')
                        setSheet({ kind: 'vault', vaultId: workspace.vaults[0]?.id || '' });
                    }}
                    onOpenSettings={() => setSheet({ kind: 'settings' })}
                    onOpenReport={() => setSheet({ kind: 'report' })}
                    onOpenRewards={() => setSheet({ kind: 'rewards' })}
                    onHandleNudge={handleNudgeAction}
                    onNavigateTab={selectTab}
                    onToggleCardFreeze={handleToggleCardFreeze}
                    onChangeCardLimit={handleChangeCardLimit}
                    onReverseTransaction={handleReverseTransaction}
                  />
                </PullToRefresh>
              </motion.div>
            )}

            {activeTab === 'activity' && (
              <motion.div
                key="tab-activity"
                initial={{ opacity: 0, x: tabDirection * 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.13, ease: [0.16, 1, 0.3, 1] }}
              >
                <PullToRefresh
                  onRefresh={handlePullToRefresh}
                  isHinglish={workspace.profile.language === 'hinglish'}
                >
                  <ActivityView
                    workspace={workspace}
                    runway={runway}
                    budgets={budgets}
                    monthlyReport={monthlyReport}
                    isImporting={isImportingBatch}
                    t={t}
                    onOpenImport={() => setSheet({ kind: 'import' })}
                    onOpenExport={() => setSheet({ kind: 'export' })}
                    onOpenReport={() => setSheet({ kind: 'report' })}
                    onOpenSettings={() => setSheet({ kind: 'settings' })}
                    onReverseTransaction={handleReverseTransaction}
                    onDismissPending={handleDismissPendingTransaction}
                    onVerifyTransaction={handleVerifyPendingTransaction}
                    onChangeCategory={handleChangeCategory}
                    onUpdateNote={handleUpdateTransactionNote}
                    onSplitTransaction={(tx) =>
                      setSheet(
                        workspace.circles.length > 0
                          ? {
                              kind: 'split',
                              circleId: workspace.circles[0].id,
                              prefillTitle: tx.merchant,
                              prefillAmountCents: tx.amountCents,
                            }
                          : { kind: 'create_circle' }
                      )
                    }
                  />
                </PullToRefresh>
              </motion.div>
            )}

            {activeTab === 'plans' && (
              <motion.div
                key="tab-plans"
                initial={{ opacity: 0, x: tabDirection * 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.13, ease: [0.16, 1, 0.3, 1] }}
              >
                <PlansView
                  workspace={workspace}
                  runway={runway}
                  budgets={budgets}
                  nudges={nudges}
                  t={t}
                  onOpenSettings={() => setSheet({ kind: 'settings' })}
                  onContributeVault={(vaultId) => setSheet({ kind: 'vault', vaultId })}
                  onToggleRoundUps={handleToggleRoundUps}
                  onUpdateBudgetLimit={handleUpdateBudgetLimit}
                  onHandleNudge={handleNudgeAction}
                />
              </motion.div>
            )}

            {activeTab === 'circles' && (
              <motion.div
                key="tab-circles"
                initial={{ opacity: 0, x: tabDirection * 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.13, ease: [0.16, 1, 0.3, 1] }}
              >
                <PullToRefresh
                  onRefresh={handlePullToRefresh}
                  isHinglish={workspace.profile.language === 'hinglish'}
                >
                  <CirclesView
                    workspace={workspace}
                    t={t}
                    preferredCircleId={preferredCircleId}
                    onOpenCreateCircle={() => setSheet({ kind: 'create_circle' })}
                    onOpenAddSplit={(circleId) => setSheet({ kind: 'split', circleId })}
                    onSettleTransfer={(circleId: string, transfer: CircleDebtTransfer) =>
                      setSheet({ kind: 'settle', circleId, transfer })
                    }
                    onOpenSettings={() => setSheet({ kind: 'settings' })}
                  />
                </PullToRefresh>
              </motion.div>
            )}

            {activeTab === 'coach' && (
              <motion.div
                key="tab-coach"
                initial={{ opacity: 0, x: tabDirection * 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.13, ease: [0.16, 1, 0.3, 1] }}
              >
                <CoachView
                  workspace={workspace}
                  runway={runway}
                  t={t}
                  onSuggestedAction={(vaultId, amountCents) =>
                    handleContributeVault(vaultId, amountCents, 'Mochi Coach boost')
                  }
                  onViewPlan={() => selectTab('plans')}
                  onOpenSettings={() => setSheet({ kind: 'settings' })}
                  onOpenImport={() => setSheet({ kind: 'import' })}
                />
              </motion.div>
            )}
          </AnimatePresence>
      </PageShell>
      </HeaderNotificationsContext.Provider>

        {/* Floating Frosted Bottom Navigation */}
        <div className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+16px)] left-1/2 -translate-x-1/2 z-40 w-[calc(100%-20px)] max-w-[398px] flex justify-center pointer-events-none">
          <FloatingBottomNav
            activeTab={activeTab}
            onSelectTab={selectTab}
            onOpenScanner={() => setScannerOpen(true)}
            coachPrefix={workspace.profile.language === 'hinglish' ? 'Poocho' : 'Ask'}
            labels={{
              home: t.nav.home,
              activity: t.nav.activity,
              plans: t.nav.plans,
              circles: t.nav.circles,
              coach: 'Mochi',
            }}
          />
        </div>

        {/* Budget Threshold Glass Pill Toast (80% / 100% with Mochi worried mood) */}
        <AnimatePresence>
          {budgetToast && (
            <motion.div
              role="alert"
              data-testid="budget-threshold-toast"
              initial={{ opacity: 0, y: -18, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14, scale: 0.94 }}
              transition={SPRING_BOUNCY}
              className="fixed top-4 left-1/2 -translate-x-1/2 z-[80] w-[calc(100%-32px)] max-w-[398px] rounded-full bg-[var(--surface-sheet)]/95 backdrop-blur-xl border border-[#E8B64C]/55 shadow-[0_14px_34px_rgba(14,43,43,0.26)] px-3.5 py-2 flex items-center gap-2.5 text-[var(--ink)]"
            >
              <Mochi mood="worried" size={28} interactive={false} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold leading-tight truncate">
                  {t.categories[budgetToast.category] || budgetToast.category} ·{' '}
                  {budgetToast.level === 100
                    ? workspace.profile.language === 'hinglish'
                      ? `${budgetToast.percent}% (Limit par!)`
                      : `${budgetToast.percent}% (Over budget)`
                    : workspace.profile.language === 'hinglish'
                      ? `${budgetToast.percent}% cross ho gaya`
                      : `${budgetToast.percent}% used`}
                </p>
                <p className="text-[11px] text-[var(--muted)] truncate">
                  {fmtINR(budgetToast.spentCents)} / {fmtINR(budgetToast.limitCents)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Dismiss budget alert"
                data-testid="budget-threshold-toast-dismiss"
                onClick={() => {
                  triggerHaptic(8);
                  const { muted } = recordBudgetToastDismissal(
                    budgetToast.monthKey,
                    budgetToast.category
                  );
                  setBudgetToast(null);
                  if (muted) {
                    showToast(
                      workspace.profile.language === 'hinglish'
                        ? `${t.categories[budgetToast.category]} alerts is cycle ke liye muted hain`
                        : `Muted ${t.categories[budgetToast.category]} alerts for this cycle`
                    );
                  }
                }}
                className="w-8 h-8 rounded-full bg-[var(--ink)]/[0.08] hover:bg-[var(--ink)]/[0.14] flex items-center justify-center text-[var(--ink)] shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Toast Notification with optional 5-second Undo action */}
        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              role="status"
              data-testid="toast-notice"
              initial={{ opacity: 0, y: 16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              transition={SPRING_BOUNCY}
              className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100%-32px)] px-4 py-2 rounded-full bg-[#0B3B3A] text-xs font-medium text-white shadow-[0_14px_30px_rgba(14,43,43,0.28)] flex items-center gap-3"
            >
              <span className="truncate">{toast.message}</span>
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  data-testid="toast-undo-btn"
                  onClick={() => {
                    const cb = toast.onAction;
                    setToast(null);
                    cb?.();
                  }}
                  className="px-2.5 py-1 rounded-full bg-[#A9D6B8] text-[#0E2B2B] text-[11px] font-semibold tracking-tight hover:bg-[#c0e4cc] transition-colors shrink-0 cursor-pointer"
                >
                  {toast.actionLabel}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Success Celebration Overlay */}
        <SuccessCelebration
          data={celebration}
          onDismiss={() => setCelebration(null)}
        />

        {/* In-App Notifications Center Slide-In Drawer */}
        <NotificationsDrawer
          open={notificationsOpen}
          notifications={notifications}
          language={workspace.profile.language}
          onClose={() => setNotificationsOpen(false)}
          onSelectNotification={handleSelectNotification}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onSimulateIncomingRequest={handleSimulateIncomingRequest}
          onSimulateScanVerified={handleSimulateScanVerified}
          onSimulateAutopayCheck={handleSimulateAutopayCheck}
        />

        {/* Action Bottom Sheets & Modals */}
        <ActionSheets
          sheet={sheet}
          workspace={workspace}
          budgets={budgets}
          monthlyReport={monthlyReport}
          cardControls={cardControls}
          t={t}
          authUserEmail={authEmail}
          cloudBusy={cloudBusy}
          themeMode={themeMode}
          onChangeTheme={setThemeMode}
          onClose={() => setSheet({ kind: 'none' })}
          onAddTransaction={handleAddTransaction}
          onContributeVault={handleContributeVault}
          onClearVault={handleClearVault}
          onCreateCircle={handleCreateCircle}
          onAddCircleSplit={handleAddCircleSplit}
          onConfirmCircleSettle={handleConfirmCircleSettle}
          onImportBatch={handleImportBatch}
          onUpsertPendingIncoming={handleUpsertPendingIncoming}
          onConfirmIncomingPayment={handleConfirmIncomingPayment}
          onUpdateSettings={handleUpdateSettings}
          onUpdateRecurringRule={handleUpdateRecurringRule}
          onPayIncomingRequest={handlePayIncomingRequest}
          onDeclineIncomingRequest={handleDeclineIncomingRequest}
          onSimulateIncomingRequest={handleSimulateIncomingRequest}
          onSimulateAutopayCheck={handleSimulateAutopayCheck}
          onNotifyToast={showToast}
          onUnlockReward={handleUnlockReward}
          onOpenSheet={setSheet}
          onOpenFullScanner={() => {
            setSheet({ kind: 'none' });
            setScannerOpen(true);
          }}
          onOpenOnboarding={() => {
            setSheet({ kind: 'none' });
            setOnboardingOpen(true);
          }}
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleSignOut={handleGoogleSignOut}
          appLockConfig={appLockConfig}
          onSaveAppLockConfig={handleSaveAppLockConfig}
          onLockNow={() => {
            if (isAppLockActive(appLockConfig)) {
              setIsLocked(true);
            }
          }}
          onResetWorkspace={() => handleFullDemoReset('Demo data reset')}
          onSwitchToDemo={() => handleFullDemoReset("Switched to Maya's demo data")}
          onStartOverFresh={handleStartOverFresh}
          onOpenStyleGuide={() => navigateRoute('/styleguide')}
          onOpenBrandStudio={() => navigateRoute('/brand')}
        />

        {/* Full-Screen Camera UPI QR Scanner Overlay */}
        <QrScannerOverlay
          open={scannerOpen}
          language={workspace.profile.language}
          onClose={() => setScannerOpen(false)}
          onScanSuccess={handleQrScanSuccess}
        />

        {/* 4-Screen Skippable Student Onboarding (incl. optional App Lock) */}
        <OnboardingModal
          open={onboardingOpen}
          workspace={workspace}
          appLockConfig={appLockConfig}
          onSaveAppLock={handleSaveAppLockConfig}
          onComplete={(payload) => {
            dispatch({ type: 'APPLY_ONBOARDING', payload });
            setOnboardingOpen(false);
            showToast('Campus setup personalized!');
          }}
          onSkip={() => {
            dispatch({ type: 'SKIP_ONBOARDING' });
            setOnboardingOpen(false);
          }}
        />

        {/* Glass Bottom-Sheet App Lock Overlay (WebAuthn Biometrics + 4-digit PIN) */}
        <AnimatePresence>
          {isLocked && isAppLockActive(appLockConfig) && (
            <AppLockScreen
              open={isLocked}
              config={appLockConfig}
              displayName={workspace.profile.displayName}
              language={workspace.profile.language}
              onUnlock={() => setIsLocked(false)}
              onForgotPinReset={() => handleFullDemoReset('PIN cleared & demo data reset')}
            />
          )}
        </AnimatePresence>
    </MotionConfig>
  );
}

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected render error',
    };
  }

  componentDidCatch(error: unknown) {
    console.error('Mintly render recovery triggered:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <div className="min-h-screen mintly-atmosphere-bg flex items-center justify-center p-6 text-[var(--ink)]">
        <div className="w-full max-w-[380px] rounded-[24px] bg-[var(--surface-l2)] border border-[var(--white-border)] p-6 shadow-[var(--shadow-card)] space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-medium uppercase tracking-wider text-[var(--muted)]">
              Mintly Recovery
            </p>
            <h1 className="font-display text-xl font-medium text-[var(--ink)]">
              Restoring your workspace
            </h1>
            <p className="text-sm text-[var(--muted)]">
              A cached record needed refreshing. Reload to continue safely.
            </p>
          </div>
          {this.state.message && (
            <p className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2 text-xs font-mono text-[var(--muted)] break-words">
              {this.state.message}
            </p>
          )}
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[44px] w-full rounded-full bg-[var(--teal-900)] text-white text-sm font-medium cursor-pointer"
            >
              Reload Mintly
            </button>
            <button
              type="button"
              onClick={() => {
                resetLocalWorkspace();
                window.location.reload();
              }}
              className="min-h-[44px] w-full rounded-full bg-[var(--surface-subtle)] text-[var(--ink)] text-sm font-medium border border-[var(--ink)]/10 cursor-pointer"
            >
              Reset Demo Data & Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default function App() {
  const [launchMode, setLaunchMode] = useState<LaunchMode | null>(() => {
    if (typeof window === 'undefined') return 'demo';
    return resolveInitialLaunchMode({
      storedMode: readStoredLaunchMode(),
      hasStoredWorkspace: hasStoredWorkspaceInLocalStorage(),
      search: window.location.search,
    });
  });

  const isDarkTheme = useMemo<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = readInitialThemeMode();
    if (saved === 'dark') return true;
    if (saved === 'system') {
      return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    }
    return false;
  }, []);

  // Apply theme immediately on Launch Choice screen too (before MintlyApp mounts)
  useEffect(() => {
    if (typeof document === 'undefined' || launchMode !== null) return;
    document.documentElement.classList.toggle('dark', isDarkTheme);
  }, [isDarkTheme, launchMode]);

  // Also check IndexedDB gracefully on brand-new launch; keep Launch Choice visible if none found
  useEffect(() => {
    if (launchMode !== null) return;
    let active = true;
    void hasStoredMintlyIndexedDb().then((hasIdb) => {
      if (!active || !hasIdb) return;
      if (hasStoredWorkspaceInLocalStorage()) {
        setLaunchMode('demo');
      }
    });
    return () => {
      active = false;
    };
  }, [launchMode]);

  const handleExploreDemo = () => {
    saveStoredLaunchMode('demo');
    resetLocalWorkspace();
    setLaunchMode('demo');
  };

  const handleStartFresh = () => {
    saveStoredLaunchMode('fresh');
    resetToFreshWorkspace();
    setLaunchMode('fresh');
  };

  const isStaticShowcaseRoute =
    typeof window !== 'undefined' &&
    (window.location.pathname === '/brand' ||
      window.location.pathname === '/styleguide' ||
      window.location.pathname === '/style-guide');

  if (launchMode === null && !isStaticShowcaseRoute) {
    return (
      <AppErrorBoundary>
        <MotionConfig reducedMotion="user">
          <LaunchChoiceScreen
            isDark={isDarkTheme}
            onExploreDemo={handleExploreDemo}
            onStartFresh={handleStartFresh}
          />
        </MotionConfig>
      </AppErrorBoundary>
    );
  }

  return (
    <AppErrorBoundary>
      <MintlyStoreProvider persistEnabled={true}>
        <MintlyApp onLaunchModeChange={setLaunchMode} />
      </MintlyStoreProvider>
    </AppErrorBoundary>
  );
}
