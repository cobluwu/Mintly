import { fmtINR } from '../shared/finance';
import type { Transaction } from '../shared/types';

export interface MyUpiCollectParams {
  vpa: string;
  name: string;
  amountCents?: number | null;
  note?: string;
}

/**
 * Builds a standards-compliant NPCI `upi://pay` URI for the user's own receive QR.
 * Only bakes `am` and `tn` when filled, matching real Indian UPI collect QR codes.
 */
export function buildMyUpiCollectUri(params: MyUpiCollectParams): string {
  const cleanVpa = params.vpa.trim().toLowerCase() || 'maya.lin@okbank';
  const cleanName = params.name.trim() || 'Maya Lin';

  const query = new URLSearchParams({
    pa: cleanVpa,
    pn: cleanName,
    cu: 'INR',
  });

  if (
    typeof params.amountCents === 'number' &&
    Number.isFinite(params.amountCents) &&
    params.amountCents > 0
  ) {
    query.set('am', (Math.round(params.amountCents) / 100).toFixed(2));
  }

  const trimmedNote = params.note?.trim();
  if (trimmedNote) {
    query.set('tn', trimmedNote.slice(0, 60));
  }

  return `upi://pay?${query.toString()}`;
}

export interface MyQrSharePayload {
  title: string;
  text: string;
  whatsappUrl: string;
}

/**
 * Builds Web Share text and WhatsApp `wa.me` fallback link containing the `upi://pay` URI.
 */
export function buildMyQrSharePayload(params: {
  vpa: string;
  name: string;
  amountCents?: number | null;
  note?: string;
  payerName?: string;
  payerPhone?: string;
  uri: string;
}): MyQrSharePayload {
  const cleanVpa = params.vpa.trim() || 'maya.lin@okbank';
  const cleanName = params.name.trim() || 'Maya Lin';
  const hasAmount =
    typeof params.amountCents === 'number' &&
    Number.isFinite(params.amountCents) &&
    params.amountCents > 0;
  const amountLabel = hasAmount ? fmtINR(Math.round(params.amountCents!)) : null;
  const trimmedNote = params.note?.trim();

  const greeting = params.payerName?.trim()
    ? `Hey ${params.payerName.trim()}!`
    : `Pay ${cleanName} via UPI`;

  const lines: string[] = [];
  if (amountLabel) {
    const noteSuffix = trimmedNote ? ` for "${trimmedNote}"` : '';
    lines.push(`${greeting} Requesting ${amountLabel}${noteSuffix}.`);
  } else {
    lines.push(`${greeting}${trimmedNote ? ` (${trimmedNote})` : ''}.`);
  }
  lines.push(`UPI ID: ${cleanVpa}`);
  lines.push(`UPI Link: ${params.uri}`);

  const text = lines.join('\n');
  const cleanPhone = (params.payerPhone || '').replace(/\D/g, '');
  const encoded = encodeURIComponent(text);
  const whatsappUrl = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;

  return {
    title: amountLabel ? `Pay ${cleanName} ${amountLabel}` : `${cleanName}'s UPI QR`,
    text,
    whatsappUrl,
  };
}

export interface CreditReconciliationResult {
  merged: Transaction[];
  addedCount: number;
  duplicateCount: number;
  verifiedPendingIds: string[];
  creditedAccountDeltas: Record<string, number>;
}

const PENDING_MATCH_WINDOW_MS = 72 * 60 * 60 * 1000;

function normalizeMatchTokens(value?: string): string[] {
  if (!value) return [];
  return value
    .toLowerCase()
    .replace(/[^a-z0-9@.\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 3);
}

function scorePendingIncomingMatch(pending: Transaction, credit: Transaction): number {
  let score = 1;
  const pendingTokens = new Set([
    ...normalizeMatchTokens(pending.merchant),
    ...normalizeMatchTokens(pending.note),
    ...normalizeMatchTokens(pending.paidToUpiId),
  ]);
  const creditTokens = [
    ...normalizeMatchTokens(credit.merchant),
    ...normalizeMatchTokens(credit.note),
    ...normalizeMatchTokens(credit.paidToUpiId),
  ];

  for (const token of creditTokens) {
    if (pendingTokens.has(token)) {
      score += 3;
    }
  }
  if (
    pending.paidToUpiId &&
    credit.paidToUpiId &&
    pending.paidToUpiId.toLowerCase() === credit.paidToUpiId.toLowerCase()
  ) {
    score += 5;
  }
  return score;
}

/**
 * Reconciles imported transactions against existing ones, matching incoming CREDIT SMS
 * rows (never debits) against open Pending incoming entries (e.g. from My QR) so they
 * transition cleanly from Pending -> Verified/Posted without creating duplicates.
 */
export function reconcileImportedTransactionsWithPendingCredits(
  existing: Transaction[],
  incoming: Transaction[]
): CreditReconciliationResult {
  const seenKeys = new Set<string>();
  const workingExisting = existing.map((tx) => ({ ...tx }));

  for (const tx of workingExisting) {
    if (tx.idempotencyKey) seenKeys.add(tx.idempotencyKey);
    seenKeys.add(tx.id);
  }

  const verifiedPendingIds: string[] = [];
  const creditedAccountDeltas: Record<string, number> = {};
  const additions: Transaction[] = [];
  let duplicateCount = 0;

  for (const tx of incoming) {
    const key = tx.idempotencyKey || tx.id;
    if (seenKeys.has(key) || seenKeys.has(tx.id)) {
      duplicateCount++;
      continue;
    }

    // Only credit (income) imports can verify a Pending incoming My QR entry — never debits.
    if (tx.type === 'income' && tx.status === 'posted') {
      const creditMs = new Date(tx.occurredAtUtc).getTime();
      let bestIndex = -1;
      let bestScore = -1;
      let bestTimeDiff = Number.POSITIVE_INFINITY;

      for (let i = 0; i < workingExisting.length; i++) {
        const candidate = workingExisting[i];
        if (candidate.status !== 'pending' || candidate.type !== 'income') continue;
        if (candidate.amountCents !== tx.amountCents) continue;

        const pendingMs = new Date(candidate.occurredAtUtc).getTime();
        const timeDiff =
          Number.isFinite(creditMs) && Number.isFinite(pendingMs)
            ? Math.abs(creditMs - pendingMs)
            : 0;
        if (timeDiff > PENDING_MATCH_WINDOW_MS) continue;

        const score = scorePendingIncomingMatch(candidate, tx);
        if (score > bestScore || (score === bestScore && timeDiff < bestTimeDiff)) {
          bestScore = score;
          bestTimeDiff = timeDiff;
          bestIndex = i;
        }
      }

      if (bestIndex >= 0) {
        const matched = workingExisting[bestIndex];
        const mergedNote = matched.note
          ? `${matched.note} · Verified via credit SMS`
          : tx.note || 'Verified via credit SMS';
        workingExisting[bestIndex] = {
          ...matched,
          status: 'posted',
          upiRef: tx.upiRef || matched.upiRef,
          paidToUpiId: tx.paidToUpiId || matched.paidToUpiId,
          merchant:
            matched.merchant === 'My QR Collect' || matched.merchant === 'UPI Collect QR'
              ? tx.merchant
              : matched.merchant,
          note: mergedNote,
        };
        verifiedPendingIds.push(matched.id);
        creditedAccountDeltas[matched.accountId] =
          (creditedAccountDeltas[matched.accountId] ?? 0) + matched.amountCents;
        seenKeys.add(key);
        seenKeys.add(tx.id);
        continue;
      }
    }

    seenKeys.add(key);
    seenKeys.add(tx.id);
    additions.push(tx);
  }

  const merged = [...additions, ...workingExisting].sort(
    (a, b) => new Date(b.occurredAtUtc).getTime() - new Date(a.occurredAtUtc).getTime()
  );

  return {
    merged,
    addedCount: additions.length,
    duplicateCount,
    verifiedPendingIds,
    creditedAccountDeltas,
  };
}
