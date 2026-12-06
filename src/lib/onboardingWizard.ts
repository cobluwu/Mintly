import type {
  IncomeSource,
  LanguageCode,
  SpendingCategory,
  StayType,
  VaultThemeKey,
} from '../shared/types';
import { fmtINR, parseAmountToCents, toIstDateKey } from '../shared/finance';

export type OnboardingVaultKey = VaultThemeKey;

export interface OnboardingBillDraft {
  id: string;
  title: string;
  category: SpendingCategory;
  amountCents: number;
  dayOfMonth: number;
  enabled: boolean;
}

export interface OnboardingCustomVaultDraft {
  id: string;
  title: string;
  targetCents: number;
  artworkKey: 'laptop' | 'trip' | 'emergency';
}

export interface OnboardingWizardPayload {
  allowanceAmountCents: number;
  allowanceDayOfMonth: number;
  allowanceDateIso?: string;
  allowanceSource: IncomeSource;
  secondaryIncomeCents?: number;
  secondaryIncomeSource?: IncomeSource;
  startingBalanceCents?: number;
  stayType: StayType;
  fixedBills?: OnboardingBillDraft[];
  selectedVaultKeys: OnboardingVaultKey[];
  customVaults?: OnboardingCustomVaultDraft[];
}

export const ONBOARDING_VAULT_PRESETS: Array<{
  key: OnboardingVaultKey;
  title: string;
  targetCents: number;
  artworkKey: 'laptop' | 'trip' | 'emergency';
  accentBg: string;
}> = [
  {
    key: 'laptop',
    title: 'Laptop Fund',
    targetCents: 11490000,
    artworkKey: 'laptop',
    accentBg: 'from-[#0B3B3A] to-[#1A645F]',
  },
  {
    key: 'trip',
    title: 'Goa Trip',
    targetCents: 1800000,
    artworkKey: 'trip',
    accentBg: 'from-[#195E59] to-[#4A9B83]',
  },
  {
    key: 'emergency',
    title: 'Emergency Fund',
    targetCents: 1500000,
    artworkKey: 'emergency',
    accentBg: 'from-[#2A5E4F] to-[#6DC397]',
  },
  {
    key: 'festivals',
    title: 'Diwali & Gifts',
    targetCents: 600000,
    artworkKey: 'emergency',
    accentBg: 'from-[#8F6516] to-[#E8B64C]',
  },
  {
    key: 'placement',
    title: 'Placement Prep Kit',
    targetCents: 1200000,
    artworkKey: 'laptop',
    accentBg: 'from-[#294D5C] to-[#6BB4B2]',
  },
];

export function formatOrdinalDay(day: number): string {
  const clamped = Math.min(31, Math.max(1, Math.round(day)));
  const mod100 = clamped % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${clamped}th`;
  switch (clamped % 10) {
    case 1:
      return `${clamped}st`;
    case 2:
      return `${clamped}nd`;
    case 3:
      return `${clamped}rd`;
    default:
      return `${clamped}th`;
  }
}

export function getDefaultNextAllowanceDateIso(nowIso = new Date().toISOString()): string {
  const istToday = toIstDateKey(nowIso);
  const [y, m] = istToday.split('-').map(Number);
  const nextMonth = (m || 1) === 12 ? 1 : (m || 1) + 1;
  const nextYear = (m || 1) === 12 ? (y || 2026) + 1 : (y || 2026);
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
}

export function extractDayOfMonthFromIso(dateIso: string): number {
  const parts = dateIso.split('-').map(Number);
  const day = parts[2];
  if (!Number.isFinite(day) || day < 1 || day > 31) return 1;
  return Math.min(28, Math.max(1, Math.round(day)));
}

export function extractRawDayFromIso(dateIso: string): number {
  const parts = dateIso.split('-').map(Number);
  const day = parts[2];
  if (!Number.isFinite(day) || day < 1 || day > 31) return 1;
  return Math.round(day);
}

const SOURCE_SHORT_LABEL: Record<IncomeSource, string> = {
  pocket_money: 'pocket money',
  scholarship: 'scholarship',
  stipend: 'stipend',
  tutoring: 'tutoring',
  gift: 'gift',
  refund: 'refund',
  other: 'extra income',
};

export function buildAllowanceSummaryLine(params: {
  primaryCents: number | null;
  secondaryCents?: number | null;
  secondarySource?: IncomeSource;
  dateIso: string;
  language?: LanguageCode;
}): string {
  const isHi = params.language === 'hinglish';
  const primary = params.primaryCents && params.primaryCents > 0 ? params.primaryCents : 0;
  const secondary =
    params.secondaryCents && params.secondaryCents > 0 ? params.secondaryCents : 0;
  const total = primary + secondary;
  const ordinal = formatOrdinalDay(extractRawDayFromIso(params.dateIso));

  if (total <= 0) {
    return isHi
      ? 'Monthly pocket money amount enter karo'
      : 'Enter your monthly allowance amount';
  }

  if (secondary > 0) {
    const srcLabel = SOURCE_SHORT_LABEL[params.secondarySource ?? 'scholarship'];
    return isHi
      ? `${fmtINR(total)} har mahine ${ordinal} ko aayega (incl. ${fmtINR(secondary)} ${srcLabel})`
      : `${fmtINR(total)} lands on the ${ordinal} (incl. ${fmtINR(secondary)} ${srcLabel})`;
  }

  return isHi
    ? `${fmtINR(total)} har mahine ${ordinal} ko aayega`
    : `${fmtINR(total)} lands on the ${ordinal}`;
}

export function getDefaultBillsForStayType(stayType: StayType): OnboardingBillDraft[] {
  if (stayType === 'hostel') {
    return [
      {
        id: 'rec_mess',
        title: 'Hostel Mess Fee',
        category: 'rent',
        amountCents: 320000,
        dayOfMonth: 20,
        enabled: true,
      },
      {
        id: 'rec_recharge',
        title: 'Mobile Recharge',
        category: 'subscriptions',
        amountCents: 29900,
        dayOfMonth: 18,
        enabled: true,
      },
    ];
  }

  if (stayType === 'pg') {
    return [
      {
        id: 'rec_pg_rent',
        title: 'PG Rent & Wi-Fi',
        category: 'rent',
        amountCents: 650000,
        dayOfMonth: 5,
        enabled: true,
      },
      {
        id: 'rec_pg_utilities',
        title: 'Electricity & Water Split',
        category: 'rent',
        amountCents: 80000,
        dayOfMonth: 15,
        enabled: true,
      },
      {
        id: 'rec_recharge',
        title: 'Mobile Recharge',
        category: 'subscriptions',
        amountCents: 29900,
        dayOfMonth: 18,
        enabled: true,
      },
    ];
  }

  // Home / Day Scholar: no fixed hostel or PG bills by default
  return [];
}

export interface StepValidationResult {
  valid: boolean;
  message: string | null;
}

export function validateStep0Inputs(params: {
  allowanceRaw: string;
  dateIso: string;
  hasSecondary: boolean;
  secondaryRaw: string;
  startingBalanceRaw: string;
}): StepValidationResult {
  const primaryCents = parseAmountToCents(params.allowanceRaw);
  if (!primaryCents || primaryCents <= 0) {
    return { valid: false, message: 'Enter a monthly allowance greater than ₹0.' };
  }
  if (primaryCents > 50000000) {
    return { valid: false, message: 'Keep monthly allowance under ₹5,00,000.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(params.dateIso)) {
    return { valid: false, message: 'Pick a valid monthly credit date.' };
  }
  if (params.hasSecondary && params.secondaryRaw.trim().length > 0) {
    const sec = parseAmountToCents(params.secondaryRaw);
    if (!sec || sec <= 0) {
      return { valid: false, message: 'Second source amount must be greater than ₹0.' };
    }
    if (sec > 50000000) {
      return { valid: false, message: 'Second source amount is too high.' };
    }
  }
  if (params.startingBalanceRaw.trim().length > 0) {
    const cleaned = params.startingBalanceRaw.replace(/[₹,\s]/g, '');
    const parsedNum = Number(cleaned);
    if (!Number.isFinite(parsedNum) || parsedNum < 0) {
      return { valid: false, message: 'Starting balance cannot be negative.' };
    }
    if (parsedNum > 5000000) {
      return { valid: false, message: 'Keep starting balance under ₹50,00,000.' };
    }
  }
  return { valid: true, message: null };
}

export function validateStep1Bills(bills: OnboardingBillDraft[]): StepValidationResult {
  for (const bill of bills) {
    if (!bill.enabled) continue;
    if (!Number.isFinite(bill.amountCents) || bill.amountCents <= 0) {
      return {
        valid: false,
        message: `Enter a valid amount for ${bill.title}, or toggle it off.`,
      };
    }
  }
  return { valid: true, message: null };
}

export function validateStep2Vaults(params: {
  selectedVaultKeys: OnboardingVaultKey[];
  customVaults: OnboardingCustomVaultDraft[];
}): StepValidationResult {
  if (params.selectedVaultKeys.length + params.customVaults.length < 1) {
    return {
      valid: false,
      message: 'Pick at least one savings goal or add your own.',
    };
  }
  return { valid: true, message: null };
}

export function validateCustomVaultDraft(params: {
  title: string;
  targetRaw: string;
}): StepValidationResult {
  if (params.title.trim().length < 2) {
    return { valid: false, message: 'Give your goal a short name (at least 2 letters).' };
  }
  const targetCents = parseAmountToCents(params.targetRaw);
  if (!targetCents || targetCents < 10000) {
    return { valid: false, message: 'Set a goal target of at least ₹100.' };
  }
  if (targetCents > 100000000) {
    return { valid: false, message: 'Keep custom goal target under ₹10,00,000.' };
  }
  return { valid: true, message: null };
}

export function validateStep3Lock(params: {
  pinInput: string;
  pinConfirm: string;
}): StepValidationResult {
  const hasAnyPin = params.pinInput.length > 0 || params.pinConfirm.length > 0;
  if (!hasAnyPin) return { valid: true, message: null };
  if (params.pinInput.length < 4) {
    return { valid: false, message: 'PIN must be exactly 4 digits.' };
  }
  if (params.pinConfirm.length < 4) {
    return { valid: false, message: 'Confirm your 4-digit PIN.' };
  }
  if (params.pinInput !== params.pinConfirm) {
    return { valid: false, message: 'PIN confirmation does not match.' };
  }
  return { valid: true, message: null };
}
