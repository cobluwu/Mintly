import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Fingerprint, KeyRound, Lock, ShieldCheck, Unlock, X } from 'lucide-react';
import type { LanguageCode } from '../shared/types';
import {
  DEFAULT_APP_LOCK_CONFIG,
  createPinRecord,
  isAppLockActive,
  isPlatformAuthenticatorAvailable,
  isValidPin,
  isWebAuthnSupported,
  registerBiometricCredential,
  verifyPin,
  type AppLockConfig,
} from '../lib/appLock';
import { SPRING_BOUNCY, triggerHaptic } from '../shared/motion';

interface AppLockSetupSheetProps {
  open: boolean;
  config: AppLockConfig;
  displayName: string;
  language: LanguageCode;
  onSaveConfig: (next: AppLockConfig) => void;
  onLockNow: () => void;
  onClose: () => void;
}

export const AppLockSetupSheet: React.FC<AppLockSetupSheetProps> = ({
  open,
  config,
  displayName,
  language,
  onSaveConfig,
  onLockNow,
  onClose,
}) => {
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [savingPin, setSavingPin] = useState(false);

  const isHinglish = language === 'hinglish';
  const hasExistingPin = Boolean(config.pinHash && config.pinSalt);
  const lockActive = isAppLockActive(config);

  useEffect(() => {
    if (!open) return;
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setStatusMsg(null);
    setErrorMsg(null);
    let mounted = true;
    void isPlatformAuthenticatorAvailable().then((avail) => {
      if (mounted) setBioAvailable(avail);
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      mounted = false;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const sanitizePinInput = (raw: string) => raw.replace(/\D/g, '').slice(0, 4);

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (hasExistingPin) {
      const validCurrent = await verifyPin(currentPin, config);
      if (!validCurrent) {
        setErrorMsg(
          isHinglish ? 'Current 4-digit PIN sahi nahi hai.' : 'Current 4-digit PIN is incorrect.'
        );
        return;
      }
    }

    if (!isValidPin(newPin)) {
      setErrorMsg(
        isHinglish ? 'Naya PIN exactly 4 digits ka hona chahiye.' : 'New PIN must be exactly 4 digits.'
      );
      return;
    }

    if (newPin !== confirmPin) {
      setErrorMsg(
        isHinglish ? 'Dono PIN match nahi ho rahe.' : 'PIN confirmation does not match.'
      );
      return;
    }

    setSavingPin(true);
    try {
      const { pinHash, pinSalt } = await createPinRecord(newPin);
      const next: AppLockConfig = {
        ...config,
        enabled: true,
        pinHash,
        pinSalt,
        updatedAtIso: new Date().toISOString(),
      };
      onSaveConfig(next);
      triggerHaptic(12);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setStatusMsg(
        hasExistingPin
          ? isHinglish
            ? '4-digit PIN update ho gaya.'
            : '4-digit PIN updated.'
          : isHinglish
            ? 'App Lock ON ho gaya — app kholne par aur 2 min background ke baad lock lagega.'
            : 'App Lock enabled — locks on open and after 2 min in the background.'
      );
    } finally {
      setSavingPin(false);
    }
  };

  const handleRegisterBiometric = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBioBusy(true);
    const res = await registerBiometricCredential(displayName);
    setBioBusy(false);

    if (!res.ok || !res.credentialId) {
      setErrorMsg(res.reason || 'Could not register biometric unlock.');
      return;
    }

    const next: AppLockConfig = {
      ...config,
      enabled: true,
      biometricEnabled: true,
      biometricCredentialId: res.credentialId,
      biometricLabel: 'Device Biometric',
      updatedAtIso: new Date().toISOString(),
    };
    onSaveConfig(next);
    triggerHaptic(12);
    setStatusMsg(
      isHinglish
        ? 'Biometric unlock register ho gaya!'
        : 'Biometric unlock registered!'
    );
  };

  const handleDisableLock = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (hasExistingPin && currentPin) {
      const valid = await verifyPin(currentPin, config);
      if (!valid) {
        setErrorMsg(
          isHinglish
            ? 'App Lock band karne ke liye apna current PIN upar daalo.'
            : 'Enter your current PIN above to disable App Lock.'
        );
        return;
      }
    } else if (hasExistingPin && !currentPin) {
      setErrorMsg(
        isHinglish
          ? 'App Lock band karne ke liye apna current PIN daalo.'
          : 'Enter your current PIN above first to turn off App Lock.'
      );
      return;
    }

    onSaveConfig({
      ...DEFAULT_APP_LOCK_CONFIG,
      updatedAtIso: new Date().toISOString(),
    });
    triggerHaptic(8);
    setCurrentPin('');
    setStatusMsg(isHinglish ? 'App Lock band kar diya gaya.' : 'App Lock turned off.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isHinglish ? 'App Lock Settings' : 'App Lock Security'}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#0E2B2B]/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        transition={SPRING_BOUNCY}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[430px] rounded-t-[32px] sm:rounded-[32px] bg-[var(--surface-sheet)] border border-[var(--white-border)] shadow-[0_24px_60px_rgba(14,43,43,0.24)] p-6 space-y-5 max-h-[88vh] overflow-y-auto text-[var(--ink)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-[var(--sage-100)] text-[var(--teal-900)] dark:text-[var(--sage-300)] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-lg font-medium tracking-[-0.02em] text-[var(--ink)]">
                {isHinglish ? 'App Lock & Biometrics' : 'App Lock & Biometrics'}
              </h2>
              <p className="text-[11px] text-[var(--muted)]">
                {lockActive
                  ? isHinglish
                    ? 'Active · App open aur 2 min background par lock'
                    : 'Active · Locks on open and after 2 min in background'
                  : isHinglish
                    ? 'Abhi off hai · 4-digit PIN ya biometrics set karo'
                    : 'Currently off · Add a 4-digit PIN or biometric lock'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close App Lock settings"
            className="w-9 h-9 rounded-full bg-[var(--surface-track)] hover:opacity-85 text-[var(--ink)] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Biometric Card */}
        <div className="rounded-[22px] bg-[var(--surface-l2)] border border-[var(--ink)]/10 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Fingerprint className="w-4 h-4 text-[var(--teal-900)] dark:text-[var(--sage-300)] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-medium text-[var(--ink)]">
                  {isHinglish ? 'Face ID / Fingerprint / Passkey' : 'Face ID / Fingerprint / Windows Hello'}
                </p>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  {config.biometricEnabled
                    ? isHinglish
                      ? 'Biometric registered hai · Primary unlock method'
                      : 'Biometric registered · Primary unlock method'
                    : bioAvailable
                      ? isHinglish
                        ? 'Device biometrics ready hai'
                        : 'Platform authenticator detected on this device'
                      : isWebAuthnSupported()
                        ? isHinglish
                          ? 'WebAuthn available hai; PIN fallback bhi set rakho'
                          : 'WebAuthn supported; keep a 4-digit PIN as fallback'
                        : isHinglish
                          ? 'Is browser mein biometrics unavailable hai — 4-digit PIN use karo'
                          : 'Not available in this browser — use 4-digit PIN fallback'}
                </p>
              </div>
            </div>
            {config.biometricEnabled && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] shrink-0">
                <Check className="w-3.5 h-3.5" />
                <span>{isHinglish ? 'Active' : 'Ready'}</span>
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={bioBusy || !isWebAuthnSupported()}
            onClick={() => void handleRegisterBiometric()}
            className="w-full min-h-[44px] rounded-full bg-[var(--sage-100)] hover:opacity-90 disabled:opacity-50 text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Fingerprint className="w-3.5 h-3.5" />
            <span>
              {bioBusy
                ? isHinglish
                  ? 'Register ho raha hai…'
                  : 'Registering…'
                : config.biometricEnabled
                  ? isHinglish
                    ? 'Biometric Re-register karo'
                    : 'Re-register Biometric'
                  : isHinglish
                    ? 'Biometric Register karo'
                    : 'Register Biometric'}
            </span>
          </button>
        </div>

        {/* 4-Digit PIN Form */}
        <form onSubmit={(e) => void handleSavePin(e)} className="space-y-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[var(--muted)]" />
            <p className="text-xs font-medium text-[var(--muted)]">
              {hasExistingPin
                ? isHinglish
                  ? '4-Digit PIN Badlo'
                  : 'Change 4-Digit PIN'
                : isHinglish
                  ? '4-Digit Fallback PIN Set Karo'
                  : 'Set 4-Digit Fallback PIN'}
            </p>
          </div>

          {hasExistingPin && (
            <label className="block space-y-1">
              <span className="text-xs text-[var(--muted)]">
                {isHinglish ? 'Current PIN' : 'Current PIN'}
              </span>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                placeholder="••••"
                value={currentPin}
                onChange={(e) => setCurrentPin(sanitizePinInput(e.target.value))}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 font-mono text-base tracking-[0.4em] text-[var(--ink)]"
              />
            </label>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <label className="block space-y-1">
              <span className="text-xs text-[var(--muted)]">
                {isHinglish ? 'Naya PIN' : 'New PIN'}
              </span>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                placeholder="••••"
                value={newPin}
                onChange={(e) => setNewPin(sanitizePinInput(e.target.value))}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 font-mono text-base tracking-[0.4em] text-[var(--ink)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs text-[var(--muted)]">
                {isHinglish ? 'Confirm PIN' : 'Confirm PIN'}
              </span>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                placeholder="••••"
                value={confirmPin}
                onChange={(e) => setConfirmPin(sanitizePinInput(e.target.value))}
                className="w-full min-h-[44px] px-4 rounded-2xl bg-[var(--surface-l2)] border border-[var(--ink)]/12 font-mono text-base tracking-[0.4em] text-[var(--ink)]"
              />
            </label>
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="text-xs text-[var(--coral-ink)] bg-[var(--coral-tint)] rounded-2xl px-3.5 py-2"
            >
              {errorMsg}
            </p>
          )}

          {statusMsg && (
            <p
              role="status"
              className="text-xs text-[var(--teal-900)] dark:text-[var(--sage-300)] bg-[var(--sage-100)] rounded-2xl px-3.5 py-2"
            >
              {statusMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={savingPin}
            className="w-full min-h-[48px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] disabled:opacity-60 text-white text-sm font-medium cursor-pointer transition-colors"
          >
            {savingPin
              ? isHinglish
                ? 'Save ho raha hai…'
                : 'Saving…'
              : hasExistingPin
                ? isHinglish
                  ? 'PIN Update Karo'
                  : 'Update 4-Digit PIN'
                : isHinglish
                  ? 'PIN Save Karo & Lock Enable Karo'
                  : 'Save PIN & Enable Lock'}
          </button>
        </form>

        {/* Active Lock Actions */}
        {lockActive && (
          <div className="pt-3 border-t border-[var(--hairline-soft)] grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onLockNow();
              }}
              className="min-h-[44px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--ink)]/12 text-xs font-medium text-[var(--ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{isHinglish ? 'Abhi Lock Karo' : 'Lock Now'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleDisableLock()}
              className="min-h-[44px] px-3 rounded-full bg-transparent hover:bg-[var(--coral-tint)] text-xs font-medium text-[var(--muted)] hover:text-[var(--coral-ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>{isHinglish ? 'Lock Band Karo' : 'Turn Off Lock'}</span>
            </button>
          </div>
        )}

        <p className="text-[11px] text-center text-[var(--muted)]">
          {isHinglish
            ? 'Demo-grade client-side lock hai; PIN hash localStorage mein save hota hai.'
            : 'Demo-grade client-side lock; PIN hash is stored in localStorage.'}
        </p>
      </motion.div>
    </div>
  );
};
