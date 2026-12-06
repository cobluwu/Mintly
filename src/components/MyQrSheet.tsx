import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  MessageCircle,
  Share2,
  Sun,
  X,
} from 'lucide-react';
import type { LanguageCode } from '../shared/types';
import { fmtINR, parseAmountToCents } from '../shared/finance';
import { SPRING_BOUNCY, triggerHaptic } from '../shared/motion';
import { buildMyQrSharePayload, buildMyUpiCollectUri } from '../lib/myQr';
import { validatePositiveAmountInline } from '../lib/offlineQueue';

export interface MyQrPrefill {
  amountCents?: number;
  note?: string;
  payerName?: string;
  payerPhone?: string;
  payerUpiId?: string;
}

interface MyQrSheetProps {
  displayName: string;
  vpa: string;
  language: LanguageCode;
  prefill?: MyQrPrefill;
  onClose: () => void;
  onUpsertPendingIncoming: (payload: {
    txId: string;
    amountCents: number;
    merchant: string;
    note?: string;
    paidToUpiId?: string;
  }) => void;
  onMarkReceived: (payload: {
    txId: string;
    amountCents: number;
    merchant: string;
    note?: string;
    paidToUpiId?: string;
  }) => void;
  onNotifyToast?: (message: string) => void;
}

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

export const MyQrSheet: React.FC<MyQrSheetProps> = ({
  displayName,
  vpa,
  language,
  prefill,
  onClose,
  onUpsertPendingIncoming,
  onMarkReceived,
  onNotifyToast,
}) => {
  const isHi = language === 'hinglish';
  const cleanVpa = vpa.trim() || 'maya.lin@okbank';
  const cleanName = displayName.trim() || 'Maya Lin';

  const [amountInput, setAmountInput] = useState<string>(() => {
    if (!prefill?.amountCents || prefill.amountCents <= 0) return '';
    return prefill.amountCents % 100 === 0
      ? String(prefill.amountCents / 100)
      : (prefill.amountCents / 100).toFixed(2);
  });
  const [note, setNote] = useState<string>(prefill?.note ?? '');
  const [brightnessBoost, setBrightnessBoost] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [copiedVpa, setCopiedVpa] = useState(false);
  const [showWhatsAppFallback, setShowWhatsAppFallback] = useState(false);
  const [needsAmountHint, setNeedsAmountHint] = useState(false);
  const [pendingTracked, setPendingTracked] = useState(false);
  const [receivedDone, setReceivedDone] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const previousBrightnessRef = useRef<number | null>(null);
  const sessionTxIdRef = useRef<string>(`tx_myqr_${Date.now()}`);
  const onUpsertRef = useRef(onUpsertPendingIncoming);
  onUpsertRef.current = onUpsertPendingIncoming;

  const amountCents = useMemo(() => parseAmountToCents(amountInput), [amountInput]);
  const amountValidation = useMemo(
    () => validatePositiveAmountInline(amountInput, { isHinglish: isHi }),
    [amountInput, isHi]
  );
  const payerName = prefill?.payerName?.trim() || undefined;
  const merchantLabel = payerName || 'My QR Collect';

  const upiUri = useMemo(
    () =>
      buildMyUpiCollectUri({
        vpa: cleanVpa,
        name: cleanName,
        amountCents,
        note,
      }),
    [cleanVpa, cleanName, amountCents, note]
  );

  const sharePayload = useMemo(
    () =>
      buildMyQrSharePayload({
        vpa: cleanVpa,
        name: cleanName,
        amountCents,
        note,
        payerName,
        payerPhone: prefill?.payerPhone,
        uri: upiUri,
      }),
    [cleanVpa, cleanName, amountCents, note, payerName, prefill?.payerPhone, upiUri]
  );

  // Close on Escape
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

  // Render crisp QR onto the centered canvas whenever URI or brightness boost changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let active = true;
    QRCode.toCanvas(
      canvas,
      upiUri,
      {
        width: 200,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: {
          dark: brightnessBoost ? '#000000' : '#0B3B3A',
          light: '#FFFFFF',
        },
      },
      (err) => {
        if (err && active) {
          console.error('Failed to render My QR canvas:', err);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [upiUri, brightnessBoost]);

  // Auto-create / update a single Pending incoming transaction the moment a collect QR with an amount is generated
  useEffect(() => {
    if (receivedDone) return;
    if (!amountCents || amountCents <= 0) return;

    const isInitialPrefill = Boolean(prefill?.amountCents && !pendingTracked);
    const delayMs = isInitialPrefill ? 0 : 400;

    const timer = window.setTimeout(() => {
      onUpsertRef.current({
        txId: sessionTxIdRef.current,
        amountCents,
        merchant: merchantLabel,
        note: note.trim() || (payerName ? `UPI collect from ${payerName}` : 'My QR collect'),
        paidToUpiId: prefill?.payerUpiId,
      });
      setPendingTracked(true);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [amountCents, merchantLabel, note, payerName, prefill?.amountCents, prefill?.payerUpiId, pendingTracked, receivedDone]);

  // Screen Wake Lock + best-effort browser brightness API when Brightness Boost is toggled
  useEffect(() => {
    let cancelled = false;

    const releaseBoost = async () => {
      if (wakeLockRef.current) {
        try {
          await wakeLockRef.current.release();
        } catch {
          // ignore release errors
        }
        wakeLockRef.current = null;
      }
      if (!cancelled) setWakeLockActive(false);

      try {
        const scr = window.screen as unknown as { brightness?: number };
        if (typeof scr?.brightness === 'number' && previousBrightnessRef.current !== null) {
          scr.brightness = previousBrightnessRef.current;
          previousBrightnessRef.current = null;
        }
      } catch {
        // Screen brightness API is experimental and unsupported in most browsers
      }
    };

    if (!brightnessBoost) {
      void releaseBoost();
      return () => {
        cancelled = true;
      };
    }

    const enableBoost = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        };
        if (nav.wakeLock && typeof nav.wakeLock.request === 'function') {
          const sentinel = await nav.wakeLock.request('screen');
          if (cancelled) {
            await sentinel.release();
            return;
          }
          wakeLockRef.current = sentinel;
          setWakeLockActive(true);
        }
      } catch {
        // Wake Lock may be unavailable in headless or iframe contexts
      }

      try {
        const scr = window.screen as unknown as { brightness?: number };
        if (typeof scr?.brightness === 'number') {
          previousBrightnessRef.current = scr.brightness;
          scr.brightness = 1.0;
        }
      } catch {
        // ignore unsupported brightness setter
      }
    };

    void enableBoost();

    return () => {
      cancelled = true;
      void releaseBoost();
    };
  }, [brightnessBoost]);

  const handleCopyVpa = async () => {
    triggerHaptic(8);
    try {
      await navigator.clipboard.writeText(cleanVpa);
      setCopiedVpa(true);
      window.setTimeout(() => setCopiedVpa(false), 1800);
    } catch {
      onNotifyToast?.(cleanVpa);
    }
  };

  const handleSaveImage = async () => {
    triggerHaptic(10);
    try {
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = 720;
      exportCanvas.height = 920;
      const ctx = exportCanvas.getContext('2d');
      if (!ctx) return;

      const rootStyles = getComputedStyle(document.documentElement);
      const sansFamily =
        rootStyles.getPropertyValue('--font-sans').trim() ||
        '"Instrument Sans", sans-serif';
      const monoFamily =
        rootStyles.getPropertyValue('--font-mono').trim() ||
        '"JetBrains Mono", monospace';

      // Clean white branded poster card
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

      // Subtle top teal header band
      ctx.fillStyle = '#0B3B3A';
      ctx.fillRect(0, 0, exportCanvas.width, 132);

      ctx.fillStyle = '#A9D6B8';
      ctx.font = `600 22px ${sansFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText('MINTLY · UPI RECEIVE QR', 360, 56);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 32px ${sansFamily}`;
      const headerLine =
        payerName && amountCents
          ? `Requesting ${fmtINR(amountCents)} from ${payerName}`
          : amountCents
            ? `Pay ${fmtINR(amountCents)}`
            : `Scan to pay ${cleanName}`;
      ctx.fillText(headerLine.slice(0, 42), 360, 102);

      // Render high-res QR offscreen and draw centered
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, upiUri, {
        width: 440,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0B3B3A', light: '#FFFFFF' },
      });

      ctx.strokeStyle = '#DCE8E2';
      ctx.lineWidth = 3;
      ctx.strokeRect(130, 176, 460, 460);
      ctx.drawImage(qrCanvas, 140, 186, 440, 440);

      // Name & VPA beneath QR
      ctx.fillStyle = '#0E2B2B';
      ctx.font = `600 34px ${sansFamily}`;
      ctx.fillText(cleanName, 360, 706);

      ctx.fillStyle = '#4B6B68';
      ctx.font = `500 24px ${monoFamily}`;
      ctx.fillText(cleanVpa, 360, 748);

      if (amountCents || note.trim()) {
        const meta = [amountCents ? fmtINR(amountCents) : '', note.trim()]
          .filter(Boolean)
          .join(' · ');
        ctx.fillStyle = '#0B3B3A';
        ctx.font = `500 24px ${monoFamily}`;
        ctx.fillText(meta.slice(0, 48), 360, 804);
      }

      ctx.fillStyle = '#738C89';
      ctx.font = `400 18px ${sansFamily}`;
      ctx.fillText('Works with GPay, PhonePe, Paytm, BHIM & any UPI app', 360, 868);

      const dataUrl = exportCanvas.toDataURL('image/png');
      const link = document.createElement('a');
      const safeHandle = cleanVpa.split('@')[0].replace(/[^a-z0-9._-]/gi, '') || 'mintly';
      link.download = `mintly-qr-${safeHandle}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      onNotifyToast?.(isHi ? 'QR image save ho gayi' : 'Saved My QR image (PNG)');
    } catch {
      onNotifyToast?.(isHi ? 'Image save nahi ho paayi' : 'Could not save QR image');
    }
  };

  const handleShare = async () => {
    triggerHaptic(10);
    const nav = navigator as Navigator & {
      share?: (data: { title?: string; text?: string; url?: string }) => Promise<void>;
    };
    if (typeof nav.share === 'function') {
      try {
        await nav.share({
          title: sharePayload.title,
          text: sharePayload.text,
        });
        return;
      } catch (err) {
        // User cancelled or Web Share blocked inside iframe -> fall back gracefully
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(sharePayload.text);
      onNotifyToast?.(
        isHi
          ? 'UPI link copy ho gaya — WhatsApp pe bhej sakte ho'
          : 'UPI link copied — tap WhatsApp below to share'
      );
    } catch {
      // ignore clipboard errors
    }
    setShowWhatsAppFallback(true);
  };

  const handleMarkReceivedClick = () => {
    if (!amountCents || amountCents <= 0) {
      setNeedsAmountHint(true);
      amountInputRef.current?.focus();
      triggerHaptic(8);
      return;
    }

    setNeedsAmountHint(false);
    triggerHaptic([12, 24, 16]);
    onMarkReceived({
      txId: sessionTxIdRef.current,
      amountCents,
      merchant: merchantLabel,
      note: note.trim() || (payerName ? `UPI collect from ${payerName}` : 'My QR collect'),
      paidToUpiId: prefill?.payerUpiId,
    });
    setPendingTracked(true);
    setReceivedDone(true);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={`fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 transition-colors duration-200 ${
        brightnessBoost
          ? 'bg-black/85 backdrop-blur-md'
          : 'bg-[#0E2B2B]/38 backdrop-blur-md'
      }`}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={isHi ? 'Mera QR' : 'My QR'}
        data-testid="my-qr-sheet"
        data-brightness-boost={brightnessBoost ? 'true' : 'false'}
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
        className="w-full sm:max-w-[430px] rounded-t-[32px] sm:rounded-[32px] bg-[var(--surface-sheet)] border border-[var(--white-border)] shadow-[0_-18px_50px_rgba(14,43,43,0.22)] max-h-[92vh] flex flex-col overflow-hidden text-[var(--ink)]"
      >
        <div className="px-5 pt-3 pb-3 shrink-0 space-y-3">
          <div className="w-12 h-1.5 bg-[var(--ink)]/15 rounded-full mx-auto cursor-grab active:cursor-grabbing" />

          {/* Header: Title + Brightness Boost toggle + Close */}
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-[var(--ink)]">
              {isHi ? 'Mera QR' : 'My QR'}
            </h2>

            <div className="flex items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={brightnessBoost}
                data-testid="my-qr-brightness-toggle"
                onClick={() => {
                  triggerHaptic(8);
                  setBrightnessBoost((prev) => !prev);
                }}
                className={`min-h-[44px] px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 border cursor-pointer transition-all ${
                  brightnessBoost
                    ? 'bg-[#F3EFDC] border-[#E8B64C] text-[#0E2B2B] shadow-[0_0_16px_rgba(243,239,220,0.55)]'
                    : 'bg-[var(--surface-l2)] border-[var(--hairline-soft)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>{isHi ? 'Bright' : 'Brightness boost'}</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close My QR"
                className="min-h-[44px] min-w-[44px] rounded-full bg-[var(--ink)]/[0.08] hover:bg-[var(--ink)]/[0.14] flex items-center justify-center text-[var(--ink)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="px-5 pb-4 overflow-y-auto flex-1 space-y-3.5">
          {/* Context banner when opened from Request Money for a Circles contact */}
          {payerName && (
            <div
              data-testid="my-qr-request-banner"
              className="rounded-2xl bg-[var(--sage-100)]/75 dark:bg-[#14332F] border border-[var(--sage-300)]/50 px-3.5 py-2 text-center"
            >
              <p className="text-sm font-medium text-[var(--teal-900)] dark:text-[#DDEFE3]">
                {amountCents
                  ? isHi
                    ? `${payerName} se ${fmtINR(amountCents)} maang rahe hain`
                    : `Requesting ${fmtINR(amountCents)} from ${payerName}`
                  : isHi
                    ? `${payerName} se paise maang rahe hain`
                    : `Requesting from ${payerName}`}
              </p>
            </div>
          )}

          {/* Big Centered QR Card */}
          <div
            className={`rounded-[26px] p-4 flex flex-col items-center text-center transition-all duration-200 ${
              brightnessBoost
                ? 'bg-white text-[#0E2B2B] ring-4 ring-white/90 shadow-[0_0_48px_rgba(255,255,255,0.45)]'
                : 'bg-white text-[#0E2B2B] border border-[var(--hairline-soft)] shadow-[0_14px_34px_-16px_rgba(14,43,43,0.18)]'
            }`}
          >
            <div className="p-1.5 rounded-[18px] bg-white">
              <canvas
                ref={canvasRef}
                width={200}
                height={200}
                data-testid="my-qr-canvas"
                data-upi-uri={upiUri}
                aria-label={`UPI QR code for ${cleanVpa}`}
                className="w-[200px] h-[200px] block rounded-xl"
              />
            </div>

            <div className="mt-2.5 space-y-1">
              <p className="font-display text-lg font-medium tracking-[-0.02em] text-[#0E2B2B]">
                {cleanName}
              </p>

              <button
                type="button"
                onClick={handleCopyVpa}
                data-testid="my-qr-vpa-copy"
                className="min-h-[34px] px-3 rounded-full bg-[#F1F5F3] hover:bg-[#E4EFE8] text-[#284544] font-mono text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>{cleanVpa}</span>
                {copiedVpa ? (
                  <Check className="w-3.5 h-3.5 text-[#1C7C54]" />
                ) : (
                  <Copy className="w-3 h-3 opacity-70" />
                )}
              </button>

              {(amountCents || note.trim()) && (
                <p className="text-xs font-medium text-[#0B3B3A] pt-0.5">
                  {amountCents ? (
                    <span className="font-mono font-semibold tabular-nums">
                      {fmtINR(amountCents)}
                    </span>
                  ) : null}
                  {amountCents && note.trim() ? ' · ' : ''}
                  {note.trim() ? <span className="text-[#4B6B68]">{note.trim()}</span> : null}
                </p>
              )}

              {brightnessBoost && (
                <p className="text-[11px] text-[#4B6B68]">
                  {wakeLockActive
                    ? isHi
                      ? 'Screen awake & high contrast ON'
                      : 'Screen awake · high-contrast scan mode'
                    : isHi
                      ? 'High-contrast scan mode ON'
                      : 'High-contrast scan mode active'}
                </p>
              )}
            </div>
          </div>

          {/* Save Image + Share Actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleSaveImage}
              data-testid="my-qr-save-image"
              className="min-h-[44px] rounded-full bg-[var(--surface-l2)] hover:bg-[var(--surface-subtle)] border border-[var(--hairline-soft)] text-sm font-medium text-[var(--ink)] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />
              <span>{isHi ? 'Save Image' : 'Save image'}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              data-testid="my-qr-share"
              className="min-h-[44px] rounded-full bg-[var(--surface-l2)] hover:bg-[var(--surface-subtle)] border border-[var(--hairline-soft)] text-sm font-medium text-[var(--ink)] inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Share2 className="w-4 h-4 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />
              <span>{isHi ? 'Share Karo' : 'Share'}</span>
            </button>
          </div>

          {/* WhatsApp Fallback Link (revealed when Web Share API is unavailable) */}
          {showWhatsAppFallback && (
            <a
              href={sharePayload.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="my-qr-whatsapp-fallback"
              className="w-full min-h-[44px] rounded-full bg-[#1C7C54] hover:bg-[#166644] text-white text-sm font-medium inline-flex items-center justify-center gap-2 px-4 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{isHi ? 'WhatsApp pe UPI Link Bhejo' : 'Share UPI link on WhatsApp'}</span>
            </a>
          )}

          {/* Optional Collect Amount & Note Inputs (live-bake am & tn into QR) */}
          <div className="rounded-[20px] bg-[var(--surface-l2)] border border-[var(--hairline-soft)] p-3 space-y-2.5">
            <div className="grid grid-cols-[1fr_1.35fr] gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--muted)]">
                  {isHi ? 'Amount ₹ (Optional)' : 'Amount ₹ (optional)'}
                </span>
                <input
                  ref={amountInputRef}
                  type="text"
                  inputMode="decimal"
                  enterKeyHint="done"
                  value={amountInput}
                  disabled={receivedDone}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    setNeedsAmountHint(false);
                  }}
                  placeholder="0"
                  data-testid="my-qr-amount-input"
                  className="w-full min-h-[44px] rounded-[14px] bg-[var(--surface-sheet)] border border-[var(--hairline-soft)] px-3 font-mono text-base font-semibold text-[var(--ink)] tabular-nums focus:outline-none focus:border-[var(--teal-900)] disabled:opacity-60"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[var(--muted)]">
                  {isHi ? 'Note (Optional)' : 'Note (optional)'}
                </span>
                <input
                  type="text"
                  enterKeyHint="done"
                  value={note}
                  disabled={receivedDone}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={isHi ? 'e.g. Pizza split' : 'e.g. Pizza split'}
                  maxLength={60}
                  data-testid="my-qr-note-input"
                  className="w-full min-h-[44px] rounded-[14px] bg-[var(--surface-sheet)] border border-[var(--hairline-soft)] px-3 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--teal-900)] disabled:opacity-60"
                />
              </label>
            </div>
            {amountValidation.message && (
              <p role="alert" className="text-[11px] text-[var(--coral-ink)]">
                {amountValidation.message}
              </p>
            )}

            {!receivedDone && (
              <div className="flex items-center gap-1.5">
                {['100', '250', '500'].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      setAmountInput(preset);
                      setNeedsAmountHint(false);
                    }}
                    className="min-h-[34px] px-3 rounded-full bg-[var(--surface-sheet)] border border-[var(--hairline-soft)] text-xs font-mono text-[var(--ink)] hover:bg-[var(--sage-100)]/60 cursor-pointer"
                  >
                    ₹{preset}
                  </button>
                ))}
              </div>
            )}

            {needsAmountHint && (
              <p role="alert" className="text-xs font-medium text-[var(--coral-ink)]">
                {isHi
                  ? 'Kitne paise mile? Confirm karne ke liye amount daalo.'
                  : 'Enter the amount received above to confirm it.'}
              </p>
            )}
          </div>
        </div>

        {/* Pinned Thumb-Zone Footer: Pending Status & "Mark as received" CTA */}
        <div className="px-5 pt-2.5 pb-5 shrink-0 border-t border-[var(--hairline-soft)] bg-[var(--surface-sheet)] space-y-2">
          {pendingTracked && !receivedDone && (
            <p
              data-testid="my-qr-pending-status"
              className="text-[11px] text-[var(--muted)] flex items-center justify-center gap-1.5 text-center"
            >
              <span className="w-2 h-2 rounded-full bg-[#E8B64C] shrink-0" aria-hidden="true" />
              <span>
                {isHi
                  ? 'Hisaab mein Pending hai · confirm karo ya credit SMS import karo'
                  : 'Pending in Activity · confirm below or match via credit SMS'}
              </span>
            </p>
          )}

          {receivedDone ? (
            <div
              data-testid="my-qr-received-confirmed"
              className="w-full min-h-[48px] rounded-full bg-[var(--sage-100)] dark:bg-[#163D34] text-[var(--teal-900)] dark:text-[#DDEFE3] text-sm font-semibold inline-flex items-center justify-center gap-2 px-4"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isHi
                  ? `${amountCents ? fmtINR(amountCents) : ''} Received & Verified`
                  : `${amountCents ? fmtINR(amountCents) : ''} Received & Verified`}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleMarkReceivedClick}
              data-testid="my-qr-mark-received"
              className="w-full min-h-[48px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {amountCents
                  ? isHi
                    ? `${fmtINR(amountCents)} Mil Gaye (Mark received)`
                    : `Mark ${fmtINR(amountCents)} as received`
                  : isHi
                    ? 'Paise Mil Gaye (Mark received)'
                    : 'Mark as received'}
              </span>
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};
