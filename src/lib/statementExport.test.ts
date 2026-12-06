import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../shared/seed';
import { TRANSLATIONS } from '../shared/i18n';
import {
  buildStatementPdfBlob,
  buildTransactionsCsv,
  filterTransactionsByDateRange,
  groupTransactionsByMonth,
} from './statementExport';

test('buildTransactionsCsv exports exact required columns and escapes commas safely', () => {
  const seed = createInitialSeedState('2026-11-15T10:00:00.000Z');
  const csv = buildTransactionsCsv({
    transactions: [
      {
        ...seed.transactions[0],
        merchant: 'Sharma, Chai & Snacks',
        amountCents: 4550,
        type: 'expense',
        paymentMode: 'upi',
        status: 'posted',
      },
    ],
    accounts: seed.accounts,
    categoryLabels: TRANSLATIONS.en.categories,
  });

  const lines = csv.split('\n');
  assert.equal(lines[0], 'date,merchant,category,amount,mode,account,status');
  assert.ok(lines[1].includes('"Sharma, Chai & Snacks"'));
  assert.ok(lines[1].includes('-45.50'));
  assert.ok(lines[1].includes('UPI'));
});

test('filterTransactionsByDateRange and groupTransactionsByMonth segment statements accurately', () => {
  const seed = createInitialSeedState('2026-11-15T10:00:00.000Z');
  const filtered = filterTransactionsByDateRange(
    seed.transactions,
    '2026-11-01',
    '2026-11-30'
  );
  assert.ok(filtered.length > 0);
  const grouped = groupTransactionsByMonth(filtered);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].monthKey, '2026-11');
});

test('buildStatementPdfBlob returns a valid non-empty PDF blob client-side', async () => {
  const seed = createInitialSeedState('2026-11-15T10:00:00.000Z');
  const blob = buildStatementPdfBlob({
    transactions: seed.transactions.slice(0, 12),
    accounts: seed.accounts,
    profile: seed.profile,
    startIso: '2026-10-01',
    endIso: '2026-11-30',
    categoryLabels: TRANSLATIONS.en.categories,
  });

  assert.equal(blob.type, 'application/pdf');
  assert.ok(blob.size > 1000);
  const head = await blob.slice(0, 5).text();
  assert.equal(head, '%PDF-');
});
