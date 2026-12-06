/**
 * Pure offline write queue and live form validation helpers for Mintly UX pass.
 * Queues local mutations while offline so optimistic UI stays instant and syncs
 * automatically when connectivity returns.
 */

export type OfflineWriteKind =
  | 'add_transaction'
  | 'reverse_transaction'
  | 'dismiss_pending'
  | 'verify_transaction'
  | 'update_budget_limit'
  | 'contribute_vault'
  | 'clear_vault'
  | 'settle_circle'
  | 'add_circle_split'
  | 'create_circle'
  | 'toggle_round_ups'
  | 'update_profile'
  | 'import_batch';

export interface OfflineQueuedWrite {
  id: string;
  kind: OfflineWriteKind;
  summary: string;
  createdAtUtc: string;
  meta?: Record<string, string | number | boolean>;
}

const OFFLINE_QUEUE_KEY = 'mintly_offline_write_queue_v1';
const MAX_QUEUED_WRITES = 100;

function readStorage(key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota/privacy failures
  }
}

export function loadOfflineQueue(): OfflineQueuedWrite[] {
  const raw = readStorage(OFFLINE_QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineQueuedWrite =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.kind === 'string' &&
        typeof item.summary === 'string' &&
        typeof item.createdAtUtc === 'string'
    );
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: OfflineQueuedWrite[]): void {
  writeStorage(OFFLINE_QUEUE_KEY, JSON.stringify(items.slice(-MAX_QUEUED_WRITES)));
}

export function enqueueOfflineWrite(
  existing: OfflineQueuedWrite[],
  input: {
    kind: OfflineWriteKind;
    summary: string;
    meta?: Record<string, string | number | boolean>;
    nowUtcIso?: string;
  }
): OfflineQueuedWrite[] {
  const entry: OfflineQueuedWrite = {
    id: `ow_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    kind: input.kind,
    summary: input.summary,
    createdAtUtc: input.nowUtcIso ?? new Date().toISOString(),
    meta: input.meta,
  };
  return [...existing, entry].slice(-MAX_QUEUED_WRITES);
}

export function clearOfflineQueue(): void {
  saveOfflineQueue([]);
}

export interface OfflineFlushResult {
  flushedCount: number;
  remaining: OfflineQueuedWrite[];
}

export async function flushOfflineQueue(
  queue: OfflineQueuedWrite[],
  syncFn: (items: OfflineQueuedWrite[]) => Promise<void>
): Promise<OfflineFlushResult> {
  if (queue.length === 0) {
    return { flushedCount: 0, remaining: [] };
  }
  try {
    await syncFn(queue);
    return { flushedCount: queue.length, remaining: [] };
  } catch {
    // Preserve queue intact so retry happens on next online event
    return { flushedCount: 0, remaining: queue };
  }
}

// ---------------------------------------------------------------------------
// Live inline form validation helpers (pure, zero-latency feedback)
// ---------------------------------------------------------------------------

const UPI_VPA_PATTERN = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;

export interface InlineValidationState {
  valid: boolean;
  message: string | null;
}

/**
 * Validates a UPI VPA as the user types. Empty input returns `valid: false` with no error
 * message unless `showRequired` is set, so users aren't scolded before typing.
 */
export function validateUpiVpaInline(
  raw: string,
  options?: { required?: boolean; isHinglish?: boolean }
): InlineValidationState {
  const trimmed = raw.trim();
  const isHi = Boolean(options?.isHinglish);
  if (!trimmed) {
    return {
      valid: !options?.required,
      message: null,
    };
  }
  if (!trimmed.includes('@')) {
    return {
      valid: false,
      message: isHi
        ? 'UPI ID mein @bank hona chahiye (jaise name@okicici)'
        : 'Include @bank handle (e.g. name@okicici)',
    };
  }
  if (!UPI_VPA_PATTERN.test(trimmed)) {
    return {
      valid: false,
      message: isHi
        ? 'Valid UPI ID daalo (jaise priya@okaxis)'
        : 'Enter a valid UPI ID (e.g. priya@okaxis)',
    };
  }
  return { valid: true, message: null };
}

/**
 * Validates a positive INR amount string as the user types.
 */
export function validatePositiveAmountInline(
  raw: string,
  options?: { maxRupees?: number; isHinglish?: boolean }
): InlineValidationState & { paise: number } {
  const trimmed = raw.trim();
  const isHi = Boolean(options?.isHinglish);
  if (!trimmed || trimmed === '0' || trimmed === '0.' || trimmed === '0.0' || trimmed === '0.00') {
    return { valid: false, message: null, paise: 0 };
  }
  const cleaned = trimmed.replace(/,/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) {
    return {
      valid: false,
      message: isHi ? 'Sirf numbers daalo (jaise 250 ya 99.50)' : 'Numbers only (e.g. 250 or 99.50)',
      paise: 0,
    };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) {
    return { valid: false, message: null, paise: 0 };
  }
  const maxRupees = options?.maxRupees ?? 1000000;
  if (num > maxRupees) {
    return {
      valid: false,
      message: isHi
        ? `Max ₹${maxRupees.toLocaleString('en-IN')} tak hi allowed hai`
        : `Amount cannot exceed ₹${maxRupees.toLocaleString('en-IN')}`,
      paise: 0,
    };
  }
  return { valid: true, message: null, paise: Math.round(num * 100) };
}
