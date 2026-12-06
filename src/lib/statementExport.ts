import { jsPDF } from 'jspdf';
import type {
  FinancialAccount,
  SpendingCategory,
  Transaction,
  UserProfile,
} from '../shared/types';
import { fmtINR, toIstDateKey } from '../shared/finance';

export const EXPORT_HISTORY_STORAGE_KEY = 'mintly.exports.v1';

export interface ExportHistoryEntry {
  id: string;
  format: 'csv' | 'pdf';
  startIso: string;
  endIso: string;
  rowCount: number;
  exportedAtUtc: string;
  filename: string;
}

export function loadExportHistory(): ExportHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(EXPORT_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExportHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function recordExportHistory(entry: ExportHistoryEntry): ExportHistoryEntry[] {
  const next = [entry, ...loadExportHistory()].slice(0, 10);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(EXPORT_HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

export function clearExportHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(EXPORT_HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function filterTransactionsByDateRange(
  transactions: Transaction[],
  startIso: string,
  endIso: string
): Transaction[] {
  const start = startIso.slice(0, 10);
  const end = endIso.slice(0, 10);
  return transactions
    .filter((tx) => {
      const dayKey = toIstDateKey(tx.occurredAtUtc);
      if (start && dayKey < start) return false;
      if (end && dayKey > end) return false;
      return true;
    })
    .sort((a, b) => new Date(b.occurredAtUtc).getTime() - new Date(a.occurredAtUtc).getTime());
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r?\n/g, ' ');
  if (/[",]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function formatPaymentModeLabel(tx: Transaction): string {
  if (tx.category === 'savings' || tx.type === 'transfer') return 'Transfer';
  switch (tx.paymentMode) {
    case 'upi':
      return 'UPI';
    case 'upi_lite':
      return 'UPI Lite';
    case 'cash':
      return 'Cash';
    case 'card':
      return 'Mess Card';
    case 'bank':
      return 'Bank';
    default:
      return 'UPI';
  }
}

function formatStatusLabel(tx: Transaction): string {
  if (tx.status === 'pending') return 'Pending';
  if (tx.status === 'reversed') return 'Reversed';
  if (tx.status === 'failed') return 'Failed';
  return tx.upiRef || tx.idempotencyKey?.startsWith('sms-') || tx.idempotencyKey?.startsWith('autopay-')
    ? 'Verified'
    : 'Posted';
}

export function buildTransactionsCsv(params: {
  transactions: Transaction[];
  accounts: FinancialAccount[];
  categoryLabels: Record<SpendingCategory, string>;
}): string {
  const { transactions, accounts, categoryLabels } = params;
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
  const header = 'date,merchant,category,amount,mode,account,status';

  const rows = transactions.map((tx) => {
    const date = toIstDateKey(tx.occurredAtUtc);
    const merchant = tx.merchant;
    const category = categoryLabels[tx.category] || tx.category;
    const signedRupees = (
      (tx.type === 'income' ? tx.amountCents : -tx.amountCents) / 100
    ).toFixed(2);
    const mode = formatPaymentModeLabel(tx);
    const account = accountMap.get(tx.accountId) || tx.accountId;
    const status = formatStatusLabel(tx);

    return [date, merchant, category, signedRupees, mode, account, status]
      .map((cell) => escapeCsvCell(String(cell)))
      .join(',');
  });

  return [header, ...rows].join('\n');
}

export function groupTransactionsByMonth(
  transactions: Transaction[]
): Array<{ monthKey: string; label: string; items: Transaction[] }> {
  const map = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const monthKey = toIstDateKey(tx.occurredAtUtc).slice(0, 7);
    const list = map.get(monthKey);
    if (list) list.push(tx);
    else map.set(monthKey, [tx]);
  }

  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([monthKey, items]) => {
      const [y, m] = monthKey.split('-').map(Number);
      const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, 1));
      const label = new Intl.DateTimeFormat('en-IN', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(dt);
      return { monthKey, label, items };
    });
}

function formatPdfINR(paise: number): string {
  // jsPDF standard Helvetica renders ASCII cleanly; use Rs. prefix for guaranteed glyph crispness
  const formatted = fmtINR(paise).replace(/₹/g, 'Rs. ');
  return formatted;
}

export function buildStatementPdfBlob(params: {
  transactions: Transaction[];
  accounts: FinancialAccount[];
  profile: UserProfile;
  startIso: string;
  endIso: string;
  categoryLabels: Record<SpendingCategory, string>;
}): Blob {
  const { transactions, accounts, profile, startIso, endIso, categoryLabels } = params;
  const accountMap = new Map(accounts.map((a) => [a.id, a.name]));
  const groups = groupTransactionsByMonth(transactions);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;

  const pagesToRender =
    groups.length > 0
      ? groups
      : [{ monthKey: startIso.slice(0, 7) || 'Statement', label: 'Selected Period', items: [] }];

  pagesToRender.forEach((group, pageIdx) => {
    if (pageIdx > 0) doc.addPage();

    // Deep Teal Mintly Header Banner (#0B3B3A)
    doc.setFillColor(11, 59, 58);
    doc.roundedRect(margin, 32, pageWidth - margin * 2, 76, 12, 12, 'F');

    // Mintly leaf-coin accent badge
    doc.setFillColor(169, 214, 184);
    doc.circle(margin + 26, 70, 12, 'F');
    doc.setFillColor(11, 59, 58);
    doc.circle(margin + 28, 70, 5.5, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.text('Mintly', margin + 46, 66);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(216, 238, 224);
    doc.text(
      `${profile.displayName}${profile.university ? ` · ${profile.university}` : ''}`,
      margin + 46,
      84
    );

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(group.label, pageWidth - margin - 16, 64, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(198, 226, 210);
    doc.text(`Range: ${startIso || 'All'} to ${endIso || 'Today'}`, pageWidth - margin - 16, 82, {
      align: 'right',
    });

    // Monthly Summary Totals Strip
    const moneyIn = group.items
      .filter((tx) => tx.type === 'income' && tx.status !== 'reversed')
      .reduce((s, tx) => s + tx.amountCents, 0);
    const moneyOut = group.items
      .filter((tx) => tx.type === 'expense' && tx.status !== 'reversed')
      .reduce((s, tx) => s + tx.amountCents, 0);
    const saved = group.items
      .filter((tx) => tx.category === 'savings' && tx.status !== 'reversed')
      .reduce((s, tx) => s + tx.amountCents, 0);

    const kpiY = 124;
    const kpiGap = 10;
    const kpiW = (pageWidth - margin * 2 - kpiGap * 2) / 3;
    const kpis = [
      { label: 'Money In', value: formatPdfINR(moneyIn) },
      { label: 'Money Out', value: formatPdfINR(moneyOut) },
      { label: 'Net / Vault Saved', value: formatPdfINR(Math.max(0, moneyIn - moneyOut) + saved) },
    ];

    kpis.forEach((kpi, idx) => {
      const x = margin + idx * (kpiW + kpiGap);
      doc.setFillColor(245, 248, 246);
      doc.setDrawColor(215, 227, 220);
      doc.roundedRect(x, kpiY, kpiW, 52, 8, 8, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(92, 114, 112);
      doc.text(kpi.label, x + 12, kpiY + 18);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12.5);
      doc.setTextColor(14, 43, 43);
      doc.text(kpi.value, x + 12, kpiY + 38);
    });

    // Table Header
    let y = 198;
    doc.setFillColor(232, 241, 235);
    doc.rect(margin, y, pageWidth - margin * 2, 22, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(11, 59, 58);

    const cols = {
      date: margin + 8,
      merchant: margin + 74,
      category: margin + 216,
      mode: margin + 312,
      account: margin + 366,
      amount: pageWidth - margin - 8,
    };

    doc.text('Date', cols.date, y + 14);
    doc.text('Merchant', cols.merchant, y + 14);
    doc.text('Category', cols.category, y + 14);
    doc.text('Mode', cols.mode, y + 14);
    doc.text('Account', cols.account, y + 14);
    doc.text('Amount', cols.amount, y + 14, { align: 'right' });

    y += 28;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);

    const maxRows = 26;
    const rows = group.items.slice(0, maxRows);
    rows.forEach((tx, rowIdx) => {
      if (rowIdx % 2 === 1) {
        doc.setFillColor(249, 251, 250);
        doc.rect(margin, y - 11, pageWidth - margin * 2, 19, 'F');
      }
      doc.setTextColor(14, 43, 43);
      doc.text(toIstDateKey(tx.occurredAtUtc), cols.date, y);
      doc.text(tx.merchant.slice(0, 26), cols.merchant, y);
      doc.setTextColor(92, 114, 112);
      doc.text((categoryLabels[tx.category] || tx.category).slice(0, 17), cols.category, y);
      doc.text(formatPaymentModeLabel(tx), cols.mode, y);
      doc.text((accountMap.get(tx.accountId) || 'Account').slice(0, 15), cols.account, y);

      const sign = tx.type === 'income' ? '+' : '-';
      doc.setTextColor(tx.type === 'income' ? 11 : 14, tx.type === 'income' ? 92 : 43, tx.type === 'income' ? 75 : 43);
      doc.text(`${sign}${formatPdfINR(tx.amountCents)}`, cols.amount, y, { align: 'right' });
      y += 20;
    });

    if (group.items.length > maxRows) {
      doc.setTextColor(92, 114, 112);
      doc.setFontSize(8);
      doc.text(
        `+ ${group.items.length - maxRows} additional entries in CSV export`,
        margin + 8,
        y + 4
      );
    }

    // Footer
    doc.setDrawColor(224, 232, 227);
    doc.line(margin, pageHeight - 42, pageWidth - margin, pageHeight - 42);
    doc.setFontSize(8);
    doc.setTextColor(108, 128, 125);
    doc.text('Mintly Student Statement · Generated locally on device', margin, pageHeight - 26);
    doc.text(
      `Page ${pageIdx + 1} of ${pagesToRender.length}`,
      pageWidth - margin,
      pageHeight - 26,
      { align: 'right' }
    );
  });

  return doc.output('blob');
}

export async function shareOrDownloadStatementBlob(
  blob: Blob,
  filename: string,
  title: string
): Promise<'shared' | 'downloaded'> {
  if (typeof navigator !== 'undefined' && typeof File !== 'undefined') {
    try {
      const file = new File([blob], filename, { type: blob.type });
      if (
        typeof navigator.canShare === 'function' &&
        typeof navigator.share === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({ title, files: [file] });
        return 'shared';
      }
    } catch {
      // Fall through to native blob download
    }
  }

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
