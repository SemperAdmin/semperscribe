/**
 * File properties stamped on an exported PDF or Word document: the
 * title, author, subject and keywords that Windows Explorer, Acrobat,
 * SharePoint and a records application read when the file is filed.
 *
 * Records management itself stays with the command's records manager
 * (MCO 5210.11F, src/app/privacy/page.tsx). This only makes sure the file
 * carries the letter's own identification instead of the defaults the
 * libraries write: Word's "Un-named" and the old PDF author "by Semper
 * Admin". The app is the creator, never the author.
 *
 * Every value comes from fields the user already filled in. Nothing is
 * invented, and a blank field is left out rather than guessed.
 */
import type { FormData } from '@/types';
import { DOCUMENT_TYPES } from '@/lib/schemas';
import { getClassification } from '@/lib/classification';

export const APP_CREATOR = 'SemperScribe';

export interface DocumentProperties {
  title: string;
  /** The signer from the signature block. Absent when the block is blank. */
  author?: string;
  subject: string;
  keywords: string[];
  creator: string;
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function documentProperties(formData: FormData): DocumentProperties {
  const typeLabel = DOCUMENT_TYPES[formData.documentType]?.name ?? formData.documentType;
  const subj = text(formData.subj);
  const ssic = text(formData.ssic);
  const author = text(formData.sig);

  const keywords: string[] = [];
  if (ssic) keywords.push(`SSIC ${ssic}`);
  const originator = text(formData.originatorCode);
  if (originator) keywords.push(originator);
  const date = text(formData.date);
  if (date) keywords.push(date);
  if (typeLabel) keywords.push(typeLabel);
  const cls = getClassification(formData);
  if (cls.enabled && cls.level) keywords.push(cls.level);

  return {
    title: subj || typeLabel || 'Document',
    ...(author ? { author } : {}),
    subject: [ssic && `SSIC ${ssic}`, subj].filter(Boolean).join(': '),
    keywords,
    creator: APP_CREATOR,
  };
}

/**
 * Types whose exported bytes are left exactly as generated. The NAVMC
 * 10132 can be written into a CAC-signed file, where any rewrite breaks
 * the signatures. The NAVMC 11106 and DD 1561 are official AcroForms
 * that skip every letter pass already (SKIPS_LETTER_PASSES).
 */
export const KEEPS_OWN_PROPERTIES: ReadonlySet<string> = new Set(['navmc10132', 'navmc11106', 'dd1561']);

export async function applyPdfProperties(bytes: ArrayBuffer | Uint8Array, props: DocumentProperties): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  // updateMetadata: false, or pdf-lib writes itself in as creator and producer.
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  doc.setTitle(props.title, { showInWindowTitleBar: true });
  if (props.author) doc.setAuthor(props.author);
  if (props.subject) doc.setSubject(props.subject);
  // pdf-lib joins with spaces, which blurs "20 Feb 26" into its neighbours.
  if (props.keywords.length > 0) doc.setKeywords([props.keywords.join('; ')]);
  doc.setCreator(props.creator);
  doc.setProducer(props.creator);
  doc.setModificationDate(new Date());
  return doc.save();
}

const xmlEscape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Replaces or adds one element of docProps/core.xml. */
function setCoreElement(xml: string, tag: string, value: string): string {
  const element = `<${tag}>${xmlEscape(value)}</${tag}>`;
  const existing = new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?</${tag}>|<${tag}(?:\\s[^>]*)?/>`);
  if (existing.test(xml)) return xml.replace(existing, element);
  return xml.replace('</cp:coreProperties>', `${element}</cp:coreProperties>`);
}

/** Drops one element of docProps/core.xml, e.g. Word's "Un-named" author. */
function removeCoreElement(xml: string, tag: string): string {
  return xml.replace(new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?</${tag}>|<${tag}(?:\\s[^>]*)?/>`), '');
}

export async function applyDocxProperties(blob: Blob, props: DocumentProperties): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(await blob.arrayBuffer());
  const core = zip.file('docProps/core.xml');
  if (!core) return blob;
  let xml = await core.async('string');
  xml = setCoreElement(xml, 'dc:title', props.title);
  xml = props.subject ? setCoreElement(xml, 'dc:subject', props.subject) : removeCoreElement(xml, 'dc:subject');
  xml = props.keywords.length > 0
    ? setCoreElement(xml, 'cp:keywords', props.keywords.join('; '))
    : removeCoreElement(xml, 'cp:keywords');
  if (props.author) {
    xml = setCoreElement(xml, 'dc:creator', props.author);
    xml = setCoreElement(xml, 'cp:lastModifiedBy', props.author);
  } else {
    xml = removeCoreElement(xml, 'dc:creator');
    xml = removeCoreElement(xml, 'cp:lastModifiedBy');
  }
  zip.file('docProps/core.xml', xml);
  // docProps/app.xml names the writing application; set it to the app.
  const app = zip.file('docProps/app.xml');
  if (app) {
    let appXml = await app.async('string');
    appXml = /<Application>[\s\S]*?<\/Application>/.test(appXml)
      ? appXml.replace(/<Application>[\s\S]*?<\/Application>/, `<Application>${APP_CREATOR}</Application>`)
      : appXml.replace(/<\/Properties>/, `<Application>${APP_CREATOR}</Application></Properties>`);
    zip.file('docProps/app.xml', appXml);
  }
  const out = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    compression: 'DEFLATE',
  });
  return out;
}
