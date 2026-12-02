import { ParagraphData } from '@/types';
import { ENDORSEMENT_LEVELS } from './endorsementLine';

/**
 * Shared types for the Word/PDF document import pipeline.
 *
 * documentTextExtractor produces ExtractedText, correspondenceParser turns it
 * into an ExtractionResult, and toImportPayload converts a (possibly
 * user-edited) result into the shape consumed by handleImport in
 * useImportExport.
 */

export type Confidence = 'high' | 'low';

export type SourceFormat = 'docx' | 'pdf' | 'text';

export interface ExtractedText {
  /** Normalized lines: trimmed, whitespace collapsed, blank runs collapsed. */
  lines: string[];
  sourceFormat: SourceFormat;
  warnings: string[];
}

export interface ExtractedField {
  value: string;
  /** 'low' values are flagged for user review in the import modal. */
  confidence: Confidence;
  /** 0-based indices into ExtractedText.lines the value was read from. */
  sourceLines: number[];
}

export type ExtractedFieldName =
  | 'ssic'
  | 'originatorCode'
  | 'date'
  | 'from'
  | 'to'
  | 'subj'
  | 'headerType'
  | 'line1'
  | 'line1b'
  | 'line2'
  | 'line3'
  | 'sig'
  | 'delegationText'
  // Business-letter (civilian style) fields. Only the business-letter
  // parse path sets these; naval types leave them undefined.
  | 'recipientName'
  | 'recipientTitle'
  | 'businessName'
  | 'recipientAddress'
  | 'salutation'
  | 'complimentaryClose'
  | 'signerTitle'
  // Endorsement fields (M-5216.5 9-2.1). Only the endorsement parse path
  // sets these, from the identification line and the first Ref/Encl marker.
  | 'endorsementLevel'
  | 'basicLetterReference'
  | 'referenceWho'
  | 'referenceType'
  | 'basicLetterSsic'
  | 'referenceDate'
  | 'startingReferenceLevel'
  | 'startingEnclosureNumber';

export type ExtractedFieldMap = Partial<Record<ExtractedFieldName, ExtractedField>>;

export interface ExtractionResult {
  documentType: string;
  fields: ExtractedFieldMap;
  vias: string[];
  references: string[];
  enclosures: string[];
  copyTos: string[];
  distList: string[];
  paragraphs: ParagraphData[];
  /** Non-blank source lines no rule claimed — shown so nothing is silently dropped. */
  unmatchedText: string[];
  warnings: string[];
}

export interface ImportPayload {
  formData: { documentType: string; [key: string]: unknown };
  vias: string[];
  references: string[];
  enclosures: string[];
  copyTos: string[];
  distList: string[];
  paragraphs: ParagraphData[];
}

/**
 * Converts an extraction result into the object shape accepted by
 * handleImport (useImportExport). Arrays are always present so that
 * importing replaces the pending document even when the source had none.
 */
export function toImportPayload(result: ExtractionResult): ImportPayload {
  const formData: ImportPayload['formData'] = { documentType: result.documentType };
  for (const [name, field] of Object.entries(result.fields)) {
    if (field) formData[name] = field.value;
  }
  // The review grid lets the level be retyped ("first"); the schema takes
  // only the upper-case ordinals, so anything else is dropped rather than
  // saved as a value the editor's select cannot show.
  if (typeof formData.endorsementLevel === 'string') {
    const level = formData.endorsementLevel.trim().toUpperCase();
    if (ENDORSEMENT_LEVELS.includes(level as never)) formData.endorsementLevel = level;
    else delete formData.endorsementLevel;
  }
  return {
    formData,
    vias: [...result.vias],
    references: [...result.references],
    enclosures: [...result.enclosures],
    copyTos: [...result.copyTos],
    distList: [...result.distList],
    paragraphs: result.paragraphs.length > 0
      ? result.paragraphs.map(p => ({ ...p }))
      : [{ id: 1, level: 1, content: '' }],
  };
}
