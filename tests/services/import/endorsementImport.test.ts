/** Endorsement import: the identification line and the fields it fills (M-5216.5 9-2.1). */
import { describe, it, expect } from 'vitest';
import { linesFromText, parseCorrespondence } from '@/services/import/correspondenceParser';
import { parseEndorsementLine } from '@/services/import/endorsementLine';
import { detectDocumentType } from '@/services/import/docTypeDetector';
import { ExtractedText, toImportPayload } from '@/services/import/extractionTypes';

function text(raw: string): ExtractedText {
  return { lines: linesFromText(raw), sourceFormat: 'text', warnings: [] };
}

const ENDORSEMENT = `
UNITED STATES MARINE CORPS
3D MARINE DIVISION, FMF
III MARINE EXPEDITIONARY FORCE
OPC 559 BOX 63
FPO AP 96377-9001
1000
G-1
20 Feb 26

FIRST ENDORSEMENT on CO 3d Bn 12th Mar ltr 1000 Ser S1/045 of 16 Feb 26

From: Commanding General, 3d Marine Division
To:   Commanding General, III Marine Expeditionary Force
Via:  Chief of Staff

Subj: REQUEST FOR SPECIAL LIBERTY

Ref:  (c) MCO 1050.3J
Encl: (2) Liberty plan

1. Forwarded, recommending approval.

2. Point of contact is the G-1.

I. M. MARINE
By direction
`;

describe('parseEndorsementLine', () => {
  it('reads the manual form: who, type, SSIC, serial and "of" date', () => {
    expect(parseEndorsementLine('FIRST ENDORSEMENT on CO 3d MarDiv ltr 5216 Ser G1/123 of 16 Feb 26')).toEqual({
      level: 'FIRST',
      reference: 'CO 3d MarDiv ltr 5216 Ser G1/123 of 16 Feb 26',
      who: 'CO 3d MarDiv',
      type: 'ltr',
      ssic: '5216',
      date: '16 Feb 26',
    });
  });

  it("reads the app's own output: possessive who and dtd", () => {
    expect(parseEndorsementLine("SECOND ENDORSEMENT on CO, Originating Unit's ltr 1000 dtd 5 Jan 26")).toMatchObject({
      level: 'SECOND', who: 'CO, Originating Unit', type: 'ltr', ssic: '1000', date: '5 Jan 26',
    });
  });

  it('reads a letter with no SSIC and a lower-case ordinal', () => {
    expect(parseEndorsementLine('third endorsement on Sgt Smith ltr of 3 May 26')).toMatchObject({
      level: 'THIRD', who: 'Sgt Smith', type: 'ltr', date: '3 May 26',
    });
  });

  it('reads the 9-2.1.a same-page omission as a level with no reference', () => {
    expect(parseEndorsementLine('FIRST ENDORSEMENT')).toEqual({ level: 'FIRST', reference: '' });
  });

  it('keeps a reference it cannot split, verbatim', () => {
    expect(parseEndorsementLine('FIRST ENDORSEMENT on the attached package')).toEqual({
      level: 'FIRST', reference: 'the attached package',
    });
  });

  it('rejects anything that is not the identification line', () => {
    expect(parseEndorsementLine('The first endorsement on this request')).toBeNull();
    expect(parseEndorsementLine('ELEVENTH ENDORSEMENT on CO ltr of 1 Jan 26')).toBeNull();
  });
});

describe('endorsement import', () => {
  it('detects the type and fills the endorsement fields', () => {
    const t = text(ENDORSEMENT);
    const detection = detectDocumentType(t);
    expect(detection.documentType).toBe('endorsement');

    const r = parseCorrespondence(t, detection.documentType);
    const v = (n: keyof typeof r.fields) => r.fields[n]?.value;
    expect(v('endorsementLevel')).toBe('FIRST');
    expect(v('basicLetterReference')).toBe('CO 3d Bn 12th Mar ltr 1000 Ser S1/045 of 16 Feb 26');
    expect(v('referenceWho')).toBe('CO 3d Bn 12th Mar');
    expect(v('referenceType')).toBe('ltr');
    expect(v('basicLetterSsic')).toBe('1000');
    expect(v('referenceDate')).toBe('16 Feb 26');
    expect(v('startingReferenceLevel')).toBe('c');
    expect(v('startingEnclosureNumber')).toBe('2');
  });

  it('keeps the letterhead, From/To/Subj, lists, body and signature', () => {
    const r = parseCorrespondence(text(ENDORSEMENT), 'endorsement');
    const v = (n: keyof typeof r.fields) => r.fields[n]?.value;
    expect(v('line1')).toBe('3D MARINE DIVISION, FMF');
    expect(v('line2')).toBe('OPC 559 BOX 63');
    expect(v('ssic')).toBe('1000');
    expect(v('date')).toBe('20 Feb 26');
    expect(v('from')).toBe('Commanding General, 3d Marine Division');
    expect(v('subj')).toBe('REQUEST FOR SPECIAL LIBERTY');
    expect(r.vias).toEqual(['Chief of Staff']);
    expect(r.references).toEqual(['MCO 1050.3J']);
    expect(r.enclosures).toEqual(['Liberty plan']);
    expect(r.paragraphs.map(p => p.content)).toEqual([
      'Forwarded, recommending approval.',
      'Point of contact is the G-1.',
    ]);
    expect(v('sig')).toBe('I. M. MARINE');
    expect(r.unmatchedText).not.toContain(expect.stringMatching(/ENDORSEMENT/));
  });

  it('warns when the endorsement type is chosen for a letter with no endorsement line', () => {
    const r = parseCorrespondence(text('From: CO\nTo: CG\nSubj: X\n\n1. Text.'), 'endorsement');
    expect(r.fields.endorsementLevel).toBeUndefined();
    expect(r.warnings.join(' ')).toMatch(/No endorsement line/);
  });

  it('a basic-letter parse leaves the endorsement fields alone', () => {
    const r = parseCorrespondence(text(ENDORSEMENT), 'basic');
    expect(r.fields.endorsementLevel).toBeUndefined();
    expect(r.fields.startingReferenceLevel).toBeUndefined();
  });

  it('the payload upper-cases a retyped level and drops one the schema rejects', () => {
    const r = parseCorrespondence(text(ENDORSEMENT), 'endorsement');
    const withLevel = (value: string) =>
      toImportPayload({ ...r, fields: { ...r.fields, endorsementLevel: { value, confidence: 'high', sourceLines: [] } } }).formData;
    expect(withLevel('second').endorsementLevel).toBe('SECOND');
    expect('endorsementLevel' in withLevel('ELEVENTH')).toBe(false);
    expect(toImportPayload(r).formData.documentType).toBe('endorsement');
  });
});
