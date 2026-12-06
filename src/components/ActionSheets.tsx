import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Cloud,
  LogOut,
  RotateCcw,
  Palette,
  Smartphone,
  ShieldCheck,
  Coins,
  BarChart3,
  SlidersHorizontal,
  Check,
  Sparkles,
  Sun,
  Moon,
  Monitor,
  Lock,
  ChevronRight,
  CalendarClock,
  FlaskConical,
  Compass,
} from 'lucide-react';
import type {
  BudgetStatus,
  CircleDebtTransfer,
  CurrencyCode,
  IncomeSource,
  LanguageCode,
  MintlyWorkspaceState,
  MonthlyMoneyReport,
  PaymentMode,
  SpendingCategory,
  SplitMode,
} from '../shared/types';
import type { TranslationBundle } from '../shared/i18n';
import {
  SAMPLE_INDIAN_BANK_SMS,
  computeSplitShares,
  fmtINR,
  parseAmountToCents,
  toIstDateKey,
} from '../shared/finance';
import { SPRING_BOUNCY, triggerHaptic } from '../shared/motion';
import type { CardControlState } from './CardCarousel';
import {
  TransactionBottomSheet,
  type TransactionSheetPrefill,
} from './TransactionBottomSheet';
import { AppLockSetupSheet } from './AppLockSetupSheet';
import { isAppLockActive, type AppLockConfig } from '../lib/appLock';
import { Mochi } from './brand/Mochi';
import { MOCHI_ORB_THEMES } from './brand/mochiLogic';
import { RequestMoneySheet, IncomingRequestSheet } from './RequestMoneySheet';
import { MyQrSheet, type MyQrPrefill } from './MyQrSheet';
import { StatementExportSheet } from './StatementExportSheet';
import {
  computeNextMonthlyDueIso,
  getEffectiveBillDayOfMonth,
} from '../lib/autopay';
import type { IncomingMoneyRequestPayload } from '../lib/notifications';
import { validatePositiveAmountInline } from '../lib/offlineQueue';
import { CreateCircleSheet } from './CreateCircleSheet';
import type { CreateCirclePayload } from '../lib/circles';

export type ThemeMode = 'light' | 'dark' | 'system';

export type ActiveSheet =
  | { kind: 'none' }
  | {
      kind: 'transaction';
      defaultType: 'expense' | 'income';
      prefill?: TransactionSheetPrefill;
    }
  | { kind: 'vault'; vaultId: string }
  | { kind: 'create_circle' }
  | {
      kind: 'split';
      circleId: string;
      prefillTitle?: string;
      prefillAmountCents?: number;
    }
  | {
      kind: 'settle';
      circleId: string;
      transfer: CircleDebtTransfer;
    }
  | { kind: 'request' }
  | { kind: 'my_qr'; prefill?: MyQrPrefill }
  | { kind: 'incoming_request'; request: IncomingMoneyRequestPayload }
  | { kind: 'export' }
  | { kind: 'bills' }
  | { kind: 'import' }
  | { kind: 'rewards' }
  | { kind: 'report' }
  | { kind: 'settings' }
  | { kind: 'applock' };

interface ActionSheetsProps {
  sheet: ActiveSheet;
  workspace: MintlyWorkspaceState;
  budgets: BudgetStatus[];
  monthlyReport: MonthlyMoneyReport;
  cardControls: Record<string, CardControlState>;
  t: TranslationBundle;
  authUserEmail: string | null;
  cloudBusy: boolean;
  themeMode: ThemeMode;
  onChangeTheme: (mode: ThemeMode) => void;
  onClose: () => void;
  onAddTransaction: (payload: {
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
  }) => void;
  onContributeVault: (vaultId: string, amountCents: number, note: string) => void;
  onClearVault?: (vaultId: string) => void;
  onCreateCircle: (payload: CreateCirclePayload) => void;
  onAddCircleSplit: (payload: {
    circleId: string;
    title: string;
    amountCents: number;
    paidByMemberId: string;
    splitBetweenIds: string[];
    splitMode: SplitMode;
    customSplits?: Record<string, number>;
  }) => void;
  onConfirmCircleSettle: (payload: {
    circleId: string;
    fromMemberId: string;
    toMemberId: string;
    amountCents: number;
    upiApp: string;
    accountId?: string;
  }) => void;
  onImportBatch: (rawLines: string) => Promise<{
    addedCount: number;
    duplicateCount: number;
    verifiedPendingCount?: number;
    parserUsed?: string;
  }>;
  onUpsertPendingIncoming: (payload: {
    txId: string;
    amountCents: number;
    merchant: string;
    note?: string;
    paidToUpiId?: string;
  }) => void;
  onConfirmIncomingPayment: (payload: {
    txId: string;
    amountCents: number;
    merchant: string;
    note?: string;
    paidToUpiId?: string;
  }) => void;
  onUpdateSettings: (patch: {
    language?: LanguageCode;
    currency?: CurrencyCode;
    allowanceAmountCents?: number;
    nextAllowanceIso?: string;
  }) => void;
  onUpdateRecurringRule: (
    ruleId: string,
    patch: {
      amountCents?: number;
      dayOfMonth?: number;
      autopayEnabled?: boolean;
      nextDueIso?: string;
    }
  ) => void;
  onPayIncomingRequest: (request: IncomingMoneyRequestPayload) => void;
  onDeclineIncomingRequest: (requestId: string) => void;
  onSimulateIncomingRequest: () => void;
  onSimulateAutopayCheck: () => void;
  onNotifyToast?: (msg: string) => void;
  onUnlockReward: (itemId: string, costCoins: number, equip?: boolean) => void;
  onOpenSheet: (sheet: ActiveSheet) => void;
  onOpenOnboarding: () => void;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  appLockConfig: AppLockConfig;
  onSaveAppLockConfig: (next: AppLockConfig) => void;
  onLockNow: () => void;
  onResetWorkspace: () => void;
  onSwitchToDemo: () => void;
  onStartOverFresh: () => void;
  onOpenStyleGuide?: () => void;
  onOpenBrandStudio?: () => void;
  onOpenFullScanner?: () => void;
}

const SheetFrame: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, onClose, children }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-[#0E2B2B]/35 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ y: '100%', opacity: 0.7 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: '100%', opacity: 0.5 }}
        transition={SPRING_BOUNCY}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0.04, bottom: 0.45 }}
        onDragEnd={(_, info) => {
          if (info.offset.y > 110 || info.velocity.y > 500) {
            triggerHaptic(10);
            onClose();
          }
        }}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-[430px] rounded-t-[32px] sm:rounded-[32px] bg-[var(--surface-sheet)] border border-[var(--white-border)] shadow-[0_-18px_50px_rgba(14,43,43,0.18)] px-5 pt-3 pb-6 max-h-[88vh] overflow-y-auto text-[var(--ink)]"
      >
        <div className="w-12 h-1.5 bg-[var(--ink)]/15 rounded-full mx-auto mb-3 cursor-grab active:cursor-grabbing" />
        <div className="flex items-center justify-between gap-3 mb-5">
          <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-[var(--ink)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] rounded-full bg-[var(--ink)]/[0.08] hover:bg-[var(--ink)]/[0.14] flex items-center justify-center text-[var(--ink)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
};

export const ActionSheets: React.FC<ActionSheetsProps> = ({
  sheet,
  workspace,
  budgets,
  monthlyReport,
  cardControls,
  t,
  authUserEmail,
  cloudBusy,
  themeMode,
  onChangeTheme,
  onClose,
  onAddTransaction,
  onContributeVault,
  onClearVault,
  onCreateCircle,
  onAddCircleSplit,
  onConfirmCircleSettle,
  onImportBatch,
  onUpsertPendingIncoming,
  onConfirmIncomingPayment,
  onUpdateSettings,
  onUpdateRecurringRule,
  onPayIncomingRequest,
  onDeclineIncomingRequest,
  onSimulateIncomingRequest,
  onSimulateAutopayCheck,
  onNotifyToast,
  onUnlockReward,
  onOpenSheet,
  onOpenOnboarding,
  onGoogleSignIn,
  onGoogleSignOut,
  appLockConfig,
  onSaveAppLockConfig,
  onLockNow,
  onResetWorkspace,
  onSwitchToDemo,
  onStartOverFresh,
  onOpenStyleGuide,
  onOpenBrandStudio,
  onOpenFullScanner,
}) => {
  const isHinglish = workspace.profile.language === 'hinglish';
  const requesterUpi =
    workspace.accounts.find((a) => a.upiId)?.upiId || 'maya.lin@okbank';

  return (
    <AnimatePresence>
      {sheet.kind === 'transaction' && (
        <TransactionBottomSheet
          key={`tx-${sheet.defaultType}-${sheet.prefill?.txnRef || sheet.prefill?.requestId || sheet.prefill?.merchant || 'manual'}`}
          defaultType={sheet.defaultType}
          prefill={sheet.prefill}
          workspace={workspace}
          cardControls={cardControls}
          t={t}
          onClose={onClose}
          onOpenFullScanner={onOpenFullScanner}
          onSubmit={onAddTransaction}
        />
      )}

      {sheet.kind === 'vault' && (
        <VaultSheet
          key={`vault-${sheet.vaultId}`}
          vaultId={sheet.vaultId}
          workspace={workspace}
          t={t}
          onClose={onClose}
          onSubmit={onContributeVault}
          onClearVault={onClearVault}
        />
      )}

      {sheet.kind === 'create_circle' && (
        <CreateCircleSheet
          key="create-circle-sheet"
          workspace={workspace}
          onClose={onClose}
          onSubmit={onCreateCircle}
        />
      )}

      {sheet.kind === 'split' && (
        <SplitSheet
          key={`split-${sheet.circleId}-${sheet.prefillTitle || ''}`}
          circleId={sheet.circleId}
          prefillTitle={sheet.prefillTitle}
          prefillAmountCents={sheet.prefillAmountCents}
          workspace={workspace}
          t={t}
          onClose={onClose}
          onOpenCreateCircle={() => onOpenSheet({ kind: 'create_circle' })}
          onSubmit={onAddCircleSplit}
        />
      )}

      {sheet.kind === 'settle' && (
        <SettleSheet
          key={`settle-${sheet.circleId}-${sheet.transfer.fromMemberId}-${sheet.transfer.toMemberId}`}
          circleId={sheet.circleId}
          transfer={sheet.transfer}
          workspace={workspace}
          onClose={onClose}
          onConfirm={onConfirmCircleSettle}
        />
      )}

      {sheet.kind === 'request' && (
        <SheetFrame
          key="request-money-sheet"
          title={isHinglish ? 'Request Money (UPI)' : 'Request Money'}
          onClose={onClose}
        >
          <RequestMoneySheet
            circles={workspace.circles}
            requesterName={workspace.profile.displayName}
            requesterUpiId={requesterUpi}
            language={workspace.profile.language}
            onClose={onClose}
            onCreatedNotice={onNotifyToast}
            onOpenMyQr={(prefill) => onOpenSheet({ kind: 'my_qr', prefill })}
          />
        </SheetFrame>
      )}

      {sheet.kind === 'my_qr' && (
        <MyQrSheet
          key={`my-qr-${sheet.prefill?.payerName || 'self'}-${sheet.prefill?.amountCents || 0}`}
          displayName={workspace.profile.displayName}
          vpa={requesterUpi}
          language={workspace.profile.language}
          prefill={sheet.prefill}
          onClose={onClose}
          onUpsertPendingIncoming={onUpsertPendingIncoming}
          onMarkReceived={onConfirmIncomingPayment}
          onNotifyToast={onNotifyToast}
        />
      )}

      {sheet.kind === 'incoming_request' && (
        <SheetFrame
          key={`incoming-req-${sheet.request.requestId}`}
          title={isHinglish ? 'Incoming Money Request' : 'Incoming Money Request'}
          onClose={onClose}
        >
          <IncomingRequestSheet
            request={sheet.request}
            language={workspace.profile.language}
            onPay={onPayIncomingRequest}
            onDecline={onDeclineIncomingRequest}
            onClose={onClose}
          />
        </SheetFrame>
      )}

      {sheet.kind === 'export' && (
        <SheetFrame
          key="export-statement-sheet"
          title={isHinglish ? 'Statement Export' : 'Export Statement'}
          onClose={onClose}
        >
          <StatementExportSheet
            transactions={workspace.transactions}
            accounts={workspace.accounts}
            profile={workspace.profile}
            categoryLabels={t.categories}
            language={workspace.profile.language}
            onClose={onClose}
            onExportSuccess={onNotifyToast}
          />
        </SheetFrame>
      )}

      {sheet.kind === 'bills' && (
        <FixedBillsSheet
          key="fixed-bills-sheet"
          workspace={workspace}
          t={t}
          onClose={onClose}
          onUpdateRecurringRule={onUpdateRecurringRule}
          onSimulateAutopayCheck={onSimulateAutopayCheck}
        />
      )}

      {sheet.kind === 'import' && (
        <ImportSheet key="import-sheet" onClose={onClose} onImportBatch={onImportBatch} />
      )}

      {sheet.kind === 'rewards' && (
        <RewardsSheet
          key="rewards-sheet"
          workspace={workspace}
          t={t}
          onClose={onClose}
          onUnlockReward={onUnlockReward}
        />
      )}

      {sheet.kind === 'report' && (
        <MonthlyReportSheet
          key="report-sheet"
          monthlyReport={monthlyReport}
          budgets={budgets}
          t={t}
          onClose={onClose}
        />
      )}

      {sheet.kind === 'settings' && (
        <SettingsSheet
          key="settings-sheet"
          workspace={workspace}
          t={t}
          authUserEmail={authUserEmail}
          cloudBusy={cloudBusy}
          themeMode={themeMode}
          appLockConfig={appLockConfig}
          onChangeTheme={onChangeTheme}
          onClose={onClose}
          onUpdateSettings={onUpdateSettings}
          onOpenRewards={() => onOpenSheet({ kind: 'rewards' })}
          onOpenReport={() => onOpenSheet({ kind: 'report' })}
          onOpenBills={() => onOpenSheet({ kind: 'bills' })}
          onOpenAppLock={() => onOpenSheet({ kind: 'applock' })}
          onSimulateIncomingRequest={onSimulateIncomingRequest}
          onSimulateAutopayCheck={onSimulateAutopayCheck}
          onOpenOnboarding={() => {
            onClose();
            onOpenOnboarding();
          }}
          onGoogleSignIn={onGoogleSignIn}
          onGoogleSignOut={onGoogleSignOut}
          onResetWorkspace={onResetWorkspace}
          onSwitchToDemo={onSwitchToDemo}
          onStartOverFresh={onStartOverFresh}
          onOpenStyleGuide={onOpenStyleGuide}
          onOpenBrandStudio={onOpenBrandStudio}
        />
      )}

      {sheet.kind === 'applock' && (
        <AppLockSetupSheet
          key="applock-sheet"
          open
          config={appLockConfig}
          displayName={workspace.profile.displayName}
          language={workspace.profile.language}
          onSaveConfig={onSaveAppLockConfig}
          onLockNow={onLockNow}
          onClose={onClose}
        />
      )}
    </AnimatePresence>
  );
};

const VaultSheet: React.FC<{
  vaultId: string;
  workspace: MintlyWorkspaceState;
  t: TranslationBundle;
  onClose: () => void;
  onSubmit: ActionSheetsProps['onContributeVault'];
  onClearVault?: (vaultId: string) => void;
}> = ({ vaultId, workspace, t, onClose, onSubmit, onClearVault }) => {
  const [selectedVaultId, setSelectedVaultId] = useState(
    vaultId || workspace.vaults[0]?.id || ''
  );
  const [amountRaw, setAmountRaw] = useState('500');
  const [note, setNote] = useState('Manual vault drop');
  const [error, setError] = useState<string | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      amountInputRef.current?.focus();
      amountInputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const selectedVault = workspace.vaults.find((v) => v.id === selectedVaultId);
  const isHi = workspace.profile.language === 'hinglish';
  const amountValidation = validatePositiveAmountInline(amountRaw, { isHinglish: isHi });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cents = parseAmountToCents(amountRaw);
    if (!cents) {
      setError('Enter a valid deposit amount above ₹0.');
      return;
    }
    onSubmit(selectedVaultId, cents, note.trim() || 'Vault deposit');
    onClose();
  };

  return (
    <SheetFrame title={t.plans.contribute} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[var(--muted)]">Target Vault</span>
          <select
            value={selectedVaultId}
            onChange={(e) => setSelectedVaultId(e.target.value)}
            className="w-full min-h-[46px] px-3 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-sm text-[var(--ink)]"
          >
            {workspace.vaults.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[var(--muted)]">Deposit Amount (₹)</span>
          <input
            ref={amountInputRef}
            type="text"
            inputMode="decimal"
            enterKeyHint="done"
            value={amountRaw}
            onChange={(e) => {
              setAmountRaw(e.target.value);
              setError(null);
            }}
            className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 font-mono text-lg text-[var(--ink)]"
          />
          {amountValidation.message && (
            <p className="text-[11px] text-[var(--coral-ink)]" role="alert">
              {amountValidation.message}
            </p>
          )}
        </label>

        <div className="flex gap-2">
          {['250', '500', '1000'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setAmountRaw(preset);
                setError(null);
              }}
              className="flex-1 min-h-[40px] rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/10 hover:bg-[var(--sage-100)]/50 font-mono text-xs text-[var(--ink)] cursor-pointer"
            >
              +₹{preset}
            </button>
          ))}
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[var(--muted)]">Note</span>
          <input
            type="text"
            enterKeyHint="done"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-sm text-[var(--ink)]"
          />
        </label>

        {error && (
          <p className="text-xs text-[var(--coral-ink)]" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={!amountValidation.valid}
          className="w-full min-h-[48px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] disabled:opacity-45 disabled:cursor-not-allowed text-white font-medium text-sm cursor-pointer"
        >
          Confirm Boost
        </button>

        {onClearVault && selectedVault && selectedVault.savedCents > 0 && (
          <button
            type="button"
            data-testid="vault-clear-savings-btn"
            onClick={() => {
              triggerHaptic(10);
              onClearVault(selectedVault.id);
              onClose();
            }}
            className="w-full min-h-[40px] rounded-full bg-transparent hover:bg-[var(--coral-tint)] text-xs font-medium text-[var(--muted)] hover:text-[var(--coral-ink)] cursor-pointer transition-colors"
          >
            {isHi
              ? `Vault khali karo (${fmtINR(selectedVault.savedCents)} wapas account mein)`
              : `Clear vault (return ${fmtINR(selectedVault.savedCents)} to account)`}
          </button>
        )}
      </form>
    </SheetFrame>
  );
};

const SPLIT_MODES: Array<{ id: SplitMode; label: string }> = [
  { id: 'equal', label: 'Equal' },
  { id: 'exact', label: 'Exact ₹' },
  { id: 'percent', label: 'Percent %' },
  { id: 'shares', label: 'Shares' },
];

const SplitSheet: React.FC<{
  circleId: string;
  prefillTitle?: string;
  prefillAmountCents?: number;
  workspace: MintlyWorkspaceState;
  t: TranslationBundle;
  onClose: () => void;
  onOpenCreateCircle: () => void;
  onSubmit: ActionSheetsProps['onAddCircleSplit'];
}> = ({
  circleId,
  prefillTitle,
  prefillAmountCents,
  workspace,
  t,
  onClose,
  onOpenCreateCircle,
  onSubmit,
}) => {
  const [selectedCircleId, setSelectedCircleId] = useState(
    circleId || workspace.circles[0]?.id || ''
  );
  const circle =
    workspace.circles.find((c) => c.id === selectedCircleId) || workspace.circles[0];
  const [title, setTitle] = useState(prefillTitle || '');
  const [amountRaw, setAmountRaw] = useState(() =>
    prefillAmountCents
      ? String(
          prefillAmountCents % 100 === 0
            ? prefillAmountCents / 100
            : (prefillAmountCents / 100).toFixed(2)
        )
      : ''
  );
  const [paidBy, setPaidBy] = useState(circle?.members[0]?.id || '');
  const [splitBetweenIds, setSplitBetweenIds] = useState<string[]>(
    circle?.members.map((m) => m.id) || []
  );
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');
  const [rawMemberInputs, setRawMemberInputs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      if (prefillTitle && !prefillAmountCents) {
        amountInputRef.current?.focus();
      } else {
        titleInputRef.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [prefillTitle, prefillAmountCents]);

  const amountCents = parseAmountToCents(amountRaw) ?? 0;
  const amountValidation = validatePositiveAmountInline(amountRaw, {
    isHinglish: workspace.profile.language === 'hinglish',
  });
  const canSubmitSplit =
    Boolean(title.trim()) &&
    amountValidation.valid &&
    amountCents > 0 &&
    splitBetweenIds.length > 0;

  const initInputsForMode = (mode: SplitMode, members: string[], totalCents: number) => {
    const next: Record<string, string> = {};
    if (mode === 'shares') {
      members.forEach((id) => {
        next[id] = '1';
      });
    } else if (mode === 'percent') {
      const base = members.length > 0 ? Math.floor(100 / members.length) : 0;
      const rem = members.length > 0 ? 100 % members.length : 0;
      members.forEach((id, idx) => {
        next[id] = String(base + (idx < rem ? 1 : 0));
      });
    } else if (mode === 'exact') {
      const eq = computeSplitShares({
        amountCents: Math.max(0, totalCents),
        memberIds: members,
        mode: 'equal',
      });
      members.forEach((id) => {
        const paise = eq[id] ?? 0;
        next[id] =
          paise > 0
            ? paise % 100 === 0
              ? String(paise / 100)
              : (paise / 100).toFixed(2)
            : '0';
      });
    }
    setRawMemberInputs(next);
  };

  const handleSelectCircle = (nextCircleId: string) => {
    setSelectedCircleId(nextCircleId);
    const nextCircle = workspace.circles.find((c) => c.id === nextCircleId);
    if (nextCircle) {
      const memberIds = nextCircle.members.map((m) => m.id);
      setPaidBy(memberIds[0] || '');
      setSplitBetweenIds(memberIds);
      initInputsForMode(splitMode, memberIds, amountCents);
    }
    setError(null);
  };

  const handleToggleMember = (memberId: string) => {
    const nextIds = splitBetweenIds.includes(memberId)
      ? splitBetweenIds.length <= 1
        ? splitBetweenIds
        : splitBetweenIds.filter((id) => id !== memberId)
      : [...splitBetweenIds, memberId];

    setSplitBetweenIds(nextIds);
    if (splitMode !== 'equal') {
      initInputsForMode(splitMode, nextIds, amountCents);
    }
    setError(null);
  };

  const handleSelectMode = (nextMode: SplitMode) => {
    triggerHaptic(6);
    setSplitMode(nextMode);
    initInputsForMode(nextMode, splitBetweenIds, amountCents);
    setError(null);
  };

  const computedPreview = useMemo(() => {
    if (amountCents <= 0 || splitBetweenIds.length === 0) return {};
    const numericValues: Record<string, number> = {};
    for (const id of splitBetweenIds) {
      const val = Number(rawMemberInputs[id] ?? (splitMode === 'shares' ? '1' : '0'));
      if (splitMode === 'exact') {
        numericValues[id] = Math.max(0, Math.round((Number.isFinite(val) ? val : 0) * 100));
      } else {
        numericValues[id] = Number.isFinite(val) && val >= 0 ? val : 0;
      }
    }
    return computeSplitShares({
      amountCents,
      memberIds: splitBetweenIds,
      mode: splitMode,
      rawValues: numericValues,
    });
  }, [amountCents, splitBetweenIds, splitMode, rawMemberInputs]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cents = parseAmountToCents(amountRaw);
    if (!cents) {
      setError('Enter a valid positive split amount in ₹.');
      return;
    }
    if (!title.trim()) {
      setError('Enter a description for the shared expense.');
      return;
    }
    if (splitBetweenIds.length === 0) {
      setError('Select at least one circle member.');
      return;
    }

    if (splitMode === 'percent') {
      const totalPct = splitBetweenIds.reduce(
        (sum, id) => sum + (Number(rawMemberInputs[id]) || 0),
        0
      );
      if (Math.abs(totalPct - 100) > 0.01) {
        setError(`Percentages must add up to 100% (currently ${totalPct}%).`);
        return;
      }
    }

    if (splitMode === 'exact') {
      const totalExactPaise = splitBetweenIds.reduce((sum, id) => {
        const parsed = parseAmountToCents(rawMemberInputs[id] || '0');
        const val = parsed ?? (Number(rawMemberInputs[id]) === 0 ? 0 : -1);
        return sum + val;
      }, 0);
      if (totalExactPaise !== cents) {
        setError(
          `Exact amounts must sum to ${fmtINR(cents)} (currently ${fmtINR(Math.max(0, totalExactPaise))}).`
        );
        return;
      }
    }

    if (splitMode === 'shares') {
      const totalShares = splitBetweenIds.reduce(
        (sum, id) => sum + Math.max(0, Number(rawMemberInputs[id] ?? 1) || 0),
        0
      );
      if (totalShares <= 0) {
        setError('Total shares must be greater than zero.');
        return;
      }
    }

    onSubmit({
      circleId: circle.id,
      title: title.trim(),
      amountCents: cents,
      paidByMemberId: paidBy || circle.members[0].id,
      splitBetweenIds,
      splitMode,
      customSplits: splitMode === 'equal' ? undefined : computedPreview,
    });
    onClose();
  };

  const submitLabel =
    splitMode === 'equal'
      ? 'Split Equally'
      : splitMode === 'exact'
        ? 'Save Exact Split'
        : splitMode === 'percent'
          ? 'Save Percent Split'
          : 'Save Shares Split';

  if (!circle) {
    return (
      <SheetFrame title={t.circles.addSplit} onClose={onClose}>
        <div className="space-y-4 py-2 text-center">
          <p className="text-sm text-[var(--muted)]">
            {workspace.profile.language === 'hinglish'
              ? 'Split add karne se pehle ek circle banao.'
              : 'Create a circle first before adding a shared split.'}
          </p>
          <button
            type="button"
            onClick={onOpenCreateCircle}
            className="w-full min-h-[48px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] text-white font-medium text-sm cursor-pointer"
          >
            {workspace.profile.language === 'hinglish' ? '+ Circle Banao' : '+ Create a Circle'}
          </button>
        </div>
      </SheetFrame>
    );
  }

  return (
    <SheetFrame title={t.circles.addSplit} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[var(--muted)]">Circle</span>
          <select
            value={selectedCircleId}
            onChange={(e) => handleSelectCircle(e.target.value)}
            className="w-full min-h-[46px] px-3 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-sm text-[var(--ink)]"
          >
            {workspace.circles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[var(--muted)]">What was split?</span>
          <input
            ref={titleInputRef}
            type="text"
            enterKeyHint="next"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setError(null);
            }}
            placeholder="Swiggy midnight biryani"
            className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-sm text-[var(--ink)] placeholder:text-[var(--muted)]"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--muted)]">Total Amount (₹)</span>
            <input
              ref={amountInputRef}
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              value={amountRaw}
              onChange={(e) => {
                setAmountRaw(e.target.value);
                setError(null);
              }}
              placeholder="480"
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 font-mono text-lg text-[var(--ink)] placeholder:text-[var(--muted)]"
            />
            {amountValidation.message && (
              <p className="text-[11px] text-[var(--coral-ink)]" role="alert">
                {amountValidation.message}
              </p>
            )}
          </label>

          {circle && (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--muted)]">Paid By</span>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="w-full min-h-[46px] px-3 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-sm text-[var(--ink)]"
              >
                {circle.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {/* Split Between Member Chips */}
        {circle && (
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-[var(--muted)]">Split Between</span>
            <div className="flex flex-wrap gap-1.5">
              {circle.members.map((m) => {
                const included = splitBetweenIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={included}
                    onClick={() => handleToggleMember(m.id)}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      included
                        ? 'bg-[var(--teal-900)] text-white'
                        : 'bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-[var(--muted)]'
                    }`}
                  >
                    {m.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Split Mode Tabs */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--muted)]">Split Mode</span>
            {splitMode !== 'equal' && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(6);
                  initInputsForMode(splitMode, splitBetweenIds, amountCents);
                  setError(null);
                }}
                className="text-[11px] font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] hover:underline cursor-pointer"
              >
                Auto-balance
              </button>
            )}
          </div>
          <div
            role="tablist"
            aria-label="Split mode"
            className="grid grid-cols-4 gap-1 p-1 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/10"
          >
            {SPLIT_MODES.map((m) => {
              const active = splitMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectMode(m.id)}
                  className={`min-h-[34px] rounded-full text-[11px] font-medium cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--teal-900)] ${
                    active
                      ? 'bg-[var(--teal-900)] text-white shadow-sm'
                      : 'bg-transparent text-[var(--muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Per-member Split Inputs + Live ₹ Breakdown */}
        {circle && amountCents > 0 && (
          <div className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3 space-y-2">
            {splitBetweenIds.map((memberId) => {
              const member = circle.members.find((m) => m.id === memberId);
              if (!member) return null;
              const shareCents = computedPreview[memberId] ?? 0;
              return (
                <div key={memberId} className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-[var(--ink)] truncate">{member.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {splitMode !== 'equal' && (
                      <label className="flex items-center gap-1">
                        <span className="sr-only">
                          {splitMode} value for {member.name}
                        </span>
                        <input
                          type="number"
                          min="0"
                          step={splitMode === 'shares' ? '1' : '0.01'}
                          aria-label={`${member.name} ${splitMode}`}
                          value={rawMemberInputs[memberId] ?? (splitMode === 'shares' ? '1' : '0')}
                          onChange={(e) => {
                            setRawMemberInputs((prev) => ({
                              ...prev,
                              [memberId]: e.target.value,
                            }));
                            setError(null);
                          }}
                          className="w-20 min-h-[34px] px-2 rounded-xl bg-[var(--surface-sheet)] border border-[var(--ink)]/12 font-mono text-xs text-right text-[var(--ink)]"
                        />
                        <span className="text-[11px] text-[var(--muted)] w-4">
                          {splitMode === 'exact' ? '₹' : splitMode === 'percent' ? '%' : 'x'}
                        </span>
                      </label>
                    )}
                    <span className="font-mono font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] tabular-nums w-20 text-right">
                      {fmtINR(shareCents)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {error && (
          <p className="text-xs text-[var(--coral-ink)]" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={!canSubmitSplit}
          className="w-full min-h-[48px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] disabled:opacity-45 disabled:cursor-not-allowed text-white font-medium text-sm cursor-pointer"
        >
          {submitLabel}
        </button>
      </form>
    </SheetFrame>
  );
};

const UPI_APPS = ['GPay', 'PhonePe', 'BHIM UPI', 'Paytm'] as const;

const SettleSheet: React.FC<{
  circleId: string;
  transfer: CircleDebtTransfer;
  workspace: MintlyWorkspaceState;
  onClose: () => void;
  onConfirm: ActionSheetsProps['onConfirmCircleSettle'];
}> = ({ circleId, transfer, workspace, onClose, onConfirm }) => {
  const circle = workspace.circles.find((c) => c.id === circleId);
  const fromMember = circle?.members.find((m) => m.id === transfer.fromMemberId);
  const toMember = circle?.members.find((m) => m.id === transfer.toMemberId);
  const selfInvolved = Boolean(fromMember?.isSelf || toMember?.isSelf);
  const selfIsPayer = Boolean(fromMember?.isSelf);

  const [upiApp, setUpiApp] = useState<string>('GPay');
  const [accountId, setAccountId] = useState<string>(workspace.accounts[0]?.id || 'acc_bank');
  const [updateBalance, setUpdateBalance] = useState<boolean>(selfInvolved);

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic([12, 30, 18]);
    onConfirm({
      circleId,
      fromMemberId: transfer.fromMemberId,
      toMemberId: transfer.toMemberId,
      amountCents: transfer.amountCents,
      upiApp,
      accountId: updateBalance && selfInvolved ? accountId : undefined,
    });
    onClose();
  };

  return (
    <SheetFrame title="Settle via UPI" onClose={onClose}>
      <form onSubmit={handleConfirm} className="space-y-4">
        <div className="rounded-[24px] bg-[#0B3B3A] text-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-[#A9D6B8]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              <span>Simulated UPI Transfer</span>
            </span>
            <span className="font-mono">{circle?.name || 'Circle'}</span>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs text-white/75">
                {transfer.fromName} paying {transfer.toName}
              </p>
              <p className="font-mono text-xs text-[#A9D6B8] truncate mt-0.5">
                {transfer.toUpiId || `${transfer.toName.toLowerCase().replace(/\s+/g, '')}@okupi`}
              </p>
            </div>
            <p className="font-display text-3xl font-semibold tracking-[-0.02em] tabular-nums shrink-0">
              {fmtINR(transfer.amountCents)}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-[var(--muted)]">Choose UPI App</span>
          <div className="grid grid-cols-4 gap-2">
            {UPI_APPS.map((app) => {
              const active = upiApp === app;
              return (
                <button
                  key={app}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic(6);
                    setUpiApp(app);
                  }}
                  className={`min-h-[40px] rounded-2xl text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--teal-900)] text-white'
                      : 'bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-[var(--ink)]'
                  }`}
                >
                  {app}
                </button>
              );
            })}
          </div>
        </div>

        {selfInvolved && (
          <div className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3.5 space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs font-medium text-[var(--ink)]">
                {selfIsPayer
                  ? 'Debit from my Mintly account'
                  : 'Credit receipt to my Mintly account'}
              </span>
              <input
                type="checkbox"
                checked={updateBalance}
                onChange={(e) => setUpdateBalance(e.target.checked)}
                className="w-4 h-4 accent-[#0B3B3A]"
              />
            </label>

            {updateBalance && (
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--muted)]">Account</span>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[var(--surface-sheet)] border border-[var(--ink)]/12 text-xs text-[var(--ink)]"
                >
                  {workspace.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({fmtINR(acc.balanceCents)})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        <button
          type="submit"
          className="w-full min-h-[48px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] text-white font-medium text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Smartphone className="w-4 h-4" />
          <span>
            {selfIsPayer
              ? `Pay & Settle ${fmtINR(transfer.amountCents)} via ${upiApp}`
              : `Record UPI Settlement (${fmtINR(transfer.amountCents)})`}
          </span>
        </button>
      </form>
    </SheetFrame>
  );
};

const ImportSheet: React.FC<{
  onClose: () => void;
  onImportBatch: ActionSheetsProps['onImportBatch'];
}> = ({ onClose, onImportBatch }) => {
  const [rawText, setRawText] = useState(
    'Chai Tapri, 30, dining\nLocal Xerox Shop, 48, textbooks\nBlinkit, 240, groceries'
  );
  const [sampleIndex, setSampleIndex] = useState(0);
  const [status, setStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleTrySampleSms = () => {
    triggerHaptic(8);
    const chosen = SAMPLE_INDIAN_BANK_SMS[sampleIndex % SAMPLE_INDIAN_BANK_SMS.length];
    setRawText(chosen.sms);
    setSampleIndex((prev) => prev + 1);
    setErrorMsg(null);
    setStatus(`Loaded ${chosen.bank} SMS sample — tap Import to parse.`);
  };

  const runImport = async () => {
    if (!rawText.trim()) return;
    setBusy(true);
    setStatus(null);
    setErrorMsg(null);
    try {
      const res = await onImportBatch(rawText);
      const via =
        res.parserUsed === 'gemini'
          ? 'Gemini AI'
          : res.parserUsed === 'offline'
            ? 'Offline SMS parser'
            : res.parserUsed === 'regex'
              ? 'SMS parser'
              : 'CSV parser';
      const verifiedPart =
        res.verifiedPendingCount && res.verifiedPendingCount > 0
          ? ` · verified ${res.verifiedPendingCount} pending credit(s)`
          : '';
      setStatus(
        `Imported ${res.addedCount} new${verifiedPart} · skipped ${res.duplicateCount} duplicate(s) (${via}).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    await runImport();
  };

  return (
    <SheetFrame title="Import SMS / CSV" onClose={onClose}>
      <form onSubmit={handleImport} className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--muted)]">
            Paste Indian bank SMS alerts or CSV
          </span>
          <button
            type="button"
            onClick={handleTrySampleSms}
            className="min-h-[34px] px-3 rounded-full bg-[var(--sage-100)] hover:opacity-90 text-[11px] font-medium text-[var(--ink)] cursor-pointer whitespace-nowrap shrink-0"
          >
            Try sample SMS
          </button>
        </div>

        {/* 5 Realistic Indian Bank SMS Quick Presets */}
        <div className="flex items-center gap-1.5 overflow-x-auto mintly-no-scrollbar pb-0.5">
          {SAMPLE_INDIAN_BANK_SMS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => {
                triggerHaptic(6);
                setRawText(sample.sms);
                setStatus(null);
                setErrorMsg(null);
              }}
              className="min-h-[32px] px-2.5 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/10 hover:bg-[var(--sage-100)]/50 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {sample.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              triggerHaptic(6);
              setRawText(SAMPLE_INDIAN_BANK_SMS.map((s) => s.sms).join('\n'));
              setStatus(null);
              setErrorMsg(null);
            }}
            className="min-h-[32px] px-2.5 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/15 hover:bg-[var(--amber-tint)] text-[11px] font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            All 5 SMS
          </button>
        </div>

        <label className="block">
          <span className="sr-only">Bank SMS alerts or CSV rows</span>
          <textarea
            rows={5}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setErrorMsg(null);
            }}
            placeholder="Paste bank UPI SMS alerts or CSV lines (Merchant, Amount, Category)..."
            className="w-full p-3 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 font-mono text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--teal-900)]"
          />
        </label>

        {/* Content-Shaped Mochi Parsing Skeleton (never a generic centered spinner) */}
        {busy && (
          <div
            data-testid="import-parsing-skeleton"
            className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3.5 space-y-2.5"
          >
            <div className="flex items-center gap-2">
              <Mochi mood="thinking" size={24} interactive={false} />
              <span className="text-xs font-medium text-[var(--ink)]">
                Mochi is reading your SMS ledger...
              </span>
            </div>
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                aria-hidden="true"
                className="flex items-center justify-between gap-3 py-1 animate-pulse"
              >
                <div className="flex items-center gap-2.5 flex-1">
                  <div className="w-7 h-7 rounded-full bg-[var(--ink)]/10 shrink-0" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-2.5 w-2/3 rounded-full bg-[var(--ink)]/10" />
                    <div className="h-2 w-1/3 rounded-full bg-[var(--ink)]/8" />
                  </div>
                </div>
                <div className="h-3 w-12 rounded-full bg-[var(--ink)]/10 shrink-0" />
              </div>
            ))}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl bg-[var(--coral-tint)] border border-[var(--coral)]/25 px-3.5 py-2.5 flex items-center justify-between gap-3"
          >
            <p className="text-xs font-medium text-[var(--coral-ink)]">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void runImport()}
              className="min-h-[32px] px-3 rounded-full bg-[var(--coral)] text-white text-xs font-medium shrink-0 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {status && (
          <p role="status" className="text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)]">
            {status}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || !rawText.trim()}
          className="w-full min-h-[48px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] disabled:opacity-45 disabled:cursor-not-allowed text-white font-medium text-sm cursor-pointer"
        >
          {busy ? 'Reading SMS...' : 'Run Idempotent Import'}
        </button>
      </form>
    </SheetFrame>
  );
};

const RewardsSheet: React.FC<{
  workspace: MintlyWorkspaceState;
  t: TranslationBundle;
  onClose: () => void;
  onUnlockReward: (itemId: string, costCoins: number, equip?: boolean) => void;
}> = ({ workspace, t, onClose, onUnlockReward }) => {
  const rewards = workspace.rewards ?? {
    coins: 0,
    streakDays: 1,
    unlockedItemIds: ['mint'],
    equippedThemeId: 'mint' as const,
  };
  const equippedThemeId = rewards.equippedThemeId ?? 'mint';
  const isHinglish = workspace.profile.language === 'hinglish';

  return (
    <SheetFrame title={t.extras.orbThemes} onClose={onClose}>
      <div className="space-y-4" data-testid="orb-themes-sheet">
        {/* Hero Balance + Live Mochi Preview */}
        <div className="rounded-[24px] bg-[#0B3B3A] p-4 text-white flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-medium text-[#A9D6B8]">
              <Coins className="w-3.5 h-3.5" />
              <span>{rewards.streakDays}-day budget streak</span>
            </div>
            <p className="font-display text-3xl font-medium tracking-[-0.02em] tabular-nums">
              {rewards.coins} Coins
            </p>
            <p className="text-[11px] text-white/75">
              +10 per expense · +25 vault boost · +15 UPI settle
            </p>
          </div>
          <div className="w-20 h-20 rounded-2xl bg-white/10 flex items-center justify-center shrink-0">
            <Mochi
              mood="proud"
              size={72}
              surface="dark"
              orbTheme={equippedThemeId}
              interactive={false}
            />
          </div>
        </div>

        {/* Orb Theme Catalog */}
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[var(--muted)]">
            {isHinglish ? 'Mochi Orb Themes' : 'Mochi Orb Themes'}
          </p>
          {MOCHI_ORB_THEMES.map((theme) => {
            const unlocked = theme.id === 'mint' || rewards.unlockedItemIds.includes(theme.id);
            const equipped = equippedThemeId === theme.id;
            const canAfford = rewards.coins >= theme.costCoins;

            return (
              <div
                key={theme.id}
                data-testid={`orb-theme-row-${theme.id}`}
                className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[var(--surface-subtle)] flex items-center justify-center shrink-0">
                    <Mochi
                      mood="happy"
                      size={40}
                      orbTheme={theme.id}
                      interactive={false}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ background: theme.swatchGradient }}
                        aria-hidden="true"
                      />
                      <p className="text-sm font-medium text-[var(--ink)] truncate">
                        {isHinglish ? theme.hinglishLabel : theme.label}
                      </p>
                    </div>
                    <p className="text-[11px] text-[var(--muted)] line-clamp-1">
                      {isHinglish ? theme.descriptionHinglish : theme.description}
                    </p>
                    <p className="text-[11px] font-mono text-[var(--teal-900)] dark:text-[var(--sage-300)] mt-0.5">
                      {theme.costCoins === 0
                        ? 'Default'
                        : unlocked
                          ? 'Unlocked'
                          : `${theme.costCoins} Mint Coins`}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={!unlocked && !canAfford}
                  data-testid={`orb-theme-btn-${theme.id}`}
                  onClick={() => {
                    triggerHaptic(10);
                    onUnlockReward(theme.id, theme.costCoins, true);
                  }}
                  className={`min-h-[38px] px-3.5 rounded-full text-xs font-medium shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                    equipped
                      ? 'bg-[var(--sage-100)] text-[var(--teal-900)] dark:text-[var(--sage-300)]'
                      : unlocked || canAfford
                        ? 'bg-[var(--teal-900)] hover:bg-[var(--teal-800)] text-white'
                        : 'bg-[var(--surface-track)] text-[var(--muted)] opacity-60 cursor-not-allowed'
                  }`}
                >
                  {equipped && <Check className="w-3.5 h-3.5" />}
                  <span>
                    {equipped ? 'Equipped' : unlocked ? 'Apply' : `Unlock · ${theme.costCoins}`}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </SheetFrame>
  );
};

const FixedBillsSheet: React.FC<{
  workspace: MintlyWorkspaceState;
  t: TranslationBundle;
  onClose: () => void;
  onUpdateRecurringRule: ActionSheetsProps['onUpdateRecurringRule'];
  onSimulateAutopayCheck: () => void;
}> = ({ workspace, t, onClose, onUpdateRecurringRule, onSimulateAutopayCheck }) => {
  const isHi = workspace.profile.language === 'hinglish';
  const expenseBills = workspace.recurring.filter((r) => r.type === 'expense');
  const todayIst = toIstDateKey(new Date().toISOString());
  const currentCycle = todayIst.slice(0, 7);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmount, setEditAmount] = useState('');
  const [editDay, setEditDay] = useState('15');

  const startEdit = (rule: (typeof expenseBills)[number]) => {
    setEditingId(rule.id);
    setEditAmount(String(Math.round(rule.amountCents / 100)));
    setEditDay(String(getEffectiveBillDayOfMonth(rule)));
  };

  const saveEdit = (rule: (typeof expenseBills)[number]) => {
    const amountCents = parseAmountToCents(editAmount);
    const parsedDay = Math.min(28, Math.max(1, Math.round(Number(editDay) || 1)));
    const alreadyPosted = rule.lastPostedCycle === currentCycle;
    const nextDueIso = computeNextMonthlyDueIso(parsedDay, todayIst, alreadyPosted);
    onUpdateRecurringRule(rule.id, {
      amountCents: amountCents ?? rule.amountCents,
      dayOfMonth: parsedDay,
      nextDueIso,
    });
    setEditingId(null);
  };

  return (
    <SheetFrame title={t.extras.fixedBills} onClose={onClose}>
      <div className="space-y-4" data-testid="fixed-bills-sheet">
        <p className="text-xs text-[var(--muted)] leading-relaxed">
          {isHi
            ? 'Fixed bills pehle se runway mein reserve hote hain. Autopay ON hone par due date par transaction automatically post ho jayegi aur 2 din pehle reminder milega.'
            : 'Fixed bills are reserved in your runway ahead of time. With Autopay ON, bills auto-post on their due day and notify you 2 days ahead and on posting.'}
        </p>

        <div className="space-y-2.5">
          {expenseBills.map((rule) => {
            const day = getEffectiveBillDayOfMonth(rule);
            const autopayOn = Boolean(rule.autopayEnabled);
            const isEditing = editingId === rule.id;

            return (
              <div
                key={rule.id}
                data-testid={`bill-row-${rule.id}`}
                className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--ink)] truncate">{rule.title}</p>
                    <p className="text-xs font-mono text-[var(--muted)] tabular-nums mt-0.5">
                      {fmtINR(rule.amountCents)} · {isHi ? `Har mahine din ${day}` : `Monthly · Day ${day}`}
                    </p>
                    <p className="text-[11px] text-[var(--muted)] mt-0.5">
                      {isHi ? 'Agla due:' : 'Next due:'} {rule.nextDueIso}
                      {rule.lastPostedCycle === currentCycle && (
                        <span className="ml-1.5 text-[var(--teal-900)] dark:text-[var(--sage-300)] font-medium">
                          · {isHi ? 'Is cycle post hua' : 'Posted this cycle'}
                        </span>
                      )}
                    </p>
                  </div>

                  {/* Autopay Toggle Switch */}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autopayOn}
                    aria-label={`Toggle autopay for ${rule.title}`}
                    data-testid={`bill-autopay-toggle-${rule.id}`}
                    onClick={() => {
                      triggerHaptic(8);
                      onUpdateRecurringRule(rule.id, { autopayEnabled: !autopayOn });
                    }}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                      autopayOn ? 'bg-[var(--teal-900)]' : 'bg-[var(--surface-track)]'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                        autopayOn ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {isEditing ? (
                  <div className="pt-2 border-t border-[var(--hairline-soft)] space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--muted)]">Amount (₹)</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={editAmount}
                          onChange={(e) => setEditAmount(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--surface-sheet)] border border-[var(--ink)]/15 font-mono text-xs text-[var(--ink)]"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-[var(--muted)]">Due Day (1-28)</span>
                        <input
                          type="number"
                          min={1}
                          max={28}
                          value={editDay}
                          onChange={(e) => setEditDay(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-[var(--surface-sheet)] border border-[var(--ink)]/15 font-mono text-xs text-[var(--ink)]"
                        />
                      </label>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[34px] px-3 rounded-full bg-[var(--surface-subtle)] text-xs font-medium text-[var(--muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEdit(rule)}
                        className="min-h-[34px] px-4 rounded-full bg-[var(--teal-900)] text-white text-xs font-medium cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-[var(--muted)]">
                      {autopayOn ? 'Autopay ON' : 'Manual pay'}
                    </span>
                    <button
                      type="button"
                      onClick={() => startEdit(rule)}
                      className="text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] hover:underline cursor-pointer"
                    >
                      {isHi ? 'Amount / Date Badlo' : 'Edit amount / date'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            onSimulateAutopayCheck();
          }}
          className="w-full min-h-[44px] rounded-full bg-[var(--sage-100)] hover:opacity-90 text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <FlaskConical className="w-3.5 h-3.5" />
          <span>{isHi ? 'Simulate Due Autopay Now' : 'Simulate Due Autopay Now'}</span>
        </button>
      </div>
    </SheetFrame>
  );
};

const MonthlyReportSheet: React.FC<{
  monthlyReport: MonthlyMoneyReport;
  budgets: BudgetStatus[];
  t: TranslationBundle;
  onClose: () => void;
}> = ({ monthlyReport, budgets, t, onClose }) => {
  const deltaSign = monthlyReport.deltaPercent > 0 ? '+' : '';
  const topCatLabel = monthlyReport.topCategory
    ? t.categories[monthlyReport.topCategory]
    : 'Food & Chai';

  return (
    <SheetFrame title={t.extras.moneyReport} onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-[24px] bg-[#0B3B3A] p-5 text-white space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#DDEFE3]">
              Cycle {monthlyReport.monthKey} vs {monthlyReport.previousMonthKey}
            </span>
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-medium ${
                monthlyReport.deltaPercent <= 0
                  ? 'bg-[#A9D6B8] text-[#0E2B2B]'
                  : 'bg-[#E8B64C] text-[#0E2B2B]'
              }`}
            >
              {deltaSign}
              {monthlyReport.deltaPercent}% spend
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <p className="text-[11px] text-white/70">Total Spent</p>
              <p className="font-display text-2xl font-medium tabular-nums">
                {fmtINR(monthlyReport.totalSpentCents)}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-white/70">Net Saved</p>
              <p className="font-display text-2xl font-medium text-[#A9D6B8] tabular-nums">
                {fmtINR(monthlyReport.savedCents)}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3.5">
            <p className="text-[11px] text-[var(--muted)]">Top Category</p>
            <p className="text-sm font-medium text-[var(--ink)] mt-0.5">{topCatLabel}</p>
            <p className="font-mono text-xs text-[var(--teal-900)] dark:text-[var(--sage-300)] mt-0.5 tabular-nums">
              {fmtINR(monthlyReport.topCategorySpentCents)}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3.5">
            <p className="text-[11px] text-[var(--muted)]">Calmest Spend Day</p>
            <p className="text-sm font-medium text-[var(--ink)] mt-0.5">
              {monthlyReport.bestDayLabel || '14 Nov'}
            </p>
            <p className="font-mono text-xs text-[var(--teal-900)] dark:text-[var(--sage-300)] mt-0.5 tabular-nums">
              {fmtINR(monthlyReport.bestDaySpentCents)}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--muted)]">Category Breakdown</p>
            <p className="text-[11px] font-mono text-[var(--muted)]">
              Income: {fmtINR(monthlyReport.totalIncomeCents)}
            </p>
          </div>
          {budgets.slice(0, 5).map((b) => {
            const pct = Math.min(100, Math.round(b.utilizationRatio * 100));
            return (
              <div key={b.budget.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--ink)]">
                    {t.categories[b.budget.category]}
                  </span>
                  <span className="font-mono text-[var(--muted)] tabular-nums">
                    {fmtINR(b.spentCents)} / {fmtINR(b.budget.limitCents)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--surface-track)] overflow-hidden">
                  <div
                    style={{ width: `${pct}%` }}
                    className={`h-full rounded-full ${
                      b.status === 'exceeded'
                        ? 'bg-[var(--coral)]'
                        : b.status === 'warning'
                          ? 'bg-[var(--amber)]'
                          : 'bg-[var(--teal-900)] dark:bg-[var(--sage-300)]'
                    }`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </SheetFrame>
  );
};

const SettingsSheet: React.FC<{
  workspace: MintlyWorkspaceState;
  t: TranslationBundle;
  authUserEmail: string | null;
  cloudBusy: boolean;
  themeMode: ThemeMode;
  appLockConfig: AppLockConfig;
  onChangeTheme: (mode: ThemeMode) => void;
  onClose: () => void;
  onUpdateSettings: ActionSheetsProps['onUpdateSettings'];
  onOpenRewards: () => void;
  onOpenReport: () => void;
  onOpenBills: () => void;
  onOpenAppLock: () => void;
  onSimulateIncomingRequest: () => void;
  onSimulateAutopayCheck: () => void;
  onOpenOnboarding: () => void;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onResetWorkspace: () => void;
  onSwitchToDemo: () => void;
  onStartOverFresh: () => void;
  onOpenStyleGuide?: () => void;
  onOpenBrandStudio?: () => void;
}> = ({
  workspace,
  t,
  authUserEmail,
  cloudBusy,
  themeMode,
  appLockConfig,
  onChangeTheme,
  onClose,
  onUpdateSettings,
  onOpenRewards,
  onOpenReport,
  onOpenBills,
  onOpenAppLock,
  onSimulateIncomingRequest,
  onSimulateAutopayCheck,
  onOpenOnboarding,
  onGoogleSignIn,
  onGoogleSignOut,
  onResetWorkspace,
  onSwitchToDemo,
  onStartOverFresh,
  onOpenStyleGuide,
  onOpenBrandStudio,
}) => {
  const [allowanceInput, setAllowanceInput] = useState(
    String(Math.round(workspace.profile.allowanceAmountCents / 100))
  );
  const [nextDate, setNextDate] = useState(workspace.profile.nextAllowanceIso);
  const [confirmModeAction, setConfirmModeAction] = useState<'demo' | 'fresh' | null>(null);
  const rewards = workspace.rewards ?? { coins: 0, streakDays: 1 };
  const lockActive = isAppLockActive(appLockConfig);
  const isFreshMode = workspace.profile.mode === 'fresh';
  const isHi = workspace.profile.language === 'hinglish';

  return (
    <SheetFrame title={t.settings.profileTitle} onClose={onClose}>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[var(--ink)]">{workspace.profile.displayName}</p>
            <p className="text-xs text-[var(--muted)]">
              {workspace.profile.university || 'Student Workspace'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenRewards}
            className="min-h-[36px] px-3 rounded-full bg-[var(--sage-100)] hover:opacity-90 text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Coins className="w-3.5 h-3.5" />
            <span>{rewards.coins} Coins</span>
          </button>
        </div>

        {/* Appearance Mode (Light / Dark / System) */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--muted)]">{t.settings.appearance}</p>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t.settings.appearance}>
            {(
              [
                { mode: 'light', label: 'Light', icon: Sun },
                { mode: 'dark', label: 'Dark', icon: Moon },
                { mode: 'system', label: 'System', icon: Monitor },
              ] as const
            ).map(({ mode, label, icon: ModeIcon }) => {
              const active = themeMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    triggerHaptic(6);
                    onChangeTheme(mode);
                  }}
                  className={`min-h-[44px] rounded-full text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--teal-900)] text-white shadow-sm'
                      : 'bg-[var(--surface-l2)] text-[var(--muted)] hover:text-[var(--ink)] border border-[var(--ink)]/10'
                  }`}
                >
                  <ModeIcon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Language Selector (English / Hinglish) */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--muted)]">{t.settings.language}</p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { code: 'en', label: 'English' },
                { code: 'hinglish', label: 'Hinglish' },
              ] as const
            ).map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => onUpdateSettings({ language: lang.code })}
                className={`min-h-[44px] rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  workspace.profile.language === lang.code
                    ? 'bg-[var(--teal-900)] text-white'
                    : 'bg-[var(--surface-l2)] text-[var(--muted)] hover:text-[var(--ink)] border border-[var(--ink)]/10'
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        {/* Single Currency Indicator (INR) */}
        <div className="flex items-center justify-between px-4 min-h-[44px] rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10">
          <span className="text-xs font-medium text-[var(--muted)]">{t.settings.currency}</span>
          <span className="font-mono text-xs font-medium text-[var(--ink)]">INR (₹)</span>
        </div>

        {/* Allowance Cycle Tuning */}
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--muted)]">
              {t.settings.allowanceCycle} (₹)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={allowanceInput}
              onChange={(e) => setAllowanceInput(e.target.value)}
              onBlur={() => {
                const cents = parseAmountToCents(allowanceInput);
                if (cents) onUpdateSettings({ allowanceAmountCents: cents });
              }}
              className="w-full min-h-[44px] px-3 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 font-mono text-sm text-[var(--ink)]"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[var(--muted)]">{t.settings.nextPocketMoney}</span>
            <input
              type="date"
              value={nextDate}
              onChange={(e) => {
                setNextDate(e.target.value);
                if (e.target.value) onUpdateSettings({ nextAllowanceIso: e.target.value });
              }}
              className="w-full min-h-[44px] px-3 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 font-mono text-xs text-[var(--ink)]"
            />
          </label>
        </div>

        {/* Quick Tools: Monthly Report, Orb Themes, Fixed Bills, App Lock, Setup Wizard */}
        <div className="space-y-2 pt-2 border-t border-[var(--hairline-soft)]">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenReport}
              className="min-h-[44px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 hover:bg-[var(--sage-100)]/50 text-xs font-medium text-[var(--ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BarChart3 className="w-3.5 h-3.5 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />
              <span>{t.extras.moneyReport}</span>
            </button>
            <button
              type="button"
              onClick={onOpenRewards}
              className="min-h-[44px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 hover:bg-[var(--amber-tint)] text-xs font-medium text-[var(--ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E8B64C]" />
              <span>{t.extras.orbThemes}</span>
            </button>
          </div>

          {/* Fixed Bills & Autopay Row */}
          <button
            type="button"
            onClick={onOpenBills}
            data-testid="settings-fixed-bills-row"
            className="w-full min-h-[52px] px-4 py-2.5 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 hover:bg-[var(--sage-100)]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[var(--sage-100)] text-[var(--teal-900)] dark:text-[var(--sage-300)] flex items-center justify-center shrink-0">
                <CalendarClock className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--ink)] truncate">
                  {t.extras.fixedBills}
                </p>
                <p className="text-[11px] text-[var(--muted)] truncate">
                  {workspace.recurring.filter((r) => r.type === 'expense' && r.autopayEnabled).length}{' '}
                  autopay active · Edit amount & due day
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--muted)] shrink-0" />
          </button>

          {/* Security: Change PIN / Re-register biometric */}
          <button
            type="button"
            onClick={onOpenAppLock}
            className="w-full min-h-[52px] px-4 py-2.5 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 hover:bg-[var(--sage-100)]/45 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[var(--sage-100)] text-[var(--teal-900)] dark:text-[var(--sage-300)] flex items-center justify-center shrink-0">
                <Lock className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--ink)] truncate">
                  {t.settings.changePinBiometric}
                </p>
                <p className="text-[11px] text-[var(--muted)] truncate">
                  {lockActive
                    ? appLockConfig.biometricEnabled && appLockConfig.pinHash
                      ? 'Biometric + 4-digit PIN · Auto-locks after 2 min'
                      : appLockConfig.biometricEnabled
                        ? 'Biometric active · Auto-locks after 2 min'
                        : '4-digit PIN active · Auto-locks after 2 min'
                    : 'Off · Tap to set a 4-digit PIN or biometric'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)]">
                {lockActive ? t.settings.appLockOn : t.settings.appLockOff}
              </span>
              <ChevronRight className="w-4 h-4 text-[var(--muted)]" />
            </div>
          </button>

          {/* Simulate Demo Events */}
          <div className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3 space-y-2">
            <p className="text-[11px] font-medium text-[var(--muted)] flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Simulate</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onSimulateIncomingRequest();
                  onClose();
                }}
                className="min-h-[38px] px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--sage-100)]/60 text-[11px] font-medium text-[var(--ink)] cursor-pointer"
              >
                Incoming Request
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(8);
                  onSimulateAutopayCheck();
                  onClose();
                }}
                className="min-h-[38px] px-3 rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--sage-100)]/60 text-[11px] font-medium text-[var(--ink)] cursor-pointer"
              >
                Run Autopay
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenOnboarding}
            className="w-full min-h-[44px] px-3 rounded-full bg-[var(--sage-100)] hover:opacity-90 text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{t.extras.setupWizard}</span>
          </button>
        </div>

        {/* Design Pages Quick Access */}
        {(onOpenStyleGuide || onOpenBrandStudio) && (
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--hairline-soft)]">
            {onOpenStyleGuide && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStyleGuide();
                }}
                className="min-h-[42px] px-3 rounded-full bg-[var(--sage-100)] hover:opacity-90 text-xs font-medium text-[var(--ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Style Guide</span>
              </button>
            )}
            {onOpenBrandStudio && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBrandStudio();
                }}
                className="min-h-[42px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 hover:bg-[var(--amber-tint)] text-xs font-medium text-[var(--ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Brand Studio</span>
              </button>
            )}
          </div>
        )}

        {/* Cloud Persistence & Reset Demo */}
        <div className="pt-4 border-t border-[var(--hairline-soft)] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--muted)]">{t.settings.cloudSync}</span>
            <span className="text-xs font-mono text-[var(--ink)]">
              {authUserEmail ? authUserEmail : 'Local storage'}
            </span>
          </div>

          {authUserEmail ? (
            <button
              type="button"
              onClick={onGoogleSignOut}
              disabled={cloudBusy}
              className="w-full min-h-[44px] rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-xs font-medium text-[var(--ink)] flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.settings.signOut}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={cloudBusy}
              className="w-full min-h-[44px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] text-white text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <Cloud className="w-4 h-4" />
              <span>{t.settings.signInGoogle}</span>
            </button>
          )}

          {/* Workspace Mode Switcher: Switch to demo data / Start over fresh */}
          <div className="pt-2 border-t border-[var(--hairline-soft)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--muted)]">
                {isHi ? 'Workspace mode' : 'Workspace mode'}
              </span>
              <span
                data-testid="settings-current-mode"
                className="text-xs font-mono text-[var(--ink)]"
              >
                {isFreshMode
                  ? isHi
                    ? 'Fresh workspace'
                    : 'Fresh workspace'
                  : isHi
                    ? 'Demo · Maya'
                    : 'Demo · Maya'}
              </span>
            </div>

            {!confirmModeAction ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="settings-switch-demo-btn"
                  onClick={() => {
                    triggerHaptic(8);
                    setConfirmModeAction('demo');
                  }}
                  className="min-h-[44px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 hover:bg-[var(--sage-100)]/50 text-xs font-medium text-[var(--ink)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5 text-[var(--teal-900)] dark:text-[var(--sage-300)] shrink-0" />
                  <span className="truncate">
                    {isFreshMode
                      ? isHi
                        ? 'Switch to demo data'
                        : 'Switch to demo data'
                      : isHi
                        ? 'Reset demo data'
                        : 'Switch to demo data'}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="settings-start-fresh-btn"
                  onClick={() => {
                    triggerHaptic(8);
                    setConfirmModeAction('fresh');
                  }}
                  className="min-h-[44px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 hover:bg-[var(--coral-tint)] hover:text-[var(--coral-ink)] text-xs font-medium text-[var(--ink)] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">
                    {isHi ? 'Start over fresh' : 'Start over fresh'}
                  </span>
                </button>
              </div>
            ) : (
              <div
                role="alertdialog"
                aria-label={
                  confirmModeAction === 'fresh'
                    ? 'Confirm starting over fresh'
                    : 'Confirm switching to demo data'
                }
                data-testid="settings-mode-confirm-box"
                className="rounded-2xl bg-[var(--coral-tint)] border border-[var(--coral)]/30 p-3.5 space-y-2.5"
              >
                <p className="text-xs font-medium text-[var(--coral-ink)] leading-snug">
                  {confirmModeAction === 'fresh'
                    ? isHi
                      ? 'Saara current data clear hoga aur ek clean empty workspace ke saath setup shuru hoga. Continue?'
                      : 'Clear current data and start over with a genuinely empty workspace and setup wizard?'
                    : isHi
                      ? 'Current workspace replace hoke Maya ka full demo data load ho jayega. Continue?'
                      : "Replace current workspace with Maya's full seeded demo data?"}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmModeAction(null)}
                    className="flex-1 min-h-[38px] rounded-full bg-[var(--surface-sheet)] text-xs font-medium text-[var(--ink)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="settings-mode-confirm-btn"
                    onClick={() => {
                      triggerHaptic([12, 24, 12]);
                      const action = confirmModeAction;
                      setConfirmModeAction(null);
                      onClose();
                      if (action === 'fresh') {
                        onStartOverFresh();
                      } else {
                        if (isFreshMode) {
                          onSwitchToDemo();
                        } else {
                          onResetWorkspace();
                        }
                      }
                    }}
                    className="flex-1 min-h-[38px] rounded-full bg-[var(--coral)] text-white text-xs font-semibold cursor-pointer"
                  >
                    {confirmModeAction === 'fresh' ? 'Start fresh' : 'Load demo data'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1 text-[11px] text-center text-[var(--muted)]">
            <p>{t.coach.disclaimer}</p>
            <p>
              {isFreshMode
                ? 'Local campus budget tracker · Not linked to a real bank.'
                : 'Demo data. Not a real financial app.'}
            </p>
          </div>
        </div>
      </div>
    </SheetFrame>
  );
};
