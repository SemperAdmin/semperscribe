# Investigation Report Builder (PR 2 of 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an Investigation Report document type that helps an investigating officer write a correctly formatted JAGMAN report, with enclosures cited and numbered for them.

**Architecture:** The report is structured data in `formData.investigationReport`, linked by ids. A pure module computes numbers and projects the report into ordinary letter paragraphs at the shared PDF and Word entry points, so both outputs come from one source. The letter engine learns one thing: a paragraph can belong to a section, where numbering restarts under a centered heading.

**Tech Stack:** Next.js, React, TypeScript, zod, @react-pdf/renderer, docx, pdf-lib, vitest.

**Depends on:** [PR 1, the letters](2026-12-26-investigation-letters.md)

**Spec:** [2026-12-26-investigations-design.md](../specs/2026-12-26-investigations-design.md)

## Global Constraints

- Printed documents cite `JAGINST 5800.7G`. Never copy a JAGMAN citation from MCO 5800.16 Vol 11, which cites the superseded 5800.7F.
- All investigation documents use SSIC 5830.
- Same-page endorsement is used for the extension request only, never for a report.
- Names, units, dates and incidents in templates are placeholders.
- Text added beyond a JAGMAN sample carries a code comment with its section number.
- No marking is preset and retired FOUO wording is never generated.
- Documents of every existing type render exactly as they do today: no golden snapshot may change.
- Work from the worktree root. Never use bare `git stash`. Push only when the owner asks.
- End commit messages with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- No report check may block export.
- Interview form wording is extracted from the instruction by script and never typed by hand. Interviewee details are never saved.

The code below was run as a prototype on 26 Dec 2026, then removed. Diffs are against the branch as it stands when the task starts; line numbers may drift, so match on the context lines.

---

## Setup

- [ ] Run `npm ci` in the worktree. Without its own `node_modules`, `tests/companion/mcp.test.ts`, `tests/pdf-worker-sync.test.ts` and `tests/workflow-pins.test.ts` fail before any change is made.

### Task 1: One undo per edit, with files kept

**Files:**
- Modify: `src/hooks/useUndoHistory.ts`, `src/app/page.tsx`
- Test: `tests/undo-history.test.ts`

**Interfaces:**
Two existing bugs break the spec's "a single undo reverses the whole step". Both were reproduced on 26 Dec 2026:
1. A settled edit takes two undo presses, because the newest history entry is the current state.
2. Undoing a reorder restores titles by position but leaves files where they were, so files end up on the wrong enclosures.

- Produces: `useUndoHistory` accepts optional `enclosureRows: EnclosureRow[]` and `restoreEnclosureRows(rows)`; `page.tsx` gains `restoreEnclosureRows`.

- [ ] **Step 1: Write the failing test**

`tests/undo-history.test.ts`

````ts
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
````

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/undo-history.test.ts`
Expected: FAIL on the one-press, edit-after-undo, fresh-document and reorder cases.

- [ ] **Step 3: Fix the hook**

`src/hooks/useUndoHistory.ts`

````diff
@@ -17,4 +17,5 @@
 import { useState, useEffect, useRef, useCallback } from 'react';
 import { FormData, ParagraphData } from '@/types';
+import type { EnclosureRow } from '@/lib/enclosure-rows';
 
 export interface DocumentSnapshot {
@@ -26,4 +27,6 @@ export interface DocumentSnapshot {
   copyTos: string[];
   distList: string[];
+  /** Rows carry the file bindings, which the plain titles above cannot restore. */
+  enclosureRows?: EnclosureRow[];
 }
 
@@ -37,4 +40,6 @@ interface UseUndoHistoryArgs extends DocumentSnapshot {
   setDistList: React.Dispatch<React.SetStateAction<string[]>>;
   setFormKey: React.Dispatch<React.SetStateAction<number>>;
+  /** Puts rows back, files included. Without it, titles alone are restored. */
+  restoreEnclosureRows?: (rows: EnclosureRow[]) => void;
 }
 
@@ -42,10 +47,14 @@ const MAX_HISTORY = 50;
 const SNAPSHOT_DEBOUNCE_MS = 700;
 
+const same = (a: DocumentSnapshot | undefined, b: DocumentSnapshot) => JSON.stringify(a) === JSON.stringify(b);
+
 export function useUndoHistory({
-  formData, paragraphs, vias, references, enclosures, copyTos, distList,
+  formData, paragraphs, vias, references, enclosures, copyTos, distList, enclosureRows,
   setFormData, setParagraphs, setVias, setReferences, setEnclosures, setCopyTos, setDistList,
-  setFormKey,
+  setFormKey, restoreEnclosureRows,
 }: UseUndoHistoryArgs) {
   // Non-reactive history storage; counters drive button enablement.
+  // The last entry of `past` is the current settled state, so one undo
+  // goes to the entry before it.
   const past = useRef<DocumentSnapshot[]>([]);
   const future = useRef<DocumentSnapshot[]>([]);
@@ -54,5 +63,5 @@ export function useUndoHistory({
   const [canRedo, setCanRedo] = useState(false);
 
-  const current: DocumentSnapshot = { formData, paragraphs, vias, references, enclosures, copyTos, distList };
+  const current: DocumentSnapshot = { formData, paragraphs, vias, references, enclosures, copyTos, distList, enclosureRows };
   const currentRef = useRef(current);
   // Sync after commit — refs must not be written during render. Declared
@@ -63,5 +72,5 @@ export function useUndoHistory({
 
   const syncFlags = () => {
-    setCanUndo(past.current.length > 0);
+    setCanUndo(past.current.length > 1);
     setCanRedo(future.current.length > 0);
   };
@@ -77,5 +86,5 @@ export function useUndoHistory({
       const last = past.current[past.current.length - 1];
       const snapshot = structuredClone(currentRef.current);
-      if (last && JSON.stringify(last) === JSON.stringify(snapshot)) return;
+      if (last && same(last, snapshot)) return;
       past.current.push(snapshot);
       if (past.current.length > MAX_HISTORY) past.current.shift();
@@ -86,5 +95,5 @@ export function useUndoHistory({
     // Serialize-compare inside; deps are the slices themselves.
 
-  }, [formData, paragraphs, vias, references, enclosures, copyTos, distList]);
+  }, [formData, paragraphs, vias, references, enclosures, copyTos, distList, enclosureRows]);
 
   const applySnapshot = useCallback((snapshot: DocumentSnapshot) => {
@@ -94,15 +103,21 @@ export function useUndoHistory({
     setVias(snapshot.vias);
     setReferences(snapshot.references);
-    setEnclosures(snapshot.enclosures);
+    if (snapshot.enclosureRows && restoreEnclosureRows) restoreEnclosureRows(snapshot.enclosureRows);
+    else setEnclosures(snapshot.enclosures);
     setCopyTos(snapshot.copyTos);
     setDistList(snapshot.distList);
     setFormKey(prev => prev + 1);
-  }, [setFormData, setParagraphs, setVias, setReferences, setEnclosures, setCopyTos, setDistList, setFormKey]);
+  }, [setFormData, setParagraphs, setVias, setReferences, setEnclosures, setCopyTos, setDistList, setFormKey, restoreEnclosureRows]);
 
   const undo = useCallback(() => {
-    const snapshot = past.current.pop();
-    if (!snapshot) return;
-    future.current.push(structuredClone(currentRef.current));
-    applySnapshot(snapshot);
+    const now = structuredClone(currentRef.current);
+    if (same(past.current[past.current.length - 1], now)) past.current.pop();
+    const snapshot = past.current[past.current.length - 1];
+    if (!snapshot) {
+      past.current.push(now);
+      return;
+    }
+    future.current.push(now);
+    applySnapshot(structuredClone(snapshot));
     syncFlags();
   }, [applySnapshot]);
@@ -111,6 +126,8 @@ export function useUndoHistory({
     const snapshot = future.current.pop();
     if (!snapshot) return;
-    past.current.push(structuredClone(currentRef.current));
-    applySnapshot(snapshot);
+    const now = structuredClone(currentRef.current);
+    if (!same(past.current[past.current.length - 1], now)) past.current.push(now);
+    past.current.push(snapshot);
+    applySnapshot(structuredClone(snapshot));
     syncFlags();
   }, [applySnapshot]);
````

- [ ] **Step 4: Pass the rows from the page**

`src/app/page.tsx`

````diff
@@ -197,4 +200,10 @@ function NavalLetterGeneratorInner() {
   }, []);
 
+  // Undo puts rows back with their files. A file deleted since then is
+  // gone, so its row returns unbound rather than pointing at nothing.
+  const restoreEnclosureRows = useCallback((rows: EnclosureRow[]) => {
+    setEnclosureRows(rows.map(r => (r.fileId && !enclosureFiles.has(r.fileId) ? { ...r, fileId: undefined } : r)));
+  }, [enclosureFiles]);
+
   // ENC: restores rows + files from a saved document or recovery copy.
   // Files resolve by fileId (sibling saves of one session share bytes);
@@ -1253,5 +1277,5 @@ function NavalLetterGeneratorInner() {
     formData, paragraphs, vias, references, enclosures, copyTos, distList,
     setFormData, setParagraphs, setVias, setReferences, setEnclosures, setCopyTos, setDistList,
-    setFormKey,
+    setFormKey, enclosureRows, restoreEnclosureRows,
   });
   // A Volume keeps its own document and history in useVolumeStore; route the
````

- [ ] **Step 5: Run the tests**

Run: `npx vitest run tests/undo-history.test.ts tests/volume/volume-undo.test.tsx && npm run typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/hooks/useUndoHistory.ts src/app/page.tsx tests/undo-history.test.ts
git commit -m "Undo: one press per edit, files stay with their enclosures" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 2: Report model

**Files:**
- Create: `src/lib/investigation-report.ts`
- Modify: `src/types/index.ts`
- Test: `tests/investigation-report.test.ts`

**Interfaces:**
- Consumes: `newRow`, `EnclosureRow` from `@/lib/enclosure-rows`.
- Produces: the types `InvestigationReport`, `ReportEnclosure`, `EnclosureKind`, `CitedSection`, `LodDetermination`; `INVESTIGATION_REPORT_TYPE`; and the functions `emptyReport`, `reportOf`, `lodApplies`, `findingNumbers`, `enclosureNumbers`, `formatCitation`, `orderEnclosures`, `citeEnclosures`, `enclosureCiters`, `findingCiters`, `deleteEnclosure`, `deleteFinding`, `renumberedCitations`, `projectReport`, `projectDocument`, `alignRows`, `reportFromRows`, `rowsForReport`, `newReportId`, `enclosureTitle`. `ParagraphData.section?: string`.

- [ ] **Step 1: Write the failing test**

`tests/investigation-report.test.ts`

````ts
import { describe, it, expect } from 'vitest';
import {
  alignRows, citeEnclosures, deleteEnclosure, deleteFinding, emptyReport, enclosureCiters, findingCiters,
  formatCitation, orderEnclosures, projectDocument, projectReport, renumberedCitations, reportFromRows, reportOf,
  type InvestigationReport,
} from '@/lib/investigation-report';
import type { FormData } from '@/types';

/** Order (1), a statement (2) and a log (3), cited in that order by findings 1 and 2. */
function sample(over: Partial<InvestigationReport> = {}): InvestigationReport {
  return {
    ...emptyReport(),
    preliminaryStatement: [{ id: 'ps1', text: 'This completes the investigation.', enclosureIds: ['order'] }],
    enclosures: [
      { id: 'order', title: 'Appointing order', kind: 'appointing-order' },
      { id: 'stmt', title: 'Statement of Sgt Sample', kind: 'statement' },
      { id: 'log', title: 'Duty log', kind: 'document' },
    ],
    findings: [
      { id: 'f1', text: 'The vehicle left at 0800.', enclosureIds: ['stmt'] },
      { id: 'f2', text: 'The duty logged the return at 0930.', enclosureIds: ['log'] },
    ],
    opinions: [{ id: 'o1', text: 'The trip was authorized.', findingIds: ['f2', 'f1'] }],
    ...over,
  };
}

describe('citations', () => {
  const n = new Map([['a', 2], ['b', 4]]);
  it('formats one, several and none', () => {
    expect(formatCitation('encl', ['a'], n)).toBe('[Encl (2)]');
    expect(formatCitation('encl', ['b', 'a'], n)).toBe('[Encls (2), (4)]');
    expect(formatCitation('ff', ['a'], n)).toBe('[FF (2)]');
    expect(formatCitation('encl', [], n)).toBe('');
    expect(formatCitation('encl', ['gone'], n)).toBe('');
  });
});

describe('Add enclosures', () => {
  it('moves a new enclosure ahead of ones cited later, and says what renumbered', () => {
    const before = sample();
    const photo = { id: 'photo', title: 'Photograph of the gate', kind: 'photo' as const };
    const after = citeEnclosures(before, 'findings', 'f1', [], [photo]);
    // stmt lost its only citation, so it goes last.
    expect(after.enclosures.map((e) => e.id)).toEqual(['order', 'photo', 'log', 'stmt']);
    const both = citeEnclosures(before, 'findings', 'f1', ['stmt'], [photo]);
    expect(both.enclosures.map((e) => e.id)).toEqual(['order', 'stmt', 'photo', 'log']);
    expect(projectReport(both).paragraphs.map((p) => p.content)).toContain('The vehicle left at 0800. [Encls (2), (3)]');
    expect(renumberedCitations(before, both, 'f1')).toBe(1);
  });

  it('keeps the appointing order at (1) even when it is cited late', () => {
    const r = sample({ preliminaryStatement: [] });
    expect(citeEnclosures(r, 'findings', 'f2', ['log', 'order']).enclosures[0].id).toBe('order');
  });

  it('carries each file with its enclosure', () => {
    const before = sample();
    const rows = [{ key: 'k1', title: 'Appointing order' }, { key: 'k2', title: 'Statement of Sgt Sample', fileId: 'F-stmt' }, { key: 'k3', title: 'Duty log', fileId: 'F-log' }];
    const photo = { id: 'photo', title: 'Photo', kind: 'photo' as const };
    const after = citeEnclosures(before, 'preliminaryStatement', 'ps1', ['order'], [photo]);
    expect(alignRows(rows, before, after, new Map([['photo', 'F-photo']])).map((r) => [r.title, r.fileId])).toEqual([
      ['Appointing order', undefined], ['Photo', 'F-photo'], ['Statement of Sgt Sample', 'F-stmt'], ['Duty log', 'F-log'],
    ]);
  });

  it('returns the same object when the order already holds', () => {
    const r = sample();
    expect(orderEnclosures(r)).toBe(r);
  });
});

describe('delete', () => {
  it('names the citers, then removes the links', () => {
    const r = sample();
    expect(enclosureCiters(r, 'log')).toEqual(['finding of fact 2']);
    expect(deleteEnclosure(r, 'log').findings[1].enclosureIds).toEqual([]);
    expect(findingCiters(r, 'f1')).toEqual(['opinion 1']);
    expect(deleteFinding(r, 'f1').opinions[0].findingIds).toEqual(['f2']);
  });
});

describe('projection', () => {
  it('prints sections in order with computed citations', () => {
    expect(projectReport(sample()).paragraphs.map((p) => [p.section, p.content])).toEqual([
      ['Preliminary Statement', 'This completes the investigation. [Encl (1)]'],
      ['Findings of Fact', 'The vehicle left at 0800. [Encl (2)]'],
      ['Findings of Fact', 'The duty logged the return at 0930. [Encl (3)]'],
      ['Opinions', 'The trip was authorized. [FF (1), (2)]'],
    ]);
  });

  it('skips a blank finding without leaving a gap in the numbers', () => {
    const r = sample();
    r.findings.unshift({ id: 'blank', text: ' ', enclosureIds: [] });
    expect(projectReport(r).paragraphs.at(-1)!.content).toBe('The trip was authorized. [FF (1), (2)]');
  });

  it('prints the line of duty opinion only when the step applies', () => {
    const lineOfDuty = { determination: 'ild-not-misconduct' as const, findingIds: ['f1'] };
    expect(projectReport(sample({ lineOfDuty })).paragraphs).toHaveLength(4);
    expect(projectReport(sample({ lineOfDuty, incidentType: 'line-of-duty' })).paragraphs.at(-1)!.content)
      .toBe("The injury or disease was incurred in line of duty and not due to the member's own misconduct. [FF (1)]");
    expect(projectReport(sample({ lineOfDuty, deathCase: true })).paragraphs.at(-1)!.content).toMatch(/^The death occurred in line of duty/);
  });

  it('leaves every other document type untouched', () => {
    const doc = { formData: { documentType: 'basic' } as FormData, paragraphs: [], enclosures: ['x'] };
    expect(projectDocument(doc)).toBe(doc);
  });

  it('reads a damaged or missing report without throwing', () => {
    expect(projectReport(reportOf({ investigationReport: { findings: 'x', opinions: [{ id: 'o', text: 'T' }] } })).paragraphs)
      .toEqual([{ id: 1, level: 1, content: 'T', section: 'Opinions' }]);
    expect(projectReport(reportOf({}))).toEqual({ paragraphs: [], enclosures: [] });
  });
});

it('adopts the enclosures of the document already open, files included', () => {
  const { report, rows } = reportFromRows([{ key: 'a', title: 'Duty log', fileId: 'F' }, { key: 'b', title: '' }]);
  expect(report.enclosures.map((e) => e.kind)).toEqual(['appointing-order', 'document']);
  expect(rows.map((r) => [r.title, r.fileId])).toEqual([['Appointing order', undefined], ['Duty log', 'F']]);
});
````

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/investigation-report.test.ts`
Expected: FAIL, cannot resolve `@/lib/investigation-report`.

- [ ] **Step 3: Write the model**

`src/types/index.ts`

````diff
@@ -87,4 +87,6 @@ export interface ParagraphData {
   /** P2: portion marking level (e.g. 'CUI'); absent = banner default. */
   marking?: string;
+  /** Centered heading this paragraph sits under. Numbering restarts when it changes. */
+  section?: string;
 }
````

`src/lib/investigation-report.ts`

````ts
/**
 * Investigation report model (JAGINST 5800.7G, 0208 and Appendix A-2-e).
 *
 * Links between paragraphs are ids. Numbers are computed here, at render
 * time, and never stored, so nothing goes stale when the order changes.
 * Pure: no React, no PDF or Word dependency.
 */
import type { FormData, ParagraphData } from '@/types';
import { newRow, type EnclosureRow } from '@/lib/enclosure-rows';

export const INVESTIGATION_REPORT_TYPE = 'investigation-report';

export type EnclosureKind = 'appointing-order' | 'statement' | 'document' | 'photo' | 'physical' | 'other';
export type LodDetermination = 'ild-not-misconduct' | 'nild-not-misconduct' | 'nild-misconduct';

export interface ReportEnclosure { id: string; title: string; kind: EnclosureKind }
export interface CitedParagraph { id: string; text: string; enclosureIds: string[] }
export interface Opinion { id: string; text: string; findingIds: string[] }
export interface Recommendation { id: string; text: string }

export interface InvestigationReport {
  incidentType: 'general' | 'line-of-duty';
  deathCase: boolean;
  recommendationsRequested: boolean;
  preliminaryStatement: CitedParagraph[];
  enclosures: ReportEnclosure[];
  findings: CitedParagraph[];
  opinions: Opinion[];
  recommendations: Recommendation[];
  lineOfDuty?: { determination: LodDetermination | ''; findingIds: string[] };
  checklist: Record<string, 'done' | 'not-applicable'>;
}

export type CitedSection = 'preliminaryStatement' | 'findings';

export const SECTION_HEADINGS = {
  preliminaryStatement: 'Preliminary Statement',
  findings: 'Findings of Fact',
  opinions: 'Opinions',
  recommendations: 'Recommendations',
} as const;

/** The only combinations 0217b allows. */
export const LOD_COMBINATIONS: readonly { value: LodDetermination; label: string }[] = [
  { value: 'ild-not-misconduct', label: 'in line of duty and not due to the member\'s own misconduct' },
  { value: 'nild-not-misconduct', label: 'not in line of duty and not due to the member\'s own misconduct' },
  { value: 'nild-misconduct', label: 'not in line of duty and due to the member\'s own misconduct' },
];

export function newReportId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function emptyReport(): InvestigationReport {
  return {
    incidentType: 'general',
    deathCase: false,
    recommendationsRequested: false,
    preliminaryStatement: [{ id: newReportId('ps'), text: '', enclosureIds: [] }],
    enclosures: [{ id: newReportId('encl'), title: 'Appointing order', kind: 'appointing-order' }],
    findings: [{ id: newReportId('ff'), text: '', enclosureIds: [] }],
    opinions: [{ id: newReportId('op'), text: '', findingIds: [] }],
    recommendations: [],
    checklist: {},
  };
}

/** The stored report with every missing list filled in. Imported files are not trusted to be whole. */
export function reportOf(formData: Record<string, unknown>): InvestigationReport {
  const raw = (formData.investigationReport ?? {}) as Partial<InvestigationReport>;
  const list = <T,>(value: T[] | undefined): T[] => (Array.isArray(value) ? value : []);
  return {
    incidentType: raw.incidentType === 'line-of-duty' ? 'line-of-duty' : 'general',
    deathCase: raw.deathCase === true,
    recommendationsRequested: raw.recommendationsRequested === true,
    preliminaryStatement: list(raw.preliminaryStatement).map((p) => ({ ...p, text: p.text ?? '', enclosureIds: list(p.enclosureIds) })),
    enclosures: list(raw.enclosures),
    findings: list(raw.findings).map((p) => ({ ...p, text: p.text ?? '', enclosureIds: list(p.enclosureIds) })),
    opinions: list(raw.opinions).map((p) => ({ ...p, text: p.text ?? '', findingIds: list(p.findingIds) })),
    recommendations: list(raw.recommendations).map((p) => ({ ...p, text: p.text ?? '' })),
    lineOfDuty: raw.lineOfDuty ? { ...raw.lineOfDuty, findingIds: list(raw.lineOfDuty.findingIds) } : undefined,
    checklist: raw.checklist ?? {},
  };
}

/** The line of duty step applies to LOD incidents and to every death case (0212b). */
export function lodApplies(report: InvestigationReport): boolean {
  return report.incidentType === 'line-of-duty' || report.deathCase;
}

/** A blank paragraph prints only when it already cites something. */
const prints = (text: string, links: readonly string[]) => text.trim() !== '' || links.length > 0;

/** Finding id to printed number. Blank findings hold no number. */
export function findingNumbers(report: InvestigationReport): Map<string, number> {
  const printed = report.findings.filter((f) => prints(f.text, f.enclosureIds));
  return new Map(printed.map((f, i) => [f.id, i + 1]));
}

/** Enclosure id to number: its position in the list. */
export function enclosureNumbers(report: InvestigationReport): Map<string, number> {
  return new Map(report.enclosures.map((e, i) => [e.id, i + 1]));
}

/** `[Encl (2)]`, `[Encls (2), (4)]`, `[FF (1), (6)]`, or '' with nothing to cite. */
export function formatCitation(kind: 'encl' | 'ff', ids: readonly string[], numbers: ReadonlyMap<string, number>): string {
  const cited = [...new Set(ids.map((id) => numbers.get(id)).filter((n): n is number => n !== undefined))].sort((a, b) => a - b);
  if (cited.length === 0) return '';
  const label = kind === 'ff' ? 'FF' : cited.length === 1 ? 'Encl' : 'Encls';
  return `[${label} ${cited.map((n) => `(${n})`).join(', ')}]`;
}

/**
 * Puts enclosures in the order they are first cited (0208g(1)). The
 * appointing order stays enclosure (1) and uncited enclosures go last.
 * Returns the same object when the order already holds.
 */
export function orderEnclosures(report: InvestigationReport): InvestigationReport {
  const firstCited = new Map<string, number>();
  for (const p of [...report.preliminaryStatement, ...report.findings]) {
    for (const id of p.enclosureIds) if (!firstCited.has(id)) firstCited.set(id, firstCited.size);
  }
  const appointing = report.enclosures.find((e) => e.kind === 'appointing-order');
  const rank = (e: ReportEnclosure) => (e === appointing ? -1 : firstCited.get(e.id) ?? Number.MAX_SAFE_INTEGER);
  const enclosures = [...report.enclosures].sort((a, b) => rank(a) - rank(b));
  return enclosures.every((e, i) => e === report.enclosures[i]) ? report : { ...report, enclosures };
}

/** The Add enclosures button: replaces one paragraph's links, adds new enclosures, and reorders. */
export function citeEnclosures(
  report: InvestigationReport,
  section: CitedSection,
  paragraphId: string,
  enclosureIds: readonly string[],
  added: readonly ReportEnclosure[] = [],
): InvestigationReport {
  const enclosures = [...report.enclosures, ...added];
  // List order, so the lowest number is always cited first.
  const linked = enclosures.filter((e) => enclosureIds.includes(e.id) || added.includes(e)).map((e) => e.id);
  return orderEnclosures({
    ...report,
    enclosures,
    [section]: report[section].map((p) => (p.id === paragraphId ? { ...p, enclosureIds: linked } : p)),
  });
}

/** Where an enclosure is cited, in the words the delete prompt shows. */
export function enclosureCiters(report: InvestigationReport, id: string): string[] {
  const numbers = findingNumbers(report);
  return [
    ...report.preliminaryStatement.flatMap((p, i) => (p.enclosureIds.includes(id) ? [`preliminary statement paragraph ${i + 1}`] : [])),
    ...report.findings.flatMap((f) => (f.enclosureIds.includes(id) ? [`finding of fact ${numbers.get(f.id)}`] : [])),
  ];
}

/** Where a finding is cited, in the words the delete prompt shows. */
export function findingCiters(report: InvestigationReport, id: string): string[] {
  return [
    ...report.opinions.flatMap((o, i) => (o.findingIds.includes(id) ? [`opinion ${i + 1}`] : [])),
    ...(report.lineOfDuty?.findingIds.includes(id) ? ['the line of duty opinion'] : []),
  ];
}

export function deleteEnclosure(report: InvestigationReport, id: string): InvestigationReport {
  const unlink = (p: CitedParagraph) => ({ ...p, enclosureIds: p.enclosureIds.filter((e) => e !== id) });
  return orderEnclosures({
    ...report,
    enclosures: report.enclosures.filter((e) => e.id !== id),
    preliminaryStatement: report.preliminaryStatement.map(unlink),
    findings: report.findings.map(unlink),
  });
}

export function deleteFinding(report: InvestigationReport, id: string): InvestigationReport {
  const keep = (ids: string[]) => ids.filter((f) => f !== id);
  return orderEnclosures({
    ...report,
    findings: report.findings.filter((f) => f.id !== id),
    opinions: report.opinions.map((o) => ({ ...o, findingIds: keep(o.findingIds) })),
    lineOfDuty: report.lineOfDuty && { ...report.lineOfDuty, findingIds: keep(report.lineOfDuty.findingIds) },
  });
}

/** How many paragraphs other than the edited one now print a different enclosure citation. */
export function renumberedCitations(before: InvestigationReport, after: InvestigationReport, editedId: string): number {
  const texts = (r: InvestigationReport) => {
    const numbers = enclosureNumbers(r);
    return new Map([...r.preliminaryStatement, ...r.findings].map((p) => [p.id, formatCitation('encl', p.enclosureIds, numbers)]));
  };
  const old = texts(before);
  return [...texts(after)].filter(([id, text]) => id !== editedId && old.has(id) && old.get(id) !== text).length;
}

export function lodOpinionText(report: InvestigationReport): string {
  const found = LOD_COMBINATIONS.find((c) => c.value === report.lineOfDuty?.determination);
  if (!found) return '';
  return `${report.deathCase ? 'The death occurred' : 'The injury or disease was incurred'} ${found.label}.`;
}

export const enclosureTitle = (e: ReportEnclosure) => e.title.trim() || 'Untitled enclosure';

/** The report as letter paragraphs and enclosure titles, for both renderers. */
export function projectReport(report: InvestigationReport): { paragraphs: ParagraphData[]; enclosures: string[] } {
  const encl = enclosureNumbers(report);
  const ff = findingNumbers(report);
  const paragraphs: ParagraphData[] = [];
  const add = (section: string, text: string, citation = '') => {
    const content = [text.trim(), citation].filter(Boolean).join(' ');
    if (content) paragraphs.push({ id: paragraphs.length + 1, level: 1, content, section });
  };
  for (const p of report.preliminaryStatement) add(SECTION_HEADINGS.preliminaryStatement, p.text, formatCitation('encl', p.enclosureIds, encl));
  for (const f of report.findings) add(SECTION_HEADINGS.findings, f.text, formatCitation('encl', f.enclosureIds, encl));
  for (const o of report.opinions) add(SECTION_HEADINGS.opinions, o.text, formatCitation('ff', o.findingIds, ff));
  if (lodApplies(report)) {
    const text = lodOpinionText(report);
    if (text) add(SECTION_HEADINGS.opinions, text, formatCitation('ff', report.lineOfDuty?.findingIds ?? [], ff));
  }
  for (const r of report.recommendations) add(SECTION_HEADINGS.recommendations, r.text);
  return { paragraphs, enclosures: report.enclosures.map(enclosureTitle) };
}

/** Any other document type passes through untouched. */
export function projectDocument<T extends { formData: FormData; paragraphs: ParagraphData[]; enclosures: string[] }>(doc: T): T {
  if (doc.formData.documentType !== INVESTIGATION_REPORT_TYPE) return doc;
  return { ...doc, ...projectReport(reportOf(doc.formData)) };
}

/**
 * The page's enclosure rows after a report edit. Row i belongs to
 * enclosure i of the report BEFORE the edit; each row, with its file,
 * follows its enclosure to the new position.
 */
export function alignRows(
  rows: readonly EnclosureRow[],
  before: InvestigationReport,
  after: InvestigationReport,
  newFileIds: ReadonlyMap<string, string> = new Map(),
): EnclosureRow[] {
  const byId = new Map(before.enclosures.map((e, i) => [e.id, rows[i]]));
  return after.enclosures.map((e) => {
    const title = enclosureTitle(e);
    const row = byId.get(e.id) ?? newRow(title);
    const fileId = newFileIds.get(e.id) ?? row.fileId;
    return row.title === title && row.fileId === fileId ? row : { ...row, title, fileId };
  });
}

/** Opening the report type over an existing document: its enclosures join the list with their files. */
export function reportFromRows(rows: readonly EnclosureRow[]): { report: InvestigationReport; rows: EnclosureRow[] } {
  const base = emptyReport();
  const kept = rows.filter((r) => r.title.trim() !== '' || r.fileId);
  const adopted = kept.map((r): ReportEnclosure => ({ id: newReportId('encl'), title: r.title, kind: 'document' }));
  const report = { ...base, enclosures: [...base.enclosures, ...adopted] };
  return { report, rows: [newRow(enclosureTitle(base.enclosures[0])), ...kept.map((r, i) => ({ ...r, title: enclosureTitle(adopted[i]) }))] };
}

/** Returning to a report after another type was open: rows are matched back by title. */
export function rowsForReport(rows: readonly EnclosureRow[], report: InvestigationReport): EnclosureRow[] {
  const pool = [...rows];
  return report.enclosures.map((e) => {
    const title = enclosureTitle(e);
    const at = pool.findIndex((r) => r.title === title);
    return at < 0 ? newRow(title) : pool.splice(at, 1)[0];
  });
}
````

- [ ] **Step 4: Run the test**

Run: `npx vitest run tests/investigation-report.test.ts`
Expected: PASS, 12 tests.

- [ ] **Step 5: Commit**

```bash
git add src/lib/investigation-report.ts src/types/index.ts tests/investigation-report.test.ts
git commit -m "Investigation report: model, numbering and citations" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 3: Sections in the PDF and Word engines

**Files:**
- Modify: `src/lib/citation.ts`, `src/components/pdf/NavalLetterPDF.tsx`, `src/lib/docx-generator.ts`, `src/services/export/pdfPipelineService.ts`
- Test: `tests/investigation-report-render.test.ts`

**Interfaces:**
- Consumes: `projectDocument` and `ParagraphData.section` from Task 2.
- Produces: `sectionHeadingAt(paragraphs, index): string | undefined` in `@/lib/citation`. Preview, export, companion and package assembly all pass through the two projection points.

- [ ] **Step 1: Write the failing test**

`tests/investigation-report-render.test.ts`

````ts
// @vitest-environment node
/** The report prints the same numbers and citations in PDF and Word. */
import { describe, it, expect, beforeAll } from 'vitest';
import { registerNodeAssets } from './node-assets';
import { FIXTURE_FORM_DATA } from './golden/fixture';
import { docxToDocumentXml, extractPdfTextLayout } from './golden/helpers';
import { generateDocxBlob } from '@/lib/docx-generator';
import { generatePdfForDocType } from '@/services/export/pdfPipelineService';
import { emptyReport, type InvestigationReport } from '@/lib/investigation-report';
import type { FormData } from '@/types';

beforeAll(() => { registerNodeAssets(); });

function form(findingCount: number, over: Partial<InvestigationReport> = {}): FormData {
  const investigationReport: InvestigationReport = {
    ...emptyReport(),
    preliminaryStatement: [{ id: 'p', text: 'This completes the investigation directed by enclosure one.', enclosureIds: ['o'] }],
    enclosures: [{ id: 'o', title: 'Appointing order', kind: 'appointing-order' }, { id: 's', title: 'Statement of Sgt Sample', kind: 'statement' }],
    findings: Array.from({ length: findingCount }, (_, i) => ({ id: `f${i}`, text: `Fact number ${i + 1} is recorded here.`, enclosureIds: ['s'] })),
    opinions: [{ id: 'op', text: 'The trip was authorized.', findingIds: ['f0'] }],
    recommendations: [],
    ...over,
  };
  return { ...FIXTURE_FORM_DATA, documentType: 'investigation-report', ssic: '5830', subj: 'COMMAND INVESTIGATION', investigationReport };
}
const pdf = async (formData: FormData) => extractPdfTextLayout(await generatePdfForDocType({
  formData, vias: [], references: [], enclosures: ['stale'], copyTos: [], paragraphs: [{ id: 1, level: 1, content: 'stale' }], distList: [],
}));
const squash = (s: string) => s.replace(/\s+/g, ' ');

describe('investigation report output', () => {
  it('restarts numbering and prints the same citations in both formats', async () => {
    const formData = form(2);
    const pdfText = squash((await pdf(formData)).map((i) => i.text).join(' '));
    const xml = await docxToDocumentXml(await generateDocxBlob(formData, [], [], ['stale'], [], [{ id: 1, level: 1, content: 'stale' }]));
    const docxText = squash([...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]).join(' '));
    for (const text of [pdfText, docxText]) {
      expect(text).toMatch(/Findings of Fact 1\. ?\s*Fact number 1 is recorded here\. \[Encl \(2\)\]/);
      expect(text).toMatch(/2\. ?\s*Fact number 2/);
      expect(text).toMatch(/Opinions 1\. ?\s*The trip was authorized\. \[FF \(1\)\]/);
      expect(text).toContain('Statement of Sgt Sample');
      expect(text).not.toContain('Recommendations');
      expect(text).not.toContain('stale');
    }
  }, 90_000);

  // Without minPresenceAhead each of these strands the heading at the
  // foot of page 1. The two statement lengths shift the page by one line.
  it.each([[13, 0], [12, 2], [13, 2]])('keeps a section heading with its text (%i findings, %i extra sentences)', async (findings, extra) => {
    const items = await pdf(form(findings, {
      preliminaryStatement: [{ id: 'p', text: 'This completes the investigation. ' + 'More words fill out a second line of this paragraph. '.repeat(extra), enclosureIds: ['o'] }],
      opinions: [{ id: 'op', text: 'The trip was authorized. ' + 'Several more words make this opinion run onto further lines. '.repeat(4), findingIds: ['f0'] }],
    }));
    const page = (text: string) => items.find((i) => i.text.includes(text))!.page;
    expect([page('Opinions'), page('The trip was')]).toEqual([2, 2]);
  }, 60_000);
});
````

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/investigation-report-render.test.ts`
Expected: FAIL, the output shows "stale" and no headings.

- [ ] **Step 3: Implement**

`src/lib/citation.ts`

````diff
@@ -27,9 +27,14 @@ function countSiblingPosition(
     const { level } = paragraph;
 
+    // Numbering restarts where the section changes. Documents without
+    // sections have one, starting at 0.
+    let sectionStart = index;
+    while (sectionStart > 0 && allParagraphs[sectionStart - 1].section === paragraph.section) sectionStart--;
+
     // Find the list of siblings at the same level that belong to the same parent.
-    let listStartIndex = 0;
+    let listStartIndex = sectionStart;
     if (level > 1) {
         // Search backwards from the current paragraph to find the parent.
-        for (let i = index - 1; i >= 0; i--) {
+        for (let i = index - 1; i >= sectionStart; i--) {
             if (allParagraphs[i].level < level) {
                 listStartIndex = i + 1;
@@ -58,4 +63,10 @@ function countSiblingPosition(
 }
 
+/** The centered heading printed above paragraph `index`, when it opens a section. */
+export function sectionHeadingAt(paragraphs: readonly ParagraphData[], index: number): string | undefined {
+  const { section } = paragraphs[index];
+  return section && section !== paragraphs[index - 1]?.section ? section : undefined;
+}
+
 /** Options that alter the citation scheme for specific document types. */
 export interface CitationOptions {
````

`src/components/pdf/NavalLetterPDF.tsx`

````diff
@@ -59,5 +59,5 @@ import { resolveBodyFont, resolveHeaderType, isSecnavDirective } from '@/lib/fon
 import { getHeadingStyle } from '@/lib/heading-policy';
 import type { ParagraphIndentSpec } from '@/lib/indent-engine';
-import { generateDisplayCitation } from '@/lib/citation';
+import { generateDisplayCitation, sectionHeadingAt } from '@/lib/citation';
 import { refLetterAt, startingRefLetterFor, startingEnclosureNumberFor } from '@/lib/reference-letters';
 import { isSamePageBlockRender, omitsIdentification, endorsementLineText } from '@/lib/same-page-endorsement';
@@ -1792,5 +1792,6 @@ export function NavalLetterPDF({
              }
 
-            return (
+            const sectionHeading = sectionHeadingAt(paragraphsWithContent, i);
+            const item = (
             <ParagraphItem
               key={p.id}
@@ -1810,4 +1811,15 @@ export function NavalLetterPDF({
             />
           );
+            if (!sectionHeading) return item;
+            // minPresenceAhead keeps the heading off the bottom of a page
+            // unless two lines of its first paragraph follow it.
+            return (
+              <React.Fragment key={p.id}>
+                <Text minPresenceAhead={42} style={{ textAlign: 'center', textDecoration: 'underline', marginBottom: PDF_SPACING.paragraph }}>
+                  {sectionHeading}
+                </Text>
+                {item}
+              </React.Fragment>
+            );
           })}
         </View>
````

`src/lib/docx-generator.ts`

````diff
@@ -1,2 +1,4 @@
+import { sectionHeadingAt } from '@/lib/citation';
+import { projectDocument } from '@/lib/investigation-report';
 import {
   Document,
@@ -106,5 +108,6 @@ export async function generateDocxBlob(
     return generateVolumeDocx(useVolumeStore.getState().doc);
   }
-  const parts = await buildDocxParts(formData, vias, references, enclosures, copyTos, paragraphs, distList);
+  const projected = projectDocument({ formData, paragraphs, enclosures });
+  const parts = await buildDocxParts(formData, vias, references, projected.enclosures, copyTos, projected.paragraphs, distList);
   const doc = new Document({ sections: [parts.section, ...parts.structuralSections] });
   return Packer.toBlob(doc);
@@ -1293,4 +1296,14 @@ async function buildDocxParts(
 
   paragraphsWithContent.forEach((p, index) => {
+    const sectionHeading = sectionHeadingAt(paragraphsWithContent, index);
+    if (sectionHeading) {
+        bodyParagraphs.push(new Paragraph({
+            children: [new TextRun({ text: sectionHeading, font, size: FONT_SIZE_BODY, underline: {} })],
+            alignment: AlignmentType.CENTER,
+            keepNext: true,
+            spacing: { after: 240 },
+        }));
+    }
+
     // Custom handling for Position/Decision Paper Multiple Recs - Paragraph 4
     // Gate matches the preview exactly: the TITLE decides, never the
````

`src/services/export/pdfPipelineService.ts`

````diff
@@ -1,2 +1,3 @@
+import { projectDocument } from '@/lib/investigation-report';
 import { ParagraphData, FormData } from '@/types';
 import { DOCUMENT_TYPES, PdfPipeline } from '@/lib/schemas';
@@ -88,10 +89,11 @@ async function generateStandardPdf(ctx: PdfBuildContext): Promise<Blob> {
   }
   const { generateBasePDFBlob } = await import('@/lib/pdf-generator');
-  const paragraphsToRender = mergeAdminSubsections(ctx.paragraphs, ctx.formData.adminSubsections);
+  const projected = projectDocument({ formData: ctx.formData, paragraphs: ctx.paragraphs, enclosures: ctx.enclosures });
+  const paragraphsToRender = mergeAdminSubsections(projected.paragraphs, ctx.formData.adminSubsections);
   return generateBasePDFBlob(
     ctx.formData,
     ctx.vias,
     ctx.references,
-    ctx.enclosures,
+    projected.enclosures,
     ctx.copyTos,
     paragraphsToRender,
````

- [ ] **Step 4: Run the test and the golden tests together**

```bash
npx vitest run tests/investigation-report-render.test.ts & npx vitest run tests/golden & wait
```

Expected: PASS, and `git status` shows no snapshot change.

- [ ] **Step 5: Commit**

```bash
git add src/lib/citation.ts src/components/pdf/NavalLetterPDF.tsx src/lib/docx-generator.ts src/services/export/pdfPipelineService.ts tests/investigation-report-render.test.ts
git commit -m "Letter engine: sections with centered headings and restarted numbering" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 4: Register the type, sidebar group and starter report

**Files:**
- Modify: `src/lib/schemas.ts`, `src/lib/document-groups.ts`, `src/components/layout/Sidebar.tsx`, `src/lib/naval-format-utils.ts`, `src/lib/signature-validators.ts`, `src/lib/gunnybot/document-scope.ts`, `src/lib/guidance-data.ts`, `src/lib/templates/index.ts`, `src/lib/templates/investigations.ts`, `README.md`, `docs/DOCUMENT-TYPES.md`
- Create: `public/templates/global/investigation-report.nldp` (generated)
- Test: existing registry, sidebar and template tests

**Interfaces:**
- Consumes: `projectReport` and `InvestigationReport` from Task 2.
- Produces: document type `investigation-report`; `InvestigationReportTemplate`, whose `defaultData.investigationReport` is the starter report later tests use.

The report is left out of the zod schema's fields on purpose, so `DynamicForm` never writes to it. The `document-scope.ts` entry tells the user the report is never sent to the AI assistant.

- [ ] **Step 1: Change the sidebar data first, to see the drift test fail**

`src/lib/document-groups.ts`

````diff
@@ -9,6 +9,6 @@
  * cannot drift silently.
  *
- * Groups 1 to 9 are the sidebar accordion items. AMHS Message renders
- * as a standalone button after the accordion and is listed as group 10
+ * Groups 1 to 10 are the sidebar accordion items. AMHS Message renders
+ * as a standalone button after the accordion and is listed as group 11
  * so every sidebar type has a group. The same-page endorsement is a picker option of the
  * `endorsement` type, not a type id, so it is not listed.
@@ -35,4 +35,5 @@ export const DOCUMENT_GROUPS: readonly DocumentGroup[] = [
   { key: 'counseling-worksheets', label: 'Counseling Worksheets', typeIds: ['counseling'] },
   { key: 'technical-publication', label: 'Technical Publication', typeIds: ['i-type'] },
+  { key: 'investigations', label: 'Investigations', typeIds: ['investigation-report'] },
   { key: 'amhs', label: 'AMHS Message', typeIds: ['amhs'] },
 ];
````

Run: `npx vitest run tests/sidebar-groups-drift.test.ts`
Expected: FAIL, the sidebar has no `investigations` group.

- [ ] **Step 2: Register everything else**

`src/lib/schemas.ts`

````diff
@@ -93,5 +93,6 @@ export type DocumentCategory =
   | 'amhs'
   | 'dla-correspondence'
-  | 'counseling-worksheets';
+  | 'counseling-worksheets'
+  | 'investigations';
 
 export interface DocumentFeatures {
@@ -3902,4 +3903,31 @@ export const TlaPacketDefinition: DocumentTypeDefinition = {
 };
 
+// --- Investigation Report (JAGINST 5800.7G, 0208 and A-2-e) ---
+//
+// The header is the standard letter's. The report itself lives in
+// formData.investigationReport (src/lib/investigation-report.ts) and is
+// edited by src/components/investigation. It is left out of this schema's
+// fields on purpose: DynamicForm must never write to it.
+export const InvestigationReportSchema = BasicLetterSchema.extend({
+  documentType: z.literal('investigation-report'),
+});
+
+export const InvestigationReportDefinition: DocumentTypeDefinition = {
+  id: 'investigation-report',
+  name: 'Investigation Report',
+  description:
+    'A JAGMAN command investigation report: preliminary statement, findings of fact, opinions and recommendations, with enclosures cited and numbered for you.',
+  icon: '🔎',
+  schema: InvestigationReportSchema,
+  features: {
+    ...STANDARD_LETTER_FEATURES,
+    // The report owns both lists.
+    showEnclosures: false,
+    showParagraphs: false,
+    category: 'investigations',
+  },
+  sections: BasicLetterDefinition.sections,
+};
+
 export const DOCUMENT_TYPES: Record<string, DocumentTypeDefinition> = {
   basic: BasicLetterDefinition,
@@ -3936,3 +3964,4 @@ export const DOCUMENT_TYPES: Record<string, DocumentTypeDefinition> = {
   'dla-business-letter': DLABusinessLetterDefinition,
   'i-type': ITypeDefinition,
+  'investigation-report': InvestigationReportDefinition,
 };
````

`src/components/layout/Sidebar.tsx`

````diff
@@ -16,4 +16,5 @@ import {
   PanelLeftClose,
   PanelLeftOpen,
+  Scale,
 } from 'lucide-react';
 import { cn } from '@/lib/utils';
@@ -617,4 +618,24 @@ export function Sidebar({ className, documentType, onDocumentTypeChange, paragra
               </AccordionContent>
             </AccordionItem>
+
+            {/* Investigations Group. The letters live under their own types;
+                Browse Templates gathers them with its Investigations filter. */}
+            <AccordionItem value="investigations" className="border-none">
+              <AccordionTrigger className="py-2 text-sm font-semibold text-foreground hover:no-underline">
+                <span className="flex items-center">
+                  <Scale className="w-4 h-4 mr-2 text-primary" />
+                  Investigations
+                </span>
+              </AccordionTrigger>
+              <AccordionContent className="pb-2">
+                <div className="space-y-1 pl-2">
+                  <DocumentTypeButton
+                    active={documentType === 'investigation-report'}
+                    onClick={() => handleSelect('investigation-report')}
+                    label="Investigation Report"
+                  />
+                </div>
+              </AccordionContent>
+            </AccordionItem>
           </Accordion>
           </div>
````

`src/lib/naval-format-utils.ts`

````diff
@@ -498,4 +498,8 @@ export function getExportFilename(formData: FormData, extension: 'pdf' | 'docx'
   }
 
+  if (formData.documentType === 'investigation-report') {
+    return `Investigation Report - ${subject}.${extension}`;
+  }
+
   // Default Basic Letter
   return `Letter ${ssic} - ${subject}.${extension}`;
@@ -882,4 +886,5 @@ export function resolveDistributionStatement(formData: FormData): string {
 const UNIT_SUB_NAME_TYPES = new Set([
   'basic', 'multiple-address', 'endorsement', 'moa', 'mou',
+  'investigation-report',
 ]);
````

`src/lib/signature-validators.ts`

````diff
@@ -21,5 +21,5 @@ const NAVAL_SIG_TYPES = new Set([
   'basic', 'multiple-address', 'endorsement', 'mco', 'bulletin',
   'secnav-instruction', 'secnav-notice', 'change-transmittal',
-  'from-to-memo', 'letterhead-memo', 'mfr',
+  'from-to-memo', 'letterhead-memo', 'mfr', 'investigation-report',
 ]);
````

`src/lib/gunnybot/document-scope.ts`

````diff
@@ -26,4 +26,5 @@ const WORKSHEET_NAMES: Record<string, string> = {
   counseling: 'Counseling Worksheet',
   'tla-packet': 'TLA Packet',
+  'investigation-report': 'Investigation Report',
 };
````

`src/lib/guidance-data.ts`

````diff
@@ -390,4 +390,18 @@ export const GUIDANCE: GuidanceEntry[] = [
     citation: 'MCO 1500.61; NAVMC 2795',
   },
+  {
+    type: 'investigation-report',
+    label: 'Investigation Report',
+    what: 'The investigating officer\'s report of a JAGMAN command investigation: preliminary statement, findings of fact, opinions and recommendations, with every citation numbered for you.',
+    whenToUse: [
+      'A convening order appointed you to conduct a command investigation',
+    ],
+    whenNotToUse: [
+      'A preliminary inquiry - use the Preliminary Inquiry Report template',
+      'A litigation-report investigation - a judge advocate supervises it',
+    ],
+    example: 'Command investigation of a government vehicle accident',
+    citation: 'JAGINST 5800.7G, Chapter II',
+  },
   {
     type: 'i-type',
````

`src/lib/templates/index.ts`

````diff
@@ -16,5 +16,5 @@ import { ITypeTemplate } from '@/lib/i-type/template';
 import { blankVolumeTemplate, multiChapterVolumeTemplate } from './volume';
 import { vol17VerificationTemplate } from './vol17-verification';
-import { INVESTIGATION_LETTERS } from './investigations';
+import { INVESTIGATION_LETTERS, InvestigationReportTemplate } from './investigations';
 import { SponsorshipCoordinatorAppointmentTemplate, SponsorshipAssignmentTemplate } from './sponsorship';
 
@@ -140,4 +140,5 @@ export const PUBLISHED_TEMPLATES: Record<string, DocumentTemplate> = {
   'sponsorship-assignment': SponsorshipAssignmentTemplate,
   ...INVESTIGATION_LETTERS,
+  'investigation-report': InvestigationReportTemplate,
 };
````

`src/lib/templates/investigations.ts`

````diff
@@ -1,4 +1,5 @@
 import { DocumentTemplate } from './types';
-import { BasicLetterDefinition, EndorsementDefinition } from '@/lib/schemas';
+import { BasicLetterDefinition, EndorsementDefinition, InvestigationReportDefinition } from '@/lib/schemas';
+import { projectReport, type InvestigationReport } from '@/lib/investigation-report';
 import { SAME_PAGE_ENDORSEMENT_OPTION } from '@/lib/document-type-options';
 
@@ -319,4 +320,55 @@ export const InvestigationExtensionRequestTemplate: DocumentTemplate = {
 };
 
+/** Fixed ids keep the published file identical from one run to the next. */
+const STARTER_REPORT: InvestigationReport = {
+  incidentType: 'general',
+  deathCase: false,
+  recommendationsRequested: true,
+  preliminaryStatement: [
+    { id: 'ps-1', text: 'This reports completion of the investigation conducted per reference (a) into (description of incident), as directed by the appointing order.', enclosureIds: ['encl-order'] },
+    { id: 'ps-2', text: '(Name and organization of judge advocate) was consulted. (State any extension granted, difficulty met, and where original evidence is held, with the name and telephone number of its custodian.)', enclosureIds: [] },
+  ],
+  enclosures: [
+    { id: 'encl-order', title: 'Appointing order', kind: 'appointing-order' },
+    { id: 'encl-statement', title: 'Statement of (name of witness)', kind: 'statement' },
+    { id: 'encl-photo', title: 'Photograph of (scene or item)', kind: 'photo' },
+  ],
+  findings: [
+    { id: 'ff-1', text: '(State one fact, with the time, place and person).', enclosureIds: ['encl-statement'] },
+    { id: 'ff-2', text: '(State the next fact).', enclosureIds: ['encl-statement', 'encl-photo'] },
+  ],
+  opinions: [{ id: 'op-1', text: '(State a conclusion the findings support).', findingIds: ['ff-1', 'ff-2'] }],
+  recommendations: [{ id: 'rec-1', text: '(State the recommended action).' }],
+  checklist: {},
+};
+
+export const InvestigationReportTemplate: DocumentTemplate = {
+  id: 'investigation-report',
+  typeId: 'investigation-report',
+  category: 'investigations',
+  name: 'Investigation Report',
+  description: 'A starter command investigation report with one of everything. Based on the JAGMAN sample at A-2-e.',
+  definition: InvestigationReportDefinition,
+  defaultData: {
+    documentType: 'investigation-report',
+    ssic: '5830',
+    originatorCode: 'S-3',
+    date: '20 Jan 27',
+    from: 'Captain Sample A. Marine 0000000000/0000 USMC',
+    to: 'Commanding Officer, Unit Name',
+    subj: `COMMAND INVESTIGATION OF ${INCIDENT}`,
+    investigationReport: STARTER_REPORT,
+    paragraphs: [],
+    sig: 'S. A. MARINE',
+    delegationText: '',
+    vias: [],
+    references: [JAGMAN],
+    enclosures: projectReport(STARTER_REPORT).enclosures,
+    copyTos: [],
+    ...LETTER_DEFAULTS,
+  },
+  formatting: FORMATTING,
+};
+
 export const INVESTIGATION_LETTERS = {
   'preliminary-inquiry-appointment': PreliminaryInquiryAppointmentTemplate,
````

`README.md`

````diff
@@ -8,5 +8,5 @@ Formats USMC correspondence and administrative documents to SECNAV M-5216.5 and
 ## What it does
 
-- Provides 33 document types in 10 groups: standard letters, memorandums, staffing papers, external and executive correspondence, DLA correspondence, directives, forms, a counseling worksheet, technical publications and AMHS messages. The full list is in [docs/DOCUMENT-TYPES.md](docs/DOCUMENT-TYPES.md).
+- Provides 34 document types in 11 groups: standard letters, memorandums, staffing papers, external and executive correspondence, DLA correspondence, directives, forms, a counseling worksheet, technical publications, investigation reports and AMHS messages. The full list is in [docs/DOCUMENT-TYPES.md](docs/DOCUMENT-TYPES.md).
 - Shows a live PDF preview as you type, with a compliance-issue banner and a proofread checklist.
 - Exports PDF, DOCX and AMHS plain text, generates batches from a CSV (mail merge), and saves or loads NLDP data packages and shareable links.
@@ -75,5 +75,5 @@ GunnyBot stays in the source (`src/lib/gunnybot/`, `src/components/gunnybot/`, a
 
 - [docs/FEATURES.md](docs/FEATURES.md): editing, import, export, settings and the headless companion.
-- [docs/DOCUMENT-TYPES.md](docs/DOCUMENT-TYPES.md): the 33 document types by group.
+- [docs/DOCUMENT-TYPES.md](docs/DOCUMENT-TYPES.md): the 34 document types by group.
 - [docs/PROJECT-STRUCTURE.md](docs/PROJECT-STRUCTURE.md): source layout and technology stack.
 - [docs/COMPLIANCE-POSTURE.md](docs/COMPLIANCE-POSTURE.md): what the repository does and does not claim.
````

`docs/DOCUMENT-TYPES.md`

````diff
@@ -1,5 +1,5 @@
 # Document types
 
-SemperScribe offers 33 document types in 10 sidebar groups. The groups and their members are defined in `src/lib/document-groups.ts` and the type definitions in `src/lib/schemas.ts`. Descriptions below are summaries; the governing orders and forms are the authority for format and content.
+SemperScribe offers 34 document types in 11 sidebar groups. The groups and their members are defined in `src/lib/document-groups.ts` and the type definitions in `src/lib/schemas.ts`. Descriptions below are summaries; the governing orders and forms are the authority for format and content.
 
 ### Standard Letters (3)
@@ -80,4 +80,10 @@ SemperScribe offers 33 document types in 10 sidebar groups. The groups and their
 | **I-Type Publication** | Technical manual cover and administrative pages with End Items table |
 
+### Investigations (1)
+
+| Type | Description |
+|------|-------------|
+| **Investigation Report** | JAGMAN command investigation report with findings, opinions and recommendations, cited and numbered automatically |
+
 ### Messages (1)
````

- [ ] **Step 3: Publish the starter report**

Run: `npx tsx scripts/generate-templates.ts`
Expected: "1 template file(s) changed. Index lists 116."

- [ ] **Step 4: Run the registry tests**

Run: `npx vitest run tests/sidebar tests/components/sidebar tests/document tests/template tests/published tests/gunnybot tests/investigation tests/components/landing-type-count.test.tsx tests/components/guidance-dialog.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/schemas.ts src/lib/document-groups.ts src/components/layout/Sidebar.tsx src/lib/naval-format-utils.ts src/lib/signature-validators.ts src/lib/gunnybot/document-scope.ts src/lib/guidance-data.ts src/lib/templates/index.ts src/lib/templates/investigations.ts README.md docs/DOCUMENT-TYPES.md public/templates/global
git commit -m "Investigation Report: document type, sidebar group and starter" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 5: Checks

**Files:**
- Create: `src/lib/investigation-checks.ts`
- Modify: `src/lib/letter-validators.ts`
- Test: `tests/investigation-checks.test.ts`

**Interfaces:**
- Consumes: Task 2 functions; `InvestigationReportTemplate` from Task 4 in the test.
- Produces: `runInvestigationValidators(formData): ValidationIssue[]`, severities `fail` and `warn` only.

- [ ] **Step 1: Write the failing test**

`tests/investigation-checks.test.ts`

````ts
import { describe, it, expect } from 'vitest';
import { runInvestigationValidators } from '@/lib/investigation-checks';
import { runLetterValidators } from '@/lib/letter-validators';
import { InvestigationReportTemplate } from '@/lib/templates/investigations';
import type { InvestigationReport } from '@/lib/investigation-report';
import type { FormData } from '@/types';

const starter = InvestigationReportTemplate.defaultData;
const clean: InvestigationReport = starter.investigationReport;
const form = (over: Partial<InvestigationReport> = {}) =>
  ({ ...starter, investigationReport: { ...clean, ...over } }) as unknown as FormData;
const ids = (over: Partial<InvestigationReport> = {}) =>
  runInvestigationValidators(form(over)).map((i) => `${i.severity}:${i.id.replace('investigation-', '')}`);
const finding = (text: string, enclosureIds = ['encl-statement', 'encl-photo']) => [{ id: 'x', text, enclosureIds }];

describe('investigation report checks', () => {
  it('passes the starter report, and the general letter rules pass it too', () => {
    expect(ids()).toEqual([]);
    const issues = runLetterValidators(form(), [], starter.references, [], { enclosures: starter.enclosures });
    expect(issues.filter((i) => i.severity !== 'warn')).toEqual([]);
  });

  it('never blocks export', () => {
    const all = runInvestigationValidators(form({ enclosures: [], findings: finding('A.', []), opinions: [{ id: 'o', text: 'B', findingIds: [] }], preliminaryStatement: [] }));
    expect(all.length).toBeGreaterThan(3);
    expect(all.every((i) => i.severity !== 'block')).toBe(true);
  });

  it.each<[string, Partial<InvestigationReport>]>([
    ['fail:finding-uncited-x', { findings: finding('The gate was open.', []) }],
    ['fail:opinion-uncited-o', { opinions: [{ id: 'o', text: 'It was safe.', findingIds: [] }] }],
    ['fail:appointing-order', { enclosures: clean.enclosures.slice(1) }],
    ['fail:recommendations', { recommendationsRequested: false }],
    ['fail:lod', { incidentType: 'line-of-duty' }],
    ['warn:lod-death', { deathCase: true }],
    ['warn:finding-facts-x', { findings: finding('The gate was open. The guard was absent.') }],
    ['warn:encl-uncited-encl-photo', { findings: finding('The gate was open.', ['encl-statement']) }],
    ['warn:typed-number', { findings: finding('The gate was open per encl (3).') }],
    ['warn:encl-restricted-encl-photo', { enclosures: clean.enclosures.map((e) => (e.id === 'encl-photo' ? { ...e, title: 'NCIS report of investigation' } : e)) }],
    ['warn:polygraph', { findings: finding('Sgt Sample refused a polygraph.') }],
    ['warn:ssn', { findings: finding('The number was 123-45-6789.') }],
    ['warn:preliminary-statement', { preliminaryStatement: [] }],
  ])('reports %s', (expected, over) => {
    expect(ids(over)).toContain(expected);
  });

  it('does not read a rank or initial as a second fact', () => {
    expect(ids({ findings: finding('Sgt. S. A. Marine left the gate at 0800.') })).toEqual([]);
  });

  it('is silent on every other type', () => {
    expect(runInvestigationValidators({ documentType: 'basic' } as FormData)).toEqual([]);
  });
});
````

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/investigation-checks.test.ts`
Expected: FAIL, cannot resolve `@/lib/investigation-checks`.

- [ ] **Step 3: Implement**

`src/lib/investigation-checks.ts`

````ts
/**
 * Investigation report checks (JAGINST 5800.7G, Chapter II). A no-op for
 * every other document type. None is a blocker: a draft always prints.
 */
import type { FormData } from '@/types';
import type { ValidationIssue } from '@/lib/letter-validators';
import { findingNumbers, INVESTIGATION_REPORT_TYPE, lodApplies, reportOf } from '@/lib/investigation-report';

/** Titles that suggest material 0207d, 0208g(2) or 0209f keeps out of a report. */
const RESTRICTED_TITLE = /\b(ncis|polygraph|safety (investigation|report|board)|nonpunitive|non-punitive)\b/i;
const TYPED_NUMBER = /\b(encl(osure)?s?|ff|findings? of fact)\.?\s*\(?\d+\)?/i;
const SSN = /\b\d{3}-\d{2}-\d{4}\b/;
/** Two sentences, or a semicolon. Initials and common abbreviations do not end a sentence. */
const TWO_FACTS = /;|[a-z0-9)]{3,}[.!?]\s+[A-Z]/;

export function runInvestigationValidators(formData: FormData): ValidationIssue[] {
  if (formData.documentType !== INVESTIGATION_REPORT_TYPE) return [];
  const report = reportOf(formData);
  const issues: ValidationIssue[] = [];
  const add = (severity: 'fail' | 'warn', id: string, section: string, rule: string, detail: string) =>
    issues.push({ id: `investigation-${id}`, severity, rule, citation: section, detail });
  const jagman = (section: string) => `JAGINST 5800.7G ${section}`;

  const ff = findingNumbers(report);
  const findings = report.findings.filter((f) => f.text.trim());
  const opinions = report.opinions.filter((o) => o.text.trim());
  const recommendations = report.recommendations.filter((r) => r.text.trim());

  for (const f of findings) {
    const n = ff.get(f.id);
    if (f.enclosureIds.length === 0) {
      add('fail', `finding-uncited-${f.id}`, jagman('0208d'), 'Every finding of fact cites at least one enclosure', `Finding of fact ${n} cites no enclosure. Use Add enclosures on that finding.`);
    }
    if (TWO_FACTS.test(f.text.trim())) {
      add('warn', `finding-facts-${f.id}`, jagman('0208d'), 'Each finding states one fact', `Finding of fact ${n} may state more than one fact. Split it if so.`);
    }
  }
  opinions.forEach((o, i) => {
    if (o.findingIds.length === 0) {
      add('fail', `opinion-uncited-${o.id}`, jagman('0208e'), 'Every opinion cites the findings that support it', `Opinion ${i + 1} cites no finding of fact. Use Add findings on that opinion.`);
    }
  });
  if (report.enclosures[0]?.kind !== 'appointing-order') {
    add('fail', 'appointing-order', jagman('0208g(1)'), 'Enclosure (1) is the appointing order', 'No enclosure is marked as the appointing order.');
  }
  if (recommendations.length > 0 && !report.recommendationsRequested) {
    add('fail', 'recommendations', jagman('0208f'), 'Recommendations are made only when the convening authority asks for them', 'The report has recommendations, but Setup says none were requested.');
  }
  const determined = lodApplies(report) && Boolean(report.lineOfDuty?.determination);
  if (report.incidentType === 'line-of-duty' && !determined) {
    add('fail', 'lod', jagman('0217b'), 'A line of duty report states one of the three permitted opinions', 'No line of duty opinion is selected.');
  } else if (report.deathCase && !determined) {
    add('warn', 'lod-death', jagman('0212b'), 'A death case needs a line of duty opinion', 'No line of duty opinion is selected.');
  }

  const cited = new Set([...report.preliminaryStatement, ...report.findings].flatMap((p) => p.enclosureIds));
  report.enclosures.forEach((e, i) => {
    if (e.kind !== 'appointing-order' && !cited.has(e.id)) {
      add('warn', `encl-uncited-${e.id}`, jagman('0208g(1)'), 'Enclosures are listed in the order they are cited', `Enclosure (${i + 1}) is never cited.`);
    }
    if (RESTRICTED_TITLE.test(e.title)) {
      add('warn', `encl-restricted-${e.id}`, jagman('0207d, 0208g(2), 0209f'), 'Some material may not be attached to a report', `Enclosure (${i + 1}) may be an NCIS report, polygraph material, a safety investigation statement or a nonpunitive letter. Confirm it may be attached.`);
    }
  });

  if (!report.preliminaryStatement.some((p) => p.text.trim())) {
    add('warn', 'preliminary-statement', jagman('0208c'), 'A report opens with a preliminary statement', 'The preliminary statement is empty.');
  }
  const text = [...report.preliminaryStatement, ...findings, ...opinions, ...recommendations].map((p) => p.text);
  if (text.some((t) => TYPED_NUMBER.test(t))) {
    add('warn', 'typed-number', 'SemperScribe', 'Citations are added with the buttons', 'An enclosure or finding number is typed in the text. Typed numbers do not renumber. Use Add enclosures or Add findings.');
  }
  if (text.some((t) => /polygraph/i.test(t) && /refus|declin/i.test(t))) {
    add('warn', 'polygraph', jagman('0208g(2)'), 'A refusal to take a polygraph is not mentioned', 'The text appears to mention a refusal to take a polygraph examination.');
  }
  if (text.some((t) => SSN.test(t))) {
    add('warn', 'ssn', jagman('0207e'), 'Social Security numbers stay out of reports', 'The text contains a number in Social Security number format.');
  }
  return issues;
}
````

`src/lib/letter-validators.ts`

````diff
@@ -20,4 +20,6 @@ import { runDd368Validators } from '@/lib/dd368-validators';
 import { runCounselingValidators } from '@/lib/counseling';
 import { runTlaValidators } from '@/lib/tla';
+import { runInvestigationValidators } from '@/lib/investigation-checks';
+import { INVESTIGATION_REPORT_TYPE, projectDocument } from '@/lib/investigation-report';
 import { validatePage11Flow } from '@/lib/page11-flow';
 import { validateNavmc10274Fit } from '@/lib/navmc10274-fit';
@@ -1089,4 +1091,11 @@ export function runLetterValidators(
   options: LetterValidatorOptions = {},
 ): ValidationIssue[] {
+  if (formData.documentType === INVESTIGATION_REPORT_TYPE) {
+    // The report's text lives in formData. Its enclosures are ordered for
+    // the drafter with the appointing order pinned at (1), which the
+    // general order check would misread, so they are not passed on.
+    paragraphs = projectDocument({ formData, paragraphs, enclosures: [] }).paragraphs;
+    options = { ...options, enclosures: [] };
+  }
   // Only an endorsement continues another document's reference
   // sequence (9-2.3), which is the scoping rule the PDF already
@@ -1139,4 +1148,7 @@ export function runLetterValidators(
     // every other documentType (src/lib/tla.ts).
     ...runTlaValidators(formData),
+    // Investigation report rules, a no-op for every other documentType
+    // (src/lib/investigation-checks.ts).
+    ...runInvestigationValidators(formData),
     // Page 11: an entry which flows past the form's two columns gets a
     // continuation page in the redraw and a note here (page11-flow.ts).
````

- [ ] **Step 4: Run the tests**

Run: `npx vitest run tests/investigation-checks.test.ts tests/letter-validators`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/investigation-checks.ts src/lib/letter-validators.ts tests/investigation-checks.test.ts
git commit -m "Investigation Report: JAGMAN checks" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 6: Interview forms

**Files:**
- Create: `tools/aa-forms/extract_jagman_a2.py`, `src/lib/jagman-a2-forms.ts`
- Generated: `tools/aa-forms/jagman-a2.json`, `src/lib/jagman-appendix-a2.ts`
- Modify: `src/lib/monospace-pdf.ts`
- Test: `tests/jagman-a2-forms.test.ts`

**Interfaces:**
- Consumes: `renderMonospacePdf`, `wrapHanging`.
- Produces: `JAGMAN_A2`; `renderPrivacyAct(name, choices)` and `renderInjuryWarning({ name, date })`, both returning `Promise<MonospacePdfResult>`; the type `PrivacyActChoices`.

The shared Courier renderer replaces any character it does not know with "?". It did not know "§", so every statute in the Privacy Act statement would have printed wrong. The font has the character; only the allow-list needs it.

- [ ] **Step 1: Write and run the extractor**

`tools/aa-forms/extract_jagman_a2.py`

````python
#!/usr/bin/env python3
"""Extract JAGMAN Appendix A-2-h and A-2-j as VERBATIM text.

Both are read to an interviewee, so the wording must be the instruction's
own. This tool copies it and never composes it. Line breaks are the only
change: wrapped lines are rejoined into sentences.

Usage:
    python extract_jagman_a2.py <JAGINST_5800.7G.pdf>

Writes jagman-a2.json beside this script and src/lib/jagman-appendix-a2.ts.
The PDF is NOT committed. Its SHA-256 goes in the output.
"""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
FOOTER = re.compile(r'^\s*(A-2-[a-y])\s*$')
RUNNING_HEAD = re.compile(r'^\s*JAGINST 5800\.7G')


def appendix(lines, tag):
    """Lines of one appendix, from after the previous designator's last footer."""
    last = {}
    for i, line in enumerate(lines):
        if m := FOOTER.match(line):
            last[m.group(1)] = i
    order = sorted(last, key=last.get)
    if tag not in last or order.index(tag) == 0:
        sys.exit(f'{tag} not found. Wrong PDF, or pdftotext lost the footers.')
    start = last[order[order.index(tag) - 1]] + 1
    return [l.rstrip() for l in lines[start:last[tag]] if not FOOTER.match(l) and not RUNNING_HEAD.match(l)]


def reflow(lines):
    text = ''
    for line in (l.strip() for l in lines):
        if line:
            text += line if not text or text.endswith('-') else ' ' + line
    return text


def between(lines, start, end):
    """Lines from the first match of `start` up to the next match of `end`."""
    first = next(i for i, l in enumerate(lines) if re.match(start, l))
    if end is None:
        return lines[first:]
    stop = next(i for i in range(first + 1, len(lines)) if re.match(end, lines[i]))
    return lines[first:stop]


def items(lines, marker):
    """Splits a block into its lettered or numbered items, designators removed."""
    out = []
    for line in lines:
        if m := re.match(marker, line):
            out.append([line[m.end():]])
        elif out:
            out[-1].append(line)
    return [reflow(i) for i in out]


def quoted(text):
    m = re.search('\u201c(.*)\u201d', text)
    if not m:
        sys.exit(f'No quoted statement in: {text[:60]}')
    return m.group(1)


def main():
    pdf = Path(sys.argv[1])
    raw = subprocess.run(['pdftotext', '-enc', 'UTF-8', '-layout', str(pdf), '-'], check=True, capture_output=True).stdout
    lines = raw.decode('utf-8').replace('\f', '\n').splitlines()

    h = appendix(lines, 'A-2-h')
    letter = r'^ {5,9}[a-z]{1,2}\. '
    authority = between(h, r'^1\. AUTHORITY', r'^2\. ')
    purposes = between(h, r'^2\. PRINCIPAL', r'^3\. ')
    disclosure = between(h, r'^4\. MANDATORY', None)
    voluntary = items(between(disclosure, r'^ +a\. ', r'^ +b\. '), r'^ {10,}\(\d\) ')
    mandatory = reflow(between(disclosure, r'^ +b\. ', None))
    data = {
        'source': {
            'instruction': 'JAGINST 5800.7G',
            'edition': 'CH-1, 14 Feb 2022',
            'sha256': hashlib.sha256(pdf.read_bytes()).hexdigest(),
        },
        'privacyAct': {
            'title': reflow(h[:next(i for i, l in enumerate(h) if l.startswith('1. '))]),
            'authorityLead': re.match(r'1\. AUTHORITY: .*?301\.', reflow(authority)).group(0),
            'authorities': items(authority, letter),
            'purposeLead': reflow(between(purposes, r'^2\. ', r'^\[')),
            'purposes': items(purposes, letter),
            'routineUses': reflow(between(h, r'^3\. ROUTINE', r'^4\. ')),
            'disclosureLead': reflow(between(disclosure, r'^4\. ', r'^ +a\. ')),
            'voluntary': [{'when': v.split(': \u201c')[0], 'statement': quoted(v)} for v in voluntary],
            'mandatory': quoted(mandatory),
        },
        'injuryWarning': [l for l in appendix(lines, 'A-2-j')],
    }
    p = data['privacyAct']
    counts = (len(p['authorities']), len(p['purposes']), len(p['voluntary']))
    if counts != (28, 8, 5):
        sys.exit(f'Expected 28 authorities, 8 purposes, 5 statements; got {counts}. Refusing to write.')

    body = json.dumps(data, indent=2, ensure_ascii=False)
    (HERE / 'jagman-a2.json').write_text(body + '\n', encoding='utf-8', newline='\n')
    (HERE.parents[1] / 'src/lib/jagman-appendix-a2.ts').write_text(
        '/** GENERATED by tools/aa-forms/extract_jagman_a2.py. Do not edit: this is the instruction\'s own wording. */\n'
        f'export const JAGMAN_A2 = {body};\n', encoding='utf-8', newline='\n')
    print('Extracted', counts)


if __name__ == '__main__':
    main()
````

The source is the owner's copy of JAGINST 5800.7G CH-1. Do not commit the PDF. `pdftotext` must be on the path.

Run: `python tools/aa-forms/extract_jagman_a2.py "<path>/5800.7G CH-1.pdf"`
Expected: "Extracted (28, 8, 5)", and SHA-256 `1450a127e7a7d6c7cc612c6de3ad7c1cb52165de8dbbe3bdc18c11f6d53752f9` in the output.

- [ ] **Step 2: Write the failing test**

`tests/jagman-a2-forms.test.ts`

````ts
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { JAGMAN_A2 } from '@/lib/jagman-appendix-a2';
import { injuryWarningLines, privacyActLines, renderInjuryWarning, renderPrivacyAct } from '@/lib/jagman-a2-forms';

const choices = { authorities: [4, 21], purposes: [0], voluntary: [0], determinations: ['personnel' as const] };
const flat = (lines: string[]) => lines.join(' ').replace(/\s+/g, ' ');

describe('JAGMAN interview forms', () => {
  it('match the extracted source', () => {
    expect(JAGMAN_A2).toEqual(JSON.parse(readFileSync('tools/aa-forms/jagman-a2.json', 'utf8')));
  });

  it('prints the instruction\'s words, relettered, with only the bracketed choice made', () => {
    const text = flat(privacyActLines(choices));
    expect(text).toContain(`a. ${JAGMAN_A2.privacyAct.authorities[4]} b. ${JAGMAN_A2.privacyAct.authorities[21]}`);
    expect(text).toContain(JAGMAN_A2.privacyAct.routineUses);
    expect(text).toContain('entitled to have the personnel determinations in paragraph 2, above, resolved in your favor');
    expect(text).not.toMatch(/\[/);
    expect(privacyActLines(choices).every((l) => l.length <= 78)).toBe(true);
  });

  it('fills only the two blanks of the injury warning', () => {
    const lines = injuryWarningLines({ name: 'Sgt Sample A. Marine', date: '3 Jan 27' });
    expect(lines).toContain('I, Sgt Sample A. Marine, have been advised that:');
    expect(lines).toContain('sustained or discovered on 3 Jan 27,');
    expect(lines.filter((l, i) => l !== JAGMAN_A2.injuryWarning[i])).toHaveLength(2);
  });

  it('renders both with no character lost', async () => {
    const all = { authorities: JAGMAN_A2.privacyAct.authorities.map((_, i) => i), purposes: JAGMAN_A2.privacyAct.purposes.map((_, i) => i), voluntary: [0, 1, 2, 3, 4], determinations: [] };
    for (const r of [await renderPrivacyAct('Sgt Sample', all), await renderInjuryWarning({ name: '', date: '' })]) {
      expect(r.replaced).toEqual([]);
      expect(r.pageCount).toBeGreaterThan(0);
    }
  });
});
````

- [ ] **Step 3: Write the forms module**

`src/lib/jagman-a2-forms.ts`

````ts
/**
 * The two interview forms an investigating officer hands out: the Privacy
 * Act statement (JAGMAN A-2-h) and the injury statement warning (A-2-j).
 * The wording is the extracted appendix text. Only the instruction's own
 * bracketed choices and blanks are filled.
 */
import { JAGMAN_A2 } from '@/lib/jagman-appendix-a2';
import { wrapHanging } from '@/lib/jagman-a1-wrap';
import { renderMonospacePdf, type MonospacePdfResult } from '@/lib/monospace-pdf';

const WIDTH = 78;
const P = JAGMAN_A2.privacyAct;
const letter = (i: number) => String.fromCharCode(97 + i);

export interface PrivacyActChoices {
  /** Positions in JAGMAN_A2.privacyAct.authorities. */
  authorities: readonly number[];
  /** Positions in JAGMAN_A2.privacyAct.purposes. */
  purposes: readonly number[];
  /** Positions in JAGMAN_A2.privacyAct.voluntary. */
  voluntary: readonly number[];
  /** The bracketed choice in voluntary statement (1). */
  determinations: readonly ('personnel' | 'disciplinary')[];
}

function disclosureText(index: number, choices: PrivacyActChoices): string {
  const kinds = choices.determinations.length > 0 ? choices.determinations : (['personnel', 'disciplinary'] as const);
  return P.voluntary[index].statement.replace(
    '[personnel determinations] [disciplinary determinations]',
    kinds.map((k) => `${k} determinations`).join(' and '),
  );
}

export function privacyActLines(choices: PrivacyActChoices): string[] {
  const list = (all: readonly string[], picked: readonly number[]) =>
    picked.flatMap((n, i) => ['', ...wrapHanging(all[n], WIDTH, `   ${letter(i)}. `)]);
  return [
    ...wrapHanging(P.authorityLead, WIDTH),
    ...list(P.authorities, choices.authorities),
    '',
    ...wrapHanging(P.purposeLead, WIDTH),
    ...list(P.purposes, choices.purposes),
    '',
    ...wrapHanging(P.routineUses, WIDTH),
    '',
    ...wrapHanging(P.disclosureLead, WIDTH),
    ...choices.voluntary.flatMap((n) => ['', ...wrapHanging(disclosureText(n, choices), WIDTH)]),
  ];
}

export interface InjuryWarningBlanks { name: string; date: string }

/** A blank left empty prints as a rule to fill in by hand. */
export function injuryWarningLines({ name, date }: InjuryWarningBlanks): string[] {
  return JAGMAN_A2.injuryWarning.map((line) => {
    if (/^I, {5,}, have been advised/.test(line)) return `I, ${name.trim() || '_'.repeat(35)}, have been advised that:`;
    if (/^sustained or discovered on {5,}/.test(line)) return `sustained or discovered on ${date.trim() || '_'.repeat(20)},`;
    return line;
  });
}

const furniture = (designator: string, title: string) => ({
  title,
  subject: `${JAGMAN_A2.source.instruction}, Appendix ${designator}`,
  header: `${JAGMAN_A2.source.instruction}, Appendix ${designator}`,
  footerLeft: designator,
  footerRight: `${JAGMAN_A2.source.instruction} ${JAGMAN_A2.source.edition}`,
});

export function renderPrivacyAct(name: string, choices: PrivacyActChoices): Promise<MonospacePdfResult> {
  return renderMonospacePdf(privacyActLines(choices), {
    ...furniture('A-2-h', 'Privacy Act Statement'),
    caption: name.trim() ? `PRIVACY ACT STATEMENT - ${name.trim()}` : 'PRIVACY ACT STATEMENT',
  });
}

export function renderInjuryWarning(blanks: InjuryWarningBlanks): Promise<MonospacePdfResult> {
  return renderMonospacePdf(injuryWarningLines(blanks), furniture('A-2-j', 'Injury Statement Warning'));
}
````

- [ ] **Step 4: Run the test**

Run: `npx vitest run tests/jagman-a2-forms.test.ts`
Expected: FAIL only on "renders both with no character lost", listing "§".

- [ ] **Step 5: Allow the section sign**

`src/lib/monospace-pdf.ts`

````diff
@@ -96,5 +96,5 @@ export function sanitizeForCourier(
         continue;
       }
-      if ('‘’“”–—…'.includes(ch)) {
+      if ('‘’“”–—…§'.includes(ch)) {
         result += ch;
         continue;
````

- [ ] **Step 6: Run the form tests**

Run: `npx vitest run tests/jagman`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add tools/aa-forms src/lib/jagman-a2-forms.ts src/lib/jagman-appendix-a2.ts src/lib/monospace-pdf.ts tests/jagman-a2-forms.test.ts
git commit -m "Interview forms: JAGMAN A-2-h and A-2-j, verbatim" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 7: Editor and page wiring

**Files:**
- Create: `src/components/investigation/LinkPicker.tsx`, `src/components/investigation/InterviewForms.tsx`, `src/components/investigation/InvestigationSections.tsx`
- Modify: `src/hooks/useTemplates.ts`, `src/components/layout/HeaderActions.tsx`, `src/components/document/DocumentLayout.tsx`, `src/lib/autosave.ts`, `src/app/page.tsx`
- Test: `tests/components/investigation-sections.test.tsx`, `tests/components/template-investigations-filter.test.tsx`

**Interfaces:**
- Consumes: everything above.
- Produces: `InvestigationSections` with props `report`, `rows`, `files`, `onChange(next, files?)` (files keyed by enclosure id) and `onUnbindFile(rowKey)`; `openInvestigationTemplates()` in `@/hooks/useTemplates`; `handleInvestigationReportChange` in `page.tsx`, which sets the report, its rows and its files together so one undo reverses the step.

Every download goes through `clearedForExport`, which `tests/export-gate-coverage.test.ts` enforces.

- [ ] **Step 1: Write the failing editor test**

`tests/components/investigation-sections.test.tsx`

````tsx
/** The Add enclosures button, from click to numbered citation. */
import React, { useState } from 'react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { InvestigationSections } from '@/components/investigation/InvestigationSections';
import { alignRows, type InvestigationReport } from '@/lib/investigation-report';
import type { EnclosureAttachment, EnclosureRow } from '@/lib/enclosure-rows';
import { InvestigationReportTemplate } from '@/lib/templates/investigations';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const starter: InvestigationReport = InvestigationReportTemplate.defaultData.investigationReport;
const latest: { report: InvestigationReport; rows: EnclosureRow[] } = { report: starter, rows: [] };

/** Wires the editor the way page.tsx does. */
function Harness({ initial }: { initial: InvestigationReport }) {
  const [report, setReport] = useState(initial);
  const [rows, setRows] = useState<EnclosureRow[]>(initial.enclosures.map((e) => ({ key: e.id, title: e.title })));
  const [files, setFiles] = useState<ReadonlyMap<string, EnclosureAttachment>>(new Map());
  Object.assign(latest, { report, rows });
  return (
    <InvestigationSections
      report={report} rows={rows} files={files} onUnbindFile={() => {}}
      onChange={(next, added = new Map()) => {
        setRows((prev) => alignRows(prev, report, next, new Map([...added].map(([id, f]) => [id, f.id]))));
        setFiles((prev) => new Map([...prev, ...[...added.values()].map((f) => [f.id, f] as const)]));
        setReport(next);
      }}
    />
  );
}
const findingBox = (n: number) => screen.getByLabelText(`Finding ${n}`).closest('.rounded') as HTMLElement;

describe('InvestigationSections', () => {
  it('adds a new enclosure with a file, cites it and renumbers the rest', async () => {
    render(<Harness initial={starter} />);
    fireEvent.click(within(findingBox(1)).getByRole('button', { name: 'Add enclosures' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Duty log' } });
    fireEvent.change(screen.getByLabelText(/^File/), { target: { files: [new File([new TextEncoder().encode('%PDF-1.7 x')], 'log.pdf')] } });
    // The file is read asynchronously; unticking and Done must wait for it.
    await new Promise((r) => setTimeout(r, 50));
    fireEvent.click(screen.getByLabelText(/Statement of/));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(within(findingBox(1)).getByText('[Encl (2)]')).toBeInTheDocument());
    expect(within(findingBox(2)).getByText('[Encls (3), (4)]')).toBeInTheDocument();
    expect(latest.report.enclosures.map((e) => e.title)[1]).toBe('Duty log');
    expect(latest.rows[1]).toMatchObject({ title: 'Duty log', fileId: expect.stringMatching(/^att-/) });
    expect(latest.rows[2].fileId).toBeUndefined();
  });

  it('removes a citation from its chip', () => {
    render(<Harness initial={starter} />);
    fireEvent.click(within(findingBox(1)).getByRole('button', { name: 'Remove citation [Encl (2)]' }));
    expect(latest.report.findings[0].enclosureIds).toEqual([]);
  });

  it('names what cites an enclosure before deleting it, and keeps it on Cancel', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<Harness initial={starter} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete enclosure 2' }));
    expect(confirm.mock.calls[0][0]).toContain('finding of fact 1, finding of fact 2');
    expect(latest.report.enclosures).toHaveLength(3);
  });

  it('links findings to an opinion', () => {
    render(<Harness initial={{ ...starter, opinions: [{ id: 'o', text: 'So.', findingIds: [] }] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add findings' }));
    fireEvent.click(screen.getByLabelText(/State the next fact/));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('[FF (2)]')).toBeInTheDocument();
  });

  it('shows line of duty and the injury warning only when they apply', () => {
    render(<Harness initial={starter} />);
    expect(screen.queryByText('Line of Duty')).toBeNull();
    fireEvent.change(screen.getByLabelText('Incident type'), { target: { value: 'line-of-duty' } });
    expect(screen.getByText('Line of Duty')).toBeInTheDocument();
    expect(screen.getByText(/JAGMAN A-2-j/)).toBeInTheDocument();
  });
});
````

- [ ] **Step 2: Extend the filter test**

In `tests/components/template-investigations-filter.test.tsx`, import `act` from `@testing-library/react` and `openInvestigationTemplates` from `@/hooks/useTemplates`, and add this inside the `describe`:

````tsx
  it('opens already filtered from the report editor', async () => {
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    act(() => openInvestigationTemplates());
    await waitFor(() => expect(label()).toBe('Showing 2 of 3, investigations only.'));
  });
````

- [ ] **Step 3: Run both to see them fail**

Run: `npx vitest run tests/components/investigation-sections.test.tsx tests/components/template-investigations-filter.test.tsx`
Expected: FAIL, the component and the function do not exist.

- [ ] **Step 4: Write the components**

`src/components/investigation/LinkPicker.tsx`

````tsx
'use client';

import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fileToAttachment, type EnclosureAttachment } from '@/lib/enclosure-rows';
import { newReportId, type EnclosureKind, type ReportEnclosure } from '@/lib/investigation-report';

export const ENCLOSURE_KINDS: readonly { value: EnclosureKind; label: string }[] = [
  { value: 'statement', label: 'Statement' },
  { value: 'document', label: 'Document' },
  { value: 'photo', label: 'Photograph' },
  { value: 'physical', label: 'Physical evidence' },
  { value: 'appointing-order', label: 'Appointing order' },
  { value: 'other', label: 'Other' },
];

export interface NewEnclosure { enclosure: ReportEnclosure; file?: EnclosureAttachment }

interface LinkPickerProps {
  title: string;
  description: string;
  options: readonly { id: string; label: string }[];
  selected: readonly string[];
  /** Offers the new-enclosure fields. Off when picking findings. */
  allowNew?: boolean;
  onConfirm: (ids: string[], added: NewEnclosure[]) => void;
  onClose: () => void;
}

/** Picks what a paragraph cites. Mounted only while open, so it always starts from the current links. */
export function LinkPicker({ title, description, options, selected, allowNew, onConfirm, onClose }: LinkPickerProps) {
  const [ids, setIds] = useState<string[]>([...selected]);
  const [added, setAdded] = useState<NewEnclosure[]>([]);
  const [draft, setDraft] = useState<{ title: string; kind: EnclosureKind }>({ title: '', kind: 'statement' });
  const [file, setFile] = useState<EnclosureAttachment>();
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const draftEnclosure = (): NewEnclosure[] =>
    draft.title.trim() ? [{ enclosure: { id: newReportId('encl'), title: draft.title.trim(), kind: draft.kind }, file }] : [];

  const addAnother = () => {
    setAdded((prev) => [...prev, ...draftEnclosure()]);
    setDraft({ title: '', kind: 'statement' });
    setFile(undefined);
    if (fileInput.current) fileInput.current.value = '';
  };

  const pickFile = async (picked: File | undefined) => {
    setError('');
    if (!picked) return setFile(undefined);
    try {
      const attachment = await fileToAttachment(picked);
      setFile(attachment);
      setDraft((d) => (d.title.trim() ? d : { ...d, title: attachment.title }));
    } catch (e) {
      setFile(undefined);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {options.length === 0 && <p className="text-sm text-muted-foreground">Nothing to pick yet.</p>}
          {options.map((o) => (
            <Label key={o.id} className="flex items-start gap-2 font-normal">
              <Checkbox
                checked={ids.includes(o.id)}
                onCheckedChange={(on) => setIds((prev) => (on ? [...prev, o.id] : prev.filter((id) => id !== o.id)))}
              />
              {o.label}
            </Label>
          ))}
          {added.map((a) => (
            <p key={a.enclosure.id} className="text-sm">New: {a.enclosure.title}{a.file ? ` (${a.file.fileName})` : ''}</p>
          ))}
        </div>
        {allowNew && (
          <fieldset className="space-y-2 rounded border border-border p-3">
            <legend className="px-1 text-sm font-medium">New enclosure</legend>
            <Label htmlFor="new-encl-title">Title</Label>
            <Input id="new-encl-title" value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
            <Label htmlFor="new-encl-kind">Kind</Label>
            <select
              id="new-encl-kind"
              className="w-full rounded border border-input bg-background p-2 text-sm"
              value={draft.kind}
              onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value as EnclosureKind }))}
            >
              {ENCLOSURE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
            <Label htmlFor="new-encl-file">File (optional: PDF, JPG or PNG)</Label>
            <Input id="new-encl-file" ref={fileInput} type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => void pickFile(e.target.files?.[0])} />
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="button" variant="outline" size="sm" disabled={!draft.title.trim()} onClick={addAnother}>Add another</Button>
          </fieldset>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" onClick={() => onConfirm(ids, [...added, ...(allowNew ? draftEnclosure() : [])])}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
````

`src/components/investigation/InterviewForms.tsx`

````tsx
'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { clearedForExport } from '@/lib/export-gate';
import { JAGMAN_A2 } from '@/lib/jagman-appendix-a2';

const toggle = (list: number[], n: number, on: boolean) => (on ? [...list, n].sort((a, b) => a - b) : list.filter((x) => x !== n));

function Choices({ legend, items, picked, onChange }: { legend: string; items: readonly string[]; picked: number[]; onChange: (next: number[]) => void }) {
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-medium">{legend}</legend>
      {items.map((item, i) => (
        <Label key={item} className="flex items-start gap-2 text-sm font-normal">
          <Checkbox checked={picked.includes(i)} onCheckedChange={(on) => onChange(toggle(picked, i, on === true))} />
          {item}
        </Label>
      ))}
    </fieldset>
  );
}

/** Asks first when the details hold sensitive data, like every other download. */
async function download(details: unknown, bytes: Uint8Array, fileName: string) {
  if (!(await clearedForExport(details))) return;
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** One PDF per person interviewed. Names and dates live in this component only and are never saved. */
export function InterviewForms({ lineOfDuty }: { lineOfDuty: boolean }) {
  const [name, setName] = useState('');
  const [injuryDate, setInjuryDate] = useState('');
  const [authorities, setAuthorities] = useState<number[]>([]);
  const [purposes, setPurposes] = useState<number[]>([]);
  const [voluntary, setVoluntary] = useState<number[]>([]);
  const [determinations, setDeterminations] = useState<('personnel' | 'disciplinary')[]>(['personnel']);
  const P = JAGMAN_A2.privacyAct;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Print one for each person you interview. These details are not saved.</p>
      <Label htmlFor="interviewee">Person interviewed</Label>
      <Input id="interviewee" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      <details>
        <summary className="cursor-pointer text-sm font-medium">Privacy Act statement (JAGMAN A-2-h)</summary>
        <div className="mt-2 space-y-4">
          <Choices legend="Other authorities that apply" items={P.authorities} picked={authorities} onChange={setAuthorities} />
          <Choices legend="Purposes" items={P.purposes} picked={purposes} onChange={setPurposes} />
          <Choices legend="Disclosure statement" items={P.voluntary.map((v) => v.when)} picked={voluntary} onChange={setVoluntary} />
          {voluntary.includes(0) && (
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Determinations named in that statement</legend>
              {(['personnel', 'disciplinary'] as const).map((k) => (
                <Label key={k} className="flex items-center gap-2 text-sm font-normal">
                  <Checkbox checked={determinations.includes(k)} onCheckedChange={(on) => setDeterminations((prev) => (on ? [...prev, k] : prev.filter((x) => x !== k)))} />
                  {k} determinations
                </Label>
              ))}
            </fieldset>
          )}
          <p className="text-sm text-muted-foreground">If a law or order makes disclosure mandatory, see a judge advocate. That statement must be tailored.</p>
          <Button
            type="button"
            disabled={purposes.length === 0 || voluntary.length === 0}
            onClick={async () => {
              const { renderPrivacyAct } = await import('@/lib/jagman-a2-forms');
              await download({ name }, (await renderPrivacyAct(name, { authorities, purposes, voluntary, determinations })).bytes, 'Privacy Act statement.pdf');
            }}
          >
            Download Privacy Act statement
          </Button>
        </div>
      </details>
      {lineOfDuty && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">Injury statement warning (JAGMAN A-2-j)</summary>
          <div className="mt-2 space-y-2">
            <Label htmlFor="injury-date">Date the injury or disease was sustained or discovered</Label>
            <Input id="injury-date" autoComplete="off" value={injuryDate} onChange={(e) => setInjuryDate(e.target.value)} />
            <Button
              type="button"
              onClick={async () => {
                const { renderInjuryWarning } = await import('@/lib/jagman-a2-forms');
                await download({ name, injuryDate }, (await renderInjuryWarning({ name, date: injuryDate })).bytes, 'Injury statement warning.pdf');
              }}
            >
              Download injury statement warning
            </Button>
          </div>
        </details>
      )}
    </div>
  );
}
````

`src/components/investigation/InvestigationSections.tsx`

````tsx
'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Paperclip, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { openInvestigationTemplates } from '@/hooks/useTemplates';
import { fileToAttachment, type EnclosureAttachment, type EnclosureRow } from '@/lib/enclosure-rows';
import {
  citeEnclosures, deleteEnclosure, deleteFinding, enclosureCiters, enclosureNumbers, enclosureTitle, findingCiters,
  findingNumbers, formatCitation, LOD_COMBINATIONS, lodApplies, newReportId, orderEnclosures, renumberedCitations,
  type CitedSection, type EnclosureKind, type InvestigationReport, type LodDetermination,
} from '@/lib/investigation-report';
import { InterviewForms } from './InterviewForms';
import { ENCLOSURE_KINDS, LinkPicker } from './LinkPicker';

/** 0208c and A-2-e: what the preliminary statement covers. */
const STATEMENT_PROMPTS = [
  'Nature of the investigation, citing reference (a) and the appointing order',
  'Name and organization of any judge advocate consulted',
  'Extensions of time requested and granted',
  'Difficulties met, and evidence that could not be obtained',
  'If the matter was first referred to NCIS, that NCIS did not object to proceeding',
  'Location of original evidence, with the custodian\'s name and telephone number',
];

/** A-2-k. A working checklist that never prints. */
const LOD_CHECKLIST: readonly { id: string; label: string }[] = [
  { id: 'identity', label: 'Name, grade, occupation and station or residence of everyone killed or injured' },
  { id: 'facts', label: 'All facts leading up to and connected with the injury, disease or death' },
  { id: 'records', label: 'Police, hospital, clinical, autopsy and toxicology records, or where the originals are' },
  { id: 'site', label: 'Site and terrain, with photographs, maps or diagrams' },
  { id: 'duty-status', label: 'Duty, leave, liberty or unauthorized absence status at the time' },
  { id: 'reservist', label: 'Reservists: duty status, travel times, route and method' },
  { id: 'injuries', label: 'Nature and extent of injuries, hospitalization, civilian costs and lost time' },
  { id: 'impairment', label: 'Evidence of intoxication or impairment, with test results' },
  { id: 'mental', label: 'Mental competence, required in every suicide or attempted suicide' },
  { id: 'privacy-act', label: 'Privacy Act compliance for each enclosure with solicited personal information' },
  { id: 'warnings', label: 'Section 0212 warning before any injured member\'s statement' },
];

type TextSection = 'preliminaryStatement' | 'findings' | 'opinions' | 'recommendations';
type Picker = { section: CitedSection | 'opinions' | 'lineOfDuty'; id: string };

interface InvestigationSectionsProps {
  report: InvestigationReport;
  rows: readonly EnclosureRow[];
  files: ReadonlyMap<string, EnclosureAttachment>;
  /** `files` is keyed by enclosure id. */
  onChange: (next: InvestigationReport, files?: ReadonlyMap<string, EnclosureAttachment>) => void;
  onUnbindFile: (rowKey: string) => void;
}

function Section({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {help && <p className="text-sm text-muted-foreground">{help}</p>}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

export function InvestigationSections({ report, rows, files, onChange, onUnbindFile }: InvestigationSectionsProps) {
  const { toast } = useToast();
  const [picker, setPicker] = useState<Picker | null>(null);
  const encl = enclosureNumbers(report);
  const ff = findingNumbers(report);
  const patch = (next: Partial<InvestigationReport>) => onChange({ ...report, ...next });

  const setItems = (section: TextSection, items: { id: string; text: string }[]) =>
    onChange(orderEnclosures({ ...report, [section]: items } as InvestigationReport));

  const addItem = (section: TextSection) => {
    const base = { id: newReportId(section), text: '' };
    const item = section === 'opinions' ? { ...base, findingIds: [] } : section === 'recommendations' ? base : { ...base, enclosureIds: [] };
    setItems(section, [...report[section], item]);
  };

  const moveItem = (section: TextSection, index: number, by: -1 | 1) => {
    const items = [...report[section]] as { id: string; text: string }[];
    [items[index], items[index + by]] = [items[index + by], items[index]];
    setItems(section, items);
  };

  const removeItem = (section: TextSection, id: string) => {
    if (section !== 'findings') return setItems(section, report[section].filter((p) => p.id !== id));
    const citers = findingCiters(report, id);
    if (citers.length > 0 && !window.confirm(`This finding is cited by ${citers.join(', ')}. Delete it and remove those citations?`)) return;
    onChange(deleteFinding(report, id));
  };

  const removeEnclosure = (id: string) => {
    const citers = enclosureCiters(report, id);
    if (citers.length > 0 && !window.confirm(`Enclosure (${encl.get(id)}) is cited by ${citers.join(', ')}. Delete it and remove those citations?`)) return;
    onChange(deleteEnclosure(report, id));
  };

  const cite = (section: CitedSection, id: string, ids: string[], added: Parameters<typeof citeEnclosures>[4] = [], newFiles?: ReadonlyMap<string, EnclosureAttachment>) => {
    const next = citeEnclosures(report, section, id, ids, added);
    onChange(next, newFiles);
    const changed = renumberedCitations(report, next, id);
    if (changed > 0) {
      toast({ title: 'Enclosures renumbered', description: `Enclosures follow the order they are first cited. ${changed} other citation${changed === 1 ? '' : 's'} updated to match.` });
    }
  };

  const citeFindings = (target: Picker, ids: string[]) => {
    // Report order, so numbers read lowest first.
    const findingIds = report.findings.filter((f) => ids.includes(f.id)).map((f) => f.id);
    if (target.section === 'lineOfDuty') patch({ lineOfDuty: { determination: report.lineOfDuty?.determination ?? '', findingIds } });
    else patch({ opinions: report.opinions.map((o) => (o.id === target.id ? { ...o, findingIds } : o)) });
  };

  const linksOf = (target: Picker): string[] => {
    if (target.section === 'lineOfDuty') return report.lineOfDuty?.findingIds ?? [];
    if (target.section === 'opinions') return report.opinions.find((o) => o.id === target.id)?.findingIds ?? [];
    return report[target.section].find((p) => p.id === target.id)?.enclosureIds ?? [];
  };

  const citationBar = (target: Picker) => {
    const ids = linksOf(target);
    const isEncl = target.section === 'preliminaryStatement' || target.section === 'findings';
    const text = formatCitation(isEncl ? 'encl' : 'ff', ids, isEncl ? encl : ff);
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setPicker(target)}>
          <Plus className="mr-1 h-3 w-3" />{isEncl ? 'Add enclosures' : 'Add findings'}
        </Button>
        {text && (
          <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1 text-sm">
            {text}
            <button
              type="button"
              aria-label={`Remove citation ${text}`}
              onClick={() => (target.section === 'preliminaryStatement' || target.section === 'findings'
                ? cite(target.section, target.id, [])
                : citeFindings(target, []))}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
      </div>
    );
  };

  const paragraphs = (section: TextSection, noun: string) => (
    <>
      {report[section].map((p, i) => (
        <div key={p.id} className="space-y-2 rounded border border-border p-3">
          <div className="flex items-center justify-between">
            <Label htmlFor={p.id}>{noun} {section === 'findings' ? ff.get(p.id) ?? '(blank)' : i + 1}</Label>
            <div>
              <Button type="button" variant="ghost" size="sm" aria-label={`Move ${noun} ${i + 1} up`} disabled={i === 0} onClick={() => moveItem(section, i, -1)}><ChevronUp className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="sm" aria-label={`Move ${noun} ${i + 1} down`} disabled={i === report[section].length - 1} onClick={() => moveItem(section, i, 1)}><ChevronDown className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="sm" aria-label={`Delete ${noun} ${i + 1}`} onClick={() => removeItem(section, p.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
          <Textarea
            id={p.id}
            value={p.text}
            onChange={(e) => setItems(section, (report[section] as { id: string; text: string }[]).map((x) => (x.id === p.id ? { ...x, text: e.target.value } : x)))}
          />
          {section !== 'recommendations' && citationBar({ section, id: p.id })}
        </div>
      ))}
      <Button type="button" variant="outline" onClick={() => addItem(section)}><Plus className="mr-1 h-4 w-4" />Add {noun.toLowerCase()}</Button>
    </>
  );

  const attach = async (id: string, file: File | undefined) => {
    if (!file) return;
    try {
      onChange(report, new Map([[id, await fileToAttachment(file)]]));
    } catch (e) {
      toast({ title: 'File not attached', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    }
  };

  const pickingEnclosures = picker?.section === 'preliminaryStatement' || picker?.section === 'findings';
  const showRecommendations = report.recommendationsRequested || report.recommendations.some((r) => r.text.trim());

  return (
    <>
      <Section title="Setup" help="Include only the personal information the report needs (JAGMAN 0207e), and set any marking under Classification.">
        <Label htmlFor="incident-type">Incident type</Label>
        <select
          id="incident-type"
          className="w-full rounded border border-input bg-background p-2 text-sm"
          value={report.incidentType}
          onChange={(e) => patch({ incidentType: e.target.value as InvestigationReport['incidentType'] })}
        >
          <option value="general">General</option>
          <option value="line-of-duty">Line of duty</option>
        </select>
        <div className="flex items-center gap-2">
          <Switch id="death-case" checked={report.deathCase} onCheckedChange={(deathCase) => patch({ deathCase })} />
          <Label htmlFor="death-case">Death case</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="recs-requested" checked={report.recommendationsRequested} onCheckedChange={(recommendationsRequested) => patch({ recommendationsRequested })} />
          <Label htmlFor="recs-requested">The convening authority asked for recommendations</Label>
        </div>
        <Button type="button" variant="link" className="h-auto p-0" onClick={openInvestigationTemplates}>Browse investigation letters</Button>
      </Section>

      <Section title="Preliminary Statement" help="State how the investigation was done, not what it found.">
        <ul className="list-disc pl-5 text-sm text-muted-foreground">{STATEMENT_PROMPTS.map((p) => <li key={p}>{p}</li>)}</ul>
        {paragraphs('preliminaryStatement', 'Paragraph')}
      </Section>

      <Section title="Findings of Fact" help="One fact each, specific about time, place and person. Every finding cites at least one enclosure.">
        {paragraphs('findings', 'Finding')}
      </Section>

      <Section title="Opinions" help="Reasonable conclusions drawn from the findings. Every opinion cites the findings that support it.">
        {paragraphs('opinions', 'Opinion')}
      </Section>

      <Section title="Enclosures" help="Numbered in the order they are first cited. The appointing order is always enclosure (1).">
        {report.enclosures.map((e, i) => {
          const row = rows[i];
          const file = row?.fileId ? files.get(row.fileId) : undefined;
          const citers = enclosureCiters(report, e.id);
          return (
            <div key={e.id} className="space-y-2 rounded border border-border p-3">
              <div className="flex items-center gap-2">
                <Label htmlFor={e.id}>({i + 1})</Label>
                <Input id={e.id} value={e.title} aria-label={`Enclosure ${i + 1} title`} onChange={(ev) => patch({ enclosures: report.enclosures.map((x) => (x.id === e.id ? { ...x, title: ev.target.value } : x)) })} />
                <select
                  aria-label={`Enclosure ${i + 1} kind`}
                  className="rounded border border-input bg-background p-2 text-sm"
                  value={e.kind}
                  onChange={(ev) => onChange(orderEnclosures({ ...report, enclosures: report.enclosures.map((x) => (x.id === e.id ? { ...x, kind: ev.target.value as EnclosureKind } : x)) }))}
                >
                  {ENCLOSURE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                </select>
                <Button type="button" variant="ghost" size="sm" aria-label={`Delete enclosure ${i + 1}`} onClick={() => removeEnclosure(e.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <p className="text-sm text-muted-foreground">{citers.length > 0 ? `Cited by ${citers.join(', ')}` : 'Not cited yet'}</p>
              {file ? (
                <p className="flex items-center gap-2 text-sm">
                  <Paperclip className="h-4 w-4" />{file.fileName}
                  <Button type="button" variant="ghost" size="sm" onClick={() => onUnbindFile(row.key)}>Remove file</Button>
                </p>
              ) : (
                <Input type="file" accept=".pdf,.jpg,.jpeg,.png" aria-label={`Attach a file to enclosure ${i + 1}`} onChange={(ev) => void attach(e.id, ev.target.files?.[0])} />
              )}
            </div>
          );
        })}
      </Section>

      {showRecommendations && (
        <Section title="Recommendations" help="Only when the convening authority asked for them. Never recommend or attach a nonpunitive letter.">
          {paragraphs('recommendations', 'Recommendation')}
        </Section>
      )}

      {lodApplies(report) && (
        <Section
          title="Line of Duty"
          help="You give an opinion, not the determination. An adverse finding needs clear and convincing evidence (JAGMAN 0214). In a death case the general court-martial convening authority decides (0229d)."
        >
          {LOD_COMBINATIONS.map((c) => (
            <Label key={c.value} className="flex items-start gap-2 font-normal">
              <input
                type="radio"
                name="lod"
                checked={report.lineOfDuty?.determination === c.value}
                onChange={() => patch({ lineOfDuty: { determination: c.value as LodDetermination, findingIds: report.lineOfDuty?.findingIds ?? [] } })}
              />
              {c.label.charAt(0).toUpperCase() + c.label.slice(1)}
            </Label>
          ))}
          {citationBar({ section: 'lineOfDuty', id: 'lod' })}
          <p className="text-sm font-medium">Checklist (JAGMAN A-2-k, does not print)</p>
          {LOD_CHECKLIST.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-2 text-sm">
              <Label htmlFor={`check-${item.id}`} className="font-normal">{item.label}</Label>
              <select
                id={`check-${item.id}`}
                className="rounded border border-input bg-background p-1"
                value={report.checklist[item.id] ?? ''}
                onChange={(e) => {
                  const checklist = { ...report.checklist };
                  if (e.target.value) checklist[item.id] = e.target.value as 'done' | 'not-applicable';
                  else delete checklist[item.id];
                  patch({ checklist });
                }}
              >
                <option value="">Open</option>
                <option value="done">Done</option>
                <option value="not-applicable">Not applicable</option>
              </select>
            </div>
          ))}
        </Section>
      )}

      <Section title="Interview Forms"><InterviewForms lineOfDuty={report.incidentType === 'line-of-duty'} /></Section>

      {picker && (
        <LinkPicker
          title={pickingEnclosures ? 'Add enclosures' : 'Add findings'}
          description={pickingEnclosures ? 'Choose what supports this paragraph, or add a new enclosure. Numbers are set for you.' : 'Choose the findings that support this opinion.'}
          options={pickingEnclosures
            ? report.enclosures.map((e, i) => ({ id: e.id, label: `(${i + 1}) ${enclosureTitle(e)}` }))
            : report.findings.filter((f) => ff.has(f.id)).map((f) => ({ id: f.id, label: `(${ff.get(f.id)}) ${f.text}` }))}
          selected={linksOf(picker)}
          allowNew={pickingEnclosures}
          onClose={() => setPicker(null)}
          onConfirm={(ids, added) => {
            if (picker.section === 'preliminaryStatement' || picker.section === 'findings') {
              cite(picker.section, picker.id, ids, added.map((a) => a.enclosure), new Map(added.flatMap((a) => (a.file ? [[a.enclosure.id, a.file] as const] : []))));
            } else {
              citeFindings(picker, ids);
            }
            setPicker(null);
          }}
        />
      )}
    </>
  );
}
````

- [ ] **Step 5: Wire them in**

`src/hooks/useTemplates.ts`

````diff
@@ -15,4 +15,16 @@ export interface Template {
 }
 
+const BROWSE_INVESTIGATIONS = 'semperscribe:browse-investigations';
+
+/** Opens Browse Templates with the Investigations filter on, from anywhere in the editor. */
+export function openInvestigationTemplates() {
+  window.dispatchEvent(new Event(BROWSE_INVESTIGATIONS));
+}
+
+export function onOpenInvestigationTemplates(listener: () => void): () => void {
+  window.addEventListener(BROWSE_INVESTIGATIONS, listener);
+  return () => window.removeEventListener(BROWSE_INVESTIGATIONS, listener);
+}
+
 interface UseTemplatesProps {
   documentType?: string;
````

`src/components/layout/HeaderActions.tsx`

````diff
@@ -58,5 +58,5 @@ import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
 import { Badge } from '@/components/ui/badge';
 import { SavedLetter } from '@/types';
-import { useTemplates, templateMatchesDocumentType, Template } from '@/hooks/useTemplates';
+import { onOpenInvestigationTemplates, useTemplates, templateMatchesDocumentType, Template } from '@/hooks/useTemplates';
 import { GENAI_ENABLED, useOpenGunnyBot } from '@/genai';
 import { savedLetterTitle } from '@/lib/draft-title';
@@ -259,4 +259,8 @@ export function HeaderActions({
 
   const [isTemplateOpen, setIsTemplateOpen] = React.useState(false);
+  React.useEffect(() => onOpenInvestigationTemplates(() => {
+    setCategory('investigations');
+    setIsTemplateOpen(true);
+  }), [setCategory]);
   const fileInputRef = useRef<HTMLInputElement>(null);
   const documentInputRef = useRef<HTMLInputElement>(null);
````

`src/components/document/DocumentLayout.tsx`

````diff
@@ -3,4 +3,6 @@
 import { ParagraphData, FormData, SavedLetter } from '@/types';
 import type { SamePageStatus } from '@/lib/same-page-host';
+import { InvestigationSections } from '@/components/investigation/InvestigationSections';
+import { reportOf, type InvestigationReport } from '@/lib/investigation-report';
 import { DocumentFeatures, DOCUMENT_TYPES } from '@/lib/schemas';
 import { pickerDefinitionFor } from '@/lib/document-type-options';
@@ -109,4 +111,6 @@ interface DocumentLayoutProps {
   onMoveEnclosureRow: (key: string, direction: -1 | 1) => void;
   onClearEnclosureRows: () => void;
+  /** Files are keyed by enclosure id. */
+  onInvestigationReportChange: (next: InvestigationReport, files?: ReadonlyMap<string, import('@/lib/enclosure-rows').EnclosureAttachment>) => void;
   onBindEnclosureFile: (rowKey: string, attachment: import('@/lib/enclosure-rows').EnclosureAttachment) => void;
   onUnbindEnclosureFile: (rowKey: string) => void;
@@ -173,4 +177,5 @@ export function DocumentLayout({
   onBindEnclosureFile,
   onUnbindEnclosureFile,
+  onInvestigationReportChange,
   attachmentCoverPages,
   onAttachmentCoverPagesChange,
@@ -332,4 +337,14 @@ export function DocumentLayout({
           )}
 
+          {formData.documentType === 'investigation-report' && (
+            <InvestigationSections
+              report={reportOf(formData)}
+              rows={enclosureRows}
+              files={enclosureFiles}
+              onChange={onInvestigationReportChange}
+              onUnbindFile={onUnbindEnclosureFile}
+            />
+          )}
+
           {/* PG11-1: remarks columns with the right-column template
               insert. Custom because the dynamic form cannot host the
````

`src/lib/autosave.ts`

````diff
@@ -26,4 +26,5 @@
  */
 
+import { projectDocument } from '@/lib/investigation-report';
 import {
   openDb, txDone, SETTINGS_STORE,
@@ -383,5 +384,5 @@ export function isRecoverable(copy: WorkingCopy | null): copy is WorkingCopy {
   }
   const hasSubject = Boolean((copy.formData.subj ?? '').trim());
-  const hasBody = (copy.paragraphs ?? []).some((p) => p.content.trim());
+  const hasBody = projectDocument({ formData: copy.formData, paragraphs: copy.paragraphs ?? [], enclosures: [] }).paragraphs.some((p) => p.content.trim());
   const hasParties = Boolean((copy.formData.from ?? '').trim() || (copy.formData.to ?? '').trim());
   return hasSubject || hasBody || hasParties;
````

`src/app/page.tsx`

````diff
@@ -25,4 +25,7 @@ import { configureConsole, debugUserAction, debugFormChange } from '@/lib/consol
 import { DOCUMENT_TYPES } from '@/lib/schemas';
 import { resolvePickerType, pickerTypeFor } from '@/lib/document-type-options';
+import {
+  alignRows, INVESTIGATION_REPORT_TYPE, projectDocument, reportFromRows, reportOf, rowsForReport, type InvestigationReport,
+} from '@/lib/investigation-report';
 import { resolveHostBytes } from '@/lib/same-page-host';
 import { emptySamePagePart } from '@/lib/same-page-composite';
@@ -652,6 +661,21 @@ function NavalLetterGeneratorInner() {
     }
 
+    // The report owns its enclosures. A first visit adopts the ones on
+    // screen, files included; a return visit matches them back by title.
+    let investigationReport = formData.investigationReport as InvestigationReport | undefined;
+    if (newType === INVESTIGATION_REPORT_TYPE && formData.documentType !== INVESTIGATION_REPORT_TYPE) {
+      if (investigationReport) {
+        setEnclosureRows(rowsForReport(enclosureRows, reportOf(formData)));
+      } else {
+        const adopted = reportFromRows(enclosureRows);
+        investigationReport = adopted.report;
+        setEnclosureRows(adopted.rows);
+      }
+      if (!references.some(r => r.trim())) setReferences(['JAGINST 5800.7G (JAGMAN), Chapter II']);
+    }
+
     setFormData(prev => ({
       ...prev,
+      ...(newType === INVESTIGATION_REPORT_TYPE ? { investigationReport, ssic: prev.ssic || '5830' } : {}),
       // A fresh DD 1561 starts from createDd1561Defaults (one empty TDY row,
       // one empty ship segment, nothing answered); keys already entered stay.
@@ -1074,5 +1098,5 @@ function NavalLetterGeneratorInner() {
    */
   const documentHasContent =
-    paragraphs.some(p => p.content.trim() !== '') ||
+    projectDocument({ formData, paragraphs, enclosures }).paragraphs.some(p => p.content.trim() !== '') ||
     [formData.ssic, formData.subj, formData.from, formData.to]
       .some(value => typeof value === 'string' && value.trim() !== '');
@@ -1336,4 +1360,8 @@ function NavalLetterGeneratorInner() {
       fileDeleteIfOwnedBy(oldFileId, workingCopyDocId).catch((error) => console.error('Enclosure file delete failed', error));
     }
+    persistEnclosureFile(attachment);
+  };
+
+  const persistEnclosureFile = (attachment: EnclosureAttachment) => {
     // ENC: write-through - the file survives a crash before Save. A
     // failed persist keeps the in-memory binding (export still works)
@@ -1357,4 +1385,16 @@ function NavalLetterGeneratorInner() {
   };
 
+  // The report, its rows and any new files change together, so one undo
+  // reverses the whole step.
+  const handleInvestigationReportChange = (next: InvestigationReport, files: ReadonlyMap<string, EnclosureAttachment> = new Map()) => {
+    const before = reportOf(formData);
+    setFormData(prev => ({ ...prev, investigationReport: next }));
+    setEnclosureRows(prev => alignRows(prev, before, next, new Map([...files].map(([id, file]) => [id, file.id]))));
+    if (files.size > 0) {
+      setEnclosureFiles(prev => new Map([...prev, ...[...files.values()].map((file) => [file.id, file] as const)]));
+      files.forEach(persistEnclosureFile);
+    }
+  };
+
   // R5: apply fixer output through the normal setters, so one fix is
   // one undo step. Slices in, slices out - the fixers stay pure.
@@ -1593,4 +1633,5 @@ function NavalLetterGeneratorInner() {
         onBindEnclosureFile={handleBindEnclosureFile}
         onUnbindEnclosureFile={handleUnbindEnclosureFile}
+        onInvestigationReportChange={handleInvestigationReportChange}
         attachmentCoverPages={attachmentCoverPages}
         onAttachmentCoverPagesChange={setAttachmentCoverPages}
@@ -1616,5 +1657,5 @@ function NavalLetterGeneratorInner() {
         onOpenChange={setShowProofreadModal}
         formData={formData}
-        paragraphs={paragraphs}
+        paragraphs={projectDocument({ formData, paragraphs, enclosures }).paragraphs}
         enclosures={enclosures}
         references={references}
````

- [ ] **Step 6: Run the tests and types together**

```bash
npm run -s typecheck & npx vitest run tests/components/investigation-sections.test.tsx tests/components/template-investigations-filter.test.tsx tests/export-gate-coverage.test.ts & wait
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src tests/components/investigation-sections.test.tsx tests/components/template-investigations-filter.test.tsx
git commit -m "Investigation Report: guided editor with Add enclosures" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 8: Check PR 2 as a whole

**Files:**
- None

**Interfaces:**
- Consumes: Tasks 1 to 7.

- [ ] **Step 1: Run everything in parallel**

```bash
( npm run -s typecheck && npm run -s typecheck:tests ) & npm run -s lint:ratchet & npx vitest run --maxWorkers=6 & wait
```

Expected: all pass, no snapshot change.

- [ ] **Step 2: Work through a long report in the app**

Start the dev server and open Investigations, Investigation Report. Check each of these by hand, because the page wiring has no automated test:

1. Open the type over a letter that has an enclosure with a file. The enclosure and file carry over behind the appointing order.
2. Add a new enclosure with a PDF to an early finding. Later citations renumber, a notice appears, and the exported PDF puts each file behind the right enclosure number.
3. Press undo once. The citation, the enclosure and the numbering all revert. Press redo. They return, file included.
4. Save, reload and open the draft; then export and import an `.nldp`. Links and files survive as they do for a letter.
5. Switch to another type and back. The report is intact.
6. Write at least 30 findings. Compare the PDF and Word: same numbers, same citations, no heading alone at the foot of a page.
7. Select Line of duty. Download both interview forms, reload, and confirm the name is gone.
8. Use "Browse investigation letters". The picker opens with the filter on and lists seven templates.

- [ ] **Step 3: Stop**

Show the owner the result, with the open items below. Push and open the PR only when they ask.

## Known limits of this plan

- **Mandatory disclosure statement:** the Privacy Act form offers the five voluntary statements. The mandatory one (A-2-h, 4.b) must be tailored to a specific law or order, so the form sends the officer to a judge advocate instead.
- **Letter tools that do not reach report text:** find and replace, voice dictation, paragraph review comments and per-paragraph portion marks work on letter paragraphs only.
- **Deleted files:** undo brings back a deleted enclosure's title, not a file already removed with Remove file, as for letters today.

## Before release

- Confirm officially that CH-2 left Chapter II and Appendix A-2 unchanged.
- Judge advocate review of the letters with no JAGMAN sample, the added convening order text, and the report layout.
