/**
 * POA&M 05 task 7: on load, the default build removes what earlier builds
 * stored for GunnyBot, in localStorage, sessionStorage and IndexedDB.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import {
  clearStoredAssistantSettings,
  clearStoredAssistantWebStorage,
  ASSISTANT_LOCAL_STORAGE_PREFIX,
  ASSISTANT_SESSION_STORAGE_PREFIX,
  ASSISTANT_IDB_KEY_PREFIX,
} from '@/lib/genai-storage-cleanup';
import { settingsGet, settingsPut } from '@/lib/idb-settings';

describe('clearStoredAssistantSettings', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it('names the keys earlier builds wrote', () => {
    expect(ASSISTANT_LOCAL_STORAGE_PREFIX).toBe('gunnybot.');
    expect(ASSISTANT_SESSION_STORAGE_PREFIX).toBe('gunnybot-key-');
    expect(ASSISTANT_IDB_KEY_PREFIX).toBe('gunnybot');
  });

  it('removes the proxy URL and legacy key mirrors, and nothing else, from web storage', () => {
    localStorage.setItem('gunnybot.proxy.v1', '{"genaimil":"http://x/api"}');
    localStorage.setItem('gunnybot.other', '1');
    localStorage.setItem('semperscribe-user-profile', '{}');
    localStorage.setItem('theme', 'dark');
    sessionStorage.setItem('gunnybot-key-genaimil', 'secret');
    sessionStorage.setItem('semperscribe.edms.v1', '{}');

    const removed = clearStoredAssistantWebStorage();

    expect(removed.sort()).toEqual(['gunnybot-key-genaimil', 'gunnybot.other', 'gunnybot.proxy.v1']);
    expect(localStorage.getItem('gunnybot.proxy.v1')).toBeNull();
    expect(localStorage.getItem('gunnybot.other')).toBeNull();
    expect(sessionStorage.getItem('gunnybot-key-genaimil')).toBeNull();
    expect(localStorage.getItem('semperscribe-user-profile')).toBe('{}');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(sessionStorage.getItem('semperscribe.edms.v1')).toBe('{}');
  });

  it('removes gunnybot keys from the IndexedDB settings store and keeps the rest', async () => {
    await settingsPut('gunnybot.proxy.v1', { genaimil: 'http://x/api' });
    await settingsPut('gunnybot-model', 'm');
    await settingsPut('backupDirHandle', 'keep');

    await clearStoredAssistantSettings();

    expect(await settingsGet('gunnybot.proxy.v1')).toBeNull();
    expect(await settingsGet('gunnybot-model')).toBeNull();
    expect(await settingsGet('backupDirHandle')).toBe('keep');
  });

  it('never throws when storage is empty', async () => {
    await expect(clearStoredAssistantSettings()).resolves.toBeUndefined();
  });
});
