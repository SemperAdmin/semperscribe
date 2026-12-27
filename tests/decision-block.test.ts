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
  // A decision paper sets headings in capitals. The PDF left this one out.
  expect(squash(await pdf(paper({ documentType: 'decision-paper', decisionMode: 'SINGLE' })))).toContain('2.RECOMMENDATION.');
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
