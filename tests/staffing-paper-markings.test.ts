// @vitest-environment node
/**
 * The classification marking on staffing papers. Every page carries it at
 * the top and the bottom, once each, in the PDF and in Word. The
 * Classification Markings panel stores its settings; older papers and the
 * templates hold a bare word.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import JSZip from 'jszip';
import { registerNodeAssets } from './node-assets';
import { extractPdfTextLayout } from './golden/helpers';
import { FIXTURE_FORM_DATA } from './golden/fixture';
import { generateBasePDFBlob } from '@/lib/pdf-generator';
import { generateDocxBlob } from '@/lib/docx-generator';
import { getClassification, paperMarking } from '@/lib/classification';
import { DOCUMENT_TYPES, StaffingPaperSchema } from '@/lib/schemas';
import type { FormData, ParagraphData } from '@/types';

beforeAll(() => { registerNodeAssets(); });

const PANEL = {
  enabled: true, level: 'CUI', customLevels: false, portionMarking: false,
  cui: { controlledBy: 'HQMC', categories: 'PRVCY', distribution: 'FEDCON', poc: 'Maj Doe' },
};
const PAPERS = ['information-paper', 'position-paper', 'decision-paper'];
const paper = (documentType: string, extra: Record<string, unknown> = {}) => ({
  ...FIXTURE_FORM_DATA, documentType, subj: 'A SUBJECT', drafterName: 'J. M. DOE', drafterRank: 'Maj',
  drafterOfficeCode: 'G-3', drafterPhone: '555-1234', drafterService: 'USMC', classification: 'UNCLASSIFIED', ...extra,
}) as unknown as FormData;
const long = Array.from({ length: 24 }, (_, i) => ({ id: i + 1, level: 1, content: `Paragraph ${i + 1}. ${'Some words to fill a line. '.repeat(7)}` })) as ParagraphData[];
const short = long.slice(0, 1);

async function pdf(form: FormData, body: ParagraphData[]) {
  const items = await extractPdfTextLayout(await generateBasePDFBlob(form, [], [], [], [], body, []));
  return items.map((i) => ({ ...i, yTop: 792 - i.y }));
}
async function word(form: FormData, body: ParagraphData[]) {
  const zip = await JSZip.loadAsync(await (await generateDocxBlob(form, [], [], [], [], body, [])).arrayBuffer());
  const rels = await zip.file('word/_rels/document.xml.rels')!.async('string');
  const xml = await zip.file('word/document.xml')!.async('string');
  const part = async (tag: string, type: string) => {
    const id = new RegExp(`<w:${tag}Reference[^>]*w:type="${type}"[^>]*>`).exec(xml)?.[0].match(/r:id="([^"]+)"/)?.[1];
    const target = new RegExp(`<Relationship [^>]*Id="${id}"[^>]*>`).exec(rels)?.[0].match(/Target="([^"]+)"/)?.[1];
    const file = target && zip.file(`word/${target}`);
    if (!file) throw new Error(`Missing from the Word file: ${type} ${tag}`);
    return file.async('string');
  };
  return { xml, firstHeader: await part('header', 'first'), header: await part('header', 'default'), firstFooter: await part('footer', 'first'), footer: await part('footer', 'default') };
}
const marks = (xml: string, text: string) => (xml.match(/<w:t[ >][^<]*/g) ?? []).filter((t) => t.replace(/<[^>]*>/, '').trim() === text).length;

describe.each([['template word', 'UNCLASSIFIED', 'UNCLASSIFIED'], ['older word', 'CUI', 'CUI'], ['panel', PANEL, 'CUI'], ['panel, off', { ...PANEL, enabled: false }, 'UNCLASSIFIED']])('set by the %s (%#)', (_by, classification, mark) => {
  it.each(PAPERS)('%s: the PDF marks every page once at the top and once at the bottom', async (type) => {
    const items = await pdf(paper(type, { classification }), long);
    const pages = [...new Set(items.map((i) => i.page))];
    expect(pages.length).toBeGreaterThan(1);
    for (const page of pages) {
      const at = items.filter((i) => i.page === page && i.text.trim() === mark).map((i) => i.yTop).sort((a, b) => a - b);
      expect(at, `page ${page}`).toHaveLength(2);
      expect(at[0]).toBeLessThan(72);
      expect(at[1]).toBeGreaterThan(720);
    }
  });

  it.each(PAPERS)('%s: Word marks every page once at the top and once at the bottom', async (type) => {
    const w = await word(paper(type, { classification }), long);
    // Page 1 carries its top marking as the first line of the body.
    expect(/<w:t[ >][^<]*/.exec(w.xml)?.[0].replace(/<[^>]*>/, ''), 'page 1 top').toBe(mark);
    expect(marks(w.xml, mark), 'page 1 top, once').toBe(1);
    expect(marks(w.firstHeader, mark), 'page 1 header').toBe(0);
    expect(marks(w.header, mark), 'later pages, top').toBe(1);
    expect(marks(w.firstFooter, mark), 'page 1 bottom').toBe(1);
    expect(marks(w.footer, mark), 'later pages, bottom').toBe(1);
  });
});

it('the CUI block still prints on page 1 when the panel sets it', async () => {
  const items = await pdf(paper('information-paper', { classification: PANEL }), long);
  expect(items.filter((i) => i.text.includes('Controlled by')).map((i) => i.page)).toEqual([1]);
  expect((await word(paper('information-paper', { classification: PANEL }), long)).firstFooter).toContain('Controlled by: HQMC');
});

it('the prepared by block is on the last page in both, and never under the text', async () => {
  for (const n of [1, 6, 7, 8, 9, 10, 24]) {
    const items = await pdf(paper('position-paper'), long.slice(0, n));
    const last = Math.max(...items.map((i) => i.page));
    const block = items.filter((i) => i.text.includes('Prepared by'));
    expect(block.map((i) => i.page), `${n} paragraphs`).toEqual([last]);
    const body = items.filter((i) => i.page === last && /words to fill/.test(i.text)).map((i) => i.yTop);
    if (body.length > 0) expect(block[0].yTop - Math.max(...body), `${n} paragraphs`).toBeGreaterThan(20);
  }
  const w = await word(paper('position-paper'), long);
  expect(w.xml).toContain('Prepared by');
  expect(w.firstFooter).not.toContain('Prepared by');
});

it('a decision block stays with its recommendation in Word, as in the PDF', async () => {
  const options = ['COA 1', 'COA 2'];
  const body = [...short, { id: 90, level: 1, title: 'Recommendation', content: 'Adopt it.' }] as ParagraphData[];
  for (const decisionMode of ['SINGLE', 'MULTIPLE_CHOICE', 'MULTIPLE_RECS']) {
    const { xml } = await word(paper('position-paper', { decisionMode, decisionGrid: {
      recommenders: [{ id: 'r', role: 'G-1', options }], finalDecision: { role: 'CG', options }, recommendationItems: [{ id: 'i', text: 'Item one' }],
    } }), body);
    const paras = xml.match(/<w:p[ >].*?<\/w:p>/gs) ?? [];
    const from = paras.findIndex((p) => p.includes('Recommendation'));
    const to = paras.findIndex((p) => p.includes('CG decision:'));
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(from);
    for (const p of paras.slice(from, to)) expect(p, decisionMode).toContain('<w:keepNext/>');
  }
});

it('reads either stored form', () => {
  expect(paperMarking(paper('information-paper', { classification: undefined }))).toBe('UNCLASSIFIED');
  expect(paperMarking(paper('information-paper', { classification: 'cui' }))).toBe('CUI');
  expect(paperMarking(paper('information-paper', { classification: PANEL }))).toBe('CUI');
  // The panel opens on the marking an older paper holds.
  expect(getClassification(paper('information-paper', { classification: 'CUI' }))).toEqual({
    enabled: true, level: 'CUI', customLevels: false, portionMarking: false, cui: { controlledBy: '', categories: '', distribution: '', poc: '' },
  });
  for (const classification of ['CUI', PANEL, undefined]) {
    expect(StaffingPaperSchema.safeParse({ ...paper('information-paper'), classification }).success).toBe(true);
  }
});

it.each(PAPERS)('%s has one classification control, the panel', (type) => {
  const definition = DOCUMENT_TYPES[type];
  expect(definition.features.showClassification).toBe(true);
  expect(definition.sections.flatMap((s) => s.fields).map((f) => f.name)).not.toContain('classification');
});
