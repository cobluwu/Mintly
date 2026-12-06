// Demo-grade hashed 4-digit PIN in localStorage — not real security.
export const APP_LOCK_STORAGE_KEY = 'mintly.applock.v1';
export const APP_LOCK_TIMEOUT_MS = 2 * 60 * 1000; // 2 minutes in background

export interface AppLockConfig {
  enabled: boolean;
  pinHash: string | null;
  pinSalt: string | null;
  biometricEnabled: boolean;
  biometricCredentialId: string | null;
  biometricLabel?: string;
  updatedAtIso: string;
}

export const DEFAULT_APP_LOCK_CONFIG: AppLockConfig = {
  enabled: false,
  pinHash: null,
  pinSalt: null,
  biometricEnabled: false,
  biometricCredentialId: null,
  updatedAtIso: '',
};

export function isValidPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function isAppLockActive(config: AppLockConfig): boolean {
  return Boolean(
    config.enabled && (config.pinHash || (config.biometricEnabled && config.biometricCredentialId))
  );
}

export function shouldRelockAfterBackground(
  hiddenAtMs: number | null,
  resumedAtMs: number,
  timeoutMs: number = APP_LOCK_TIMEOUT_MS
): boolean {
  if (hiddenAtMs == null || !Number.isFinite(hiddenAtMs) || !Number.isFinite(resumedAtMs)) {
    return false;
  }
  return resumedAtMs - hiddenAtMs >= timeoutMs;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function base64UrlToBytes(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLen);
  if (typeof atob === 'function') {
    const binary = atob(base64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }
  return new Uint8Array(Buffer.from(base64, 'base64'));
}

export function generateSalt(): string {
  const bytes = new Uint8Array(12);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToBase64Url(bytes);
}

function fallbackHashString(input: string): string {
  // Deterministic fallback when Web Crypto subtle is unavailable in insecure contexts
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `fb_${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  if (!isValidPin(pin)) {
    throw new Error('PIN must be exactly 4 digits');
  }
  const payload = `mintly-pin-v1:${salt}:${pin}`;
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const encoded = new TextEncoder().encode(payload);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    return `sha256_${bytesToBase64Url(new Uint8Array(digest))}`;
  }
  return fallbackHashString(payload);
}

export async function createPinRecord(
  pin: string
): Promise<{ pinHash: string; pinSalt: string }> {
  const pinSalt = generateSalt();
  const pinHash = await hashPin(pin, pinSalt);
  return { pinHash, pinSalt };
}

export async function verifyPin(pin: string, config: AppLockConfig): Promise<boolean> {
  if (!isValidPin(pin) || !config.pinHash || !config.pinSalt) {
    return false;
  }
  const candidate = await hashPin(pin, config.pinSalt);
  if (candidate.length !== config.pinHash.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < candidate.length; i += 1) {
    diff |= candidate.charCodeAt(i) ^ config.pinHash.charCodeAt(i);
  }
  return diff === 0;
}

export function loadAppLockConfig(): AppLockConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_APP_LOCK_CONFIG };
  try {
    const raw = window.localStorage.getItem(APP_LOCK_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_APP_LOCK_CONFIG };
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      pinHash: typeof parsed.pinHash === 'string' && parsed.pinHash ? parsed.pinHash : null,
      pinSalt: typeof parsed.pinSalt === 'string' && parsed.pinSalt ? parsed.pinSalt : null,
      biometricEnabled: Boolean(parsed.biometricEnabled && parsed.biometricCredentialId),
      biometricCredentialId:
        typeof parsed.biometricCredentialId === 'string' && parsed.biometricCredentialId
          ? parsed.biometricCredentialId
          : null,
      biometricLabel: typeof parsed.biometricLabel === 'string' ? parsed.biometricLabel : undefined,
      updatedAtIso: typeof parsed.updatedAtIso === 'string' ? parsed.updatedAtIso : '',
    };
  } catch {
    return { ...DEFAULT_APP_LOCK_CONFIG };
  }
}

export function saveAppLockConfig(config: AppLockConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APP_LOCK_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAppLockConfig(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(APP_LOCK_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'credentials' in navigator &&
    typeof window.PublicKeyCredential !== 'undefined'
  );
}

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (!isWebAuthnSupported()) return false;
  try {
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
    return false;
  } catch {
    return false;
  }
}

export interface BiometricResult {
  ok: boolean;
  credentialId?: string;
  reason?: string;
}

export async function registerBiometricCredential(displayName: string): Promise<BiometricResult> {
  if (!isWebAuthnSupported()) {
    return {
      ok: false,
      reason: 'Biometric passkeys are not available in this browser. Use a 4-digit PIN instead.',
    };
  }
  try {
    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);
    const userId = new Uint8Array(16);
    window.crypto.getRandomValues(userId);
    const safeName = displayName.trim() || 'Mintly Student';

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'Mintly',
          id: window.location.hostname,
        },
        user: {
          id: userId,
          name: safeName,
          displayName: safeName,
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential || !credential.rawId) {
      return { ok: false, reason: 'Biometric setup was cancelled.' };
    }
    return {
      ok: true,
      credentialId: bytesToBase64Url(new Uint8Array(credential.rawId)),
    };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError') {
      return {
        ok: false,
        reason: 'Biometric prompt was cancelled or blocked by this preview frame. Your 4-digit PIN works everywhere.',
      };
    }
    if (name === 'SecurityError' || name === 'InvalidStateError') {
      return {
        ok: false,
        reason: 'Biometrics require a top-level HTTPS context. Use your 4-digit PIN here.',
      };
    }
    return {
      ok: false,
      reason: 'Could not register a biometric authenticator on this device. Use your 4-digit PIN.',
    };
  }
}

export async function authenticateBiometricCredential(
  credentialId: string
): Promise<BiometricResult> {
  if (!isWebAuthnSupported() || !credentialId) {
    return { ok: false, reason: 'Biometric unlock is unavailable. Enter your 4-digit PIN.' };
  }
  try {
    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);
    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname,
        allowCredentials: [
          {
            id: base64UrlToBytes(credentialId).buffer as ArrayBuffer,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 60000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return { ok: false, reason: 'Biometric verification was cancelled.' };
    }
    return { ok: true, credentialId };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError') {
      return { ok: false, reason: 'Biometric unlock was cancelled. Enter your 4-digit PIN.' };
    }
    return { ok: false, reason: 'Biometric unlock unavailable here. Enter your 4-digit PIN.' };
  }
}
