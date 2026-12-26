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
