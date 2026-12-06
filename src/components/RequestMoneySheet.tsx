import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowDownLeft,
  Check,
  Copy,
  MessageCircle,
  QrCode,
  Send,
  UserPlus,
  X,
} from 'lucide-react';
import type { CircleMember, ExpenseCircle, LanguageCode } from '../shared/types';
import { fmtINR, parseAmountToCents } from '../shared/finance';
import { buildUpiRequestUri, buildWhatsAppMoneyRequestUrl } from '../lib/requestMoney';
import { validatePositiveAmountInline, validateUpiVpaInline } from '../lib/offlineQueue';
import type { IncomingMoneyRequestPayload } from '../lib/notifications';
import { triggerHaptic } from '../shared/motion';
import { IllustratedAvatar, Pill, WhiteCard } from './ui';
import type { MyQrPrefill } from './MyQrSheet';

interface RequestMoneySheetProps {
  circles: ExpenseCircle[];
  requesterName: string;
  requesterUpiId: string;
  language: LanguageCode;
  onClose: () => void;
  onCreatedNotice?: (message: string) => void;
  onOpenMyQr?: (prefill: MyQrPrefill) => void;
}

export const RequestMoneySheet: React.FC<RequestMoneySheetProps> = ({
  circles,
  requesterName,
  requesterUpiId,
  language,
  onClose,
  onCreatedNotice,
  onOpenMyQr,
}) => {
  const isHi = language === 'hinglish';

  const contacts = useMemo<CircleMember[]>(() => {
    const seen = new Map<string, CircleMember>();
    for (const circle of circles) {
      for (const m of circle.members) {
        if (m.isSelf) continue;
        if (!seen.has(m.id)) seen.set(m.id, m);
      }
    }
    return Array.from(seen.values());
  }, [circles]);

  const [mode, setMode] = useState<'contact' | 'custom'>(
    contacts.length > 0 ? 'contact' : 'custom'
  );
  const [selectedContactId, setSelectedContactId] = useState<string>(contacts[0]?.id ?? '');
  const [customName, setCustomName] = useState('');
  const [customUpi, setCustomUpi] = useState('');
  const [amountInput, setAmountInput] = useState('250');
  const [note, setNote] = useState('');
  const [generatedUri, setGeneratedUri] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const customNameInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      if (mode === 'custom') {
        customNameInputRef.current?.focus();
      } else {
        amountInputRef.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [mode]);

  const selectedContact = contacts.find((c) => c.id === selectedContactId) ?? null;
  const recipientName =
    mode === 'contact' ? selectedContact?.name || 'Friend' : customName.trim() || 'Friend';
  const recipientPhone = mode === 'contact' ? selectedContact?.phone : undefined;

  useEffect(() => {
    if (!generatedUri) {
      setQrDataUrl(null);
      return;
    }
    let active = true;
    QRCode.toDataURL(generatedUri, {
      width: 220,
      margin: 2,
      color: { dark: '#0B3B3A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [generatedUri]);

  const amountCents = parseAmountToCents(amountInput);
  const amountValidation = validatePositiveAmountInline(amountInput, { isHinglish: isHi });
  const upiValidation = validateUpiVpaInline(customUpi, { required: false, isHinglish: isHi });
  const customIdentityMissing =
    mode === 'custom' && !customName.trim() && !customUpi.trim();
  const canSubmitRequest =
    amountValidation.valid &&
    Boolean(amountCents && amountCents > 0) &&
    !customIdentityMissing &&
    (mode === 'contact' || upiValidation.valid);

  const handleOpenMyQr = () => {
    if (!canSubmitRequest || !amountCents) {
      if (!amountCents) {
        setError(isHi ? 'Valid amount daalo (jaise ₹250)' : 'Enter a valid amount (e.g. ₹250)');
      } else if (customIdentityMissing) {
        setError(isHi ? 'Friend ka naam ya UPI ID daalo' : 'Enter a friend name or UPI ID');
      } else if (mode === 'custom' && upiValidation.message) {
        setError(upiValidation.message);
      }
      return;
    }
    setError(null);
    triggerHaptic(12);
    onOpenMyQr?.({
      amountCents,
      note: note.trim() || undefined,
      payerName: recipientName,
      payerPhone: recipientPhone,
      payerUpiId:
        mode === 'contact'
          ? selectedContact?.upiId
          : customUpi.trim() || undefined,
    });
  };

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amountCents) {
      setError(isHi ? 'Valid amount daalo (jaise ₹250)' : 'Enter a valid amount (e.g. ₹250)');
      return;
    }
    if (mode === 'custom' && !customName.trim() && !customUpi.trim()) {
      setError(
        isHi ? 'Friend ka naam ya UPI ID daalo' : 'Enter a friend name or UPI ID'
      );
      return;
    }
    setError(null);
    triggerHaptic(12);
    const uri = buildUpiRequestUri({
      payeeVpa: requesterUpiId || 'maya.lin@okbank',
      payeeName: requesterName,
      amountCents,
      note: note.trim() || `Request from ${requesterName}`,
    });
    setGeneratedUri(uri);
    onCreatedNotice?.(
      isHi
        ? `${recipientName} ke liye ${fmtINR(amountCents)} ka UPI request ready hai`
        : `UPI request for ${fmtINR(amountCents)} ready for ${recipientName}`
    );
  };

  const whatsappUrl =
    generatedUri && amountCents
      ? buildWhatsAppMoneyRequestUrl({
          recipientPhone,
          recipientName,
          requesterName,
          amountCents,
          note: note.trim(),
          upiUri: generatedUri,
          payeeVpa: requesterUpiId || 'maya.lin@okbank',
        })
      : '';

  const handleCopy = async () => {
    if (!generatedUri) return;
    try {
      await navigator.clipboard.writeText(generatedUri);
      setCopied(true);
      triggerHaptic(8);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="request-money-sheet">
      {!generatedUri ? (
        <form onSubmit={handleGenerate} className="space-y-4">
          {/* Mode Toggle: Circles Contact vs Custom UPI/Name */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--hairline-soft)]">
            <button
              type="button"
              onClick={() => setMode('contact')}
              className={`min-h-[38px] rounded-full text-xs font-medium cursor-pointer transition-colors ${
                mode === 'contact'
                  ? 'bg-[var(--teal-900)] text-white shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              {isHi ? 'Circles Friend' : 'Circles Contact'}
            </button>
            <button
              type="button"
              onClick={() => setMode('custom')}
              className={`min-h-[38px] rounded-full text-xs font-medium cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 ${
                mode === 'custom'
                  ? 'bg-[var(--teal-900)] text-white shadow-sm'
                  : 'text-[var(--muted)] hover:text-[var(--ink)]'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{isHi ? 'UPI ID / Name' : 'UPI ID / Name'}</span>
            </button>
          </div>

          {mode === 'contact' ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--muted)]">
                {isHi ? 'Kisse paise maangne hain?' : 'Request from'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {contacts.map((member) => {
                  const active = member.id === selectedContactId;
                  return (
                    <button
                      key={member.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(6);
                        setSelectedContactId(member.id);
                      }}
                      className={`p-2.5 rounded-[16px] border text-left flex items-center gap-2.5 cursor-pointer transition-all ${
                        active
                          ? 'bg-[var(--sage-100)]/80 border-[var(--teal-900)] text-[var(--ink)]'
                          : 'bg-[var(--surface-l2)] border-[var(--hairline-soft)] text-[var(--ink)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <IllustratedAvatar
                        member={member}
                        size={32}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{member.name}</p>
                        <p className="text-[10px] text-[var(--muted)] truncate">
                          {member.upiId || 'UPI'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--muted)]">
                  {isHi ? 'Friend ka Naam' : 'Friend Name'}
                </span>
                <input
                  ref={customNameInputRef}
                  type="text"
                  enterKeyHint="next"
                  value={customName}
                  onChange={(e) => {
                    setCustomName(e.target.value);
                    setError(null);
                  }}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full min-h-[44px] rounded-[14px] bg-[var(--surface-l2)] border border-[var(--hairline-soft)] px-3.5 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--teal-900)]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--muted)]">
                  {isHi ? 'UPI ID (Optional)' : 'UPI ID (Optional)'}
                </span>
                <input
                  type="text"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  data-testid="request-custom-upi-input"
                  value={customUpi}
                  onChange={(e) => {
                    setCustomUpi(e.target.value);
                    setError(null);
                  }}
                  placeholder="e.g. aarav@okicici"
                  className={`w-full min-h-[44px] rounded-[14px] bg-[var(--surface-l2)] border px-3.5 text-sm font-mono text-[var(--ink)] focus:outline-none ${
                    upiValidation.message
                      ? 'border-[var(--coral)] focus:border-[var(--coral)]'
                      : 'border-[var(--hairline-soft)] focus:border-[var(--teal-900)]'
                  }`}
                />
                {upiValidation.message && (
                  <p
                    role="alert"
                    data-testid="request-upi-inline-error"
                    className="text-[11px] text-[var(--coral-ink)]"
                  >
                    {upiValidation.message}
                  </p>
                )}
              </label>
            </div>
          )}

          {/* Amount + Quick Presets */}
          <div className="space-y-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">
                {isHi ? 'Amount (₹)' : 'Amount (₹)'}
              </span>
              <input
                ref={amountInputRef}
                type="text"
                inputMode="decimal"
                enterKeyHint="done"
                data-testid="request-amount-input"
                value={amountInput}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  setError(null);
                }}
                placeholder="250"
                className="w-full min-h-[48px] rounded-[16px] bg-[var(--surface-l2)] border border-[var(--hairline-soft)] px-4 text-xl font-mono font-semibold text-[var(--ink)] tabular-nums focus:outline-none focus:border-[var(--teal-900)]"
              />
              {amountValidation.message && (
                <p role="alert" className="text-[11px] text-[var(--coral-ink)]">
                  {amountValidation.message}
                </p>
              )}
            </label>
            <div className="flex items-center gap-1.5">
              {['100', '250', '500', '1000'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmountInput(preset)}
                  className="min-h-[34px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--hairline-soft)] text-xs font-mono text-[var(--ink)] hover:bg-[var(--sage-100)]/60 cursor-pointer"
                >
                  ₹{preset}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-[var(--muted)]">
              {isHi ? 'Note (Optional)' : 'Note (Optional)'}
            </span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={isHi ? 'e.g. Canteen lunch split' : 'e.g. Canteen lunch split'}
              className="w-full min-h-[44px] rounded-[14px] bg-[var(--surface-l2)] border border-[var(--hairline-soft)] px-3.5 text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--teal-900)]"
            />
          </label>

          {error && (
            <p role="alert" className="text-xs font-medium text-[var(--coral-ink)]">
              {error}
            </p>
          )}

          <div className="pt-1 space-y-2">
            {onOpenMyQr && (
              <button
                type="button"
                disabled={!canSubmitRequest}
                onClick={handleOpenMyQr}
                data-testid="request-open-my-qr"
                className="w-full min-h-[46px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <QrCode className="w-4 h-4" />
                <span>{isHi ? 'My QR Dikhao' : 'Show My QR'}</span>
              </button>
            )}
            <div className="flex items-center gap-2">
              <Pill variant="ghost" size="md" onClick={onClose} className="flex-1">
                {isHi ? 'Cancel' : 'Cancel'}
              </Pill>
              <button
                type="submit"
                disabled={!canSubmitRequest}
                data-testid="request-create-link-btn"
                className={`flex-[1.5] min-h-[44px] rounded-full text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors ${
                  onOpenMyQr
                    ? 'bg-[var(--surface-l2)] hover:bg-[var(--surface-subtle)] border border-[var(--hairline-soft)] text-[var(--ink)]'
                    : 'bg-[var(--teal-900)] hover:bg-[var(--teal-800)] text-white'
                }`}
              >
                <MessageCircle className="w-4 h-4" />
                <span>{isHi ? 'UPI Link Banao' : 'Create UPI Link'}</span>
              </button>
            </div>
          </div>
        </form>
      ) : (
        /* Generated Shareable UPI Request Card + QR + WhatsApp Link */
        <div className="space-y-4" data-testid="request-money-generated">
          <WhiteCard className="p-4 flex flex-col items-center text-center gap-3">
            <div className="space-y-0.5">
              <p className="text-xs text-[var(--muted)]">
                {isHi
                  ? `${recipientName} se request`
                  : `Requesting from ${recipientName}`}
              </p>
              <p className="font-mono text-2xl font-semibold text-[var(--ink)] tabular-nums">
                {amountCents ? fmtINR(amountCents) : '₹0'}
              </p>
              {note.trim() && (
                <p className="text-xs text-[var(--muted)]">{note.trim()}</p>
              )}
            </div>

            {qrDataUrl && (
              <div className="p-3 rounded-[20px] bg-white border border-[var(--hairline-soft)] shadow-sm">
                <img
                  src={qrDataUrl}
                  alt="UPI payment request QR code"
                  data-testid="request-qr-image"
                  className="w-44 h-44 object-contain"
                />
              </div>
            )}

            <p className="text-[11px] text-[var(--muted)]">
              {isHi
                ? 'Kisi bhi UPI app (GPay, PhonePe, Paytm) se scan karke pay kar sakte hain'
                : 'Scan in GPay, PhonePe, Paytm, or any UPI app to pay'}
            </p>
          </WhiteCard>

          {/* Copyable UPI Deep Link Text */}
          <div className="rounded-[16px] bg-[var(--surface-l2)] border border-[var(--hairline-soft)] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[var(--muted)]">
                {isHi ? 'UPI Deep Link' : 'UPI Deep Link'}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="min-h-[32px] px-2.5 rounded-full bg-[var(--sage-100)] text-[var(--teal-900)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? (isHi ? 'Copied' : 'Copied') : isHi ? 'Copy' : 'Copy'}</span>
              </button>
            </div>
            <p
              data-testid="request-upi-link"
              className="font-mono text-[11px] text-[var(--ink)] break-all leading-relaxed select-all"
            >
              {generatedUri}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="request-whatsapp-link"
              className="flex-1 min-h-[46px] rounded-full bg-[#1C7C54] hover:bg-[#166644] text-white text-sm font-medium inline-flex items-center justify-center gap-2 px-4 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{isHi ? 'WhatsApp pe Share Karo' : 'Share via WhatsApp'}</span>
            </a>
            {onOpenMyQr && (
              <Pill
                variant="ink"
                size="md"
                icon={<QrCode className="w-4 h-4" />}
                onClick={handleOpenMyQr}
                className="sm:w-auto"
              >
                {isHi ? 'My QR' : 'Open My QR'}
              </Pill>
            )}
            <Pill
              variant="ghost"
              size="md"
              onClick={() => setGeneratedUri(null)}
              className="sm:w-auto"
            >
              {isHi ? 'Edit' : 'Edit'}
            </Pill>
          </div>
        </div>
      )}
    </div>
  );
};

interface IncomingRequestSheetProps {
  request: IncomingMoneyRequestPayload;
  language: LanguageCode;
  onPay: (request: IncomingMoneyRequestPayload) => void;
  onDecline: (requestId: string) => void;
  onClose: () => void;
}

export const IncomingRequestSheet: React.FC<IncomingRequestSheetProps> = ({
  request,
  language,
  onPay,
  onDecline,
  onClose,
}) => {
  const isHi = language === 'hinglish';

  return (
    <div className="space-y-4" data-testid="incoming-request-sheet">
      <WhiteCard className="p-5 text-center space-y-3">
        <div className="w-12 h-12 rounded-full bg-[var(--amber-tint)] text-[var(--amber-ink)] mx-auto flex items-center justify-center">
          <ArrowDownLeft className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--muted)]">
            {isHi ? `${request.fromName} ne paise maange hain` : `${request.fromName} requested`}
          </p>
          <p className="font-mono text-3xl font-semibold text-[var(--ink)] tabular-nums">
            {fmtINR(request.amountCents)}
          </p>
          <p className="text-xs font-mono text-[var(--muted)]">{request.fromUpiId}</p>
        </div>
        {request.note && (
          <div className="rounded-[14px] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs text-[var(--ink)]">
            “{request.note}”
          </div>
        )}
      </WhiteCard>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            onDecline(request.requestId);
            onClose();
          }}
          className="flex-1 min-h-[46px] rounded-full bg-[var(--surface-l2)] border border-[var(--hairline-soft)] text-sm font-medium text-[var(--ink)] inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--coral-tint)] hover:text-[var(--coral-ink)] transition-colors"
        >
          <X className="w-4 h-4" />
          <span>{isHi ? 'Decline' : 'Decline'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(14);
            onPay(request);
          }}
          className="flex-[1.5] min-h-[46px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] text-white text-sm font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Send className="w-4 h-4" />
          <span>{isHi ? 'Scan & Pay se Bhejo' : 'Pay via Scan & Pay'}</span>
        </button>
      </div>
    </div>
  );
};
