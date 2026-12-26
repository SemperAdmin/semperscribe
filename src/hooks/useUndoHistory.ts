'use client';

/**
 * P3.2 (DONDOCS_PARITY_PLAN) - undo/redo over the document state.
 *
 * Snapshot-based history instead of the zustand+zundo rewrite the plan
 * sketched: the seven state slices stay exactly where they are, this
 * hook watches them, debounces snapshots, and restores all seven
 * setters on undo/redo. Zero component API churn, capped memory,
 * replaceable by a store-level history later without UI changes.
 *
 * Restores bump formKey so uncontrolled form internals (DynamicForm)
 * remount on the restored values - the same contract the import path
 * uses.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { FormData, ParagraphData } from '@/types';
import type { EnclosureRow } from '@/lib/enclosure-rows';

export interface DocumentSnapshot {
  formData: FormData;
  paragraphs: ParagraphData[];
  vias: string[];
  references: string[];
  enclosures: string[];
  copyTos: string[];
  distList: string[];
  /** Rows carry the file bindings, which the plain titles above cannot restore. */
  enclosureRows?: EnclosureRow[];
}

interface UseUndoHistoryArgs extends DocumentSnapshot {
  setFormData: React.Dispatch<React.SetStateAction<FormData>>;
  setParagraphs: React.Dispatch<React.SetStateAction<ParagraphData[]>>;
  setVias: React.Dispatch<React.SetStateAction<string[]>>;
  setReferences: React.Dispatch<React.SetStateAction<string[]>>;
  setEnclosures: React.Dispatch<React.SetStateAction<string[]>>;
  setCopyTos: React.Dispatch<React.SetStateAction<string[]>>;
  setDistList: React.Dispatch<React.SetStateAction<string[]>>;
  setFormKey: React.Dispatch<React.SetStateAction<number>>;
  /** Puts rows back, files included. Without it, titles alone are restored. */
  restoreEnclosureRows?: (rows: EnclosureRow[]) => void;
}

const MAX_HISTORY = 50;
const SNAPSHOT_DEBOUNCE_MS = 700;

const same = (a: DocumentSnapshot | undefined, b: DocumentSnapshot) => JSON.stringify(a) === JSON.stringify(b);

export function useUndoHistory({
  formData, paragraphs, vias, references, enclosures, copyTos, distList, enclosureRows,
  setFormData, setParagraphs, setVias, setReferences, setEnclosures, setCopyTos, setDistList,
  setFormKey, restoreEnclosureRows,
}: UseUndoHistoryArgs) {
  // Non-reactive history storage; counters drive button enablement.
  // The last entry of `past` is the current settled state, so one undo
  // goes to the entry before it.
  const past = useRef<DocumentSnapshot[]>([]);
  const future = useRef<DocumentSnapshot[]>([]);
  const restoring = useRef(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const current: DocumentSnapshot = { formData, paragraphs, vias, references, enclosures, copyTos, distList, enclosureRows };
  const currentRef = useRef(current);
  // Sync after commit — refs must not be written during render. Declared
  // before the snapshot effect so it runs first on every render.
  useEffect(() => {
    currentRef.current = current;
  });

  const syncFlags = () => {
    setCanUndo(past.current.length > 1);
    setCanRedo(future.current.length > 0);
  };

  // Debounced snapshot on any document change.
  useEffect(() => {
    if (restoring.current) {
      // The change came from undo/redo itself - not a new edit.
      restoring.current = false;
      return;
    }
    const timer = setTimeout(() => {
      const last = past.current[past.current.length - 1];
      const snapshot = structuredClone(currentRef.current);
      if (last && same(last, snapshot)) return;
      past.current.push(snapshot);
      if (past.current.length > MAX_HISTORY) past.current.shift();
      future.current = [];
      syncFlags();
    }, SNAPSHOT_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // Serialize-compare inside; deps are the slices themselves.

  }, [formData, paragraphs, vias, references, enclosures, copyTos, distList, enclosureRows]);

  const applySnapshot = useCallback((snapshot: DocumentSnapshot) => {
    restoring.current = true;
    setFormData(snapshot.formData);
    setParagraphs(snapshot.paragraphs);
    setVias(snapshot.vias);
    setReferences(snapshot.references);
    if (snapshot.enclosureRows && restoreEnclosureRows) restoreEnclosureRows(snapshot.enclosureRows);
    else setEnclosures(snapshot.enclosures);
    setCopyTos(snapshot.copyTos);
    setDistList(snapshot.distList);
    setFormKey(prev => prev + 1);
  }, [setFormData, setParagraphs, setVias, setReferences, setEnclosures, setCopyTos, setDistList, setFormKey, restoreEnclosureRows]);

  const undo = useCallback(() => {
    const now = structuredClone(currentRef.current);
    if (same(past.current[past.current.length - 1], now)) past.current.pop();
    const snapshot = past.current[past.current.length - 1];
    if (!snapshot) {
      past.current.push(now);
      return;
    }
    future.current.push(now);
    applySnapshot(structuredClone(snapshot));
    syncFlags();
  }, [applySnapshot]);

  const redo = useCallback(() => {
    const snapshot = future.current.pop();
    if (!snapshot) return;
    const now = structuredClone(currentRef.current);
    if (!same(past.current[past.current.length - 1], now)) past.current.push(now);
    past.current.push(snapshot);
    applySnapshot(structuredClone(snapshot));
    syncFlags();
  }, [applySnapshot]);

  // Keyboard shortcuts are bound by the page (useUndoShortcuts) so they can
  // route to the Volume history when a Volume is open (lib/undo-routing.ts).

  return { undo, redo, canUndo, canRedo };
}
