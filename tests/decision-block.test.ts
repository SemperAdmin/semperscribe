// @vitest-environment node
/**
 * The decision block and the fixed text of a staffing paper read the same
 * in the PDF and in Word. Both are drawn from src/lib/decision-block.ts.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import JSZip from 'jszip';
import { registerNodeAssets } from './node-assets';
import { extractPdfTextLayout } from './golden/helpers';
import { FIXTURE_FORM_DATA } from './golden/fixture';
import { generateBasePDFBlob } from '@/lib/pdf-generator';
import { generateDocxBlob } from '@/lib/docx-generator';
import { decisionBlock } from '@/lib/decision-block';
import { DOCUMENT_TYPES } from '@/lib/schemas';
import { getExportFilename } from '@/lib/naval-format-utils';
import { PUBLISHED_TEMPLATES } from '@/lib/templates';
import { InformationPaperTemplate, PositionPaperTemplate } from '@/lib/templates/staffing-paper';
import { DecisionPaperTemplate } from '@/lib/templates/decision-paper';
import type { FormData, ParagraphData } from '@/types';

beforeAll(() => { registerNodeAssets(); });

const GRID = {
  recommendationItems: [{ id: 'i1', text: 'Buy it.' }, { id: 'i2', text: 'Fund it.' }],
  recommenders: [{ id: 'r1', role: 'G-1', options: ['Approve', 'Disapprove'] }, { id: 'r2', role: 'G-4', options: ['Approve', 'Disapprove'] }],
  finalDecision: { role: 'CG', options: ['Approved', 'Disapproved'] },
};
const MODES = ['SINGLE', 'MULTIPLE_CHOICE', 'MULTIPLE_RECS'];
const paper = (extra: Record<string, unknown> = {}) => ({
  ...FIXTURE_FORM_DATA, documentType: 'position-paper', subj: 'A SUBJECT', drafterName: 'J. M. DOE', drafterRank: 'Maj',
  drafterOfficeCode: 'G-3', drafterPhone: '555-1234', approverName: 'I. M. BOSS', approverRank: 'Col', decisionGrid: GRID, ...extra,
}) as unknown as FormData;
const BODY = [
  { id: 1, level: 1, title: 'Background', content: 'Some facts.' },
  { id: 2, level: 1, title: 'Recommendation', content: 'Adopt the plan.' },
  { id: 3, level: 1, title: 'Coordination', content: 'None needed.' },
] as ParagraphData[];

const word = async (form: FormData, body = BODY) => {
  const zip = await JSZip.loadAsync(await (await generateDocxBlob(form, [], [], [], [], body, [])).arrayBuffer());
  const xml = await zip.file('word/document.xml')!.async('string');
  return { zip, xml, paras: xml.match(/<w:p[ >].*?<\/w:p>/gs) ?? [] };
};
const text = (xml: string) => (xml.match(/<w:t[ >][^<]*/g) ?? []).map((t) => t.replace(/<[^>]*>/, '')).join('').replace(/&apos;/g, "'");
const squash = (s: string) => s.replace(/[\s\u00A0\u200B_]+/g, '');
/** PDF text, one string per line, top to bottom then left to right. */
const pdf = async (form: FormData, body = BODY) => {
  const items = (await extractPdfTextLayout(await generateBasePDFBlob(form, [], [], [], [], body, []))).filter((i) => i.text.trim());
  return items.sort((a, b) => a.page - b.page || Math.round(b.y - a.y) || a.x - b.x).map((i) => i.text).join('');
};
const between = (s: string) => {
  const start = s.indexOf('1.Background');
  const end = s.indexOf('Noneneeded.');
  if (start === -1 || end === -1) throw new Error(`Body text not found in: ${s.slice(0, 200)}`);
  return s.slice(start, end + 11);
};

describe.each(MODES)('decision block, %s', (decisionMode) => {
  it('reads the same in the PDF and in Word', async () => {
    const w = between(squash(text((await word(paper({ decisionMode }))).xml)));
    expect(w).toBe(between(squash(await pdf(paper({ decisionMode })))));
    expect(w).toContain('2.Recommendation.Adopttheplan.');
    expect(w.indexOf('CGdecision:')).toBeLessThan(w.indexOf('3.Coordination'));
  });

  it('gives every option its own signature line, out to the right margin', async () => {
    const { paras } = await word(paper({ decisionMode }));
    const rows = paras.filter((p) => p.includes('w:leader="underscore"'));
    expect(rows).toHaveLength(6 * (decisionMode === 'MULTIPLE_RECS' ? 2 : 1));
    for (const row of rows) expect(row).toMatch(/<w:tab w:val="right" w:pos="9360" w:leader="underscore"\/>/);
  });
});

it('with no recommendation paragraph the block prints at the end of both', async () => {
  const body = [BODY[0]];
  const w = squash(text((await word(paper({ decisionMode: 'SINGLE' }), body)).xml));
  const p = squash(await pdf(paper({ decisionMode: 'SINGLE' }), body));
  for (const s of [w, p]) expect(s).toContain('Somefacts.G-1recommends:ApprovalDisapprovalG-4');
});

it('the recommendation heading follows the heading policy of its type', async () => {
  // MCO 5216.20B Figure 13-3: underlined, in title case.
  expect(squash(await pdf(paper({ documentType: 'decision-paper', decisionMode: 'SINGLE' })))).toContain('2.Recommendation.');
});

it.each(['information-paper', 'position-paper', 'decision-paper'])('%s: Word styles the title and Prepared by lines as the PDF does', async (documentType) => {
  const { paras } = await word(paper({ documentType, decisionMode: 'SINGLE', drafterAgency: 'HQMC' }));
  for (const s of [documentType.replace('-', ' ').toUpperCase(), 'Prepared by:', 'Approved by:']) {
    const p = paras.find((x) => x.includes(s))!;
    expect(p, s).not.toMatch(/<w:b\/>|<w:u /);
  }
});

it('the CUI block sits beside the bottom marking in Word, and falls back above it when long', async () => {
  const cui = { controlledBy: 'HQMC', categories: 'PRVCY', distribution: 'FEDCON', poc: 'Maj Doe' };
  const footer = async (controlledBy: string) => {
    const { zip } = await word(paper({ classification: { enabled: true, level: 'CUI', cui: { ...cui, controlledBy } } }));
    const parts = await Promise.all(Object.keys(zip.files).filter((n) => /footer\d+\.xml$/.test(n)).map((n) => zip.file(n)!.async('string')));
    return parts.find((x) => x.includes('Controlled by'))!;
  };
  const beside = await footer('HQMC');
  expect(beside.match(/<w:framePr/g)).toHaveLength(4);
  // Held to the page center, since Word would center it left of the block.
  expect(beside).toMatch(/<w:tab w:val="center" w:pos="4680"\/>/);
  expect(await footer('A\nB\nC\nD')).not.toContain('<w:framePr');
});

it('letters recommendations past z', () => {
  const recommendationItems = Array.from({ length: 28 }, (_, i) => ({ id: String(i), text: 'Item.' }));
  const groups = decisionBlock(paper({ decisionMode: 'MULTIPLE_RECS', decisionGrid: { ...GRID, recommendationItems } }));
  expect([0, 25, 26, 27].map((i) => groups[i].item?.split('.')[0])).toEqual(['a', 'z', 'aa', 'ab']);
});

it.each(['information-paper', 'position-paper', 'decision-paper'])('%s: the form shows the enclosures the paper prints', (documentType) => {
  expect(DOCUMENT_TYPES[documentType].features.showEnclosures).toBe(true);
});

describe('a decision block that nearly fills its page', () => {
  // The sample position paper with two recommendations: page 2 is almost full.
  const sample = PositionPaperTemplate.defaultData as unknown as FormData & { paragraphs: ParagraphData[] };
  const recommenders = ['G-1', 'G-4', 'G-8'].map((role) => ({ id: role, role, options: ['Approve', 'Disapprove'] }));
  const recommendationItems = GRID.recommendationItems.map((item) => ({ ...item, text: 'Buy the equipment this year. '.repeat(4) }));
  const form = { ...sample, decisionMode: 'MULTIPLE_RECS', decisionGrid: { ...GRID, recommenders, recommendationItems } } as unknown as FormData;
  const body = sample.paragraphs;

  it('keeps its spacing in the PDF', async () => {
    const items = await extractPdfTextLayout(await generateBasePDFBlob(form, [], sample.references, sample.enclosures, [], body, []));
    const rows = items.filter((i) => /recommends:/.test(i.text));
    expect(rows.map((r) => r.page)).toEqual(Array(6).fill(rows[0].page));
    const gaps = [1, 2, 4, 5].map((n) => Math.round(rows[n - 1].y - rows[n].y));
    expect(gaps).toEqual([56, 56, 56, 56]);
  });

  it('ends with no trailing gap in Word, which could start a blank page', async () => {
    const { paras } = await word(form, body);
    const last = paras.filter((p) => p.includes('w:leader="underscore"')).at(-1)!;
    expect(last).toMatch(/<w:spacing w:after="0"/);
  });
});

describe('several recommendations, as in MCO 5216.20B Figure 13-6', () => {
  const form = paper({ decisionMode: 'MULTIPLE_RECS' });

  it('indents each item to where its paragraph text starts', async () => {
    const { paras } = await word(form);
    for (const item of ['Buy it.', 'Fund it.']) expect(paras.find((p) => p.includes(item))).toMatch(/<w:ind w:firstLine="300"\/>/);
    const items = await extractPdfTextLayout(await generateBasePDFBlob(form, [], [], [], [], BODY, []));
    expect(items.find((i) => i.text.includes('Buy it.'))!.x).toBeCloseTo(72 + 15, 0);
  });

  it('prints the final decision in plain type', async () => {
    const { paras } = await word(form);
    for (const p of paras.filter((x) => x.includes('CG decision:'))) expect(p).not.toContain('<w:b/>');
  });
});

it.each([PositionPaperTemplate, InformationPaperTemplate, DecisionPaperTemplate])('the sample $name does not repeat a rank in a name', ({ defaultData }) => {
  const d = defaultData as Record<string, string | undefined>;
  for (const who of ['drafter', 'approver']) if (d[`${who}Name`]) expect(d[`${who}Name`]).not.toContain(d[`${who}Rank`]);
});

it('the sample information paper refers to no enclosures', () => {
  // MCO 5216.20B, Section 10, par. 1b(2): it is self-explanatory.
  expect((InformationPaperTemplate.defaultData as { enclosures?: string[] }).enclosures).toEqual([]);
});

it.each([PositionPaperTemplate, DecisionPaperTemplate])('the sample $name opens with Purpose, as in MCO 5216.20B Figure 13-3', ({ defaultData }) => {
  // BLUF is how the figure says to write that paragraph, not its heading.
  expect((defaultData as unknown as { paragraphs: ParagraphData[] }).paragraphs[0].title).toBe('Purpose');
});

it.each([['information-paper', 'Information Paper'], ['position-paper', 'Position Paper'], ['decision-paper', 'Decision Paper']])('a %s downloads under its own name and has a published sample', (documentType, name) => {
  expect(getExportFilename(paper({ documentType }), 'pdf')).toBe(`${name} - A SUBJECT.pdf`);
  expect(PUBLISHED_TEMPLATES[documentType].typeId).toBe(documentType);
});
