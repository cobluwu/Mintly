import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  Calendar,
  Check,
  Fingerprint,
  KeyRound,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { IncomeSource, MintlyWorkspaceState, StayType } from '../shared/types';
import { fmtINR, parseAmountToCents } from '../shared/finance';
import { SPRING_BOUNCY, triggerHaptic } from '../shared/motion';
import {
  DEFAULT_APP_LOCK_CONFIG,
  createPinRecord,
  isValidPin,
  isWebAuthnSupported,
  registerBiometricCredential,
  type AppLockConfig,
} from '../lib/appLock';
import {
  ONBOARDING_VAULT_PRESETS,
  buildAllowanceSummaryLine,
  extractDayOfMonthFromIso,
  getDefaultBillsForStayType,
  getDefaultNextAllowanceDateIso,
  validateCustomVaultDraft,
  validateStep0Inputs,
  validateStep1Bills,
  validateStep2Vaults,
  validateStep3Lock,
  type OnboardingBillDraft,
  type OnboardingCustomVaultDraft,
  type OnboardingVaultKey,
  type OnboardingWizardPayload,
} from '../lib/onboardingWizard';
import { Mochi } from './brand/Mochi';

interface OnboardingModalProps {
  open: boolean;
  workspace: MintlyWorkspaceState;
  appLockConfig?: AppLockConfig;
  onSaveAppLock?: (next: AppLockConfig) => void;
  onComplete: (payload: OnboardingWizardPayload) => void;
  onSkip: () => void;
}

const ALLOWANCE_PRESETS = [800000, 1200000, 1500000, 2000000]; // ₹8k, ₹12k, ₹15k, ₹20k

const STAY_OPTIONS: Array<{
  id: StayType;
  title: string;
  titleHi: string;
  subtitle: string;
  subtitleHi: string;
}> = [
  {
    id: 'hostel',
    title: 'College Hostel',
    titleHi: 'College Hostel',
    subtitle: 'Pre-fills Hostel Mess Fee & Mobile Recharge.',
    subtitleHi: 'Hostel Mess Fee aur Mobile Recharge pehle se reserve hota hai.',
  },
  {
    id: 'pg',
    title: 'PG / Shared Flat',
    titleHi: 'PG / Shared Flat',
    subtitle: 'Pre-fills PG Rent & Wi-Fi, Utilities & Mobile.',
    subtitleHi: 'PG Rent, Utilities aur Mobile Recharge reserve hota hai.',
  },
  {
    id: 'home',
    title: 'Day Scholar (Home)',
    titleHi: 'Day Scholar (Ghar se)',
    subtitle: 'No rent or mess bills — full runway stays flexible.',
    subtitleHi: 'Koi rent/mess bill nahi — poora allowance flexible rehta hai.',
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  workspace,
  appLockConfig,
  onSaveAppLock,
  onComplete,
  onSkip,
}) => {
  const isHi = workspace.profile.language === 'hinglish';
  const isFreshMode = workspace.profile.mode === 'fresh';

  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [allowanceRaw, setAllowanceRaw] = useState(
    String(Math.round((workspace.profile.allowanceAmountCents || 1200000) / 100))
  );
  const [allowanceDateIso, setAllowanceDateIso] = useState<string>(
    workspace.profile.nextAllowanceIso || getDefaultNextAllowanceDateIso()
  );
  const [source, setSource] = useState<IncomeSource>(
    workspace.profile.allowanceSource || 'pocket_money'
  );
  const [showSecondary, setShowSecondary] = useState(false);
  const [secondarySource, setSecondarySource] = useState<IncomeSource>('scholarship');
  const [secondaryRaw, setSecondaryRaw] = useState('');
  const [startingBalanceRaw, setStartingBalanceRaw] = useState('');

  const [stayType, setStayType] = useState<StayType>(
    workspace.profile.stayType || 'hostel'
  );
  const [billsDraft, setBillsDraft] = useState<OnboardingBillDraft[]>(() =>
    getDefaultBillsForStayType(workspace.profile.stayType || 'hostel')
  );
  const [billAmountStrings, setBillAmountStrings] = useState<Record<string, string>>(() => {
    const initial = getDefaultBillsForStayType(workspace.profile.stayType || 'hostel');
    const map: Record<string, string> = {};
    for (const b of initial) map[b.id] = String(Math.round(b.amountCents / 100));
    return map;
  });

  const [selectedVaults, setSelectedVaults] = useState<OnboardingVaultKey[]>([
    'laptop',
    'trip',
    'emergency',
  ]);
  const [customVaults, setCustomVaults] = useState<OnboardingCustomVaultDraft[]>([]);
  const [addingCustomVault, setAddingCustomVault] = useState(false);
  const [customVaultTitle, setCustomVaultTitle] = useState('');
  const [customVaultTargetRaw, setCustomVaultTargetRaw] = useState('');
  const [customVaultError, setCustomVaultError] = useState<string | null>(null);

  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [bioCredentialId, setBioCredentialId] = useState<string | null>(
    appLockConfig?.biometricCredentialId ?? null
  );
  const [lockMessage, setLockMessage] = useState<string | null>(null);
  const [lockError, setLockError] = useState<string | null>(null);
  const [bioBusy, setBioBusy] = useState(false);
  const [completedPayload, setCompletedPayload] = useState<OnboardingWizardPayload | null>(null);

  const allowanceInputRef = useRef<HTMLInputElement | null>(null);
  const secondaryInputRef = useRef<HTMLInputElement | null>(null);
  const firstStayBtnRef = useRef<HTMLButtonElement | null>(null);
  const firstVaultBtnRef = useRef<HTMLButtonElement | null>(null);
  const customVaultTitleRef = useRef<HTMLInputElement | null>(null);
  const pinInputRef = useRef<HTMLInputElement | null>(null);
  const pinConfirmRef = useRef<HTMLInputElement | null>(null);
  const wasOpenRef = useRef(false);

  // Reset wizard cleanly whenever reopened
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      const initialStay = workspace.profile.stayType || 'hostel';
      const initialBills = getDefaultBillsForStayType(initialStay);
      const amtMap: Record<string, string> = {};
      for (const b of initialBills) amtMap[b.id] = String(Math.round(b.amountCents / 100));

      setStep(0);
      setDirection(1);
      setAllowanceRaw(
        String(Math.round((workspace.profile.allowanceAmountCents || 1200000) / 100))
      );
      setAllowanceDateIso(
        workspace.profile.nextAllowanceIso || getDefaultNextAllowanceDateIso()
      );
      setSource(workspace.profile.allowanceSource || 'pocket_money');
      setShowSecondary(false);
      setSecondarySource('scholarship');
      setSecondaryRaw('');
      setStartingBalanceRaw('');
      setStayType(initialStay);
      setBillsDraft(initialBills);
      setBillAmountStrings(amtMap);
      setSelectedVaults(['laptop', 'trip', 'emergency']);
      setCustomVaults([]);
      setAddingCustomVault(false);
      setCustomVaultTitle('');
      setCustomVaultTargetRaw('');
      setCustomVaultError(null);
      setPinInput('');
      setPinConfirm('');
      setBioCredentialId(appLockConfig?.biometricCredentialId ?? null);
      setLockMessage(null);
      setLockError(null);
      setCompletedPayload(null);
    }
    wasOpenRef.current = open;
  }, [open, workspace.profile, appLockConfig?.biometricCredentialId]);

  const step0Validation = useMemo(
    () =>
      validateStep0Inputs({
        allowanceRaw,
        dateIso: allowanceDateIso,
        hasSecondary: showSecondary,
        secondaryRaw,
        startingBalanceRaw,
      }),
    [allowanceRaw, allowanceDateIso, showSecondary, secondaryRaw, startingBalanceRaw]
  );

  const step1Validation = useMemo(() => validateStep1Bills(billsDraft), [billsDraft]);

  const step2Validation = useMemo(
    () => validateStep2Vaults({ selectedVaultKeys: selectedVaults, customVaults }),
    [selectedVaults, customVaults]
  );

  const step3Validation = useMemo(
    () => validateStep3Lock({ pinInput, pinConfirm }),
    [pinInput, pinConfirm]
  );

  const isCurrentStepValid =
    step === 0
      ? step0Validation.valid
      : step === 1
        ? step1Validation.valid
        : step === 2
          ? step2Validation.valid
          : step3Validation.valid;

  const canJumpToStep = (target: 0 | 1 | 2 | 3): boolean => {
    if (target <= step) return true;
    if (target >= 1 && !step0Validation.valid) return false;
    if (target >= 2 && !step1Validation.valid) return false;
    if (target >= 3 && !step2Validation.valid) return false;
    return true;
  };

  const goToStep = (next: 0 | 1 | 2 | 3) => {
    if (next === step || !canJumpToStep(next)) return;
    setDirection(next > step ? 1 : -1);
    triggerHaptic(6);
    setStep(next);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (completedPayload) {
          onComplete(completedPayload);
        } else {
          onSkip();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onSkip, onComplete, completedPayload]);

  // Autofocus primary field per step without stealing focus if user already tapped another control
  useEffect(() => {
    if (!open || completedPayload) return;
    const raf = window.requestAnimationFrame(() => {
      if (step === 0) {
        allowanceInputRef.current?.focus();
      } else if (step === 1) {
        firstStayBtnRef.current?.focus();
      } else if (step === 2) {
        firstVaultBtnRef.current?.focus();
      } else if (step === 3) {
        pinInputRef.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, step, completedPayload]);

  if (!open) return null;

  const parsedAllowanceCents = parseAmountToCents(allowanceRaw);
  const parsedSecondaryCents =
    showSecondary && secondaryRaw.trim().length > 0 ? parseAmountToCents(secondaryRaw) : null;
  const parsedStartingBalanceCents = (() => {
    if (!startingBalanceRaw.trim()) return 0;
    const cleaned = startingBalanceRaw.replace(/[₹,\s]/g, '');
    const num = Number(cleaned);
    return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) : 0;
  })();

  const liveAllowanceSummary = buildAllowanceSummaryLine({
    primaryCents: parsedAllowanceCents,
    secondaryCents: parsedSecondaryCents,
    secondarySource,
    dateIso: allowanceDateIso,
    language: workspace.profile.language,
  });

  const reservedBillsCents = billsDraft
    .filter((b) => b.enabled && b.amountCents > 0)
    .reduce((sum, b) => sum + b.amountCents, 0);

  const handleSelectStayType = (nextStay: StayType) => {
    triggerHaptic(8);
    setStayType(nextStay);
    const nextBills = getDefaultBillsForStayType(nextStay);
    setBillsDraft(nextBills);
    const nextStrings: Record<string, string> = {};
    for (const b of nextBills) {
      nextStrings[b.id] = String(Math.round(b.amountCents / 100));
    }
    setBillAmountStrings(nextStrings);
  };

  const handleBillAmountChange = (billId: string, raw: string) => {
    setBillAmountStrings((prev) => ({ ...prev, [billId]: raw }));
    const parsed = parseAmountToCents(raw);
    setBillsDraft((prev) =>
      prev.map((b) => (b.id === billId ? { ...b, amountCents: parsed ?? 0 } : b))
    );
  };

  const handleToggleBillEnabled = (billId: string) => {
    triggerHaptic(6);
    setBillsDraft((prev) =>
      prev.map((b) => (b.id === billId ? { ...b, enabled: !b.enabled } : b))
    );
  };

  const handleAddOptionalRechargeForHome = () => {
    triggerHaptic(6);
    const bill: OnboardingBillDraft = {
      id: 'rec_recharge',
      title: 'Mobile Recharge',
      category: 'subscriptions',
      amountCents: 29900,
      dayOfMonth: 18,
      enabled: true,
    };
    setBillsDraft([bill]);
    setBillAmountStrings({ [bill.id]: '299' });
  };

  const togglePresetVault = (key: OnboardingVaultKey) => {
    triggerHaptic(6);
    setSelectedVaults((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleAddCustomVault = (e?: React.FormEvent) => {
    e?.preventDefault();
    const check = validateCustomVaultDraft({
      title: customVaultTitle,
      targetRaw: customVaultTargetRaw,
    });
    if (!check.valid) {
      setCustomVaultError(check.message);
      return;
    }
    const targetCents = parseAmountToCents(customVaultTargetRaw)!;
    const nextDraft: OnboardingCustomVaultDraft = {
      id: `vault_custom_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      title: customVaultTitle.trim(),
      targetCents,
      artworkKey: 'emergency',
    };
    triggerHaptic(10);
    setCustomVaults((prev) => [...prev, nextDraft]);
    setCustomVaultTitle('');
    setCustomVaultTargetRaw('');
    setCustomVaultError(null);
    setAddingCustomVault(false);
  };

  const handleRemoveCustomVault = (id: string) => {
    triggerHaptic(6);
    setCustomVaults((prev) => prev.filter((v) => v.id !== id));
  };

  const handleRegisterOnboardingBio = async () => {
    setLockError(null);
    setLockMessage(null);
    setBioBusy(true);
    const res = await registerBiometricCredential(workspace.profile.displayName);
    setBioBusy(false);
    if (!res.ok || !res.credentialId) {
      setLockError(
        res.reason || 'Biometric setup unavailable here. You can still set a 4-digit PIN.'
      );
      return;
    }
    setBioCredentialId(res.credentialId);
    setLockMessage('Biometric unlock ready! Add a 4-digit PIN fallback below or finish.');
  };

  const handleFinish = async (skipLockStep = false) => {
    setLockError(null);
    if (!skipLockStep && onSaveAppLock) {
      const wantsPin = pinInput.length > 0 || pinConfirm.length > 0;
      if (wantsPin) {
        if (!isValidPin(pinInput)) {
          setLockError('Enter a 4-digit PIN or tap Skip lock setup.');
          return;
        }
        if (pinInput !== pinConfirm) {
          setLockError('PIN confirmation does not match.');
          return;
        }
        const { pinHash, pinSalt } = await createPinRecord(pinInput);
        onSaveAppLock({
          ...(appLockConfig ?? DEFAULT_APP_LOCK_CONFIG),
          enabled: true,
          pinHash,
          pinSalt,
          biometricEnabled: Boolean(bioCredentialId),
          biometricCredentialId: bioCredentialId,
          updatedAtIso: new Date().toISOString(),
        });
      } else if (bioCredentialId) {
        onSaveAppLock({
          ...(appLockConfig ?? DEFAULT_APP_LOCK_CONFIG),
          enabled: true,
          biometricEnabled: true,
          biometricCredentialId: bioCredentialId,
          updatedAtIso: new Date().toISOString(),
        });
      }
    }

    triggerHaptic([12, 24, 14]);
    const payload: OnboardingWizardPayload = {
      allowanceAmountCents: parsedAllowanceCents ?? 1200000,
      allowanceDateIso,
      allowanceDayOfMonth: extractDayOfMonthFromIso(allowanceDateIso),
      allowanceSource: source,
      secondaryIncomeCents: parsedSecondaryCents ?? 0,
      secondaryIncomeSource: parsedSecondaryCents ? secondarySource : undefined,
      startingBalanceCents: parsedStartingBalanceCents,
      stayType,
      fixedBills: billsDraft.filter((b) => b.enabled && b.amountCents > 0),
      selectedVaultKeys: selectedVaults,
      customVaults,
    };

    // Show the brief animated Mochi "You're all set" celebration screen before landing on Home
    setCompletedPayload(payload);
  };

  // Build selected preview items for Step 3 mini vault cards
  const selectedVaultPreviews = [
    ...ONBOARDING_VAULT_PRESETS.filter((p) => selectedVaults.includes(p.key)).map((p) => ({
      id: p.key,
      title: p.title,
      targetCents: p.targetCents,
      isCustom: false as const,
      accentBg: p.accentBg,
    })),
    ...customVaults.map((c) => ({
      id: c.id,
      title: c.title,
      targetCents: c.targetCents,
      isCustom: true as const,
      accentBg: 'from-[#14504D] to-[#6DC397]',
    })),
  ];

  // Final "You're all set" animated Mochi celebration screen
  if (completedPayload) {
    const totalMonthlyCents =
      completedPayload.allowanceAmountCents + (completedPayload.secondaryIncomeCents ?? 0);
    const activeBillsCount = completedPayload.fixedBills?.length ?? 0;
    const totalVaultsCount =
      completedPayload.selectedVaultKeys.length + (completedPayload.customVaults?.length ?? 0);

    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="You are all set"
        data-testid="onboarding-all-set-screen"
        className="fixed inset-0 z-50 bg-[#0E2B2B]/50 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <motion.div
          initial={{ y: 36, opacity: 0, scale: 0.96 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          transition={SPRING_BOUNCY}
          className="w-full max-w-[430px] rounded-t-[32px] sm:rounded-[32px] bg-[var(--surface-sheet)] border border-[var(--white-border)] shadow-[0_24px_60px_rgba(14,43,43,0.3)] px-6 py-8 text-center space-y-6 text-[var(--ink)]"
        >
          <div className="relative flex items-center justify-center pt-2">
            <motion.div
              aria-hidden="true"
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: [0.85, 1.15, 1], opacity: [0, 0.75, 0.45] }}
              transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
              className="absolute w-36 h-36 rounded-full blur-2xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(109, 195, 151, 0.65) 0%, rgba(232, 182, 76, 0.25) 65%, transparent 100%)',
              }}
            />
            <motion.div
              initial={{ scale: 0.72, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              transition={SPRING_BOUNCY}
            >
              <Mochi mood="celebrating" size={116} interactive={true} />
            </motion.div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--teal-900)] dark:text-[var(--sage-300)]">
              {isHi ? 'Setup complete' : 'Setup complete'}
            </p>
            <h2 className="font-display text-2xl sm:text-[26px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
              {isHi ? 'Sab set ho gaya!' : "You're all set"}
            </h2>
            <p className="text-sm text-[var(--muted)] leading-relaxed">
              {isHi
                ? `${fmtINR(totalMonthlyCents)}/mo · ${activeBillsCount} fixed ${activeBillsCount === 1 ? 'bill' : 'bills'} · ${totalVaultsCount} goal ${totalVaultsCount === 1 ? 'vault' : 'vaults'} ready.`
                : `${fmtINR(totalMonthlyCents)}/mo · ${activeBillsCount} fixed ${activeBillsCount === 1 ? 'bill' : 'bills'} · ${totalVaultsCount} goal ${totalVaultsCount === 1 ? 'vault' : 'vaults'} ready.`}
            </p>
          </div>

          <button
            type="button"
            data-testid="onboarding-open-app-btn"
            onClick={() => {
              triggerHaptic(12);
              onComplete(completedPayload);
            }}
            className="w-full min-h-[52px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-[var(--shadow-teal)] cursor-pointer"
          >
            <span>{isHi ? 'Mintly kholo' : 'Open Mintly'}</span>
            <ArrowRight className="w-4 h-4 text-[#A9D6B8]" />
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mintly Student Onboarding"
      data-testid="onboarding-modal"
      onClick={onSkip}
      className="fixed inset-0 z-50 bg-[#0E2B2B]/45 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        transition={SPRING_BOUNCY}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[430px] rounded-t-[32px] sm:rounded-[32px] bg-[var(--surface-sheet)] border border-[var(--white-border)] shadow-[0_24px_60px_rgba(14,43,43,0.3)] p-6 space-y-5 max-h-[92vh] overflow-y-auto text-[var(--ink)]"
      >
        {/* Top Row: Interactive Dot Progress Indicator + Skip */}
        <div className="flex items-center justify-between gap-2">
          <div
            className="flex items-center gap-1"
            role="tablist"
            aria-label={`Onboarding step ${step + 1} of 4`}
            data-testid="onboarding-progress-dots"
          >
            {([0, 1, 2, 3] as const).map((idx) => {
              const active = idx === step;
              const reachable = canJumpToStep(idx);
              return (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`Go to step ${idx + 1} of 4`}
                  data-testid={`onboarding-dot-${idx}`}
                  disabled={!reachable}
                  onClick={() => goToStep(idx)}
                  className="min-w-[28px] min-h-[28px] -mx-1 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                >
                  <span
                    className={`h-2 rounded-full transition-all duration-200 ${
                      active
                        ? 'w-6 bg-[var(--teal-900)]'
                        : idx < step
                          ? 'w-2 bg-[var(--sage-300)]'
                          : 'w-2 bg-[var(--surface-track)]'
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(6);
                onSkip();
              }}
              className="min-h-[36px] px-3 rounded-full text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-l2)] cursor-pointer"
            >
              {isHi ? 'Baad mein' : 'Skip for now'}
            </button>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Close onboarding"
              className="w-9 h-9 rounded-full bg-[var(--surface-track)] hover:opacity-85 text-[var(--ink)] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mochi Welcome Header */}
        <div className="flex items-center gap-3.5">
          <Mochi
            mood={step === 3 ? 'chill' : step === 2 ? 'celebrating' : step === 1 ? 'happy' : 'chill'}
            size={60}
            interactive={false}
          />
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--muted)]">
              {step === 3
                ? isHi
                  ? 'Step 4 of 4 · Optional'
                  : 'Step 4 of 4 · Optional'
                : `Step ${step + 1} of 4`}
            </p>
            <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-[var(--ink)]">
              {step === 0
                ? isHi
                  ? 'Monthly pocket money'
                  : 'Monthly pocket money'
                : step === 1
                  ? isHi
                    ? 'Aap kahan rehte ho?'
                    : 'Where do you stay?'
                  : step === 2
                    ? isHi
                      ? 'Goal vaults chuno'
                      : 'Pick your goal vaults'
                    : isHi
                      ? 'App Lock lagao'
                      : 'Protect with App Lock'}
            </h2>
          </div>
        </div>

        {/* Swipeable Onboarding Step Viewport */}
        <div className="overflow-x-hidden -mx-1 px-1">
          <AnimatePresence initial={false} mode="popLayout">
            {step === 0 && (
              <motion.div
                key="onb-step-0"
                data-testid="onboarding-step-0"
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.18}
                onDragEnd={(_, info) => {
                  if ((info.offset.x < -52 || info.velocity.x < -300) && step0Validation.valid) {
                    goToStep(1);
                  }
                }}
                className="space-y-3.5"
              >
                {/* Primary Monthly Allowance */}
                <div className="space-y-2">
                  <span className="text-xs font-medium text-[var(--muted)]">
                    {isHi ? 'Monthly pocket money / stipend (₹)' : 'Monthly allowance (₹)'}
                  </span>
                  <div className="grid grid-cols-4 gap-2">
                    {ALLOWANCE_PRESETS.map((paise) => {
                      const active = parsedAllowanceCents === paise;
                      return (
                        <button
                          key={paise}
                          type="button"
                          onClick={() => {
                            triggerHaptic(6);
                            setAllowanceRaw(String(paise / 100));
                          }}
                          className={`min-h-[36px] rounded-full text-xs font-mono font-medium cursor-pointer transition-colors ${
                            active
                              ? 'bg-[var(--teal-900)] text-white'
                              : 'bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-[var(--ink)]'
                          }`}
                        >
                          {fmtINR(paise)}
                        </button>
                      );
                    })}
                  </div>
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-base text-[var(--muted)]"
                    >
                      ₹
                    </span>
                    <input
                      ref={allowanceInputRef}
                      type="text"
                      inputMode="decimal"
                      enterKeyHint="next"
                      data-testid="onboarding-allowance-input"
                      aria-label="Monthly pocket money in rupees"
                      value={allowanceRaw}
                      onChange={(e) => setAllowanceRaw(e.target.value)}
                      placeholder="12000"
                      className="w-full min-h-[46px] pl-8 pr-4 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 font-mono text-base text-[var(--ink)] focus:outline-none focus:border-[var(--teal-900)]"
                    />
                  </div>
                </div>

                {/* Credit Date Picker + Primary Source */}
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[var(--muted)]">
                      {isHi ? 'Agli credit date' : 'Monthly credit date'}
                    </span>
                    <div className="relative">
                      <input
                        type="date"
                        data-testid="onboarding-date-input"
                        aria-label="Monthly credit date"
                        value={allowanceDateIso}
                        onChange={(e) => setAllowanceDateIso(e.target.value)}
                        className="w-full min-h-[44px] px-3 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 font-mono text-xs text-[var(--ink)]"
                      />
                    </div>
                  </label>

                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[var(--muted)]">
                      {isHi ? 'Main source' : 'Primary source'}
                    </span>
                    <select
                      aria-label="Primary allowance source"
                      value={source}
                      onChange={(e) => setSource(e.target.value as IncomeSource)}
                      className="w-full min-h-[44px] px-3 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-xs text-[var(--ink)]"
                    >
                      <option value="pocket_money">Pocket Money</option>
                      <option value="scholarship">Scholarship</option>
                      <option value="stipend">Internship Stipend</option>
                      <option value="tutoring">Peer Tutoring</option>
                    </select>
                  </label>
                </div>

                {/* Optional Second Source (Scholarship / Stipend) */}
                {!showSecondary ? (
                  <button
                    type="button"
                    data-testid="onboarding-add-secondary-btn"
                    onClick={() => {
                      triggerHaptic(6);
                      setShowSecondary(true);
                    }}
                    className="w-full min-h-[40px] px-3.5 rounded-2xl border border-dashed border-[var(--ink)]/18 hover:border-[var(--teal-900)]/45 hover:bg-[var(--sage-100)]/35 text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {isHi
                        ? 'Scholarship ya stipend add karo (optional)'
                        : 'Add scholarship or stipend (optional)'}
                    </span>
                  </button>
                ) : (
                  <div
                    data-testid="onboarding-secondary-card"
                    className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[var(--muted)]">
                        Second monthly source
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setShowSecondary(false);
                          setSecondaryRaw('');
                        }}
                        className="text-[11px] font-medium text-[var(--muted)] hover:text-[var(--coral-ink)] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        aria-label="Second income source"
                        value={secondarySource}
                        onChange={(e) => setSecondarySource(e.target.value as IncomeSource)}
                        className="w-full min-h-[40px] px-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--ink)]/10 text-xs text-[var(--ink)]"
                      >
                        <option value="scholarship">Scholarship</option>
                        <option value="stipend">Stipend</option>
                        <option value="tutoring">Tutoring</option>
                      </select>
                      <div className="relative">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[var(--muted)]"
                        >
                          ₹
                        </span>
                        <input
                          ref={secondaryInputRef}
                          autoFocus
                          type="text"
                          inputMode="decimal"
                          data-testid="onboarding-secondary-amount-input"
                          aria-label="Second income amount in rupees"
                          placeholder="4000"
                          value={secondaryRaw}
                          onChange={(e) => setSecondaryRaw(e.target.value)}
                          className="w-full min-h-[40px] pl-7 pr-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--ink)]/10 font-mono text-xs text-[var(--ink)]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Optional Starting Balance */}
                <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10">
                  <div className="min-w-0">
                    <span className="block text-xs font-medium text-[var(--ink)]">
                      {isHi ? 'Starting balance (optional)' : 'Starting balance (optional)'}
                    </span>
                    <span className="block text-[11px] text-[var(--muted)]">
                      {isHi ? 'Khali chhodo ₹0 se shuru karne ke liye' : 'Leave blank to start at ₹0'}
                    </span>
                  </div>
                  <div className="relative w-28 shrink-0">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[var(--muted)]"
                    >
                      ₹
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      data-testid="onboarding-starting-balance-input"
                      aria-label="Starting balance in rupees"
                      placeholder="0"
                      value={startingBalanceRaw}
                      onChange={(e) => setStartingBalanceRaw(e.target.value)}
                      className="w-full min-h-[38px] pl-7 pr-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--ink)]/12 font-mono text-xs text-right text-[var(--ink)]"
                    />
                  </div>
                </label>

                {/* Live One-Line Summary Preview */}
                <div
                  data-testid="onboarding-allowance-summary"
                  className="rounded-2xl bg-[var(--sage-100)]/70 px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)]"
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span className="tabular-nums">{liveAllowanceSummary}</span>
                </div>

                {step0Validation.message && (
                  <p role="alert" className="text-[11px] text-[var(--coral-ink)]">
                    {step0Validation.message}
                  </p>
                )}
              </motion.div>
            )}

            {step === 1 && (
              <motion.div
                key="onb-step-1"
                data-testid="onboarding-step-1"
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.18}
                onDragEnd={(_, info) => {
                  if ((info.offset.x < -52 || info.velocity.x < -300) && step1Validation.valid) {
                    goToStep(2);
                  } else if (info.offset.x > 52 || info.velocity.x > 300) {
                    goToStep(0);
                  }
                }}
                className="space-y-3"
              >
                <div className="space-y-2">
                  {STAY_OPTIONS.map((opt, idx) => {
                    const active = stayType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        ref={idx === 0 ? firstStayBtnRef : undefined}
                        type="button"
                        data-testid={`onboarding-stay-${opt.id}`}
                        aria-pressed={active}
                        onClick={() => handleSelectStayType(opt.id)}
                        className={`w-full text-left px-4 py-3 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                          active
                            ? 'bg-[var(--teal-900)] text-white border-[var(--teal-900)]'
                            : 'bg-[var(--surface-l2)] text-[var(--ink)] border-[var(--ink)]/10 hover:bg-[var(--sage-100)]/40'
                        }`}
                      >
                        <div>
                          <p className="text-sm font-medium">{isHi ? opt.titleHi : opt.title}</p>
                          <p
                            className={`text-xs mt-0.5 ${
                              active ? 'text-[#DDEFE3]' : 'text-[var(--muted)]'
                            }`}
                          >
                            {isHi ? opt.subtitleHi : opt.subtitle}
                          </p>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                            active
                              ? 'bg-[var(--sage-300)] text-[#0E2B2B]'
                              : 'bg-[var(--surface-track)] text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Inline Editable Fixed Bills Preview */}
                <div
                  data-testid="onboarding-bills-preview"
                  className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--ink)]">
                      {isHi ? 'Fixed bills preview (edit kar sakte ho)' : 'Fixed bills preview'}
                    </span>
                    <span
                      data-testid="onboarding-bills-total"
                      className="text-xs font-mono text-[var(--teal-900)] dark:text-[var(--sage-300)] tabular-nums"
                    >
                      {fmtINR(reservedBillsCents)}/mo
                    </span>
                  </div>

                  {billsDraft.length === 0 ? (
                    <div className="space-y-2 py-1">
                      <p className="text-xs text-[var(--muted)] leading-relaxed">
                        {isHi
                          ? 'Koi hostel ya PG bill nahi — poora allowance aapke daily runway ke liye khula rahega.'
                          : 'No hostel or PG bills — your full allowance stays open for daily runway.'}
                      </p>
                      <button
                        type="button"
                        onClick={handleAddOptionalRechargeForHome}
                        className="text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Mobile Recharge (₹299)</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {billsDraft.map((bill) => (
                        <div
                          key={bill.id}
                          data-testid={`onboarding-bill-row-${bill.id}`}
                          className={`flex items-center justify-between gap-2.5 py-1 transition-opacity ${
                            bill.enabled ? 'opacity-100' : 'opacity-50'
                          }`}
                        >
                          <label className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1">
                            <input
                              type="checkbox"
                              checked={bill.enabled}
                              onChange={() => handleToggleBillEnabled(bill.id)}
                              className="w-4 h-4 accent-[#0B3B3A] shrink-0"
                            />
                            <div className="min-w-0">
                              <span className="block text-xs font-medium text-[var(--ink)] truncate">
                                {bill.title}
                              </span>
                              <span className="block text-[11px] text-[var(--muted)]">
                                Day {bill.dayOfMonth}
                              </span>
                            </div>
                          </label>

                          <div className="relative w-24 shrink-0">
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-[var(--muted)]"
                            >
                              ₹
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={!bill.enabled}
                              aria-label={`${bill.title} monthly amount in rupees`}
                              data-testid={`onboarding-bill-input-${bill.id}`}
                              value={billAmountStrings[bill.id] ?? ''}
                              onChange={(e) => handleBillAmountChange(bill.id, e.target.value)}
                              className="w-full min-h-[36px] pl-6 pr-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--ink)]/12 font-mono text-xs text-right text-[var(--ink)] disabled:opacity-50"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {step1Validation.message && (
                  <p role="alert" className="text-[11px] text-[var(--coral-ink)]">
                    {step1Validation.message}
                  </p>
                )}
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="onb-step-2"
                data-testid="onboarding-step-2"
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.18}
                onDragEnd={(_, info) => {
                  if ((info.offset.x < -52 || info.velocity.x < -300) && step2Validation.valid) {
                    goToStep(3);
                  } else if (info.offset.x > 52 || info.velocity.x > 300) {
                    goToStep(1);
                  }
                }}
                className="space-y-3"
              >
                {/* Selected Mini Vault Preview Cards */}
                {selectedVaultPreviews.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
                      <span>Your vaults ({selectedVaultPreviews.length} selected)</span>
                      <span>Starts at ₹0 saved</span>
                    </div>
                    <div
                      data-testid="onboarding-vault-preview-strip"
                      className="flex gap-2 overflow-x-auto mintly-no-scrollbar pb-1"
                    >
                      {selectedVaultPreviews.map((item) => (
                        <div
                          key={item.id}
                          data-testid={`onboarding-vault-preview-${item.id}`}
                          className={`min-w-[138px] max-w-[152px] shrink-0 rounded-2xl bg-gradient-to-br ${item.accentBg} text-white p-3 space-y-2 shadow-sm`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <p className="text-xs font-semibold leading-snug line-clamp-1">
                              {item.title}
                            </p>
                            <button
                              type="button"
                              aria-label={`Remove ${item.title}`}
                              onClick={() =>
                                item.isCustom
                                  ? handleRemoveCustomVault(item.id)
                                  : togglePresetVault(item.id as OnboardingVaultKey)
                              }
                              className="w-5 h-5 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="space-y-1">
                            <p className="font-mono text-[11px] text-white/85 tabular-nums">
                              ₹0 / {fmtINR(item.targetCents)}
                            </p>
                            <div className="h-1 rounded-full bg-white/20 overflow-hidden">
                              <div className="h-full w-0 bg-[#A9D6B8]" />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Preset Goal Multi-Select List */}
                <div className="space-y-1.5">
                  {ONBOARDING_VAULT_PRESETS.map((vc, idx) => {
                    const active = selectedVaults.includes(vc.key);
                    return (
                      <button
                        key={vc.key}
                        ref={idx === 0 ? firstVaultBtnRef : undefined}
                        type="button"
                        data-testid={`onboarding-vault-option-${vc.key}`}
                        aria-pressed={active}
                        onClick={() => togglePresetVault(vc.key)}
                        className={`w-full px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[var(--sage-100)] border-[var(--teal-900)]/30 text-[var(--ink)]'
                            : 'bg-[var(--surface-l2)] border-[var(--ink)]/10 text-[var(--muted)]'
                        }`}
                      >
                        <div className="text-left">
                          <p className="text-sm font-medium text-[var(--ink)]">{vc.title}</p>
                          <p className="text-[11px] font-mono text-[var(--muted)] tabular-nums">
                            {fmtINR(vc.targetCents)} goal
                          </p>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-[var(--teal-900)] text-white'
                              : 'bg-[var(--surface-track)] text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Goal ("Add your own") */}
                {!addingCustomVault ? (
                  <button
                    type="button"
                    data-testid="onboarding-add-custom-vault-btn"
                    onClick={() => {
                      triggerHaptic(6);
                      setAddingCustomVault(true);
                      setCustomVaultError(null);
                    }}
                    className="w-full min-h-[42px] px-4 rounded-2xl border border-dashed border-[var(--ink)]/18 hover:border-[var(--teal-900)]/45 hover:bg-[var(--sage-100)]/35 text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isHi ? 'Apna custom goal add karo' : 'Add your own goal'}</span>
                  </button>
                ) : (
                  <div
                    data-testid="onboarding-custom-vault-form"
                    className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--ink)]">
                        Custom goal vault
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAddingCustomVault(false);
                          setCustomVaultError(null);
                        }}
                        className="text-[11px] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                    <div className="grid grid-cols-5 gap-2">
                      <input
                        ref={customVaultTitleRef}
                        autoFocus
                        type="text"
                        data-testid="onboarding-custom-vault-name"
                        aria-label="Custom goal name"
                        placeholder="e.g. Guitar Fund"
                        maxLength={40}
                        value={customVaultTitle}
                        onChange={(e) => {
                          setCustomVaultTitle(e.target.value);
                          setCustomVaultError(null);
                        }}
                        className="col-span-3 min-h-[40px] px-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--ink)]/12 text-xs text-[var(--ink)]"
                      />
                      <div className="col-span-2 relative">
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-[var(--muted)]"
                        >
                          ₹
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          data-testid="onboarding-custom-vault-target"
                          aria-label="Custom goal target in rupees"
                          placeholder="8500"
                          value={customVaultTargetRaw}
                          onChange={(e) => {
                            setCustomVaultTargetRaw(e.target.value);
                            setCustomVaultError(null);
                          }}
                          className="w-full min-h-[40px] pl-6 pr-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--ink)]/12 font-mono text-xs text-right text-[var(--ink)]"
                        />
                      </div>
                    </div>
                    {customVaultError && (
                      <p role="alert" className="text-[11px] text-[var(--coral-ink)]">
                        {customVaultError}
                      </p>
                    )}
                    <button
                      type="button"
                      data-testid="onboarding-custom-vault-submit"
                      onClick={() => handleAddCustomVault()}
                      className="w-full min-h-[38px] rounded-full bg-[var(--teal-900)] text-white text-xs font-medium cursor-pointer"
                    >
                      Add goal
                    </button>
                  </div>
                )}

                {customVaults.length > 0 && (
                  <div className="space-y-1">
                    {customVaults.map((cv) => (
                      <div
                        key={cv.id}
                        className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-[var(--surface-l2)] border border-[var(--ink)]/8 text-xs"
                      >
                        <span className="font-medium text-[var(--ink)] truncate">
                          {cv.title} · <span className="font-mono">{fmtINR(cv.targetCents)}</span>
                        </span>
                        <button
                          type="button"
                          aria-label={`Delete custom goal ${cv.title}`}
                          onClick={() => handleRemoveCustomVault(cv.id)}
                          className="text-[var(--muted)] hover:text-[var(--coral-ink)] p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {step2Validation.message && (
                  <p role="alert" className="text-[11px] text-[var(--coral-ink)]">
                    {step2Validation.message}
                  </p>
                )}
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="onb-step-3"
                data-testid="onboarding-step-3"
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.18}
                onDragEnd={(_, info) => {
                  if (info.offset.x > 52 || info.velocity.x > 300) {
                    goToStep(2);
                  }
                }}
                className="space-y-3.5"
              >
                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  {isHi
                    ? 'Agar koi aapka phone borrow kare toh balances aur UPI history private rakhta hai. Aap ise skip bhi kar sakte ho.'
                    : 'Keeps your balances and UPI history private if someone borrows your phone. Completely optional — skip anytime.'}
                </p>

                <button
                  type="button"
                  disabled={bioBusy || !isWebAuthnSupported()}
                  onClick={() => void handleRegisterOnboardingBio()}
                  className="w-full min-h-[46px] px-4 rounded-2xl bg-[var(--sage-100)] hover:opacity-90 disabled:opacity-50 text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {bioCredentialId ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : (
                    <Fingerprint className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {bioBusy
                      ? 'Checking device biometrics…'
                      : bioCredentialId
                        ? 'Biometric registered'
                        : 'Enable Face ID / Fingerprint'}
                  </span>
                </button>

                <div className="rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--ink)]">
                    <KeyRound className="w-3.5 h-3.5 text-[var(--muted)]" />
                    <span>4-digit PIN (optional)</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      ref={pinInputRef}
                      type="password"
                      inputMode="numeric"
                      enterKeyHint="next"
                      autoComplete="off"
                      maxLength={4}
                      aria-label="Choose 4-digit PIN"
                      placeholder="PIN (4 digits)"
                      value={pinInput}
                      onChange={(e) => {
                        setLockError(null);
                        const cleaned = e.target.value.replace(/\D/g, '').slice(0, 4);
                        setPinInput(cleaned);
                        if (cleaned.length === 4) {
                          pinConfirmRef.current?.focus();
                        }
                      }}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--ink)]/12 font-mono text-sm tracking-[0.25em] text-[var(--ink)]"
                    />
                    <input
                      ref={pinConfirmRef}
                      type="password"
                      inputMode="numeric"
                      enterKeyHint="done"
                      autoComplete="off"
                      maxLength={4}
                      aria-label="Confirm 4-digit PIN"
                      placeholder="Confirm PIN"
                      value={pinConfirm}
                      onChange={(e) => {
                        setLockError(null);
                        setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4));
                      }}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--ink)]/12 font-mono text-sm tracking-[0.25em] text-[var(--ink)]"
                    />
                  </div>
                  {step3Validation.message && !lockError && (
                    <p role="alert" className="text-[11px] text-[var(--coral-ink)]">
                      {step3Validation.message}
                    </p>
                  )}
                </div>

                {lockError && (
                  <p
                    role="alert"
                    className="text-xs text-[var(--coral-ink)] bg-[var(--coral-tint)] rounded-2xl px-3 py-2"
                  >
                    {lockError}
                  </p>
                )}

                {lockMessage && (
                  <p
                    role="status"
                    className="text-xs text-[var(--teal-900)] dark:text-[var(--sage-300)] bg-[var(--sage-100)] rounded-2xl px-3 py-2 flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>{lockMessage}</span>
                  </p>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom Navigation */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                data-testid="onboarding-back-btn"
                onClick={() => goToStep(step === 3 ? 2 : step === 2 ? 1 : 0)}
                className="min-h-[48px] px-5 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-sm font-medium text-[var(--ink)] cursor-pointer"
              >
                Back
              </button>
            )}
            <button
              type="button"
              data-testid="onboarding-next-btn"
              disabled={!isCurrentStepValid}
              onClick={() => {
                if (step < 3) {
                  goToStep(step === 0 ? 1 : step === 1 ? 2 : 3);
                } else {
                  void handleFinish(false);
                }
              }}
              className="flex-1 min-h-[48px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {step === 3 && <Sparkles className="w-4 h-4 text-[var(--sage-300)]" />}
              <span>
                {step === 3
                  ? pinInput.length === 4 || bioCredentialId
                    ? 'Save Lock & Finish'
                    : 'Finish Setup'
                  : 'Continue'}
              </span>
            </button>
          </div>

          {step === 3 && (
            <button
              type="button"
              data-testid="onboarding-skip-lock-btn"
              onClick={() => void handleFinish(true)}
              className="w-full min-h-[40px] rounded-full text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              Skip lock setup for now
            </button>
          )}
        </div>

        <p className="text-[11px] text-center text-[var(--muted)]">
          {isFreshMode
            ? 'Stored locally on your device · Edit anytime in Settings.'
            : 'Demo data. Not a real financial app.'}
        </p>
      </motion.div>
    </div>
  );
};
