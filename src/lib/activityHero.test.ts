import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveActivityHeroPresentation } from './activityHero';

test('empty month uses genuine empty framing with no placeholder badge and no unlabeled bar', () => {
  const res = resolveActivityHeroPresentation({
    totalSpentCents: 0,
    totalIncomeCents: 0,
    totalSavedCents: 0,
    previousMonthSpentCents: 0,
    daysRemaining: 25,
    dayOfMonth: 6,
    daysInMonth: 31,
    language: 'en',
  });

  assert.equal(res.mode, 'empty');
  assert.equal(res.eyebrow, 'No spending logged yet');
  assert.equal(res.statusBadge, null);
  assert.equal(res.showCategoryBar, false);
  assert.ok(res.lowDataNote && res.lowDataNote.includes('category breakdown'));
});

test('income-only month leads with Money in figure instead of misleading ₹0 spend', () => {
  const res = resolveActivityHeroPresentation({
    totalSpentCents: 0,
    totalIncomeCents: 20000, // ₹200
    totalSavedCents: 0,
    previousMonthSpentCents: 0,
    daysRemaining: 25,
    dayOfMonth: 6,
    daysInMonth: 31,
    language: 'en',
  });

  assert.equal(res.mode, 'income_only');
  assert.equal(res.eyebrow, 'Money in this month');
  assert.equal(res.headlineAmountCents, 20000);
  assert.equal(res.headlineSigned, true);
  assert.equal(res.showCategoryBar, false);
  assert.deepEqual(res.statusBadge, {
    kind: 'cycle',
    tone: 'sage',
    label: '25d left in cycle',
  });
  assert.ok(res.lowDataNote && res.lowDataNote.includes('add an expense'));
});

test('active spending month without previous month shows cycle days remaining and labeled category bar', () => {
  const res = resolveActivityHeroPresentation({
    totalSpentCents: 45000,
    totalIncomeCents: 1200000,
    totalSavedCents: 0,
    previousMonthSpentCents: 0,
    daysRemaining: 18,
    dayOfMonth: 12,
    daysInMonth: 30,
    language: 'en',
  });

  assert.equal(res.mode, 'active_spending');
  assert.equal(res.eyebrow, 'This month so far');
  assert.equal(res.headlineAmountCents, 45000);
  assert.equal(res.headlineSigned, false);
  assert.equal(res.showCategoryBar, true);
  assert.equal(res.barCaptionLeft, 'Category share');
  assert.equal(res.barCaptionRight, 'Today · Day 12 of 30');
  assert.deepEqual(res.statusBadge, {
    kind: 'cycle',
    tone: 'sage',
    label: '18d left in cycle',
  });
});

test('active spending month with previous month shows real delta badge', () => {
  const res = resolveActivityHeroPresentation({
    totalSpentCents: 80000,
    totalIncomeCents: 1200000,
    totalSavedCents: 10000,
    previousMonthSpentCents: 100000,
    daysRemaining: 10,
    dayOfMonth: 20,
    daysInMonth: 30,
    language: 'en',
  });

  assert.equal(res.mode, 'active_spending');
  assert.equal(res.showCategoryBar, true);
  assert.deepEqual(res.statusBadge, {
    kind: 'delta',
    tone: 'sage',
    direction: 'down',
    label: '₹200 vs last month',
  });
});
