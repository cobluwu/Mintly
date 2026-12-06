import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { MintlyWorkspaceState } from '../shared/types';
import { sanitizeWorkspaceState } from './storage';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionChecked = false;
let firestoreQuotaExhausted = false;

export function isFirestoreQuotaExhausted(): boolean {
  return firestoreQuotaExhausted;
}

function isQuotaOrRateError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /quota|resource-exhausted|rate|too many requests|429/i.test(msg);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      out[k] = v.map((item) =>
        item && typeof item === 'object' && !Array.isArray(item)
          ? stripUndefined(item as Record<string, unknown>)
          : item
      );
    } else if (v && typeof v === 'object' && !(v instanceof Date)) {
      if ('_methodName' in (v as Record<string, unknown>)) {
        out[k] = v;
      } else {
        out[k] = stripUndefined(v as Record<string, unknown>);
      }
    } else {
      out[k] = v;
    }
  }
  return out;
}

/**
 * Pure privacy-boundary serializer for Firestore cloud sync.
 * Only serializes user preferences and planning configuration (profile, budgets, vaults,
 * recurring bill rules). Never includes transactions, accounts, UPI VPAs/refs, QR payloads,
 * or SMS-imported text — all payment/UPI/SMS data stays strictly local in the browser.
 */
export function buildFirestorePreferencesPayload(uid: string, state: MintlyWorkspaceState) {
  const safeLang =
    state.profile.language === 'hinglish' || state.profile.language === 'en'
      ? state.profile.language
      : 'en';

  const profile = stripUndefined({
    uid,
    displayName: state.profile.displayName.slice(0, 80),
    email: state.profile.email ? state.profile.email.slice(0, 120) : undefined,
    university: state.profile.university ? state.profile.university.slice(0, 100) : undefined,
    currency: 'INR' as const,
    language: safeLang,
    allowanceAmountCents: Math.max(0, Math.round(state.profile.allowanceAmountCents)),
    nextAllowanceIso: state.profile.nextAllowanceIso.slice(0, 40),
    cycleDays: Math.min(90, Math.max(7, Math.round(state.profile.cycleDays))),
  });

  const budgets = state.budgets.map((b) =>
    stripUndefined({
      id: b.id,
      ownerId: uid,
      category: b.category,
      limitCents: Math.max(100, Math.round(b.limitCents)),
      currency: 'INR' as const,
      monthKey: b.monthKey.slice(0, 10),
    })
  );

  const vaults = state.vaults.map((v) =>
    stripUndefined({
      id: v.id,
      ownerId: uid,
      title: v.title.slice(0, 60),
      artworkKey: v.artworkKey,
      targetCents: Math.max(100, Math.round(v.targetCents)),
      savedCents: Math.max(0, Math.round(v.savedCents)),
      weeklyAutoCents:
        v.weeklyAutoCents != null ? Math.max(0, Math.round(v.weeklyAutoCents)) : undefined,
      currency: 'INR' as const,
      targetDateIso: v.targetDateIso ? v.targetDateIso.slice(0, 40) : undefined,
    })
  );

  const recurring = state.recurring.map((r) =>
    stripUndefined({
      id: r.id,
      ownerId: uid,
      title: r.title.slice(0, 60),
      type: r.type,
      category: String(r.category).slice(0, 30),
      amountCents: Math.max(100, Math.round(r.amountCents)),
      currency: 'INR' as const,
      cadence: r.cadence,
      nextDueIso: r.nextDueIso.slice(0, 40),
      active: Boolean(r.active),
    })
  );

  return { profile, budgets, vaults, recurring };
}

export async function testFirestoreConnection(): Promise<void> {
  if (connectionChecked || firestoreQuotaExhausted) return;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (isQuotaOrRateError(error)) {
      firestoreQuotaExhausted = true;
      console.warn('Firestore free-tier quota or rate limit reached; using local storage.');
      return;
    }
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleAuthProvider);
}

export async function signOutFirebase() {
  return signOut(auth);
}

export async function loadOrSeedFirestoreWorkspace(
  uid: string,
  fallbackState: MintlyWorkspaceState
): Promise<MintlyWorkspaceState> {
  if (firestoreQuotaExhausted) {
    return fallbackState;
  }
  await testFirestoreConnection();
  if (firestoreQuotaExhausted) {
    return fallbackState;
  }

  const userDocRef = doc(db, 'users', uid);

  try {
    const profileSnap = await getDoc(userDocRef);
    if (!profileSnap.exists()) {
      const seeded: MintlyWorkspaceState = {
        ...fallbackState,
        profile: {
          ...fallbackState.profile,
          uid,
          email: auth.currentUser?.email || fallbackState.profile.email,
          displayName: auth.currentUser?.displayName || fallbackState.profile.displayName,
        },
      };
      await persistFullWorkspaceToFirestore(uid, seeded);
      return seeded;
    }

    // Only load app preferences & planning config from Firestore.
    // Transactions, accounts/VPAs, circles, and SMS imports stay local to the device.
    const [budgetsSnap, vaultsSnap, recurringSnap] = await Promise.all([
      getDocs(collection(db, 'users', uid, 'budgets')),
      getDocs(collection(db, 'users', uid, 'vaults')),
      getDocs(collection(db, 'users', uid, 'recurring')),
    ]);

    const profileData = profileSnap.data();
    return sanitizeWorkspaceState(
      {
        ...fallbackState,
        profile: {
          ...fallbackState.profile,
          uid,
          displayName: String(
            profileData.displayName || fallbackState.profile.displayName || 'Student'
          ),
          email: profileData.email ? String(profileData.email) : fallbackState.profile.email,
          university: profileData.university
            ? String(profileData.university)
            : fallbackState.profile.university,
          currency: 'INR',
          language:
            profileData.language === 'hinglish' || profileData.language === 'en'
              ? profileData.language
              : fallbackState.profile.language,
          allowanceAmountCents:
            profileData.allowanceAmountCents != null
              ? Number(profileData.allowanceAmountCents)
              : fallbackState.profile.allowanceAmountCents,
          nextAllowanceIso: profileData.nextAllowanceIso
            ? String(profileData.nextAllowanceIso)
            : fallbackState.profile.nextAllowanceIso,
          cycleDays:
            profileData.cycleDays != null
              ? Number(profileData.cycleDays)
              : fallbackState.profile.cycleDays,
        },
        budgets:
          budgetsSnap.docs.length > 0
            ? budgetsSnap.docs.map((d) => d.data())
            : fallbackState.budgets,
        vaults:
          vaultsSnap.docs.length > 0
            ? vaultsSnap.docs.map((d) => d.data())
            : fallbackState.vaults,
        recurring:
          recurringSnap.docs.length > 0
            ? recurringSnap.docs.map((d) => d.data())
            : fallbackState.recurring,
      },
      fallbackState
    );
  } catch (error) {
    if (isQuotaOrRateError(error)) {
      firestoreQuotaExhausted = true;
      console.warn('Firestore quota/rate limit reached during load; falling back to local state.');
      return fallbackState;
    }
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function persistFullWorkspaceToFirestore(
  uid: string,
  state: MintlyWorkspaceState
): Promise<void> {
  if (firestoreQuotaExhausted) return;
  try {
    const payload = buildFirestorePreferencesPayload(uid, state);
    const batch = writeBatch(db);
    const userRef = doc(db, 'users', uid);

    batch.set(
      userRef,
      {
        ...payload.profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    for (const b of payload.budgets) {
      batch.set(doc(db, 'users', uid, 'budgets', String(b.id)), {
        ...b,
        updatedAt: serverTimestamp(),
      });
    }

    for (const v of payload.vaults) {
      batch.set(doc(db, 'users', uid, 'vaults', String(v.id)), {
        ...v,
        updatedAt: serverTimestamp(),
      });
    }

    for (const r of payload.recurring) {
      batch.set(doc(db, 'users', uid, 'recurring', String(r.id)), r);
    }

    await batch.commit();
  } catch (error) {
    if (isQuotaOrRateError(error)) {
      firestoreQuotaExhausted = true;
      console.warn('Firestore quota/rate limit reached during sync; continuing with local storage.');
      return;
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}
