/**
 * Whether this browser can say which tabs are open (Web Locks: secure
 * pages in every current browser). Sessions started where it can carry
 * the prefix, so a file under one is known to belong to a tab that held
 * a lock for as long as it was open (src/lib/abandoned-files.ts).
 */
export const LOCKING_SESSION_PREFIX = 'lk-';

export function locksAvailable(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.locks?.query === 'function';
}
