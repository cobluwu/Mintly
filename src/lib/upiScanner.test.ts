import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEMO_SCANNER_QR_SAMPLES,
  generateClientUpiTxnRef,
  parseAndValidateUpiQr,
} from './upiScanner';

test('parseAndValidateUpiQr parses full upi://pay URI with pa, pn, am, tr, tn, mc, cu', () => {
  const res = parseAndValidateUpiQr(
    'upi://pay?pa=blinkit.pay@icici&pn=Blinkit%20Express&am=248.50&cu=INR&tr=BLK998877&tn=Hostel%20Snacks&mc=5411'
  );
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.payload.pa, 'blinkit.pay@icici');
  assert.equal(res.payload.pn, 'Blinkit Express');
  assert.equal(res.payload.amCents, 24850);
  assert.equal(res.payload.tr, 'BLK998877');
  assert.equal(res.payload.tn, 'Hostel Snacks');
  assert.equal(res.payload.mc, '5411');
  assert.equal(res.payload.cu, 'INR');
  assert.equal(res.payload.category, 'groceries');
});

test('parseAndValidateUpiQr allows absent cu and absent am, and generates client-side tr', () => {
  const res = parseAndValidateUpiQr(
    'upi://pay?pa=hostel.canteen@okaxis&pn=College%20Canteen&tn=Lunch',
    1731580000000
  );
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.payload.pa, 'hostel.canteen@okaxis');
  assert.equal(res.payload.amCents, null);
  assert.equal(res.payload.cu, 'INR');
  assert.ok(res.payload.tr.startsWith('MNT'));
  assert.ok(res.payload.tr.length >= 10);
});

test('parseAndValidateUpiQr rejects non-UPI QR payloads with friendly message', () => {
  const urlRes = parseAndValidateUpiQr('https://example.com/menu');
  assert.equal(urlRes.ok, false);
  if (urlRes.ok) return;
  assert.equal(urlRes.reason, 'not_upi');
  assert.equal(urlRes.message, "This doesn't look like a payment QR");

  const textRes = parseAndValidateUpiQr('WIFI:S:Hostel5G;T:WPA;P:secret;;');
  assert.equal(textRes.ok, false);
  if (textRes.ok) return;
  assert.equal(textRes.reason, 'not_upi');
});

test('parseAndValidateUpiQr enforces VPA format, INR currency, and positive 2-decimal amounts', () => {
  const badVpa = parseAndValidateUpiQr('upi://pay?pa=not-a-vpa&pn=Shop');
  assert.equal(badVpa.ok, false);
  if (!badVpa.ok) assert.equal(badVpa.reason, 'invalid_vpa');

  const badCurrency = parseAndValidateUpiQr('upi://pay?pa=shop@okicici&cu=USD&am=10');
  assert.equal(badCurrency.ok, false);
  if (!badCurrency.ok) assert.equal(badCurrency.reason, 'unsupported_currency');

  const tooManyDecimals = parseAndValidateUpiQr('upi://pay?pa=shop@okicici&am=12.345');
  assert.equal(tooManyDecimals.ok, false);
  if (!tooManyDecimals.ok) assert.equal(tooManyDecimals.reason, 'invalid_amount');

  const zeroAmount = parseAndValidateUpiQr('upi://pay?pa=shop@okicici&am=0');
  assert.equal(zeroAmount.ok, false);
  if (!zeroAmount.ok) assert.equal(zeroAmount.reason, 'invalid_amount');

  const negativeAmount = parseAndValidateUpiQr('upi://pay?pa=shop@okicici&am=-50');
  assert.equal(negativeAmount.ok, false);
  if (!negativeAmount.ok) assert.equal(negativeAmount.reason, 'invalid_amount');
});

test('generateClientUpiTxnRef and DEMO_SCANNER_QR_SAMPLES stay valid', () => {
  const ref = generateClientUpiTxnRef(1731580000000);
  assert.match(ref, /^MNT[A-Z0-9]{4,14}$/);
  assert.ok(DEMO_SCANNER_QR_SAMPLES.length >= 3);
  const validSample = parseAndValidateUpiQr(DEMO_SCANNER_QR_SAMPLES[0].uri);
  assert.equal(validSample.ok, true);
});
