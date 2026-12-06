import React, { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Delete, Fingerprint, Lock, RotateCcw, ShieldAlert } from 'lucide-react';
import type { LanguageCode } from '../shared/types';
import {
  authenticateBiometricCredential,
  verifyPin,
  type AppLockConfig,
} from '../lib/appLock';
import { SPRING_BOUNCY, triggerHaptic } from '../shared/motion';
import { Mochi } from './brand/Mochi';

interface AppLockScreenProps {
  open: boolean;
  config: AppLockConfig;
  displayName: string;
  language: LanguageCode;
  onUnlock: () => void;
  onForgotPinReset: () => void;
}

const KEYPAD_ROWS: Array<Array<string>> = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

export const AppLockScreen: React.FC<AppLockScreenProps> = ({
  open,
  config,
  displayName,
  language,
  onUnlock,
  onForgotPinReset,
}) => {
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeTick, setShakeTick] = useState(0);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [showForgotConfirm, setShowForgotConfirm] = useState(false);

  const isHinglish = language === 'hinglish';
  const hasPin = Boolean(config.pinHash && config.pinSalt);
  const hasBiometric = Boolean(config.biometricEnabled && config.biometricCredentialId);
  const isDark =
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  const handleBiometricUnlock = useCallback(async () => {
    if (!config.biometricCredentialId || biometricBusy) return;
    setBiometricBusy(true);
    setErrorMsg(null);
    triggerHaptic(10);
    const result = await authenticateBiometricCredential(config.biometricCredentialId);
    setBiometricBusy(false);
    if (result.ok) {
      triggerHaptic([8, 24, 10]);
      setPin('');
      onUnlock();
    } else if (result.reason) {
      setErrorMsg(result.reason);
    }
  }, [biometricBusy, config.biometricCredentialId, onUnlock]);

  const submitPin = useCallback(
    async (candidate: string) => {
      const ok = await verifyPin(candidate, config);
      if (ok) {
        triggerHaptic([8, 24, 10]);
        setPin('');
        setErrorMsg(null);
        onUnlock();
      } else {
        triggerHaptic([16, 30, 16]);
        setShakeTick((k) => k + 1);
        setPin('');
        setErrorMsg(
          isHinglish
            ? 'Galat PIN. Dobara try karo ya biometrics use karo.'
            : 'Incorrect PIN. Try again or use biometrics.'
        );
      }
    },
    [config, isHinglish, onUnlock]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (!hasPin || showForgotConfirm) return;
      triggerHaptic(6);
      setErrorMsg(null);
      setPin((prev) => {
        if (prev.length >= 4) return prev;
        const next = prev + digit;
        if (next.length === 4) {
          void submitPin(next);
        }
        return next;
      });
    },
    [hasPin, showForgotConfirm, submitPin]
  );

  const handleBackspace = useCallback(() => {
    if (showForgotConfirm) return;
    triggerHaptic(5);
    setErrorMsg(null);
    setPin((prev) => prev.slice(0, -1));
  }, [showForgotConfirm]);

  useEffect(() => {
    if (!open) {
      setPin('');
      setErrorMsg(null);
      setShowForgotConfirm(false);
      return;
    }

    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key >= '0' && ev.key <= '9') {
        ev.preventDefault();
        appendDigit(ev.key);
      } else if (ev.key === 'Backspace') {
        ev.preventDefault();
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [appendDigit, handleBackspace, open]);

  if (!open) return null;

  const firstName = displayName.split(' ')[0] || 'Student';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isHinglish ? 'Mintly App Lock' : 'Unlock Mintly'}
      data-testid="app-lock-screen"
      className="fixed inset-0 z-[70] mintly-atmosphere-bg/95 backdrop-blur-2xl flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        transition={SPRING_BOUNCY}
        className="w-full max-w-[420px] rounded-t-[32px] sm:rounded-[32px] bg-[var(--surface-sheet)]/90 backdrop-blur-2xl border border-[var(--white-border)] shadow-[0_24px_60px_rgba(14,43,43,0.28)] px-6 pt-5 pb-7 text-[var(--ink)] max-h-[94vh] overflow-y-auto"
      >
        {/* Drag handle accent */}
        <div
          aria-hidden="true"
          className="w-10 h-1.5 rounded-full bg-[var(--ink)]/15 mx-auto mb-4"
        />

        {/* Mochi chill mascot + welcome */}
        <div className="flex flex-col items-center text-center gap-2.5">
          <div className="relative">
            <Mochi
              mood="chill"
              size={84}
              surface={isDark ? 'dark' : 'light'}
              interactive={false}
            />
            <span
              aria-hidden="true"
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[var(--teal-900)] text-white flex items-center justify-center shadow-sm border-2 border-[var(--surface-sheet)]"
            >
              <Lock className="w-3.5 h-3.5" />
            </span>
          </div>

          <div className="space-y-0.5">
            <h1 className="font-display text-xl font-medium tracking-[-0.02em] text-[var(--ink)]">
              {isHinglish ? `Wapas aaye, ${firstName}` : `Welcome back, ${firstName}`}
            </h1>
            <p className="text-xs text-[var(--muted)]">
              {hasBiometric && hasPin
                ? isHinglish
                  ? 'Face ID, fingerprint ya apna 4-digit PIN daalo'
                  : 'Use biometrics or enter your 4-digit PIN'
                : hasBiometric
                  ? isHinglish
                    ? 'Unlock karne ke liye biometrics verify karo'
                    : 'Verify with biometrics to unlock Mintly'
                  : isHinglish
                    ? 'Mintly kholne ke liye apna 4-digit PIN daalo'
                    : 'Enter your 4-digit PIN to unlock Mintly'}
            </p>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {showForgotConfirm ? (
            <motion.div
              key="forgot-confirm"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="mt-5 rounded-[24px] bg-[var(--surface-l2)] border border-[var(--coral)]/25 p-4 space-y-3"
            >
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-full bg-[var(--coral-tint)] text-[var(--coral-ink)] flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-sm font-medium text-[var(--ink)]">
                    {isHinglish ? 'PIN bhool gaye? Demo data reset hoga' : 'Forgot PIN? Reset demo data'}
                  </h2>
                  <p className="text-xs text-[var(--muted)] leading-relaxed">
                    {isHinglish
                      ? 'Isse aapka PIN, biometric lock aur local demo workspace clear ho kar fresh state par aa jayega.'
                      : 'Resetting removes your saved PIN and biometric lock and restores Mintly to its fresh demo workspace.'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowForgotConfirm(false)}
                  className="min-h-[44px] rounded-full bg-[var(--surface-subtle)] border border-[var(--ink)]/12 text-xs font-medium text-[var(--ink)] cursor-pointer"
                >
                  {isHinglish ? 'Wapas jao' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(14);
                    setShowForgotConfirm(false);
                    onForgotPinReset();
                  }}
                  className="min-h-[44px] rounded-full bg-[var(--coral)] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isHinglish ? 'Demo Reset Karo' : 'Reset Demo Data'}</span>
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="unlock-pad"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="mt-5 space-y-4"
            >
              {/* Primary Biometric CTA */}
              {hasBiometric && (
                <button
                  type="button"
                  onClick={() => void handleBiometricUnlock()}
                  disabled={biometricBusy}
                  className="w-full min-h-[48px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 shadow-[0_12px_24px_rgba(11,59,58,0.22)] cursor-pointer transition-colors"
                >
                  <Fingerprint className="w-4 h-4 text-[var(--sage-300)]" />
                  <span>
                    {biometricBusy
                      ? isHinglish
                        ? 'Verify ho raha hai…'
                        : 'Verifying…'
                      : isHinglish
                        ? 'Biometrics se Unlock karo'
                        : 'Unlock with Biometrics'}
                  </span>
                </button>
              )}

              {/* 4-digit PIN dots + Keypad */}
              {hasPin && (
                <div className="space-y-4">
                  <motion.div
                    key={shakeTick}
                    animate={
                      shakeTick > 0
                        ? { x: [0, -8, 8, -6, 6, 0] }
                        : { x: 0 }
                    }
                    transition={{ duration: 0.32 }}
                    aria-label={`${pin.length} of 4 PIN digits entered`}
                    className="flex items-center justify-center gap-3.5 py-1"
                  >
                    {[0, 1, 2, 3].map((idx) => {
                      const filled = idx < pin.length;
                      return (
                        <span
                          key={idx}
                          className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                            filled
                              ? 'bg-[var(--teal-900)] dark:bg-[var(--sage-300)] scale-110'
                              : 'bg-transparent border-2 border-[var(--ink)]/25'
                          }`}
                        />
                      );
                    })}
                  </motion.div>

                  {errorMsg && (
                    <p
                      role="alert"
                      className="text-center text-xs text-[var(--coral-ink)] bg-[var(--coral-tint)] rounded-2xl px-3 py-2"
                    >
                      {errorMsg}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2.5 max-w-[276px] mx-auto">
                    {KEYPAD_ROWS.flat().map((digit) => (
                      <button
                        key={digit}
                        type="button"
                        onClick={() => appendDigit(digit)}
                        aria-label={`Digit ${digit}`}
                        className="min-h-[52px] rounded-2xl bg-[var(--surface-l2)]/90 hover:bg-[var(--sage-100)]/60 active:scale-[0.96] border border-[var(--white-border)] font-display text-xl font-medium text-[var(--ink)] shadow-[var(--shadow-card-subtle)] transition-all cursor-pointer tabular-nums"
                      >
                        {digit}
                      </button>
                    ))}

                    {hasBiometric ? (
                      <button
                        type="button"
                        onClick={() => void handleBiometricUnlock()}
                        aria-label={isHinglish ? 'Biometrics se unlock karo' : 'Unlock with biometrics'}
                        className="min-h-[52px] rounded-2xl bg-[var(--surface-subtle)] hover:bg-[var(--sage-100)]/60 active:scale-[0.96] text-[var(--teal-900)] dark:text-[var(--sage-300)] flex items-center justify-center transition-all cursor-pointer"
                      >
                        <Fingerprint className="w-5 h-5" />
                      </button>
                    ) : (
                      <div aria-hidden="true" />
                    )}

                    <button
                      type="button"
                      onClick={() => appendDigit('0')}
                      aria-label="Digit 0"
                      className="min-h-[52px] rounded-2xl bg-[var(--surface-l2)]/90 hover:bg-[var(--sage-100)]/60 active:scale-[0.96] border border-[var(--white-border)] font-display text-xl font-medium text-[var(--ink)] shadow-[var(--shadow-card-subtle)] transition-all cursor-pointer tabular-nums"
                    >
                      0
                    </button>

                    <button
                      type="button"
                      onClick={handleBackspace}
                      aria-label={isHinglish ? 'Pichla digit mitao' : 'Delete digit'}
                      className="min-h-[52px] rounded-2xl bg-[var(--surface-subtle)] hover:bg-[var(--sage-100)]/60 active:scale-[0.96] text-[var(--muted)] hover:text-[var(--ink)] flex items-center justify-center transition-all cursor-pointer"
                    >
                      <Delete className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}

              {!hasPin && errorMsg && (
                <p
                  role="alert"
                  className="text-center text-xs text-[var(--coral-ink)] bg-[var(--coral-tint)] rounded-2xl px-3 py-2"
                >
                  {errorMsg}
                </p>
              )}

              {/* Forgot PIN ghost trigger */}
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setShowForgotConfirm(true)}
                  className="min-h-[44px] px-4 rounded-full text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                >
                  {isHinglish ? 'PIN bhool gaye?' : 'Forgot PIN?'}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
