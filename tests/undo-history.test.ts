/** One settled edit is one undo, and files stay with their enclosures. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useState } from 'react';
import { useUndoHistory } from '@/hooks/useUndoHistory';
import type { EnclosureRow } from '@/lib/enclosure-rows';
import type { FormData, ParagraphData } from '@/types';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const A: EnclosureRow = { key: 'a', title: 'One', fileId: 'f1' };
const B: EnclosureRow = { key: 'b', title: 'Two', fileId: 'f2' };

function setup() {
  return renderHook(() => {
    const [formData, setFormData] = useState({ documentType: 'basic', subj: 'A' } as FormData);
    const [paragraphs, setParagraphs] = useState<ParagraphData[]>([]);
    const [vias, setVias] = useState<string[]>([]);
    const [references, setReferences] = useState<string[]>([]);
    const [copyTos, setCopyTos] = useState<string[]>([]);
    const [distList, setDistList] = useState<string[]>([]);
    const [enclosureRows, setRows] = useState<EnclosureRow[]>([A, B]);
    const [, setFormKey] = useState(0);
    const history = useUndoHistory({
      formData, paragraphs, vias, references, enclosures: enclosureRows.map((r) => r.title), copyTos, distList, enclosureRows,
      setFormData, setParagraphs, setVias, setReferences, setEnclosures: () => {}, setCopyTos, setDistList, setFormKey,
      restoreEnclosureRows: setRows,
    });
    return { formData, setFormData, enclosureRows, setRows, history };
  });
}
const settle = () => act(() => { vi.advanceTimersByTime(1000); });

describe('undo history', () => {
  it('undoes one settled edit with one press, and redoes it', () => {
    const { result } = setup();
    settle();
    act(() => result.current.setFormData({ documentType: 'basic', subj: 'B' } as FormData));
    settle();
    act(() => result.current.history.undo());
    expect(result.current.formData.subj).toBe('A');
    act(() => result.current.history.redo());
    expect(result.current.formData.subj).toBe('B');
  });

  it('undoes an edit made after an undo', () => {
    const { result } = setup();
    settle();
    act(() => result.current.setFormData({ documentType: 'basic', subj: 'B' } as FormData));
    settle();
    act(() => result.current.history.undo());
    settle();
    act(() => result.current.setFormData({ documentType: 'basic', subj: 'C' } as FormData));
    settle();
    act(() => result.current.history.undo());
    expect(result.current.formData.subj).toBe('A');
  });

  it('undoes an edit that has not settled yet', () => {
    const { result } = setup();
    settle();
    act(() => result.current.setFormData({ documentType: 'basic', subj: 'B' } as FormData));
    act(() => result.current.history.undo());
    expect(result.current.formData.subj).toBe('A');
  });

  it('has nothing to undo on a fresh document', () => {
    const { result } = setup();
    settle();
    expect(result.current.history.canUndo).toBe(false);
  });

  it('keeps each file with its enclosure when a reorder is undone', () => {
    const { result } = setup();
    settle();
    act(() => result.current.setRows([B, A]));
    settle();
    act(() => result.current.history.undo());
    expect(result.current.enclosureRows).toEqual([A, B]);
  });
});
