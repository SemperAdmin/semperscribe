// @vitest-environment node
/**
 * The Word export against the PDF: page size, blank-line height, and the
 * content each prints. Positions come from laying the same documents out in
 * Word itself (2026-12-26), which no test here can do, so these pin the XML
 * that produced the match.
 */
import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { generateDocxBlob, generateSamePageCompositeDocxBlob } from '@/lib/docx-generator';
import { emptySamePagePart } from '@/lib/same-page-composite';
import { generateBasePDFBlob } from '@/lib/pdf-generator';
import { FIXTURE_FORM_DATA } from './golden/fixture';
import { extractPdfTextLayout } from './golden/helpers';

const BODY = [{ id: 1, level: 1, content: 'Body paragraph.' }] as never[];
const form = (over: object) => ({ ...FIXTURE_FORM_DATA, date: '2026-02-10', subj: 'TEST SUBJECT', ...over }) as never;

async function parts(blob: Blob) {
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const read = (name: string) => {
    const file = zip.file(name);
    if (!file) throw new Error(`Missing from the Word file: ${name}`);
    return file.async('string');
  };
  const headers = await Promise.all(Object.keys(zip.files).filter((n) => /^word\/header\d+\.xml$/.test(n)).map(read));
  return { xml: await read('word/document.xml'), styles: await read('word/styles.xml'), headers };
}
const render = async (over: object, body = BODY, refs: string[] = [], encls: string[] = []) =>
  parts(await generateDocxBlob(form(over), [], refs, encls, [], body, []));
const lines = (xml: string) =>
  (xml.match(/<w:p\b.*?<\/w:p>/gs) ?? []).map((p) => (p.match(/<w:t[^>]*>([^<]*)<\/w:t>|<w:tab\/>/g) ?? []).map((t) => (t === '<w:tab/>' ? ' ' : t.replace(/<[^>]+>/g, ''))).join(''));

function expectLetterPages(xml: string, count: number) {
  const sizes = xml.match(/<w:pgSz[^>]*>/g) ?? [];
  expect(sizes).toHaveLength(count);
  for (const size of sizes) expect(size).toMatch(/w:w="12240" w:h="15840"/);
}

describe('page size', () => {
  it('a letter is US Letter', async () => {
    expectLetterPages((await render({})).xml, 1);
  });

  it('so is every structural page of an order', async () => {
    const { xml } = await render({ documentType: 'mco', ssic: '5215.1K', showLocatorSheet: true, showRecordOfChanges: true, showStructuralPages: true });
    expectLetterPages(xml, 4);
  });

  it('so is a two-signer same-page endorsement', async () => {
    const blob = await generateSamePageCompositeDocxBlob({
      formData: form({ documentType: 'endorsement', endorsementLevel: 'FIRST', endorsementPlacement: 'same-page', samePageEndorsement: emptySamePagePart() }),
      vias: [], references: [], enclosures: [], copyTos: [], paragraphs: BODY,
    });
    const { xml, styles } = await parts(blob);
    expectLetterPages(xml, 1);
    expect(styles).toMatch(/<w:rPrDefault>.*<w:sz w:val="24"\/>/s);
  });
});

describe('blank lines', () => {
  // Word sizes an empty paragraph by its paragraph mark, which takes the
  // document default. With none, that is 10 point.
  it.each([['times', 'Times New Roman'], ['courier', 'Courier New']])('default to the 12 point body font (%s)', async (bodyFont, name) => {
    const { styles } = await render({ bodyFont });
    const defaults = /<w:rPrDefault>(.*?)<\/w:rPrDefault>/s.exec(styles)?.[1] ?? '';
    expect(defaults).toContain('<w:sz w:val="24"/>');
    expect(defaults).toContain(`w:ascii="${name}"`);
  });

  it('the seal line keeps the letterhead at its position', async () => {
    const { headers } = await render({});
    const seal = headers.find((h) => h.includes('<w:drawing>'))!;
    expect(seal).toMatch(/<w:spacing[^>]*w:line="150"[^>]*w:lineRule="exact"/);
  });
});

describe('staffing papers print what the PDF prints', () => {
  const PAPER = { documentType: 'information-paper', drafterOfficeCode: 'G-3/5', drafterName: 'A. DRAFTER' };

  it('originator code, date, references and enclosures, in that order', async () => {
    const text = lines((await render(PAPER, BODY, ['MCO 1553.3B', 'Second ref'], ['First encl', 'Second encl'])).xml);
    const at = (s: string) => text.findIndex((t) => t.replace(/\s+/g, ' ').trim() === s);
    const order = ['UNCLASSIFIED', 'G-3/5', '10 Feb 26', 'INFORMATION PAPER', 'Subj: TEST SUBJECT', 'Ref: (a) MCO 1553.3B', '(b) Second ref', 'Encl: (1) First encl', '(2) Second encl'].map(at);
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.at(-1)).toBeLessThan(text.findIndex((t) => t.includes('Body paragraph.')));
  });

  it.each(['information-paper', 'decision-paper'])('a %s numbers its enclosures, in Word and in the PDF', async (documentType) => {
    const squash = (s: string) => s.replace(/\s+/g, '');
    const word = squash(lines((await render({ ...PAPER, documentType }, BODY, ['A ref'], ['First encl', 'Second encl'])).xml).join(''));
    const layout = await extractPdfTextLayout(await generateBasePDFBlob(form({ ...PAPER, documentType }), [], ['A ref'], ['First encl', 'Second encl'], [], BODY, []));
    const pdf = squash(layout.map((i) => i.text).join(''));
    for (const text of [word, pdf]) {
      expect(text).toContain('Ref:(a)Aref');
      expect(text).toContain('Encl:(1)Firstencl(2)Secondencl');
      expect(text).not.toContain('Tab:');
    }
  });

  it('a position paper lists tabs by letter', async () => {
    const text = lines((await render({ ...PAPER, documentType: 'position-paper' }, BODY, [], ['Cost analysis', 'Timeline'])).xml).map((t) => t.replace(/\s+/g, ' ').trim());
    expect(text).toContain('Tab: A Cost analysis');
    expect(text).toContain('B Timeline');
    expect(text.join()).not.toContain('Encl:');
  });

  it('a wrapped subject aligns under its first word', async () => {
    const { xml } = await render({ ...PAPER, subj: 'CONSOLIDATION OF ADMINISTRATIVE SUPPORT FUNCTIONS ACROSS I MEF MAJOR SUBORDINATE COMMANDS' });
    expect(lines(xml).some((t) => /^\s\S.*COMMANDS$/.test(t))).toBe(true);
  });

  it.each(['SINGLE', 'MULTIPLE_CHOICE', 'MULTIPLE_RECS'])('a position paper prints its decision block once (%s)', async (decisionMode) => {
    const { xml } = await render({
      ...PAPER, documentType: 'position-paper', decisionMode,
      decisionGrid: {
        recommendationItems: [{ id: 'r', text: 'Approve the plan.' }],
        recommenders: [{ id: 'c', role: 'AC/S G-1', options: ['Approve', 'Disapprove'] }],
        finalDecision: { role: 'CG', options: ['Approved', 'Disapproved'] },
      },
    }, [{ id: 1, level: 1, title: 'Recommendation', content: 'Adopt it.' }] as never[]);
    expect(xml.match(/AC\/S G-1 recommends:/g)).toHaveLength(1);
    expect(xml.match(/CG decision:/g)).toHaveLength(1);
  });
});

it('an order lists its report when the text also says "Reports Required"', async () => {
  const text = lines((await render(
    { documentType: 'mco', ssic: '5215.1K', reports: [{ id: '1', title: 'Annual Report', controlSymbol: 'MC-1', paragraphRef: '4a' }] },
    [{ id: 1, level: 1, content: 'List it in Reports Required.' }] as never[],
  )).xml);
  expect(text.filter((t) => t.includes('Annual Report'))).toHaveLength(1);
});

it('DLA paragraphs are one blank line apart, not two', async () => {
  const { xml } = await render({ documentType: 'dla-memorandum' }, [
    { id: 1, level: 1, content: 'First.' }, { id: 2, level: 2, content: 'Second.' }, { id: 3, level: 1, content: 'Third.' },
  ] as never[]);
  const paras = xml.match(/<w:p\b.*?<\/w:p>/gs) ?? [];
  const at = (s: string) => paras.findIndex((p) => p.includes(s));
  expect(at('Second.') - at('First.')).toBe(2);
  expect(at('Third.') - at('Second.')).toBe(2);
  for (const s of ['First.', 'Second.']) expect(paras[at(s)]).toContain('w:after="0"');
});

it('a heading with no text prints in the PDF and keeps the numbering, as in Word', async () => {
  const body = [
    { id: 1, level: 1, title: 'Purpose', content: 'To inform.' }, { id: 2, level: 1, title: 'Key Points', content: '' },
    { id: 3, level: 2, content: 'A point.' }, { id: 4, level: 1, title: 'Coordination', content: 'None.' },
  ] as never[];
  const layout = await extractPdfTextLayout(await generateBasePDFBlob(form({ documentType: 'information-paper' }), [], [], [], [], body, []));
  const text = layout.map((i) => i.text).join('').replace(/\s+/g, '');
  expect(text).toContain('2.KeyPoints');
  expect(text).toContain('3.Coordination');
});
