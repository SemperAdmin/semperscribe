/**
 * Exported files carry the letter's own title, author (the signer),
 * subject and keywords, never the app as author. Field request: "I don't
 * want Semper Admin to [be] the author."
 */
import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { Document, Packer, Paragraph } from 'docx';
import JSZip from 'jszip';
import { applyDocxProperties, applyPdfProperties, documentProperties, KEEPS_OWN_PROPERTIES } from '@/lib/document-properties';
import type { FormData } from '@/types';

const letter = {
  documentType: 'basic',
  ssic: '1000',
  originatorCode: 'G-1',
  date: '20 Feb 26',
  subj: 'REQUEST FOR SPECIAL LIBERTY & LEAVE',
  sig: 'I. M. MARINE',
} as unknown as FormData;

describe('documentProperties', () => {
  it('takes the signer as author and the letter fields for the rest', () => {
    expect(documentProperties(letter)).toEqual({
      title: 'REQUEST FOR SPECIAL LIBERTY & LEAVE',
      author: 'I. M. MARINE',
      subject: 'SSIC 1000: REQUEST FOR SPECIAL LIBERTY & LEAVE',
      keywords: ['SSIC 1000', 'G-1', '20 Feb 26', 'Basic Letter'],
      creator: 'SemperScribe',
    });
  });

  it('leaves the author out when the signature block is blank, never the app', () => {
    const props = documentProperties({ ...letter, sig: '  ' } as FormData);
    expect(props.author).toBeUndefined();
  });

  it('adds the banner level when classification marking is on', () => {
    const props = documentProperties({ ...letter, classification: { enabled: true, level: 'CUI' } } as unknown as FormData);
    expect(props.keywords).toContain('CUI');
  });

  it('leaves the signed and official-form types untouched', () => {
    expect([...KEEPS_OWN_PROPERTIES].sort()).toEqual(['dd1561', 'navmc10132', 'navmc11106']);
  });
});

describe('applyPdfProperties', () => {
  it('writes the info dictionary and never names pdf-lib or Semper Admin', async () => {
    const src = await PDFDocument.create();
    src.addPage();
    src.setAuthor('by Semper Admin');
    const out = await PDFDocument.load(await applyPdfProperties(await src.save(), documentProperties(letter)), { updateMetadata: false });
    expect(out.getTitle()).toBe('REQUEST FOR SPECIAL LIBERTY & LEAVE');
    expect(out.getAuthor()).toBe('I. M. MARINE');
    expect(out.getSubject()).toBe('SSIC 1000: REQUEST FOR SPECIAL LIBERTY & LEAVE');
    expect(out.getKeywords()).toBe('SSIC 1000; G-1; 20 Feb 26; Basic Letter');
    expect(out.getCreator()).toBe('SemperScribe');
    expect(out.getProducer()).toBe('SemperScribe');
    expect(out.getPageCount()).toBe(1);
  });
});

describe('applyDocxProperties', () => {
  async function core(blob: Blob) {
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    return {
      core: await zip.file('docProps/core.xml')!.async('string'),
      app: await zip.file('docProps/app.xml')?.async('string'),
      body: await zip.file('word/document.xml')!.async('string'),
    };
  }
  const blank = () => Packer.toBlob(new Document({ sections: [{ children: [new Paragraph('Body text')] }] }));

  it('replaces Word\'s "Un-named" author and adds title, subject and keywords', async () => {
    const before = await core(await blank());
    expect(before.core).toContain('<dc:creator>Un-named</dc:creator>');
    const after = await core(await applyDocxProperties(await blank(), documentProperties(letter)));
    expect(after.core).not.toContain('Un-named');
    expect(after.core).toContain('<dc:creator>I. M. MARINE</dc:creator>');
    expect(after.core).toContain('<cp:lastModifiedBy>I. M. MARINE</cp:lastModifiedBy>');
    expect(after.core).toContain('<dc:title>REQUEST FOR SPECIAL LIBERTY &amp; LEAVE</dc:title>');
    expect(after.core).toContain('<dc:subject>SSIC 1000: REQUEST FOR SPECIAL LIBERTY &amp; LEAVE</dc:subject>');
    expect(after.core).toContain('<cp:keywords>SSIC 1000; G-1; 20 Feb 26; Basic Letter</cp:keywords>');
    expect(after.body).toContain('Body text');
  });

  it('drops the "Un-named" author when there is no signer', async () => {
    const after = await core(await applyDocxProperties(await blank(), documentProperties({ ...letter, sig: '' } as FormData)));
    expect(after.core).not.toContain('Un-named');
    expect(after.core).not.toContain('dc:creator');
  });
});
