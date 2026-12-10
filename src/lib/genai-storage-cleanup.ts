/**
 * Removes what earlier builds stored for the GunnyBot assistant (POA&M 05).
 *
 * The default build carries no assistant, so nothing it left behind should
 * linger on a shared workstation. The disabled GunnyBot runtime
 * (src/genai/disabled.tsx) calls this once per app load. It holds key
 * names only: no assistant code, no address.
 *
 * What earlier builds stored, from the source (git history of
 * src/lib/gunnybot and src/components/gunnybot):
 * - localStorage `gunnybot.proxy.v1`: the saved proxy URL per provider
 *   (lib/gunnybot/proxy-config.ts). Every `gunnybot.` key is removed, the
 *   same prefix clearAllLocalData uses.
 * - sessionStorage `gunnybot-key-<provider>`: API keys mirrored by builds
 *   before the memory-only keyring (lib/gunnybot/keyring.ts purges the
 *   same prefix).
 * - IndexedDB: no build wrote assistant data there. Any `gunnybot` key in
 *   the `settings` store of the `semperscribe` database is deleted anyway,
 *   so the sweep covers every store the app owns.
 */
import { openDb, txDone, SETTINGS_STORE } from '@/lib/document-library';

export const ASSISTANT_LOCAL_STORAGE_PREFIX = 'gunnybot.';
export const ASSISTANT_SESSION_STORAGE_PREFIX = 'gunnybot-key-';
export const ASSISTANT_IDB_KEY_PREFIX = 'gunnybot';

function sweep(storage: Storage | undefined, prefix: string): string[] {
  const removed: string[] = [];
  if (!storage) return removed;
  try {
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i);
      if (key !== null && key.startsWith(prefix)) {
        storage.removeItem(key);
        removed.push(key);
      }
    }
  } catch {
    // Storage blocked (private mode, policy). Nothing readable to remove.
  }
  return removed;
}

function webStorage(name: 'localStorage' | 'sessionStorage'): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window[name];
  } catch {
    return undefined;
  }
}

/** Synchronous half: localStorage and sessionStorage. Returns the keys removed. */
export function clearStoredAssistantWebStorage(): string[] {
  return [
    ...sweep(webStorage('localStorage'), ASSISTANT_LOCAL_STORAGE_PREFIX),
    ...sweep(webStorage('sessionStorage'), ASSISTANT_SESSION_STORAGE_PREFIX),
  ];
}

/** IndexedDB half: every `gunnybot*` key in semperscribe/settings. */
export async function clearStoredAssistantIndexedDb(): Promise<void> {
  if (typeof indexedDB === 'undefined' || typeof IDBKeyRange === 'undefined') return;
  const db = await openDb();
  try {
    const tx = db.transaction(SETTINGS_STORE, 'readwrite');
    tx.objectStore(SETTINGS_STORE).delete(
      IDBKeyRange.bound(ASSISTANT_IDB_KEY_PREFIX, ASSISTANT_IDB_KEY_PREFIX + '￿'),
    );
    await txDone(tx);
  } finally {
    db.close();
  }
}

/** Both halves. Never throws: a failed sweep must not break app load. */
export async function clearStoredAssistantSettings(): Promise<void> {
  clearStoredAssistantWebStorage();
  try {
    await clearStoredAssistantIndexedDb();
  } catch {
    // IndexedDB unavailable or blocked by an older tab. Retried next load.
  }
}
