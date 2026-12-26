# Investigation Letters (PR 1 of 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish six JAGMAN investigation letters and an Investigations filter in Browse Templates.

**Architecture:** The letters are code templates of existing document types, published to `public/templates/global` by the existing generator. Index rows gain an optional `category`, which the picker uses as a filter that spans document types.

**Tech Stack:** Next.js, React, TypeScript, zod, @react-pdf/renderer, docx, pdf-lib, vitest.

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

The code below was run as a prototype on 26 Dec 2026, then removed. Diffs are against the branch as it stands when the task starts; line numbers may drift, so match on the context lines.

---

## Setup

- [ ] Run `npm ci` in the worktree. Without its own `node_modules`, `tests/companion/mcp.test.ts`, `tests/pdf-worker-sync.test.ts` and `tests/workflow-pins.test.ts` fail before any change is made.

### Task 1: Template category and picker filter

**Files:**
- Modify: `src/lib/templates/types.ts`, `src/lib/templates/publish.ts`, `src/hooks/useTemplates.ts`, `src/components/layout/HeaderActions.tsx`
- Test: `tests/components/template-investigations-filter.test.tsx`

**Interfaces:**
- Produces: `DocumentTemplate.pickerType?: string`, `DocumentTemplate.category?: 'investigations'`; `Template.category?: string`; `templateMatches(t, searchQuery, documentType?, category?)`; `useTemplates()` also returns `category` and `setCategory(category | undefined)`.

- [ ] **Step 1: Write the failing test**

`tests/components/template-investigations-filter.test.tsx`

````tsx
/** The Investigations filter spans document types, so it lists every letter whatever is open. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { HeaderActions } from '@/components/layout/HeaderActions';

const INDEX = [
  { id: 'mfr-1', title: 'Memorandum for the Record', documentType: 'mfr', url: '/m.nldp' },
  { id: 'order', title: 'Convening Order', documentType: 'basic', category: 'investigations', url: '/o.nldp' },
  { id: 'ca', title: 'CA Endorsement', documentType: 'endorsement', category: 'investigations', url: '/c.nldp' },
];

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    ({ ok: true, json: async () => (url.includes('/templates/global/') ? INDEX : []) })));
  render(
    <HeaderActions
      onSave={vi.fn()} onLoadDraft={vi.fn()} onImport={vi.fn()} onExportDocx={vi.fn()} onGeneratePdf={vi.fn()}
      onClearForm={vi.fn()} savedLetters={[]} onLoadTemplateUrl={vi.fn()} documentType="mfr"
    />,
  );
});
afterEach(() => { vi.unstubAllGlobals(); cleanup(); });

const label = () => screen.getByTestId('template-filter-label').textContent;

describe('Investigations filter', () => {
  it('replaces the type filter while on, and gives it back when off', async () => {
    fireEvent.click(screen.getByRole('button', { name: /Templates/ }));
    await waitFor(() => expect(label()).toContain('Showing 1 of 3'));
    fireEvent.click(screen.getByRole('switch', { name: 'Investigations' }));
    expect(label()).toBe('Showing 2 of 3, investigations only.');
    expect(screen.getByText('CA Endorsement')).toBeInTheDocument();
    expect(screen.queryByText('Memorandum for the Record')).toBeNull();
    expect(screen.getByRole('switch', { name: /Matches this document type/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('switch', { name: 'Investigations' }));
    expect(label()).toContain('Showing 1 of 3');
  });
});
````

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/components/template-investigations-filter.test.tsx`
Expected: FAIL, no switch named "Investigations".

- [ ] **Step 3: Implement**

`src/lib/templates/types.ts`

````diff
@@ -13,4 +13,10 @@ export interface DocumentTemplate {
   typeId: FormData['documentType'];
   
+  /** Picker option the template opens, when it is not the type itself (same-page endorsement). */
+  pickerType?: string;
+
+  /** Browse Templates category that cuts across document types. */
+  category?: 'investigations';
+
   /** Human-readable name of the template */
   name: string;
````

`src/lib/templates/publish.ts`

````diff
@@ -158,5 +158,6 @@ export function indexEntry(id: string, template: DocumentTemplate) {
     title: template.name,
     description: template.description,
-    documentType: template.typeId,
+    documentType: template.pickerType ?? template.typeId,
+    ...(template.category ? { category: template.category } : {}),
     url: `/templates/global/${id}.nldp`,
   };
````

`src/hooks/useTemplates.ts`

````diff
@@ -10,4 +10,6 @@ export interface Template {
   unitCode?: string;
   documentType?: string;
+  /** Cuts across document types, e.g. 'investigations'. */
+  category?: string;
   url: string;
 }
@@ -39,6 +41,9 @@ export function templateMatchesDocumentType(t: Template, documentType: string):
  * searches every template in the index.
  */
-export function templateMatches(t: Template, searchQuery: string, documentType?: string): boolean {
-  if (documentType && !templateMatchesDocumentType(t, documentType)) return false;
+export function templateMatches(t: Template, searchQuery: string, documentType?: string, category?: string): boolean {
+  // A category spans document types, so it replaces the type filter.
+  if (category) {
+    if (t.category !== category) return false;
+  } else if (documentType && !templateMatchesDocumentType(t, documentType)) return false;
 
   const q = searchQuery.trim().toLowerCase();
@@ -60,4 +65,5 @@ export function useTemplates({ documentType, currentUnitCode, currentUnitName }:
   const [error, setError] = useState('');
   const [searchQuery, setSearchQuery] = useState('');
+  const [category, setCategory] = useState<string | undefined>(undefined);
   const [activeTab, setActiveTab] = useState<'global' | 'unit'>('global');
 
@@ -110,6 +116,6 @@ export function useTemplates({ documentType, currentUnitCode, currentUnitName }:
 
   const filteredGlobalTemplates = useMemo(
-    () => globalTemplates.filter(t => templateMatches(t, searchQuery, activeType)),
-    [globalTemplates, searchQuery, activeType],
+    () => globalTemplates.filter(t => templateMatches(t, searchQuery, activeType, category)),
+    [globalTemplates, searchQuery, activeType, category],
   );
 
@@ -118,6 +124,6 @@ export function useTemplates({ documentType, currentUnitCode, currentUnitName }:
   // prioritises the user's unit yet.
   const filteredUnitTemplates = useMemo(
-    () => unitTemplates.filter(t => templateMatches(t, searchQuery, activeType)),
-    [unitTemplates, searchQuery, activeType],
+    () => unitTemplates.filter(t => templateMatches(t, searchQuery, activeType, category)),
+    [unitTemplates, searchQuery, activeType, category],
   );
 
@@ -131,4 +137,6 @@ export function useTemplates({ documentType, currentUnitCode, currentUnitName }:
     setTypeFilterOn,
     typeMatchCount,
+    category,
+    setCategory,
     isLoading,
     error,
````

`src/components/layout/HeaderActions.tsx`

````diff
@@ -229,4 +229,6 @@ export function HeaderActions({
     typeFilterOn,
     setTypeFilterOn,
+    category,
+    setCategory,
     typeMatchCount,
     searchQuery,
@@ -399,5 +401,5 @@ export function HeaderActions({
               role="switch"
               aria-checked={typeFilterOn}
-              disabled={!documentType}
+              disabled={!documentType || Boolean(category)}
               onClick={() => setTypeFilterOn(on => !on)}
               className={cn(
@@ -411,9 +413,26 @@ export function HeaderActions({
               Matches this document type
             </button>
+            <button
+              type="button"
+              role="switch"
+              aria-checked={category === 'investigations'}
+              onClick={() => setCategory(category ? undefined : 'investigations')}
+              className={cn(
+                'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors',
+                category
+                  ? 'border-primary/50 bg-primary/10 text-primary'
+                  : 'border-border text-muted-foreground hover:text-foreground',
+              )}
+            >
+              <Filter className="w-3 h-3" />
+              Investigations
+            </button>
             <p className="text-xs text-muted-foreground" data-testid="template-filter-label">
-              {typeFilterOn && documentType
+              {category
+                ? `Showing ${globalTemplates.length + unitTemplates.length} of ${globalTotal + unitTotal}, investigations only.`
+                : typeFilterOn && documentType
                 ? `Showing ${globalTemplates.length + unitTemplates.length} of ${globalTotal + unitTotal}, filtered to ${documentType}.`
                 : `Showing ${globalTemplates.length + unitTemplates.length} of ${globalTotal + unitTotal}, every document type.`}
-              {documentType && (
+              {documentType && !category && (
                 <span> {typeMatchCount} match this document type.</span>
               )}
@@ -442,5 +461,5 @@ export function HeaderActions({
                   onSelect={handleTemplateSelect}
                   documentType={documentType}
-                  typeFilterOn={typeFilterOn}
+                  typeFilterOn={typeFilterOn && !category}
                 />
               </TabsContent>
@@ -450,5 +469,5 @@ export function HeaderActions({
                   onSelect={handleTemplateSelect}
                   documentType={documentType}
-                  typeFilterOn={typeFilterOn}
+                  typeFilterOn={typeFilterOn && !category}
                 />
               </TabsContent>
````

- [ ] **Step 4: Run the picker tests**

Run: `npx vitest run tests/components/template-investigations-filter.test.tsx tests/components/template-picker-filter.test.tsx tests/use-templates-filter.test.ts tests/published-templates.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/templates src/hooks/useTemplates.ts src/components/layout/HeaderActions.tsx tests/components/template-investigations-filter.test.tsx
git commit -m "Templates: category filter in Browse Templates" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 2: The six letters

**Files:**
- Create: `src/lib/templates/investigations.ts`, six `.nldp` files in `public/templates/global/` (generated)
- Modify: `src/lib/templates/index.ts`, `public/templates/global/index.json` (generated, then two rows moved)
- Test: `tests/investigation-templates.test.ts`

**Interfaces:**
- Consumes: `pickerType` and `category` from Task 1.
- Produces: `INVESTIGATION_LETTERS`, a record of six templates keyed by published file name; module constants `JAGMAN`, `INCIDENT`, `LETTER_DEFAULTS`, `FORMATTING` that PR 2 reuses in the same file.

- [ ] **Step 1: Write the failing test**

`tests/investigation-templates.test.ts`

````ts
// @vitest-environment node
/** The six JAGMAN investigation letters: content each section requires, and output that fits. */
import { describe, it, expect, beforeAll } from 'vitest';
import { registerNodeAssets } from './node-assets';
import { extractPdfTextLayout } from './golden/helpers';
import { INVESTIGATION_LETTERS } from '@/lib/templates/investigations';
import { createTemplatePackage, indexEntry } from '@/lib/templates/publish';
import { runLetterValidators } from '@/lib/letter-validators';
import { templateMatches } from '@/hooks/useTemplates';
import { generatePdfForDocType } from '@/services/export/pdfPipelineService';
import type { FormData, ParagraphData } from '@/types';

beforeAll(() => { registerNodeAssets(); });

const entries = Object.entries(INVESTIGATION_LETTERS);
const text = (id: keyof typeof INVESTIGATION_LETTERS) =>
  INVESTIGATION_LETTERS[id].defaultData.paragraphs.map((p) => p.content).join('\n');
const data = (id: string) => createTemplatePackage(id, INVESTIGATION_LETTERS[id as keyof typeof INVESTIGATION_LETTERS]).data as unknown as {
  formData: FormData; vias: string[]; references: string[]; enclosures: string[]; copyTos: string[]; paragraphs: ParagraphData[];
};

describe('investigation letters', () => {
  it('are six, all SSIC 5830 and all in the category', () => {
    expect(entries).toHaveLength(6);
    for (const [id, t] of entries) {
      expect(t.defaultData.ssic).toBe('5830');
      expect(indexEntry(id, t)).toMatchObject({ category: 'investigations' });
    }
  });

  it('list under any open document type with the filter on', () => {
    const rows = entries.map(([id, t]) => indexEntry(id, t));
    expect(rows.filter((r) => templateMatches(r, '', 'mco', 'investigations'))).toHaveLength(6);
    expect(templateMatches({ id: 'x', title: 'X', url: '/x' }, '', undefined, 'investigations')).toBe(false);
  });

  it('say so when the JAGMAN has no sample', () => {
    const noSample = entries.filter(([, t]) => /no sample/.test(t.description)).map(([id]) => id);
    expect(noSample).toEqual(['preliminary-inquiry-appointment', 'convening-authority-endorsement', 'investigation-extension-request']);
  });

  it('convening order carries the 0206c items the sample omits', () => {
    for (const item of [/who was involved.*where, when, how and why/, /opinions and recommendations/, /Privacy Act/, /HIPAA/, /Article 31/, /section 0212/, /NCIS/, /staff judge advocate/, /30 calendar days/, /20 days of the death/]) {
      expect(text('command-investigation-convening-order')).toMatch(item);
    }
  });

  it('CA endorsement determines injury LOD but only recommends in a death case (0223a, 0229d)', () => {
    const t = text('convening-authority-endorsement');
    expect(t).toMatch(/Injury or disease only: I have determined/);
    expect(t).toMatch(/up to 10 calendar days/);
    expect(t).toMatch(/Death only: I recommend a determination/);
  });

  it('only the extension request is a same-page endorsement', () => {
    expect(entries.filter(([, t]) => t.defaultData.endorsementPlacement === 'same-page').map(([id]) => id))
      .toEqual(['investigation-extension-request']);
    expect(indexEntry('investigation-extension-request', INVESTIGATION_LETTERS['investigation-extension-request']).documentType)
      .toBe('same-page-endorsement');
  });

  it.each(entries.map(([id]) => id))('%s has no failing check', (id) => {
    const d = data(id);
    const issues = runLetterValidators(d.formData, d.vias, d.references, d.paragraphs, { enclosures: d.enclosures, copyTos: d.copyTos });
    expect(issues.filter((i) => i.severity !== 'warn').map((i) => `${i.id}: ${i.detail}`)).toEqual([]);
  });

  it('the extension request prints both signers on one page', async () => {
    const d = data('investigation-extension-request');
    const items = await extractPdfTextLayout(await generatePdfForDocType({ ...d, distList: [] }));
    expect(Math.max(...items.map((i) => i.page))).toBe(1);
    const page = items.map((i) => i.text).join(' ');
    expect(page).toContain('S. A. MARINE');
    expect(page).toContain('I. M. COMMANDER');
  }, 60_000);
});
````

- [ ] **Step 2: Run it to see it fail**

Run: `npx vitest run tests/investigation-templates.test.ts`
Expected: FAIL, cannot resolve `@/lib/templates/investigations`.

- [ ] **Step 3: Write the templates**

`src/lib/templates/investigations.ts`

````ts
import { DocumentTemplate } from './types';
import { BasicLetterDefinition, EndorsementDefinition } from '@/lib/schemas';
import { SAME_PAGE_ENDORSEMENT_OPTION } from '@/lib/document-type-options';

/**
 * JAGMAN investigation letters (JAGINST 5800.7G, Chapter II and Appendix A-2).
 *
 * Two follow a JAGMAN sample: the convening order (A-2-d) and the
 * preliminary inquiry report (A-2-c). The JAGMAN has no sample for the
 * inquiry appointment, the convening authority endorsement or the extension
 * request, so those are written from the sections cited beside each
 * paragraph, and their descriptions say so.
 *
 * A-2-c prints its endorsement on the report. Ours is a separate new-page
 * endorsement (owner ruling, 26 Dec 2026).
 *
 * Every name, unit, date and incident is a placeholder.
 */

const JAGMAN = 'JAGINST 5800.7G (JAGMAN), Chapter II';
const INCIDENT = '(DESCRIPTION OF INCIDENT)';

const LETTER_DEFAULTS = {
  line1: '',
  line1b: '',
  line2: '',
  line3: '',
  endorsementLevel: '',
  basicLetterReference: '',
  referenceWho: '',
  referenceType: '',
  referenceDate: '',
  startingReferenceLevel: '',
  startingEnclosureNumber: '',
  startingPageNumber: 1,
  previousPackagePageCount: 0,
  headerType: 'USMC',
  bodyFont: 'times',
  accentColor: 'black',
} as const;

const FORMATTING = { dateStyle: 'standard', subjectCase: 'uppercase', font: 'Times New Roman' } as const;

/** Numbers the paragraphs so the letters below read as text. */
const body = (...items: (string | [level: number, content: string])[]) =>
  items.map((item, i) => (typeof item === 'string'
    ? { id: i + 1, level: 1, content: item }
    : { id: i + 1, level: item[0], content: item[1] }));

export const PreliminaryInquiryAppointmentTemplate: DocumentTemplate = {
  id: 'preliminary-inquiry-appointment',
  typeId: 'basic',
  category: 'investigations',
  name: 'Preliminary Inquiry Appointment',
  description:
    'Appoints an officer to conduct a preliminary inquiry. Written from JAGMAN 0203; the JAGMAN has no sample for this letter.',
  definition: BasicLetterDefinition,
  defaultData: {
    documentType: 'basic',
    ssic: '5830',
    originatorCode: 'CO',
    date: '26 Dec 26',
    from: 'Commanding Officer, Unit Name',
    to: 'Captain Sample A. Marine 0000000000/0000 USMC',
    subj: `PRELIMINARY INQUIRY INTO ${INCIDENT}`,
    paragraphs: body(
      // 0203a, 0203c
      'Per reference (a), you are appointed to conduct a preliminary inquiry into the facts and circumstances surrounding (description of incident) that occurred at (location) on (date).',
      // 0203a: an initial look, not a full investigation
      'The purpose of this inquiry is to determine what happened, how serious it is, and whether further investigation is warranted. Limit your inquiry to what is needed to support a recommendation.',
      // 0203e
      'Submit a written report in the format of Appendix A-2-c of reference (a) by (date), normally three calendar days after the command learned of the incident. Request more time before that date if you need it.',
      // 0203c
      'Preserve all evidence you obtain. Record where each item is stored and the name and telephone number of the person responsible for it.',
      'Consult (name and telephone number of judge advocate) before you begin and whenever a legal question arises.',
      // 0203c, 0204: criminal misconduct goes to law enforcement first
      'If you suspect criminal misconduct at any point, stop, do not question the person suspected, and report to me immediately.',
    ),
    sig: 'I. M. COMMANDER',
    delegationText: '',
    vias: [],
    references: [JAGMAN],
    enclosures: [],
    copyTos: ['Staff Judge Advocate'],
    ...LETTER_DEFAULTS,
  },
  formatting: FORMATTING,
};

export const CommandInvestigationConveningOrderTemplate: DocumentTemplate = {
  id: 'command-investigation-convening-order',
  typeId: 'basic',
  category: 'investigations',
  name: 'Command Investigation Convening Order',
  description:
    'Appoints an investigating officer to conduct a command investigation. From the JAGMAN sample at A-2-d, with the further instructions 0206c calls for.',
  definition: BasicLetterDefinition,
  defaultData: {
    documentType: 'basic',
    ssic: '5830',
    originatorCode: 'CO',
    date: '26 Dec 26',
    from: 'Commanding Officer, Unit Name',
    to: 'Captain Sample A. Marine 0000000000/0000 USMC',
    subj: `COMMAND INVESTIGATION OF ${INCIDENT}`,
    paragraphs: body(
      // A-2-d para 1
      'This appoints you, per reference (a), to inquire into the facts and circumstances surrounding (description of incident) that occurred at (location) on (date).',
      // A-2-d para 2, first half
      'Investigate the cause of the incident, resulting injuries and damages, and any fault, neglect, or responsibility therefor. If you have not previously done so, read Chapter II of reference (a) in its entirety before beginning your investigation.',
      // 0206c: findings explain who, what, where, when, how and why
      'Report findings of fact that explain, as fully as the evidence allows, who was involved, what happened, and where, when, how and why it happened.',
      // 0206c: only when the convening authority wants them. Delete if not.
      'Include your opinions and recommendations, and recommend appropriate administrative or disciplinary action.',
      // A-2-d para 2; 0206c, 0206d; 0225e for deaths
      'Submit your report in letter form by (date), normally within 30 calendar days of this order, or within 20 days of the death or its discovery in a death case. Request any extension from me before that date and state the reason.',
      // 0206c, 0207
      'Comply with the following when you collect information:',
      [2, 'Give a Privacy Act statement to each person from whom you request personal information.'],
      [2, 'Handle protected health information as the Health Insurance Portability and Accountability Act (HIPAA) requires.'],
      [2, 'Advise any service member you suspect of an offense of their rights under Article 31, Uniform Code of Military Justice (UCMJ), before questioning. Consult a judge advocate first.'],
      // 0212c
      [2, 'Before asking an injured member about the origin of a disease or injury, give the warning section 0212 of reference (a) requires.'],
      // 0206c; 0204
      'Coordinate with the Naval Criminal Investigative Service (NCIS) if it is investigating the same matter. Report any conflict between the two investigations to me immediately.',
      // A-2-d para 3
      'You may seek legal advice from (name and telephone number), the command staff judge advocate, during the course of your investigation.',
      // A-2-d para 4
      'By copy of this appointing order, Commanding Officer, Headquarters Company, is directed to furnish necessary clerical assistance.',
    ),
    sig: 'I. M. COMMANDER',
    delegationText: '',
    vias: [],
    references: [JAGMAN],
    enclosures: [],
    copyTos: ['Staff Judge Advocate', 'Commanding Officer, Headquarters Company'],
    ...LETTER_DEFAULTS,
  },
  formatting: FORMATTING,
};

export const PreliminaryInquiryReportTemplate: DocumentTemplate = {
  id: 'preliminary-inquiry-report',
  typeId: 'basic',
  category: 'investigations',
  name: 'Preliminary Inquiry Report',
  description: 'Documents a completed preliminary inquiry and recommends the next step. From the JAGMAN sample at A-2-c.',
  definition: BasicLetterDefinition,
  defaultData: {
    documentType: 'basic',
    ssic: '5830',
    originatorCode: 'S-3',
    date: '26 Dec 26',
    from: 'Captain Sample A. Marine 0000000000/0000 USMC',
    to: 'Commanding Officer, Unit Name',
    subj: `PRELIMINARY INQUIRY INTO ${INCIDENT}`,
    paragraphs: body(
      // A-2-c paras 1 to 5
      'This reports completion of the preliminary inquiry conducted in accordance with reference (a) and enclosure (1) into (description of incident).',
      'Personnel contacted: (list each person by name, rank, title, unit and telephone number).',
      'Materials reviewed: (list documents, objects and other materials reviewed. For anything of probable evidentiary value, state where it is stored and the name and telephone number of the person responsible for it). See enclosure (2).',
      'Summary of findings: (summarize what occurred in enough detail to support the recommendation, and state what is not known).',
      'Recommendation: (choose one: consult a judge advocate; no further investigation warranted; command investigation; litigation-report investigation; board of inquiry; or court of inquiry).',
    ),
    sig: 'S. A. MARINE',
    delegationText: '',
    vias: [],
    references: ['JAGINST 5800.7G (JAGMAN), Section 0203'],
    enclosures: ['Appointing order', '(Statement, document, record or photograph reviewed)'],
    copyTos: [],
    ...LETTER_DEFAULTS,
  },
  formatting: FORMATTING,
};

const ENDORSEMENT_DEFAULTS = {
  ...LETTER_DEFAULTS,
  documentType: 'endorsement',
  endorsementLevel: 'FIRST',
  ssic: '5830',
  basicLetterSsic: '5830',
  originatorCode: 'CO',
  date: '30 Dec 26',
  from: 'Commanding Officer, Unit Name',
  samePageOmitsIdentification: true,
} as const;

export const PreliminaryInquiryEndorsementTemplate: DocumentTemplate = {
  id: 'preliminary-inquiry-endorsement',
  typeId: 'endorsement',
  category: 'investigations',
  name: 'Preliminary Inquiry Endorsement',
  description:
    "Records the commander's decision on a preliminary inquiry report. From the endorsement block of the JAGMAN sample at A-2-c.",
  definition: EndorsementDefinition,
  defaultData: {
    ...ENDORSEMENT_DEFAULTS,
    to: 'File',
    subj: `PRELIMINARY INQUIRY INTO ${INCIDENT}`,
    basicLetterReference: "Capt S. A. Marine's ltr 5830 S-3 of 26 Dec 26",
    referenceWho: "Capt S. A. Marine's",
    referenceType: 'ltr',
    referenceDate: '26 Dec 26',
    startingReferenceLevel: 'b',
    startingEnclosureNumber: '3',
    startingPageNumber: 2,
    previousPackagePageCount: 1,
    endorsementPlacement: 'new-page',
    paragraphs: body(
      // A-2-c: "Concur with recommendation" or "Other". Keep one.
      'Concur with the recommendation.',
      'Other: (state the action directed instead).',
    ),
    sig: 'I. M. COMMANDER',
    delegationText: '',
    vias: [],
    references: [],
    enclosures: [],
    copyTos: [],
  },
  formatting: FORMATTING,
};

export const ConveningAuthorityEndorsementTemplate: DocumentTemplate = {
  id: 'convening-authority-endorsement',
  typeId: 'endorsement',
  category: 'investigations',
  name: 'Convening Authority Endorsement',
  description:
    "Forwards a command investigation with the convening authority's action. Written from JAGMAN 0209; the JAGMAN has no sample for this endorsement.",
  definition: EndorsementDefinition,
  defaultData: {
    ...ENDORSEMENT_DEFAULTS,
    to: 'General Court-Martial Convening Authority, Command Name',
    subj: `COMMAND INVESTIGATION OF ${INCIDENT}`,
    basicLetterReference: "Capt S. A. Marine's ltr 5830 of 26 Dec 26",
    referenceWho: "Capt S. A. Marine's",
    referenceType: 'ltr',
    referenceDate: '26 Dec 26',
    startingReferenceLevel: 'b',
    startingEnclosureNumber: '2',
    startingPageNumber: 2,
    previousPackagePageCount: 1,
    endorsementPlacement: 'new-page',
    paragraphs: body(
      // 0209f
      'Readdressed and forwarded.',
      'The findings of fact, opinions and recommendations of the investigating officer are approved, except as follows: (state each one modified, disapproved or added, and why. If none, end the sentence at "approved").',
      'Corrective action: (state the action taken or to be taken, the person responsible, and the completion date).',
      // 0209f: nonpunitive letters are never mentioned or attached
      'Punitive or administrative action: (state the action taken or contemplated, or that none is warranted. Do not mention or attach a nonpunitive letter).',
      // 0209g(6)
      'The original evidence is held at (location) by (name and telephone number of custodian). It will be kept until its release is authorized.',
      // Injury or disease, 0223a. Delete unless line of duty is at issue.
      "Injury or disease only: I have determined that the injury or disease of (name) was incurred (in line of duty and not due to the member's own misconduct). (If the determination may be adverse: The member was notified on (date), was given up to 10 calendar days to respond, and (did / did not) respond.)",
      // Death, 0229d: recommendation only. Delete unless it is a death case.
      "Death only: I recommend a determination that the death of (name) occurred (in line of duty and not due to the member's own misconduct). The determination rests with the general court-martial convening authority.",
    ),
    sig: 'I. M. COMMANDER',
    delegationText: '',
    vias: [],
    references: [],
    enclosures: [],
    copyTos: ['Staff Judge Advocate'],
  },
  formatting: FORMATTING,
};

export const InvestigationExtensionRequestTemplate: DocumentTemplate = {
  id: 'investigation-extension-request',
  typeId: 'endorsement',
  pickerType: SAME_PAGE_ENDORSEMENT_OPTION,
  category: 'investigations',
  name: 'Investigation Extension Request',
  description:
    "The investigating officer's request for more time, with the convening authority's decision on the same page. Written from JAGMAN 0206d; the JAGMAN has no sample for this letter.",
  definition: EndorsementDefinition,
  defaultData: {
    ...ENDORSEMENT_DEFAULTS,
    originatorCode: 'S-3',
    date: '15 Jan 27',
    from: 'Captain Sample A. Marine 0000000000/0000 USMC',
    to: 'Commanding Officer, Unit Name',
    subj: 'EXTENSION REQUEST FOR COMMAND INVESTIGATION',
    startingReferenceLevel: 'a',
    startingEnclosureNumber: '1',
    endorsementPlacement: 'same-page',
    // 0206d(3)
    paragraphs: body(
      'Per references (a) and (b), I request an extension of the due date for the subject investigation from (current due date) to (requested due date).',
      'The extension is needed because (reason).',
      'Work completed: (summary). Work remaining: (summary).',
      // 0225e. Delete unless it is a death case.
      'Death case only: This request was coordinated with (next reviewing authority) on (date).',
    ),
    sig: 'S. A. MARINE',
    delegationText: '',
    vias: [],
    references: [JAGMAN, 'CO, Unit Name ltr 5830 CO of 26 Dec 26'],
    enclosures: [],
    copyTos: [],
    samePageEndorsement: {
      from: 'Commanding Officer, Unit Name',
      to: 'Captain Sample A. Marine 0000000000/0000 USMC',
      vias: [],
      originatorCode: 'CO',
      date: '16 Jan 27',
      paragraphs: body('(Approved / Disapproved). The report is due (date). Record this extension in the preliminary statement of your report.'),
      sig: 'I. M. COMMANDER',
      delegationText: '',
      copyTos: [],
      references: [],
      enclosures: [],
      addressingEdited: false,
      basicLetterReference: '',
    },
  },
  formatting: FORMATTING,
};

export const INVESTIGATION_LETTERS = {
  'preliminary-inquiry-appointment': PreliminaryInquiryAppointmentTemplate,
  'command-investigation-convening-order': CommandInvestigationConveningOrderTemplate,
  'preliminary-inquiry-report': PreliminaryInquiryReportTemplate,
  'preliminary-inquiry-endorsement': PreliminaryInquiryEndorsementTemplate,
  'convening-authority-endorsement': ConveningAuthorityEndorsementTemplate,
  'investigation-extension-request': InvestigationExtensionRequestTemplate,
} satisfies Record<string, DocumentTemplate>;
````

`src/lib/templates/index.ts`

````diff
@@ -16,4 +16,5 @@ import { ITypeTemplate } from '@/lib/i-type/template';
 import { blankVolumeTemplate, multiChapterVolumeTemplate } from './volume';
 import { vol17VerificationTemplate } from './vol17-verification';
+import { INVESTIGATION_LETTERS } from './investigations';
 import { SponsorshipCoordinatorAppointmentTemplate, SponsorshipAssignmentTemplate } from './sponsorship';
 
@@ -37,4 +38,5 @@ export * from './volume';
 export * from './vol17-verification';
 export * from './sponsorship';
+export * from './investigations';
 
 // Master Registry
@@ -137,4 +139,5 @@ export const PUBLISHED_TEMPLATES: Record<string, DocumentTemplate> = {
   'sponsorship-coordinator-appointment': SponsorshipCoordinatorAppointmentTemplate,
   'sponsorship-assignment': SponsorshipAssignmentTemplate,
+  ...INVESTIGATION_LETTERS,
 };
````

- [ ] **Step 4: Publish them**

Run: `npx tsx scripts/generate-templates.ts`
Expected: "6 template file(s) changed. Index lists 115."

- [ ] **Step 5: Fix the index order**

The generator puts new `endorsement` rows between `endorsement` and `same-page-endorsement`, which `tests/template-same-page-endorsement.test.ts` requires to stay adjacent. In `public/templates/global/index.json`, move the `preliminary-inquiry-endorsement` and `convening-authority-endorsement` rows below `investigation-extension-request`. Rerun the generator.

Expected: "0 template file(s) changed", and the two rows stay where you put them.

- [ ] **Step 6: Run the template tests**

Run: `npx vitest run tests/investigation-templates.test.ts tests/template tests/published tests/use-templates`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/lib/templates public/templates/global tests/investigation-templates.test.ts
git commit -m "Templates: six JAGMAN investigation letters" -m "Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>"
```

### Task 3: Check PR 1 as a whole

**Files:**
- None

**Interfaces:**
- Consumes: Tasks 1 and 2.

- [ ] **Step 1: Run everything in parallel**

```bash
( npm run -s typecheck && npm run -s typecheck:tests ) & npm run -s lint:ratchet & npx vitest run --maxWorkers=6 & wait
```

Expected: all pass and `git status` shows no changed snapshot.

- [ ] **Step 2: Look at the letters in the app**

Start the dev server. In Browse Templates turn on Investigations, load each of the six, and check the PDF preview and a Word export. Confirm the extension request is one page with two signers, and that both endorsements start on a new page.

- [ ] **Step 3: Stop**

Show the owner the result. Push and open the PR only when they ask.
