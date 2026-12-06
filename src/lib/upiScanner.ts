import { suggestCategoryForMerchant } from '../shared/finance';
import type { SpendingCategory } from '../shared/types';

export interface ValidatedUpiQrPayload {
  pa: string;
  pn: string;
  amCents: number | null;
  tr: string;
  tn?: string;
  mc?: string;
  cu: 'INR';
  category: SpendingCategory;
  rawUri: string;
}

export type UpiQrParseResult =
  | { ok: true; payload: ValidatedUpiQrPayload }
  | {
      ok: false;
      reason: 'not_upi' | 'invalid_vpa' | 'unsupported_currency' | 'invalid_amount';
      message: string;
      messageHinglish: string;
    };

// Standard NPCI VPA format: local handle (alphanumeric + . _ -) @ bank handle (alphanumeric)
const VPA_PATTERN = /^[a-z0-9][a-z0-9._-]{1,63}@[a-z0-9]{2,32}$/i;

// Positive decimal with at most 2 decimal places (no negative sign, no extra decimals)
const AMOUNT_PATTERN = /^\d+(?:\.\d{1,2})?$/;

/**
 * Generates a deterministic-length client-side transaction reference (`tr`)
 * when an NPCI UPI QR payload omits `tr`.
 */
export function generateClientUpiTxnRef(nowMs: number = Date.now()): string {
  const tsPart = Math.abs(Math.floor(nowMs)).toString(36).toUpperCase().slice(-7);
  const randPart = Math.floor(1000 + Math.random() * 9000);
  return `MNT${tsPart}${randPart}`;
}

function derivePayeeNameFromVpa(vpa: string): string {
  const handle = vpa.split('@')[0] || 'UPI Payee';
  return handle
    .replace(/[._-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Parses and strictly validates an NPCI `upi://pay` QR URI:
 * - Extracts pa (VPA), pn (payee name), am (amount), tr (txn ref), tn (note), mc (merchant code), cu (currency)
 * - Validates pa format (name@bank), cu is INR or absent, am (if present) is positive with <= 2 decimals
 * - Generates a client-side `tr` when absent
 * - Returns friendly error metadata for non-UPI QR payloads
 */
export function parseAndValidateUpiQr(
  rawText: string,
  nowMs: number = Date.now()
): UpiQrParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      ok: false,
      reason: 'not_upi',
      message: "This doesn't look like a payment QR",
      messageHinglish: 'Yeh payment QR nahi lag raha',
    };
  }

  const lower = trimmed.toLowerCase();
  if (!lower.startsWith('upi://pay?') && !lower.startsWith('upi://pay/?')) {
    return {
      ok: false,
      reason: 'not_upi',
      message: "This doesn't look like a payment QR",
      messageHinglish: 'Yeh payment QR nahi lag raha',
    };
  }

  const queryIndex = trimmed.indexOf('?');
  const queryString = queryIndex >= 0 ? trimmed.slice(queryIndex + 1) : '';
  const params = new URLSearchParams(queryString);

  const rawPa = (params.get('pa') || '').trim().toLowerCase();
  if (!rawPa || !VPA_PATTERN.test(rawPa)) {
    return {
      ok: false,
      reason: 'invalid_vpa',
      message: 'This QR is missing a valid UPI ID (name@bank)',
      messageHinglish: 'Is QR mein valid UPI ID (name@bank) nahi hai',
    };
  }

  const rawCu = (params.get('cu') || '').trim().toUpperCase();
  if (rawCu && rawCu !== 'INR') {
    return {
      ok: false,
      reason: 'unsupported_currency',
      message: `Unsupported currency (${rawCu}). Only INR UPI payments are supported.`,
      messageHinglish: `Sirf INR UPI payments support hote hain (${rawCu} nahi).`,
    };
  }

  const rawAm = (params.get('am') || '').trim();
  let amCents: number | null = null;
  if (rawAm !== '') {
    if (!AMOUNT_PATTERN.test(rawAm)) {
      return {
        ok: false,
        reason: 'invalid_amount',
        message: 'QR contains an invalid payment amount',
        messageHinglish: 'Is QR mein valid amount nahi hai',
      };
    }
    const numeric = Number(rawAm);
    const paise = Math.round(numeric * 100);
    if (!Number.isFinite(numeric) || paise <= 0) {
      return {
        ok: false,
        reason: 'invalid_amount',
        message: 'QR payment amount must be greater than ₹0',
        messageHinglish: 'QR amount ₹0 se zyada hona chahiye',
      };
    }
    amCents = paise;
  }

  const pn = (params.get('pn') || '').trim() || derivePayeeNameFromVpa(rawPa);
  const tr = (params.get('tr') || '').trim() || generateClientUpiTxnRef(nowMs);
  const tn = (params.get('tn') || '').trim() || undefined;
  const mc = (params.get('mc') || '').trim() || undefined;

  return {
    ok: true,
    payload: {
      pa: rawPa,
      pn,
      amCents,
      tr,
      tn,
      mc,
      cu: 'INR',
      category: suggestCategoryForMerchant(pn, 'expense'),
      rawUri: trimmed,
    },
  };
}

export interface DemoScannerQrSample {
  id: string;
  label: string;
  subtitle: string;
  uri: string;
}

export const DEMO_SCANNER_QR_SAMPLES: DemoScannerQrSample[] = [
  {
    id: 'demo_chai_fixed',
    label: 'Sharma Chai Tapri · ₹45',
    subtitle: 'Fixed amount + note',
    uri: 'upi://pay?pa=sharma.chai@okicici&pn=Sharma%20Chai%20Tapri&am=45.00&cu=INR&tn=Masala%20Chai%20%26%20Bun&mc=5812',
  },
  {
    id: 'demo_canteen_open',
    label: 'College Canteen · Any ₹',
    subtitle: 'Open amount (auto-focuses amount)',
    uri: 'upi://pay?pa=hostel.canteen@okaxis&pn=College%20Canteen&cu=INR&tn=Canteen%20Counter&mc=5814',
  },
  {
    id: 'demo_blinkit_fixed',
    label: 'Blinkit Express · ₹248.50',
    subtitle: 'Includes txn ref + paise',
    uri: 'upi://pay?pa=blinkit.pay@icici&pn=Blinkit%20Express&am=248.50&cu=INR&tr=BLK20261114009&tn=Hostel%20Snacks&mc=5411',
  },
  {
    id: 'demo_non_upi',
    label: 'Non-UPI QR (test error)',
    subtitle: 'Verifies friendly rejection',
    uri: 'https://campus.mintly.example/wifi-guest',
  },
];
