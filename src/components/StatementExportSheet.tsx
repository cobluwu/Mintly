import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Download, FileSpreadsheet, FileText } from 'lucide-react';
import type {
  FinancialAccount,
  LanguageCode,
  SpendingCategory,
  Transaction,
  UserProfile,
} from '../shared/types';
import { fmtINR, toIstDateKey } from '../shared/finance';
import {
  buildStatementPdfBlob,
  buildTransactionsCsv,
  filterTransactionsByDateRange,
  loadExportHistory,
  recordExportHistory,
  shareOrDownloadStatementBlob,
  type ExportHistoryEntry,
} from '../lib/statementExport';
import { triggerHaptic } from '../shared/motion';
import { WhiteCard } from './ui';

interface StatementExportSheetProps {
  transactions: Transaction[];
  accounts: FinancialAccount[];
  profile: UserProfile;
  categoryLabels: Record<SpendingCategory, string>;
  language: LanguageCode;
  onClose: () => void;
  onExportSuccess?: (message: string) => void;
}

export const StatementExportSheet: React.FC<StatementExportSheetProps> = ({
  transactions,
  accounts,
  profile,
  categoryLabels,
  language,
  onClose,
  onExportSuccess,
}) => {
  const isHi = language === 'hinglish';
  const latestDay = useMemo(() => {
    if (transactions.length === 0) return toIstDateKey(new Date().toISOString());
    return toIstDateKey(transactions[0].occurredAtUtc);
  }, [transactions]);

  const earliestDay = useMemo(() => {
    if (transactions.length === 0) return latestDay;
    return toIstDateKey(transactions[transactions.length - 1].occurredAtUtc);
  }, [latestDay, transactions]);

  const [startIso, setStartIso] = useState<string>(earliestDay);
  const [endIso, setEndIso] = useState<string>(latestDay);
  const [format, setFormat] = useState<'csv' | 'pdf'>('csv');
  const [exporting, setExporting] = useState(false);
  const [history, setHistory] = useState<ExportHistoryEntry[]>(() => loadExportHistory());
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const matching = useMemo(
    () => filterTransactionsByDateRange(transactions, startIso, endIso),
    [transactions, startIso, endIso]
  );

  const totals = useMemo(() => {
    let spent = 0;
    let income = 0;
    for (const tx of matching) {
      if (tx.status === 'reversed') continue;
      if (tx.type === 'expense') spent += tx.amountCents;
      else if (tx.type === 'income') income += tx.amountCents;
    }
    return { spent, income };
  }, [matching]);

  const applyPreset = (preset: 'month' | '30d' | 'all') => {
    triggerHaptic(6);
    if (preset === 'all') {
      setStartIso(earliestDay);
      setEndIso(latestDay);
      return;
    }
    if (preset === 'month') {
      setStartIso(`${latestDay.slice(0, 7)}-01`);
      setEndIso(latestDay);
      return;
    }
    const [y, m, d] = latestDay.split('-').map(Number);
    const startDt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) - 30));
    setStartIso(startDt.toISOString().slice(0, 10));
    setEndIso(latestDay);
  };

  const handleExport = async () => {
    if (matching.length === 0 || exporting) return;
    setExporting(true);
    setStatusMessage(null);
    triggerHaptic(12);

    try {
      const slug = `mintly-statement-${startIso}_to_${endIso}`;
      let blob: Blob;
      let filename: string;

      if (format === 'csv') {
        const csvText = buildTransactionsCsv({
          transactions: matching,
          accounts,
          categoryLabels,
        });
        blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
        filename = `${slug}.csv`;
      } else {
        blob = buildStatementPdfBlob({
          transactions: matching,
          accounts,
          profile,
          startIso,
          endIso,
          categoryLabels,
        });
        filename = `${slug}.pdf`;
      }

      const outcome = await shareOrDownloadStatementBlob(
        blob,
        filename,
        `Mintly Statement (${startIso} to ${endIso})`
      );

      const entry: ExportHistoryEntry = {
        id: `exp_${Date.now()}`,
        format,
        startIso,
        endIso,
        rowCount: matching.length,
        exportedAtUtc: new Date().toISOString(),
        filename,
      };
      const updated = recordExportHistory(entry);
      setHistory(updated);

      const msg =
        outcome === 'shared'
          ? isHi
            ? `${format.toUpperCase()} share sheet khul gaya (${matching.length} entries)`
            : `Shared ${format.toUpperCase()} statement (${matching.length} entries)`
          : isHi
            ? `${filename} download ho gaya (${matching.length} entries)`
            : `Saved ${filename} (${matching.length} entries)`;
      setStatusMessage(msg);
      onExportSuccess?.(msg);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="statement-export-sheet">
      {/* Quick Range Presets */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'month', label: isHi ? 'Yeh Mahina' : 'This Month' },
            { id: '30d', label: isHi ? 'Last 30 Din' : 'Last 30 Days' },
            { id: 'all', label: isHi ? 'Saare Entries' : 'All History' },
          ] as const
        ).map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => applyPreset(preset.id)}
            className="min-h-[34px] px-3 rounded-full bg-[var(--surface-l2)] border border-[var(--hairline-soft)] text-xs font-medium text-[var(--ink)] hover:bg-[var(--sage-100)]/60 cursor-pointer transition-colors"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Date Range Pickers */}
      <div className="grid grid-cols-2 gap-2.5">
        <label className="space-y-1">
          <span className="text-[11px] font-medium text-[var(--muted)] flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>{isHi ? 'Start Date' : 'From'}</span>
          </span>
          <input
            type="date"
            value={startIso}
            onChange={(e) => setStartIso(e.target.value)}
            className="w-full min-h-[44px] rounded-[14px] bg-[var(--surface-l2)] border border-[var(--hairline-soft)] px-3 text-xs font-mono text-[var(--ink)] focus:outline-none focus:border-[var(--teal-900)]"
          />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] font-medium text-[var(--muted)] flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            <span>{isHi ? 'End Date' : 'To'}</span>
          </span>
          <input
            type="date"
            value={endIso}
            onChange={(e) => setEndIso(e.target.value)}
            className="w-full min-h-[44px] rounded-[14px] bg-[var(--surface-l2)] border border-[var(--hairline-soft)] px-3 text-xs font-mono text-[var(--ink)] focus:outline-none focus:border-[var(--teal-900)]"
          />
        </label>
      </div>

      {/* Format Selector: CSV vs PDF */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(6);
            setFormat('csv');
          }}
          data-testid="export-format-csv"
          className={`p-3.5 rounded-[18px] border text-left space-y-1 cursor-pointer transition-all ${
            format === 'csv'
              ? 'bg-[var(--sage-100)]/80 border-[var(--teal-900)]'
              : 'bg-[var(--surface-l2)] border-[var(--hairline-soft)] hover:bg-[var(--surface-subtle)]'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--ink)]">
            <FileSpreadsheet className="w-4 h-4 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />
            <span>CSV</span>
          </div>
          <p className="text-[11px] text-[var(--muted)] leading-snug">
            {isHi ? 'Excel / Sheets ke liye 7 columns' : 'Spreadsheet · 7 ledger columns'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(6);
            setFormat('pdf');
          }}
          data-testid="export-format-pdf"
          className={`p-3.5 rounded-[18px] border text-left space-y-1 cursor-pointer transition-all ${
            format === 'pdf'
              ? 'bg-[var(--sage-100)]/80 border-[var(--teal-900)]'
              : 'bg-[var(--surface-l2)] border-[var(--hairline-soft)] hover:bg-[var(--surface-subtle)]'
          }`}
        >
          <div className="flex items-center gap-2 text-sm font-medium text-[var(--ink)]">
            <FileText className="w-4 h-4 text-[var(--teal-900)] dark:text-[var(--sage-300)]" />
            <span>PDF</span>
          </div>
          <p className="text-[11px] text-[var(--muted)] leading-snug">
            {isHi ? 'Har mahine ka clean 1-page statement' : 'One page per month · Mintly layout'}
          </p>
        </button>
      </div>

      {/* Preview Summary */}
      <WhiteCard className="p-3.5 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[var(--ink)] tabular-nums">
            {matching.length} {isHi ? 'transactions ready' : 'matching transactions'}
          </p>
          <p className="text-[11px] font-mono text-[var(--muted)] tabular-nums">
            In +{fmtINR(totals.income)} · Out -{fmtINR(totals.spent)}
          </p>
        </div>
        <span className="rounded-full px-2.5 py-1 bg-[var(--surface-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          {isHi ? 'On-Device' : 'Local Only'}
        </span>
      </WhiteCard>

      {statusMessage && (
        <div
          role="status"
          data-testid="export-success-banner"
          className="rounded-[16px] bg-[var(--sage-100)]/75 border border-[var(--sage-300)]/50 px-3.5 py-2.5 text-xs font-medium text-[var(--teal-900)] dark:text-[var(--sage-300)] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Primary Action */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[46px] px-4 rounded-full bg-[var(--surface-l2)] border border-[var(--hairline-soft)] text-sm font-medium text-[var(--ink)] cursor-pointer"
        >
          {isHi ? 'Band Karo' : 'Close'}
        </button>
        <button
          type="button"
          disabled={matching.length === 0 || exporting}
          onClick={handleExport}
          data-testid="export-download-btn"
          className="flex-1 min-h-[46px] rounded-full bg-[var(--teal-900)] hover:bg-[var(--teal-800)] disabled:opacity-40 text-white text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Download className="w-4 h-4" />
          <span>
            {exporting
              ? isHi
                ? 'Generating…'
                : 'Generating…'
              : `${isHi ? 'Export' : 'Export'} ${format.toUpperCase()}`}
          </span>
        </button>
      </div>

      {/* Recent Exports */}
      {history.length > 0 && (
        <div className="pt-1 space-y-1.5">
          <p className="text-[11px] font-medium text-[var(--muted)]">
            {isHi ? 'Recent Exports' : 'Recent Exports'}
          </p>
          <div className="space-y-1">
            {history.slice(0, 3).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 text-[11px] text-[var(--muted)] px-2.5 py-1.5 rounded-[12px] bg-[var(--surface-l2)]/70 border border-[var(--hairline-soft)]"
              >
                <span className="font-mono truncate">{item.filename}</span>
                <span className="shrink-0 tabular-nums">{item.rowCount} rows</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
