import { projectDocument } from '@/lib/investigation-report';
import { ParagraphData, FormData } from '@/types';
import { DOCUMENT_TYPES, PdfPipeline } from '@/lib/schemas';
import type { CoordinationPageData } from '@/services/pdf/coordinationPageGenerator';
import { Navmc11811Data } from '@/types/navmc';
import { mergeAdminSubsections } from '@/lib/naval-format-utils';
import type { Navmc10132ExportReport } from '@/lib/navmc10132-export';

import { aaFieldValues } from '@/lib/navmc10274-layout';
// Generators are imported dynamically inside each pipeline so the PDF
// engines (@react-pdf/renderer, pdf-lib, the seal data) stay out of the
// first-load bundle and load on the first preview/export instead.

interface PdfBuildContext {
  formData: FormData;
  vias: string[];
  references: string[];
  enclosures: string[];
  copyTos: string[];
  paragraphs: ParagraphData[];
  distList?: string[];
  /**
   * Who is asking. `export` (the default): a render failure THROWS, so an
   * export, a companion render, a package assembly never delivers a stand-in
   * page as the document. `preview`: the live preview pane renders on a
   * timer and must not crash, so a NAVMC 10132 fill failure degrades to a
   * notice page there, and only there (audit P6-5).
   */
  mode?: 'preview' | 'export';
  /**
   * NAVMC 10132 only: receives the export report (which path ran, which
   * field writes the signed file refused) so the caller can tell the clerk
   * rather than leaving it in the console.
   */
  onNavmc10132Report?: (report: Navmc10132ExportReport) => void;
}

function buildNavmc10274Data(ctx: PdfBuildContext) {
  // The small boxes come from the one value table the official export
  // and the fit validator read (src/lib/navmc10274-layout.ts), so the
  // preview cannot number a via or letter a reference differently.
  const boxes = Object.fromEntries(aaFieldValues(ctx).map(v => [v.field.name, v.value]));
  return {
    actionNo: boxes.ActNum,
    ssic: boxes.FileNum,
    date: boxes.Date,
    from: boxes.NameFrom,
    orgStation: boxes.OrgStat,
    to: boxes.AddrTo,
    via: boxes.Via1,
    subject: boxes.NatOfAct,
    reference: boxes.RefAuth,
    enclosure: boxes.Encl1,
    copyTo: boxes.CopyTo,
    supplementalInfo: ctx.paragraphs.map(p => p.content).join('\n'),
    supplementalInfoParagraphs: ctx.paragraphs,
    signature: ctx.formData.sig || '',
  };
}

function buildNavmc11811Data(ctx: PdfBuildContext): Navmc11811Data {
  return {
    name: ctx.formData.name || '',
    edipi: ctx.formData.edipi || '',
    remarksLeft: ctx.formData.remarksLeft || '',
    remarksRight: ctx.formData.remarksRight || '',
  };
}

async function generateStandardPdf(ctx: PdfBuildContext): Promise<Blob> {
  // E.5: a same-page endorsement written from scratch is two halves.
  // Rendered as the block (the flag set by a composer), it is the
  // endorsement part alone; rendered whole, it is the letter with the
  // endorsement composed onto its signature page, or appended as a
  // new-page endorsement when it does not fit. Callers that need the
  // placement (the preview, the export) compose through
  // renderSamePageWithHost themselves; this branch serves every other
  // caller, the companion and package assembly among them.
  const { isSamePageEndorsement, isSamePageBlockRender } = await import('@/lib/same-page-endorsement');
  if (isSamePageEndorsement(ctx.formData) && ctx.formData.samePageEndorsement) {
    const { letterContext, endorsementContext } = await import('@/lib/same-page-composite');
    if (isSamePageBlockRender(ctx.formData)) {
      return generateStandardPdf(endorsementContext(ctx));
    }
    const { renderSamePageWithHost } = await import('@/lib/same-page-host');
    const host = await generateStandardPdf(letterContext(ctx));
    const endorsed = await renderSamePageWithHost(endorsementContext(ctx), generateStandardPdf, new Uint8Array(await host.arrayBuffer()));
    return new Blob([new Uint8Array(endorsed.bytes)], { type: 'application/pdf' });
  }
  const { generateBasePDFBlob } = await import('@/lib/pdf-generator');
  const projected = projectDocument({ formData: ctx.formData, paragraphs: ctx.paragraphs, enclosures: ctx.enclosures });
  const paragraphsToRender = mergeAdminSubsections(projected.paragraphs, ctx.formData.adminSubsections);
  return generateBasePDFBlob(
    ctx.formData,
    ctx.vias,
    ctx.references,
    projected.enclosures,
    ctx.copyTos,
    paragraphsToRender,
    ctx.distList || []
  );
}

async function generateNavmc10274Pdf(ctx: PdfBuildContext): Promise<Blob> {
  const { generateNavmc10274 } = await import('@/services/pdf/navmc10274Generator');
  const data = buildNavmc10274Data(ctx);
  const pdfBytes = await generateNavmc10274(data);
  return new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
}

async function generateNavmc11811Pdf(ctx: PdfBuildContext): Promise<Blob> {
  const { generateNavmc11811 } = await import('@/services/pdf/navmc11811Generator');
  const data = buildNavmc11811Data(ctx);
  const pdfBytes = await generateNavmc11811(data);
  return new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
}

function buildCoordinationPageData(ctx: PdfBuildContext): CoordinationPageData {
  return {
    documentType: ctx.formData.documentType,
    subj: ctx.formData.subj || '',
    coordinatingOffices: ctx.formData.coordinatingOffices as CoordinationPageData['coordinatingOffices'],
    remarks: ctx.formData.remarks,
    bodyFont: ctx.formData.bodyFont as CoordinationPageData['bodyFont'],
  };
}

async function generateCoordinationPagePdf(ctx: PdfBuildContext): Promise<Blob> {
  const { createCoordinationPagePdf } = await import('@/services/pdf/coordinationPageGenerator');
  const data = buildCoordinationPageData(ctx);
  const pdfBytes = await createCoordinationPagePdf(data);
  return new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
}

/**
 * NAVMC 10132 fallback notice page.
 *
 * A WORKING stub, deliberately not a throwing one. The live preview calls
 * generatePdfForDocType on a timer, so a throwing PIPELINE_MAP entry crashes
 * the preview pane rather than showing a message. The 10922 build hit that
 * live. Since Phase 5 this is the FALLBACK: the AcroForm fill is the primary
 * path and this page shows only when the blank cannot be fetched or filled,
 * and ONLY for the preview (`mode: 'preview'`). Every other caller gets the
 * failure: audit P6-5 found an export downloading this page under a toast
 * saying the official form had been filled, and the companion writing it to
 * disk as the record.
 */
async function generateFillPlaceholder(formLabel: string): Promise<Blob> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const body = await doc.embedFont(StandardFonts.Helvetica);
  const lines: [string, typeof bold, number][] = [
    [formLabel, bold, 16],
    ['', body, 12],
    ['The official blank could not be filled.', body, 12],
    ['', body, 12],
    ['This page stands in for the official form because the fill that', body, 11],
    ['writes your data onto the bundled blank did not complete. Your', body, 11],
    ['entries are not lost - they are still in the form on screen.', body, 11],
    ['', body, 12],
    ['The browser console carries the underlying error.', body, 11],
  ];
  let y = 700;
  for (const [text, font, size] of lines) {
    if (text) page.drawText(text, { x: 72, y, size, font, color: rgb(0.1, 0.1, 0.1) });
    y -= size + 8;
  }
  const bytes = await doc.save();
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}

const PIPELINE_MAP: Record<PdfPipeline, (ctx: PdfBuildContext) => Promise<Blob>> = {
  standard: generateStandardPdf,
  navmc10274: generateNavmc10274Pdf,
  navmc11811: generateNavmc11811Pdf,
  // NAVMC 10922 fillable rebuild: the layout-faithful redraw as a
  // standard AcroForm (owner decision 2026-11-20, spec section 11). It is
  // the 10922's only PDF, for the live preview and every export, START
  // and signature/enclosure exports included; the official-XFA route is
  // retired for this form.
  navmc10922: async (ctx) => {
    const { generateNavmc10922 } = await import('@/services/pdf/navmc10922Generator');
    const bytes = await generateNavmc10922(ctx.formData);
    return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  },
  // DD Form 368: the form's own artwork with the values placed by item.
  dd368: async (ctx) => {
    const { generateDd368 } = await import('@/services/pdf/dd368Generator');
    const bytes = await generateDd368(ctx.formData);
    return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  },
  // Counseling Worksheet: the app's own layout, no official blank
  // (docs/COUNSELING_FORM_PLAN.md section 6).
  counseling: async (ctx) => {
    const { generateCounseling } = await import('@/services/pdf/counselingGenerator');
    const bytes = await generateCounseling(ctx.formData);
    return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  },
  // TLA Packet: the app's own layout. No official TLA blank exists; payment
  // runs on the command's NAVMC 11116.
  'tla-packet': async (ctx) => {
    const { generateTlaPacket } = await import('@/services/pdf/tlaPacketGenerator');
    const bytes = await generateTlaPacket(ctx.formData);
    return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
  },
  // NAVMC 10132 fills the official AcroForm blank, or writes into the loaded
  // signed file. The live preview consumes this map on a timer, so under
  // `mode: 'preview'` a failure degrades to the placeholder notice page
  // rather than take the pane down. An export, the default, gets the error:
  // a notice page delivered as the form is a wrong record, not a degraded one.
  navmc10132: async (ctx) => {
    const { exportNavmc10132FormWithReport } = await import('@/lib/navmc10132-export');
    try {
      const { blob, report } = await exportNavmc10132FormWithReport(ctx.formData);
      ctx.onNavmc10132Report?.(report);
      return blob;
    } catch (error) {
      if (ctx.mode !== 'preview') throw error;
      console.error('NAVMC 10132 AcroForm fill failed, previewing the notice page instead:', error);
      return generateFillPlaceholder('NAVMC 10132 (Unit Punishment Book)');
    }
  },
  // NAVMC 11106 fills the normalized AcroForm blank. Same failure contract as
  // the 10132: the preview degrades to the notice page, an export gets the error.
  navmc11106: async (ctx) => {
    const { exportNavmc11106Form } = await import('@/lib/navmc11106-export');
    try {
      return await exportNavmc11106Form(ctx.formData);
    } catch (error) {
      if (ctx.mode !== 'preview') throw error;
      console.error('NAVMC 11106 AcroForm fill failed, previewing the notice page instead:', error);
      return generateFillPlaceholder('NAVMC 11106 (Cost-of-Living Allowances)');
    }
  },
  // DD 1561 fills the prepared AcroForm blank, unflattened, with a block 10
  // continuation page past three FSA-T rows. Same failure contract as the
  // 11106: the preview degrades to the notice page, an export gets the error.
  dd1561: async (ctx) => {
    const { exportDd1561Form } = await import('@/lib/dd1561-export');
    try {
      return await exportDd1561Form(ctx.formData);
    } catch (error) {
      if (ctx.mode !== 'preview') throw error;
      console.error('DD 1561 AcroForm fill failed, previewing the notice page instead:', error);
      return generateFillPlaceholder('DD 1561 (Family Separation Allowance)');
    }
  },
  amhs: async () => new Blob([], { type: 'text/plain' }), // AMHS doesn't use PDF
  'coordination-page': generateCoordinationPagePdf,
  // Volume documents don't live in the letter formData - the Volume editor
  // keeps its own VolumeDoc in useVolumeStore. Read it there rather than
  // from ctx.formData.
  volume: async () => {
    const { generateVolumePdf } = await import('@/services/pdf/volumeGenerator');
    const { useVolumeStore } = await import('@/store/volumeStore');
    return generateVolumePdf(useVolumeStore.getState().doc);
  },
};

/**
 * Generates a PDF blob for any document type using the pipeline
 * configured in its DocumentFeatures.
 */
export async function generatePdfForDocType(ctx: PdfBuildContext): Promise<Blob> {
  const docType = ctx.formData.documentType;
  const features = DOCUMENT_TYPES[docType]?.features;
  const pipeline: PdfPipeline = features?.pdfPipeline || 'standard';
  const generator = PIPELINE_MAP[pipeline];
  return generator(ctx);
}
