import React, { createContext, useContext, useEffect, useMemo, useReducer } from 'react';
import type {
  AllowanceRunwaySummary,
  BudgetStatus,
  ContextualNudge,
  IncomeSource,
  MintlyWorkspaceState,
  MochiOrbThemeId,
  MonthlyMoneyReport,
  PaymentMode,
  RecurringRule,
  SavingsVault,
  SpendingCategory,
  SplitMode,
  StayType,
  Transaction,
  UserProfile,
} from '../shared/types';
import {
  computeAllowanceRunway,
  computeBudgetStatuses,
  computeContextualNudges,
  computeMonthlyMoneyReport,
  computeRoundUpPaise,
  computeTotalBalanceCents,
  mergeIdempotentTransactions,
  validateWorkspaceInvariants,
  verifyMonthlySpendSanity,
  type WorkspaceInvariantReport,
} from '../shared/finance';
import { createInitialSeedState } from '../shared/seed';
import {
  loadLocalWorkspace,
  resetLocalWorkspace,
  resetToFreshWorkspace,
  sanitizeWorkspaceState,
  saveLocalWorkspace,
} from './storage';
import { reconcileImportedTransactionsWithPendingCredits } from './myQr';
import type { OnboardingWizardPayload } from './onboardingWizard';
import { buildNewExpenseCircle, type CreateCirclePayload } from './circles';

export type MintlyStoreAction =
  | { type: 'HYDRATE'; payload: MintlyWorkspaceState }
  | {
      type: 'ADD_TRANSACTION';
      payload: {
        txType: 'expense' | 'income';
        accountId: string;
        amountCents: number;
        category: SpendingCategory;
        merchant: string;
        note?: string;
        paymentMode?: PaymentMode;
        upiRef?: string;
        paidToUpiId?: string;
        incomeSource?: IncomeSource;
        initialStatus?: 'pending' | 'posted';
        txId?: string;
      };
    }
  | {
      type: 'UPSERT_PENDING_INCOMING';
      payload: {
        txId: string;
        accountId: string;
        amountCents: number;
        merchant: string;
        note?: string;
        paidToUpiId?: string;
      };
    }
  | { type: 'VERIFY_TRANSACTION'; txId: string; upiRef?: string }
  | { type: 'REVERSE_TRANSACTION'; txId: string }
  | {
      type: 'UPDATE_TRANSACTION_CATEGORY';
      txId: string;
      category: SpendingCategory;
    }
  | {
      type: 'UPDATE_TRANSACTION_NOTE';
      txId: string;
      note: string;
    }
  | { type: 'IMPORT_TRANSACTIONS'; transactions: Transaction[] }
  | {
      type: 'UPDATE_RECURRING_RULE';
      ruleId: string;
      patch: Partial<Pick<RecurringRule, 'amountCents' | 'dayOfMonth' | 'autopayEnabled' | 'nextDueIso' | 'active'>>;
    }
  | {
      type: 'APPLY_AUTOPAY_BATCH';
      updatedRecurring: RecurringRule[];
      postedTransactions: Transaction[];
      accountDebits: Record<string, number>;
    }
  | { type: 'TOGGLE_ACCOUNT_FREEZE'; accountId: string }
  | { type: 'SET_ACCOUNT_LIMIT'; accountId: string; dailyLimitCents: number }
  | { type: 'RESTORE_SNAPSHOT'; snapshot: MintlyWorkspaceState }
  | { type: 'DISMISS_PENDING_TRANSACTION'; txId: string }
  | { type: 'UPDATE_BUDGET_LIMIT'; budgetId: string; limitCents: number }
  | { type: 'CLEAR_VAULT_SAVINGS'; vaultId: string; accountId: string }
  | {
      type: 'CONTRIBUTE_VAULT';
      vaultId: string;
      accountId: string;
      amountCents: number;
      note?: string;
    }
  | {
      type: 'TOGGLE_ROUND_UPS';
      enabled: boolean;
      targetVaultId?: string;
    }
  | {
      type: 'CREATE_CIRCLE';
      payload: CreateCirclePayload;
    }
  | {
      type: 'ADD_CIRCLE_EXPENSE';
      circleId: string;
      title: string;
      amountCents: number;
      paidByMemberId: string;
      splitBetweenIds: string[];
      splitMode?: SplitMode;
      customSplits?: Record<string, number>;
    }
  | {
      type: 'SETTLE_CIRCLE_TRANSFER';
      circleId: string;
      fromMemberId: string;
      toMemberId: string;
      amountCents: number;
      upiRef?: string;
      accountId?: string;
      upiApp?: string;
    }
  | { type: 'UPDATE_PROFILE'; patch: Partial<UserProfile> }
  | {
      type: 'APPLY_ONBOARDING';
      payload: OnboardingWizardPayload;
    }
  | { type: 'SKIP_ONBOARDING' }
  | {
      type: 'UNLOCK_REWARD';
      itemId: string;
      costCoins: number;
      equip?: boolean;
    }
  | { type: 'RESET_DEMO' };

function make12DigitUpiRef(): string {
  const rand = Math.floor(100000000000 + Math.random() * 899999999999);
  return String(rand);
}

export function mintlyWorkspaceReducer(
  state: MintlyWorkspaceState,
  action: MintlyStoreAction
): MintlyWorkspaceState {
  const nowIso = new Date().toISOString();

  switch (action.type) {
    case 'HYDRATE':
      return sanitizeWorkspaceState(action.payload, state);

    case 'RESTORE_SNAPSHOT':
      return action.snapshot;

    case 'RESET_DEMO':
      return createInitialSeedState(nowIso, state.profile.uid);

    case 'ADD_TRANSACTION': {
      const {
        txType,
        accountId,
        amountCents,
        category,
        merchant,
        note,
        paymentMode,
        upiRef,
        paidToUpiId,
        incomeSource,
        initialStatus,
        txId,
      } = action.payload;

      const roundUpConfig = state.roundUp;
      const roundUpPaise =
        txType === 'expense' && roundUpConfig?.enabled
          ? computeRoundUpPaise(amountCents)
          : 0;

      const newTx: Transaction = {
        id: txId || `tx_${Date.now()}`,
        ownerId: state.profile.uid,
        accountId,
        type: txType,
        status: initialStatus ?? 'posted',
        amountCents,
        currency: 'INR',
        category,
        merchant: merchant.trim(),
        note: note?.trim() || undefined,
        paymentMode: paymentMode ?? (txType === 'income' ? 'bank' : 'upi'),
        upiRef:
          upiRef ??
          (paymentMode === 'upi' || paymentMode === 'upi_lite'
            ? make12DigitUpiRef()
            : undefined),
        paidToUpiId,
        incomeSource,
        roundUpPaise: roundUpPaise > 0 ? roundUpPaise : undefined,
        occurredAtUtc: nowIso,
        idempotencyKey: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };

      const isPendingIncoming = txType === 'income' && (initialStatus ?? 'posted') === 'pending';
      const totalDebitFromAccount =
        txType === 'expense' ? amountCents + roundUpPaise : 0;

      const nextAccounts = state.accounts.map((acc) => {
        if (acc.id !== accountId || isPendingIncoming) return acc;
        const delta = txType === 'income' ? amountCents : -totalDebitFromAccount;
        return {
          ...acc,
          balanceCents: Math.max(0, acc.balanceCents + delta),
          lastSyncedIso: nowIso,
        };
      });

      let nextVaults = state.vaults;
      let nextRoundUp = roundUpConfig;
      if (roundUpPaise > 0 && roundUpConfig?.targetVaultId) {
        nextVaults = state.vaults.map((v) =>
          v.id === roundUpConfig.targetVaultId
            ? {
                ...v,
                savedCents: v.savedCents + roundUpPaise,
                contributions: [
                  {
                    id: `vc_ru_${Date.now()}`,
                    amountCents: roundUpPaise,
                    currency: 'INR',
                    occurredAtUtc: nowIso,
                    note: `Round-up from ${merchant.trim()}`,
                  },
                  ...v.contributions,
                ],
              }
            : v
        );
        nextRoundUp = {
          ...roundUpConfig,
          monthlySavedCents: roundUpConfig.monthlySavedCents + roundUpPaise,
        };
      }

      const prevRewards = state.rewards ?? {
        coins: 0,
        streakDays: 1,
        unlockedItemIds: ['mint'],
        equippedThemeId: 'mint' as MochiOrbThemeId,
      };

      return {
        ...state,
        accounts: nextAccounts,
        transactions: [newTx, ...state.transactions],
        vaults: nextVaults,
        roundUp: nextRoundUp,
        rewards: {
          ...prevRewards,
          coins: prevRewards.coins + 10,
        },
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            action: txType === 'income' ? 'INCOME_LOGGED' : 'EXPENSE_LOGGED',
            detail: `${merchant} (${amountCents} paise)`,
            occurredAtUtc: nowIso,
          },
          ...state.auditLogs.slice(0, 24),
        ],
      };
    }

    case 'UPSERT_PENDING_INCOMING': {
      const { txId, accountId, amountCents, merchant, note, paidToUpiId } = action.payload;
      if (!Number.isInteger(amountCents) || amountCents <= 0) return state;

      const cleanMerchant = merchant.trim() || 'My QR Collect';
      const cleanNote = note?.trim() || undefined;
      const existing = state.transactions.find((tx) => tx.id === txId);

      if (existing) {
        if (existing.status !== 'pending' || existing.type !== 'income') return state;
        return {
          ...state,
          transactions: state.transactions.map((tx) =>
            tx.id === txId
              ? {
                  ...tx,
                  accountId,
                  amountCents,
                  merchant: cleanMerchant,
                  note: cleanNote,
                  paidToUpiId: paidToUpiId ?? tx.paidToUpiId,
                }
              : tx
          ),
        };
      }

      const pendingTx: Transaction = {
        id: txId,
        ownerId: state.profile.uid,
        accountId,
        type: 'income',
        status: 'pending',
        amountCents,
        currency: 'INR',
        category: 'income',
        merchant: cleanMerchant,
        note: cleanNote,
        paymentMode: 'upi',
        paidToUpiId,
        occurredAtUtc: nowIso,
        idempotencyKey: `myqr-${txId}`,
      };

      return {
        ...state,
        transactions: [pendingTx, ...state.transactions],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            action: 'MY_QR_PENDING_CREATED',
            detail: `Pending incoming ${cleanMerchant} (${amountCents} paise)`,
            occurredAtUtc: nowIso,
          },
          ...state.auditLogs.slice(0, 24),
        ],
      };
    }

    case 'VERIFY_TRANSACTION': {
      const target = state.transactions.find((tx) => tx.id === action.txId);
      if (!target || target.status !== 'pending') return state;

      // Pending incoming QR payments credit the destination account balance upon verification.
      const nextAccounts =
        target.type === 'income'
          ? state.accounts.map((acc) =>
              acc.id === target.accountId
                ? {
                    ...acc,
                    balanceCents: Math.max(0, acc.balanceCents + target.amountCents),
                    lastSyncedIso: nowIso,
                  }
                : acc
            )
          : state.accounts;

      return {
        ...state,
        accounts: nextAccounts,
        transactions: state.transactions.map((tx) =>
          tx.id === action.txId
            ? {
                ...tx,
                status: 'posted',
                upiRef: action.upiRef || tx.upiRef || make12DigitUpiRef(),
              }
            : tx
        ),
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            action: target.type === 'income' ? 'MY_QR_RECEIVED_VERIFIED' : 'SCAN_PAY_VERIFIED',
            detail: `Verified ${target.merchant} (${target.amountCents} paise)`,
            occurredAtUtc: nowIso,
          },
          ...state.auditLogs.slice(0, 24),
        ],
      };
    }

    case 'REVERSE_TRANSACTION': {
      const target = state.transactions.find((tx) => tx.id === action.txId);
      if (!target || (target.status !== 'posted' && target.status !== 'pending')) return state;
      const refundTotal = target.amountCents + (target.roundUpPaise ?? 0);
      const wasUncreditedPendingIncome =
        target.type === 'income' && target.status === 'pending';

      return {
        ...state,
        transactions: state.transactions.map((tx) =>
          tx.id === action.txId ? { ...tx, status: 'reversed' } : tx
        ),
        accounts: state.accounts.map((acc) => {
          if (acc.id !== target.accountId || wasUncreditedPendingIncome) return acc;
          const delta = target.type === 'expense' ? refundTotal : -target.amountCents;
          return {
            ...acc,
            balanceCents: Math.max(0, acc.balanceCents + delta),
            lastSyncedIso: nowIso,
          };
        }),
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            action: 'TRANSACTION_REVERSED',
            detail: `Reversed ${target.merchant}`,
            occurredAtUtc: nowIso,
          },
          ...state.auditLogs.slice(0, 24),
        ],
      };
    }

    case 'DISMISS_PENDING_TRANSACTION': {
      const target = state.transactions.find((tx) => tx.id === action.txId);
      if (!target || target.status !== 'pending') return state;
      const refundExpense = target.type === 'expense' ? target.amountCents + (target.roundUpPaise ?? 0) : 0;
      return {
        ...state,
        transactions: state.transactions.filter((tx) => tx.id !== action.txId),
        accounts:
          refundExpense > 0
            ? state.accounts.map((acc) =>
                acc.id === target.accountId
                  ? {
                      ...acc,
                      balanceCents: acc.balanceCents + refundExpense,
                      lastSyncedIso: nowIso,
                    }
                  : acc
              )
            : state.accounts,
      };
    }

    case 'UPDATE_BUDGET_LIMIT': {
      const clampedLimit = Math.max(10000, Math.round(action.limitCents));
      return {
        ...state,
        budgets: state.budgets.map((b) =>
          b.id === action.budgetId ? { ...b, limitCents: clampedLimit } : b
        ),
      };
    }

    case 'UPDATE_TRANSACTION_CATEGORY': {
      return {
        ...state,
        transactions: state.transactions.map((tx) =>
          tx.id === action.txId ? { ...tx, category: action.category } : tx
        ),
      };
    }

    case 'UPDATE_TRANSACTION_NOTE': {
      const nextNote = action.note.trim() || undefined;
      return {
        ...state,
        transactions: state.transactions.map((tx) =>
          tx.id === action.txId ? { ...tx, note: nextNote } : tx
        ),
      };
    }

    case 'IMPORT_TRANSACTIONS': {
      const { merged, verifiedPendingIds, creditedAccountDeltas } =
        reconcileImportedTransactionsWithPendingCredits(
          state.transactions,
          action.transactions
        );

      const nextAccounts =
        Object.keys(creditedAccountDeltas).length > 0
          ? state.accounts.map((acc) => {
              const credit = creditedAccountDeltas[acc.id] ?? 0;
              if (credit <= 0) return acc;
              return {
                ...acc,
                balanceCents: acc.balanceCents + credit,
                lastSyncedIso: nowIso,
              };
            })
          : state.accounts;

      return {
        ...state,
        accounts: nextAccounts,
        transactions: merged,
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            action: 'BATCH_IMPORT',
            detail:
              verifiedPendingIds.length > 0
                ? `Imported ${action.transactions.length} · verified ${verifiedPendingIds.length} pending credit(s)`
                : `Imported ${action.transactions.length} transactions`,
            occurredAtUtc: nowIso,
          },
          ...state.auditLogs.slice(0, 24),
        ],
      };
    }

    case 'UPDATE_RECURRING_RULE': {
      return {
        ...state,
        recurring: state.recurring.map((rule) =>
          rule.id === action.ruleId ? { ...rule, ...action.patch } : rule
        ),
      };
    }

    case 'APPLY_AUTOPAY_BATCH': {
      const { updatedRecurring, postedTransactions, accountDebits } = action;
      const { merged } =
        postedTransactions.length > 0
          ? mergeIdempotentTransactions(state.transactions, postedTransactions)
          : { merged: state.transactions };

      const nextAccounts =
        Object.keys(accountDebits).length > 0
          ? state.accounts.map((acc) => {
              const debit = accountDebits[acc.id] ?? 0;
              if (debit <= 0) return acc;
              return {
                ...acc,
                balanceCents: Math.max(0, acc.balanceCents - debit),
                lastSyncedIso: nowIso,
              };
            })
          : state.accounts;

      return {
        ...state,
        accounts: nextAccounts,
        transactions: merged,
        recurring: updatedRecurring,
        auditLogs:
          postedTransactions.length > 0
            ? [
                {
                  id: `aud_ap_${Date.now()}`,
                  action: 'AUTOPAY_BILLS_POSTED',
                  detail: `Auto-posted ${postedTransactions.map((t) => t.merchant).join(', ')}`,
                  occurredAtUtc: nowIso,
                },
                ...state.auditLogs.slice(0, 24),
              ]
            : state.auditLogs,
      };
    }

    case 'TOGGLE_ACCOUNT_FREEZE': {
      return {
        ...state,
        accounts: state.accounts.map((acc) =>
          acc.id === action.accountId ? { ...acc, frozen: !acc.frozen } : acc
        ),
      };
    }

    case 'SET_ACCOUNT_LIMIT': {
      return {
        ...state,
        accounts: state.accounts.map((acc) =>
          acc.id === action.accountId
            ? { ...acc, dailyLimitCents: Math.max(10000, action.dailyLimitCents) }
            : acc
        ),
      };
    }

    case 'CONTRIBUTE_VAULT': {
      const { vaultId, accountId, amountCents, note } = action;
      const targetVault = state.vaults.find((v) => v.id === vaultId);
      if (!targetVault) return state;

      const vaultTx: Transaction = {
        id: `tx_vault_${Date.now()}`,
        ownerId: state.profile.uid,
        accountId,
        type: 'transfer',
        status: 'posted',
        amountCents,
        currency: 'INR',
        category: 'savings',
        merchant: `Vault: ${targetVault.title}`,
        note: note || 'Goal transfer',
        paymentMode: 'bank',
        occurredAtUtc: nowIso,
        idempotencyKey: `vault-${vaultId}-${Date.now()}`,
      };

      const prevRewards = state.rewards ?? {
        coins: 0,
        streakDays: 1,
        unlockedItemIds: ['mint'],
        equippedThemeId: 'mint' as MochiOrbThemeId,
      };

      return {
        ...state,
        accounts: state.accounts.map((acc) =>
          acc.id === accountId
            ? {
                ...acc,
                balanceCents: Math.max(0, acc.balanceCents - amountCents),
                lastSyncedIso: nowIso,
              }
            : acc
        ),
        vaults: state.vaults.map((v) =>
          v.id === vaultId
            ? {
                ...v,
                savedCents: v.savedCents + amountCents,
                contributions: [
                  {
                    id: `vc_${Date.now()}`,
                    amountCents,
                    currency: 'INR',
                    occurredAtUtc: nowIso,
                    note: note || 'Manual boost',
                  },
                  ...v.contributions,
                ],
              }
            : v
        ),
        transactions: [vaultTx, ...state.transactions],
        rewards: {
          ...prevRewards,
          coins: prevRewards.coins + 25,
        },
      };
    }

    case 'CLEAR_VAULT_SAVINGS': {
      const targetVault = state.vaults.find((v) => v.id === action.vaultId);
      if (!targetVault || targetVault.savedCents <= 0) return state;
      const returnedCents = targetVault.savedCents;
      return {
        ...state,
        accounts: state.accounts.map((acc) =>
          acc.id === action.accountId
            ? {
                ...acc,
                balanceCents: acc.balanceCents + returnedCents,
                lastSyncedIso: nowIso,
              }
            : acc
        ),
        vaults: state.vaults.map((v) =>
          v.id === action.vaultId
            ? {
                ...v,
                savedCents: 0,
              }
            : v
        ),
      };
    }

    case 'TOGGLE_ROUND_UPS': {
      const curr = state.roundUp ?? {
        enabled: false,
        targetVaultId: state.vaults[0]?.id ?? 'vault_goa',
        monthlySavedCents: 0,
      };
      return {
        ...state,
        roundUp: {
          ...curr,
          enabled: action.enabled,
          targetVaultId: action.targetVaultId ?? curr.targetVaultId,
        },
      };
    }

    case 'CREATE_CIRCLE': {
      if (!action.payload.name.trim()) return state;
      const newCircle = buildNewExpenseCircle({
        ownerId: state.profile.uid,
        payload: action.payload,
        profile: state.profile,
        accounts: state.accounts,
        existingCircleCount: state.circles.length,
      });
      return {
        ...state,
        circles: [...state.circles, newCircle],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            action: 'CIRCLE_CREATED',
            detail: `Created circle "${newCircle.name}" with ${newCircle.members.length} members`,
            occurredAtUtc: nowIso,
          },
          ...state.auditLogs.slice(0, 24),
        ],
      };
    }

    case 'ADD_CIRCLE_EXPENSE': {
      return {
        ...state,
        circles: state.circles.map((c) =>
          c.id === action.circleId
            ? {
                ...c,
                expenses: [
                  {
                    id: `ce_${Date.now()}`,
                    title: action.title.trim(),
                    amountCents: action.amountCents,
                    currency: 'INR',
                    paidByMemberId: action.paidByMemberId,
                    splitBetweenIds: action.splitBetweenIds,
                    splitMode: action.splitMode ?? 'equal',
                    customSplits: action.customSplits,
                    occurredAtUtc: nowIso,
                  },
                  ...c.expenses,
                ],
              }
            : c
        ),
      };
    }

    case 'SETTLE_CIRCLE_TRANSFER': {
      const ref = action.upiRef || make12DigitUpiRef();
      const targetCircle = state.circles.find((c) => c.id === action.circleId);
      const fromMember = targetCircle?.members.find((m) => m.id === action.fromMemberId);
      const toMember = targetCircle?.members.find((m) => m.id === action.toMemberId);
      const selfIsPayer = Boolean(fromMember?.isSelf);
      const selfIsReceiver = Boolean(toMember?.isSelf);

      let nextAccounts = state.accounts;
      let nextTransactions = state.transactions;

      if (action.accountId && (selfIsPayer || selfIsReceiver)) {
        nextAccounts = state.accounts.map((acc) => {
          if (acc.id !== action.accountId) return acc;
          const delta = selfIsPayer ? -action.amountCents : action.amountCents;
          return {
            ...acc,
            balanceCents: Math.max(0, acc.balanceCents + delta),
            lastSyncedIso: nowIso,
          };
        });

        const settleTx: Transaction = {
          id: `tx_settle_${Date.now()}`,
          ownerId: state.profile.uid,
          accountId: action.accountId,
          type: 'transfer',
          status: 'posted',
          amountCents: action.amountCents,
          currency: 'INR',
          category: 'trips',
          merchant: selfIsPayer
            ? `UPI Settle · ${toMember?.name || 'Member'}`
            : `UPI Received · ${fromMember?.name || 'Member'}`,
          note: `${targetCircle?.name || 'Circle'}${action.upiApp ? ` via ${action.upiApp}` : ''}`,
          paymentMode: 'upi',
          upiRef: ref,
          paidToUpiId: selfIsPayer ? toMember?.upiId : fromMember?.upiId,
          occurredAtUtc: nowIso,
          idempotencyKey: `settle-${action.circleId}-${ref}`,
        };
        nextTransactions = [settleTx, ...state.transactions];
      }

      const prevRewards = state.rewards ?? {
        coins: 0,
        streakDays: 1,
        unlockedItemIds: ['mint'],
        equippedThemeId: 'mint' as MochiOrbThemeId,
      };

      return {
        ...state,
        accounts: nextAccounts,
        transactions: nextTransactions,
        circles: state.circles.map((c) =>
          c.id === action.circleId
            ? {
                ...c,
                expenses: [
                  ...c.expenses,
                  {
                    id: `ce_settle_${Date.now()}`,
                    title: `UPI Settlement (${action.upiApp ? `${action.upiApp} · ` : ''}Ref ${ref.slice(-6)})`,
                    amountCents: action.amountCents,
                    currency: 'INR',
                    paidByMemberId: action.fromMemberId,
                    splitBetweenIds: [action.toMemberId],
                    splitMode: 'equal',
                    occurredAtUtc: nowIso,
                    settledRef: ref,
                  },
                ],
              }
            : c
        ),
        rewards: {
          ...prevRewards,
          coins: prevRewards.coins + 15,
        },
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            action: 'CIRCLE_UPI_SETTLED',
            detail: `${fromMember?.name || action.fromMemberId} -> ${toMember?.name || action.toMemberId} (${action.amountCents} paise, Ref ${ref})`,
            occurredAtUtc: nowIso,
          },
          ...state.auditLogs.slice(0, 24),
        ],
      };
    }

    case 'UPDATE_PROFILE':
      return {
        ...state,
        profile: { ...state.profile, ...action.patch, currency: 'INR' },
      };

    case 'APPLY_ONBOARDING': {
      const {
        allowanceAmountCents,
        allowanceDayOfMonth,
        allowanceSource,
        stayType,
        selectedVaultKeys,
      } = action.payload;

      const today = new Date();
      const y = today.getUTCFullYear();
      const m = today.getUTCMonth();
      const nextMonth = m === 11 ? 0 : m + 1;
      const nextYear = m === 11 ? y + 1 : y;
      const nextDate = new Date(
        Date.UTC(nextYear, nextMonth, Math.min(28, Math.max(1, allowanceDayOfMonth)))
      );
      const nextAllowanceIso = nextDate.toISOString().slice(0, 10);

      const filteredRecurring = state.recurring.filter((r) => {
        if (stayType === 'home' && /mess|rent|hostel/i.test(r.title)) return false;
        return true;
      });
      if (stayType === 'pg' && !filteredRecurring.some((r) => /pg rent/i.test(r.title))) {
        filteredRecurring.unshift({
          id: 'rec_pg_rent',
          ownerId: state.profile.uid,
          title: 'PG Rent & Wi-Fi',
          type: 'expense',
          category: 'rent',
          amountCents: 650000,
          currency: 'INR',
          cadence: 'monthly',
          nextDueIso: nextAllowanceIso,
          active: true,
        });
      }

      const selectedVaults: SavingsVault[] = state.vaults.filter((v) => {
        if (selectedVaultKeys.length === 0) return true;
        if (v.goalTheme === 'laptop' && selectedVaultKeys.includes('laptop')) return true;
        if (v.goalTheme === 'trip' && selectedVaultKeys.includes('trip')) return true;
        if (v.goalTheme === 'emergency' && selectedVaultKeys.includes('emergency')) return true;
        if (v.goalTheme === 'festivals' && selectedVaultKeys.includes('festivals')) return true;
        if (v.goalTheme === 'placement' && selectedVaultKeys.includes('placement')) return true;
        return false;
      });

      return {
        ...state,
        profile: {
          ...state.profile,
          allowanceAmountCents,
          allowanceDayOfMonth,
          allowanceSource,
          stayType,
          nextAllowanceIso,
          onboardingCompleted: true,
        },
        recurring: filteredRecurring,
        vaults: selectedVaults.length > 0 ? selectedVaults : state.vaults,
      };
    }

    case 'SKIP_ONBOARDING':
      return {
        ...state,
        profile: { ...state.profile, onboardingCompleted: true },
      };

    case 'UNLOCK_REWARD': {
      const prevRewards = state.rewards ?? {
        coins: 0,
        streakDays: 1,
        unlockedItemIds: ['mint'],
        equippedThemeId: 'mint' as MochiOrbThemeId,
      };
      const alreadyUnlocked = prevRewards.unlockedItemIds.includes(action.itemId);
      if (!alreadyUnlocked && prevRewards.coins < action.costCoins) return state;

      return {
        ...state,
        rewards: {
          ...prevRewards,
          coins: alreadyUnlocked ? prevRewards.coins : prevRewards.coins - action.costCoins,
          unlockedItemIds: alreadyUnlocked
            ? prevRewards.unlockedItemIds
            : [...prevRewards.unlockedItemIds, action.itemId],
          equippedThemeId: action.equip
            ? (action.itemId as MochiOrbThemeId)
            : prevRewards.equippedThemeId,
        },
      };
    }

    default:
      return state;
  }
}

interface MintlyStoreContextValue {
  state: MintlyWorkspaceState;
  dispatch: React.Dispatch<MintlyStoreAction>;
  totalBalancePaise: number;
  runway: AllowanceRunwaySummary;
  budgets: BudgetStatus[];
  totalBudgetedPaise: number;
  totalBudgetSpentPaise: number;
  monthlyReport: MonthlyMoneyReport;
  nudges: ContextualNudge[];
  invariants: WorkspaceInvariantReport;
  resetDemoData: () => void;
  startFreshWorkspace: () => void;
}

const MintlyStoreContext = createContext<MintlyStoreContextValue | null>(null);

export const MintlyStoreProvider: React.FC<{
  children: React.ReactNode;
  persistEnabled?: boolean;
}> = ({ children, persistEnabled = true }) => {
  const [state, dispatch] = useReducer(
    mintlyWorkspaceReducer,
    persistEnabled,
    (shouldPersist) => loadLocalWorkspace({ persistIfMissing: shouldPersist })
  );

  useEffect(() => {
    if (!persistEnabled) return;
    saveLocalWorkspace(state);
  }, [persistEnabled, state]);

  const value = useMemo<MintlyStoreContextValue>(() => {
    const nowUtcIso = new Date().toISOString();
    const totalBalancePaise = computeTotalBalanceCents(state.accounts);
    const runway = computeAllowanceRunway({
      profile: state.profile,
      accounts: state.accounts,
      transactions: state.transactions,
      recurring: state.recurring,
      nowUtcIso,
    });
    const budgets = computeBudgetStatuses({
      budgets: state.budgets,
      transactions: state.transactions,
    });
    const totalBudgetedPaise = budgets.reduce((s, b) => s + b.budget.limitCents, 0);
    const totalBudgetSpentPaise = budgets.reduce((s, b) => s + b.spentCents, 0);
    const rawMonthlyReport = computeMonthlyMoneyReport(state, nowUtcIso);
    const monthlySanity = verifyMonthlySpendSanity(state.transactions, rawMonthlyReport);
    if (!monthlySanity.ok) {
      console.error('[Mintly sanity check]', monthlySanity.error);
    }
    const monthlyReport: MonthlyMoneyReport = monthlySanity.ok
      ? rawMonthlyReport
      : {
          ...rawMonthlyReport,
          totalSpentCents: monthlySanity.expectedSpentCents,
          totalIncomeCents: monthlySanity.expectedIncomeCents,
          savedCents: monthlySanity.expectedSavedCents,
        };
    const nudges = computeContextualNudges(state, runway, nowUtcIso, state.profile.language);
    const invariants = validateWorkspaceInvariants(state, nowUtcIso);

    return {
      state,
      dispatch,
      totalBalancePaise,
      runway,
      budgets,
      totalBudgetedPaise,
      totalBudgetSpentPaise,
      monthlyReport,
      nudges,
      invariants,
      resetDemoData: () => {
        const demo = resetLocalWorkspace();
        dispatch({ type: 'HYDRATE', payload: demo });
      },
      startFreshWorkspace: () => {
        const fresh = resetToFreshWorkspace();
        dispatch({ type: 'HYDRATE', payload: fresh });
      },
    };
  }, [state]);

  return (
    <MintlyStoreContext.Provider value={value}>
      {children}
    </MintlyStoreContext.Provider>
  );
};

export function useMintlyStore(): MintlyStoreContextValue {
  const ctx = useContext(MintlyStoreContext);
  if (!ctx) {
    throw new Error('useMintlyStore must be used inside MintlyStoreProvider');
  }
  return ctx;
}
