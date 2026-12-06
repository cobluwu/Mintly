import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAllowanceSummaryLine,
  extractDayOfMonthFromIso,
  formatOrdinalDay,
  getDefaultBillsForStayType,
  validateCustomVaultDraft,
  validateStep0Inputs,
  validateStep1Bills,
  validateStep2Vaults,
  validateStep3Lock,
} from './onboardingWizard';

test('formatOrdinalDay handles English ordinals accurately', () => {
  assert.equal(formatOrdinalDay(1), '1st');
  assert.equal(formatOrdinalDay(2), '2nd');
  assert.equal(formatOrdinalDay(3), '3rd');
  assert.equal(formatOrdinalDay(4), '4th');
  assert.equal(formatOrdinalDay(11), '11th');
  assert.equal(formatOrdinalDay(12), '12th');
  assert.equal(formatOrdinalDay(13), '13th');
  assert.equal(formatOrdinalDay(21), '21st');
  assert.equal(formatOrdinalDay(22), '22nd');
  assert.equal(formatOrdinalDay(23), '23rd');
  assert.equal(formatOrdinalDay(28), '28th');
});

test('buildAllowanceSummaryLine renders live one-line preview with optional second source', () => {
  assert.equal(
    buildAllowanceSummaryLine({
      primaryCents: 1200000,
      dateIso: '2027-01-01',
      language: 'en',
    }),
    '₹12,000 lands on the 1st'
  );

  assert.equal(
    buildAllowanceSummaryLine({
      primaryCents: 1200000,
      secondaryCents: 400000,
      secondarySource: 'scholarship',
      dateIso: '2027-01-05',
      language: 'en',
    }),
    '₹16,000 lands on the 5th (incl. ₹4,000 scholarship)'
  );

  assert.equal(
    buildAllowanceSummaryLine({
      primaryCents: 1000000,
      dateIso: '2027-01-03',
      language: 'hinglish',
    }),
    '₹10,000 har mahine 3rd ko aayega'
  );
});

test('getDefaultBillsForStayType pre-populates hostel, PG, and home bills accurately', () => {
  const hostelBills = getDefaultBillsForStayType('hostel');
  assert.ok(hostelBills.some((b) => /hostel mess/i.test(b.title)));
  assert.equal(hostelBills.length, 2);

  const pgBills = getDefaultBillsForStayType('pg');
  assert.ok(pgBills.some((b) => /pg rent/i.test(b.title)));
  assert.equal(pgBills.length, 3);

  const homeBills = getDefaultBillsForStayType('home');
  assert.equal(homeBills.length, 0);
});

test('onboarding step validators enforce inline checks accurately', () => {
  assert.equal(
    validateStep0Inputs({
      allowanceRaw: '',
      dateIso: '2027-01-01',
      hasSecondary: false,
      secondaryRaw: '',
      startingBalanceRaw: '',
    }).valid,
    false
  );
  assert.equal(
    validateStep0Inputs({
      allowanceRaw: '12000',
      dateIso: '2027-01-01',
      hasSecondary: true,
      secondaryRaw: '3500',
      startingBalanceRaw: '0',
    }).valid,
    true
  );
  assert.equal(
    validateStep0Inputs({
      allowanceRaw: '12000',
      dateIso: '2027-01-01',
      hasSecondary: false,
      secondaryRaw: '',
      startingBalanceRaw: '-500',
    }).valid,
    false
  );

  const hostelBills = getDefaultBillsForStayType('hostel');
  assert.equal(validateStep1Bills(hostelBills).valid, true);
  assert.equal(
    validateStep1Bills([{ ...hostelBills[0], amountCents: 0, enabled: true }]).valid,
    false
  );
  assert.equal(
    validateStep1Bills([{ ...hostelBills[0], amountCents: 0, enabled: false }]).valid,
    true
  );

  assert.equal(
    validateStep2Vaults({ selectedVaultKeys: [], customVaults: [] }).valid,
    false
  );
  assert.equal(
    validateStep2Vaults({
      selectedVaultKeys: [],
      customVaults: [{ id: 'v_custom', title: 'Guitar Fund', targetCents: 850000, artworkKey: 'emergency' }],
    }).valid,
    true
  );

  assert.equal(validateCustomVaultDraft({ title: 'A', targetRaw: '5000' }).valid, false);
  assert.equal(validateCustomVaultDraft({ title: 'Guitar', targetRaw: '50' }).valid, false);
  assert.equal(validateCustomVaultDraft({ title: 'Guitar', targetRaw: '8500' }).valid, true);

  assert.equal(validateStep3Lock({ pinInput: '', pinConfirm: '' }).valid, true);
  assert.equal(validateStep3Lock({ pinInput: '12', pinConfirm: '' }).valid, false);
  assert.equal(validateStep3Lock({ pinInput: '1234', pinConfirm: '4321' }).valid, false);
  assert.equal(validateStep3Lock({ pinInput: '1234', pinConfirm: '1234' }).valid, true);

  assert.equal(extractDayOfMonthFromIso('2027-01-31'), 28);
  assert.equal(extractDayOfMonthFromIso('2027-01-07'), 7);
});
