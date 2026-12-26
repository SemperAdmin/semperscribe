/**
 * An attached file is written to browser storage at once, under its
 * tab's working copy. Save copies it, and loading a template detaches
 * it, but neither removed the original: evidence stayed on the computer
 * after the document it belonged to was deleted.
 *
 * Deleting is only safe when the tab is gone (an open tab can still undo
 * or save) and nothing stored refers to the file. Every "keeps" case here
 * is one where deleting would lose someone's work.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { holdSession, sweepAbandonedFiles } from '@/lib/abandoned-files';
import { getAutosaveSessionId, rotateAutosaveSession, writeWorkingCopy } from '@/lib/autosave';
import { fileGet, filePut, libPut, WORKING_COPY_DOC_ID, workingCopyDocIdFor } from '@/lib/document-library';
import type { FormData, SavedLetter } from '@/types';

const DAY = 24 * 60 * 60 * 1000;
/** Lock names held by tabs that are open. */
let open: string[];

const put = (fileId: string, docId: string) => filePut({
  fileId, docId, fileName: 'log.pdf', title: 'log', mimeType: 'application/pdf',
  bytes: new Uint8Array([0x25, 0x50]).buffer, byteLength: 2,
});
const kept = async (fileId: string) => (await fileGet(fileId)) !== null;
const copy = (over: object = {}) => ({
  formData: { documentType: 'basic' } as FormData, paragraphs: [], vias: [], references: [], enclosures: [], copyTos: [], distList: [], ...over,
});
/** A session minted by this version, whose tab has closed. */
const closedTab = () => {
  const id = rotateAutosaveSession();
  rotateAutosaveSession();
  return id;
};

beforeEach(() => {
  indexedDB = new IDBFactory();
  sessionStorage.clear();
  open = [];
  vi.stubGlobal('navigator', {
    ...navigator,
    locks: {
      request: (name: string, _options: unknown, hold: () => Promise<unknown>) => { open.push(name); return hold(); },
      query: async () => ({ held: open.map((name) => ({ name })), pending: [] }),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('sweepAbandonedFiles', () => {
  it('removes a file whose tab has closed and which nothing refers to', async () => {
    await put('f1', workingCopyDocIdFor(closedTab()));
    expect(await sweepAbandonedFiles()).toBe(1);
    expect(await kept('f1')).toBe(false);
  });

  it('keeps the files of every open tab, this one included', async () => {
    const other = closedTab();
    holdSession(other);
    const own = rotateAutosaveSession();
    holdSession(own);
    await put('other', workingCopyDocIdFor(other));
    await put('own', workingCopyDocIdFor(own));
    expect(await sweepAbandonedFiles()).toBe(0);
    expect([await kept('other'), await kept('own')]).toEqual([true, true]);
  });

  it('keeps this tab\'s files even before its lock is granted', async () => {
    await put('own', workingCopyDocIdFor(getAutosaveSessionId()));
    expect(await sweepAbandonedFiles()).toBe(0);
  });

  it('keeps a file a recoverable copy refers to, by enclosure, endorsed letter or signed base', async () => {
    const session = closedTab();
    for (const id of ['encl', 'host', 'navmc10132-base:b', 'loose']) await put(id, workingCopyDocIdFor(session));
    await writeWorkingCopy(copy({
      formData: { documentType: 'basic', samePageHost: { kind: 'file', fileId: 'host', fileName: 'h.pdf' }, navmc10132BaseFileId: 'navmc10132-base:b' },
      enclosureBindings: [{ key: 'k', title: 'log', fileId: 'encl' }],
    }) as Parameters<typeof writeWorkingCopy>[0], { sessionId: session });
    expect(await sweepAbandonedFiles()).toBe(1);
    expect(await kept('loose')).toBe(false);
    for (const id of ['encl', 'host', 'navmc10132-base:b']) expect(await kept(id), id).toBe(true);
  });

  it('never touches a saved document\'s files, nor one a saved document refers to', async () => {
    await put('saved', '2026-12-26T20:06:19.362Z');
    await put('shared', workingCopyDocIdFor(closedTab()));
    await libPut({ id: 'd', savedAt: 'x', enclosureBindings: [{ key: 'k', title: 't', fileId: 'shared' }] } as unknown as SavedLetter);
    expect(await sweepAbandonedFiles()).toBe(0);
  });

  it('leaves files from an earlier version, whose tabs hold no lock, until they are a week old', async () => {
    const recent = `att-${Date.now() - DAY}-abc`;
    const old = `att-${Date.now() - 8 * DAY}-abc`;
    await put(recent, `${WORKING_COPY_DOC_ID}:3c5184b3-old`);
    await put(old, `${WORKING_COPY_DOC_ID}:3c5184b3-old`);
    await put('undated', WORKING_COPY_DOC_ID);
    expect(await sweepAbandonedFiles()).toBe(1);
    expect([await kept(recent), await kept(old), await kept('undated')]).toEqual([true, false, true]);
  });

  it('deletes nothing when the browser cannot say which tabs are open', async () => {
    await put('f1', workingCopyDocIdFor(closedTab()));
    vi.stubGlobal('navigator', { ...navigator, locks: undefined });
    expect(() => holdSession('x')).not.toThrow();
    expect(await sweepAbandonedFiles()).toBe(0);
    expect(await kept('f1')).toBe(true);
  });
});
