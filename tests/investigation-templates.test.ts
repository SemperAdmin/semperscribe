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
