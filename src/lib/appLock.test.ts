import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_LOCK_TIMEOUT_MS,
  DEFAULT_APP_LOCK_CONFIG,
  base64UrlToBytes,
  bytesToBase64Url,
  createPinRecord,
  hashPin,
  isAppLockActive,
  isValidPin,
  shouldRelockAfterBackground,
  verifyPin,
} from './appLock';

test('isValidPin accepts strictly 4 digits', () => {
  assert.equal(isValidPin('1234'), true);
  assert.equal(isValidPin('0000'), true);
  assert.equal(isValidPin('123'), false);
  assert.equal(isValidPin('12345'), false);
  assert.equal(isValidPin('12a4'), false);
  assert.equal(isValidPin(''), false);
});

test('createPinRecord hashes PIN with salt and verifyPin validates accurately', async () => {
  const recA = await createPinRecord('2580');
  const recB = await createPinRecord('2580');

  assert.notEqual(recA.pinHash, '2580');
  assert.notEqual(recA.pinSalt, recB.pinSalt);
  assert.notEqual(recA.pinHash, recB.pinHash);

  const config = {
    ...DEFAULT_APP_LOCK_CONFIG,
    enabled: true,
    pinHash: recA.pinHash,
    pinSalt: recA.pinSalt,
  };

  assert.equal(await verifyPin('2580', config), true);
  assert.equal(await verifyPin('0000', config), false);
  assert.equal(await verifyPin('258', config), false);
});

test('hashPin rejects non-4-digit PINs', async () => {
  await assert.rejects(() => hashPin('12', 'salt'), /4 digits/);
});

test('isAppLockActive requires enabled plus PIN or biometric credential', () => {
  assert.equal(isAppLockActive(DEFAULT_APP_LOCK_CONFIG), false);
  assert.equal(
    isAppLockActive({ ...DEFAULT_APP_LOCK_CONFIG, enabled: true }),
    false
  );
  assert.equal(
    isAppLockActive({
      ...DEFAULT_APP_LOCK_CONFIG,
      enabled: true,
      pinHash: 'sha256_abc',
      pinSalt: 'salt',
    }),
    true
  );
  assert.equal(
    isAppLockActive({
      ...DEFAULT_APP_LOCK_CONFIG,
      enabled: true,
      biometricEnabled: true,
      biometricCredentialId: 'cred_123',
    }),
    true
  );
});

test('shouldRelockAfterBackground enforces the 2-minute threshold', () => {
  const start = 1_700_000_000_000;
  assert.equal(APP_LOCK_TIMEOUT_MS, 120_000);
  assert.equal(shouldRelockAfterBackground(null, start + 300_000), false);
  assert.equal(shouldRelockAfterBackground(start, start + 119_999), false);
  assert.equal(shouldRelockAfterBackground(start, start + 120_000), true);
  assert.equal(shouldRelockAfterBackground(start, start + 240_000), true);
});

test('base64url round-trips byte arrays cleanly', () => {
  const sample = new Uint8Array([0, 1, 2, 127, 128, 254, 255, 42]);
  const encoded = bytesToBase64Url(sample);
  assert.equal(/[+/=]/.test(encoded), false);
  const decoded = base64UrlToBytes(encoded);
  assert.deepEqual(Array.from(decoded), Array.from(sample));
});
