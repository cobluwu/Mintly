import { STORAGE_KEY } from './storage';

export type LaunchMode = 'demo' | 'fresh';

export const LAUNCH_MODE_STORAGE_KEY = 'mintly_launch_mode_v1';

export function readStoredLaunchMode(): LaunchMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAUNCH_MODE_STORAGE_KEY);
    if (raw === 'demo' || raw === 'fresh') return raw;
  } catch {
    // Ignore storage read errors
  }
  return null;
}

export function saveStoredLaunchMode(mode: LaunchMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAUNCH_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write errors
  }
}

export function clearStoredLaunchMode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LAUNCH_MODE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function hasStoredWorkspaceInLocalStorage(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return typeof raw === 'string' && raw.trim().length > 0;
  } catch {
    return false;
  }
}

/**
 * Checks whether the browser has any existing Mintly IndexedDB database.
 * Gracefully returns false when indexedDB.databases() is unavailable.
 */
export async function hasStoredMintlyIndexedDb(): Promise<boolean> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return false;
  try {
    const idb = window.indexedDB as IDBFactory & {
      databases?: () => Promise<Array<{ name?: string }>>;
    };
    if (typeof idb.databases !== 'function') return false;
    const dbs = await idb.databases();
    return dbs.some(
      (db) => typeof db.name === 'string' && /^mintly/i.test(db.name)
    );
  } catch {
    return false;
  }
}

export interface ResolveLaunchModeParams {
  storedMode: LaunchMode | null;
  hasStoredWorkspace: boolean;
  search: string;
}

/**
 * Pure decision function for initial launch routing:
 * - `?autostart=1` jumps directly into demo mode for automated flows & quick previews.
 * - Persisted launch mode ('demo' | 'fresh') is always respected on returning visits.
 * - Legacy returning browsers that already have stored workspace state skip the prompt.
 * - Completely new browsers (no stored state) return `null` to show Launch Choice.
 */
export function resolveInitialLaunchMode(
  params: ResolveLaunchModeParams
): LaunchMode | null {
  if (params.search && params.search.includes('autostart=1')) {
    return 'demo';
  }
  if (params.storedMode === 'demo' || params.storedMode === 'fresh') {
    return params.storedMode;
  }
  if (params.hasStoredWorkspace) {
    return 'demo';
  }
  return null;
}
