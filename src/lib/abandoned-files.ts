/**
 * Removes attached files whose tab has closed and which nothing stored
 * refers to. A file is written under its tab's working copy when it is
 * attached. Save copies it and loading a template detaches it, and both
 * leave the original in place, because the open tab can still undo.
 * Nothing removed it later, so evidence outlived its document.
 *
 * Each open tab holds a Web Lock named for its autosave session. The
 * browser releases the lock when the tab closes or crashes, which is the
 * one reliable sign that its undo history is gone.
 */
import { DOCUMENTS_STORE, FILES_STORE, openDb, SETTINGS_STORE, txDone, WORKING_COPY_DOC_ID, workingCopyDocIdFor } from '@/lib/document-library';
import { getAutosaveSessionId } from '@/lib/autosave';
import { LOCKING_SESSION_PREFIX, locksAvailable } from '@/lib/session-locks';

const LOCK_PREFIX = 'semperscribe-session:';
/** Files from before tabs held locks. A tab that old is not still open. */
const UNLOCKED_FILE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Marks a session as open until this tab closes. Never released sooner:
 * a tab that moves to a new session can still hold files under the old.
 * Shared, because a duplicated tab starts with the same session.
 */
export function holdSession(sessionId: string): void {
  if (!locksAvailable()) return;
  navigator.locks
    .request(`${LOCK_PREFIX}${sessionId}`, { mode: 'shared' }, () => new Promise<void>(() => {}))
    .catch((error) => console.error('Session lock failed', error));
}

/** Enclosure ids carry the time they were attached: `att-<ms>-<random>`. */
function attachedAt(fileId: string): number | null {
  const match = /^att-(\d+)-/.exec(fileId);
  return match ? Number(match[1]) : null;
}

/** Returns how many files were removed. Removes none when it cannot tell which tabs are open. */
export async function sweepAbandonedFiles(): Promise<number> {
  if (!locksAvailable()) return 0;
  const { held = [] } = await navigator.locks.query();
  const openOwners = new Set(
    held.flatMap(({ name }) => (name?.startsWith(LOCK_PREFIX) ? [workingCopyDocIdFor(name.slice(LOCK_PREFIX.length))] : [])),
  );
  openOwners.add(workingCopyDocIdFor(getAutosaveSessionId()));

  const abandoned = (fileId: string, owner: string): boolean => {
    if (owner !== WORKING_COPY_DOC_ID && !owner.startsWith(`${WORKING_COPY_DOC_ID}:`)) return false;
    if (openOwners.has(owner)) return false;
    if (owner.startsWith(`${WORKING_COPY_DOC_ID}:${LOCKING_SESSION_PREFIX}`)) return true;
    const at = attachedAt(fileId);
    return at !== null && Date.now() - at > UNLOCKED_FILE_MAX_AGE_MS;
  };

  const db = await openDb();
  try {
    // One transaction, so no save or recovery can land between the check
    // and the delete.
    const tx = db.transaction([DOCUMENTS_STORE, SETTINGS_STORE, FILES_STORE], 'readwrite');
    const documents = tx.objectStore(DOCUMENTS_STORE).getAll();
    const settings = tx.objectStore(SETTINGS_STORE).getAll();
    let removed = 0;
    settings.onsuccess = () => {
      // Any mention keeps a file, so a new kind of reference is safe
      // without a change here. Records hold ids, never file bytes.
      const stored = JSON.stringify([documents.result, settings.result]);
      const files = tx.objectStore(FILES_STORE);
      // The index gives owner and id without loading the bytes.
      const cursorReq = files.index('docId').openKeyCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (!cursor) return;
        const fileId = String(cursor.primaryKey);
        if (abandoned(fileId, String(cursor.key)) && !stored.includes(JSON.stringify(fileId))) {
          files.delete(cursor.primaryKey);
          removed += 1;
        }
        cursor.continue();
      };
    };
    await txDone(tx);
    return removed;
  } finally {
    db.close();
  }
}
