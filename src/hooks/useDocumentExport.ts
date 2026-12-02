'use client';

import { DOCUMENT_TYPES } from '@/lib/schemas';
import { getExportBlockers, secnavPageCapIssue } from '@/lib/letter-validators';
import type { ValidationIssue } from '@/lib/letter-validators';
import { getExportFilename, mergeAdminSubsections } from '@/lib/naval-format-utils';
import { generatePdfForDocType } from '@/services/export/pdfPipelineService';
import { applyDocxProperties, applyPdfProperties, documentProperties, KEEPS_OWN_PROPERTIES } from '@/lib/document-properties';
import { downloadDocument } from '@/services/export/index';
import { resolveSamePageRender, SKIPS_LETTER_PASSES, type DocumentDataSlices, type SamePageHostResolver } from './useLivePreview';
import { isSamePageEndorsement } from '@/lib/same-page-endorsement';
import type { EnclosureAttachment, EnclosureRow } from '@/lib/enclosure-rows';
import { getClassification, bannerText } from '@/lib/classification';
import { getEdmsContext, edmsBaseFilename } from '@/lib/edms-mode';
import { clearedForExport } from '@/lib/export-gate';
import type { Navmc10132ExportReport } from '@/lib/navmc10132-export';

interface UseDocumentExportArgs {
  data: DocumentDataSlices;
  applySignatureFields: (blob: Blob) => Promise<Blob>;
  /** ENC: enclosure rows + files - bound files merge into PDF exports
   * at their row-derived numbers. */
  enclosureRows?: EnclosureRow[];
  enclosureFiles?: ReadonlyMap<string, EnclosureAttachment>;
  attachmentCoverPages?: boolean;
  /** E.3: the letter a same-page endorsement is added to, when attached. */
  resolveSamePageHost?: SamePageHostResolver;
  /** XFA: surfaces the Adobe-only note when the official form exports. */
  toast?: (opts: { title: string; description: string }) => void;
  /**
   * Called with the block-severity issues when the export gate refuses.
   * page.tsx opens the compliance dialog on it. The hook stays free of
   * UI: it reports the refusal and the owner of the dialog shows it.
   * With no callback wired the refusal still holds, and the toast, when
   * one is supplied, carries the reason.
   */
  onBlocked?: (issues: ValidationIssue[]) => void;
}

/**
 * Document export orchestration: the hard export gate, the SECNAV
 * page-cap check, format routing (PDF/DOCX/I-Type), and the download.
 */
export function useDocumentExport({ data, applySignatureFields, enclosureRows, enclosureFiles, attachmentCoverPages, resolveSamePageHost, toast, onBlocked }: UseDocumentExportArgs) {
  const { formData, vias, references, enclosures, copyTos, paragraphs, distList } = data;

  /**
   * Single delivery point. Both the XFA official-form branch and the main
   * pipeline end here, so the M-5216.5 export gate and the SECNAV page cap
   * above cannot be routed around by adding a second download.
   *
   * In EDMS mode the file is named by the EDMS convention rather than the
   * app's own. The Power App's upload guardrail keys on the SS_<rid>_
   * prefix to warn when a letter is attached to the wrong request.
   */
  const deliver = (blob: Blob, format: 'docx' | 'pdf') => {
    const ctx = getEdmsContext();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = ctx
      ? edmsBaseFilename(ctx, 'DRAFT') + '.' + format
      : getExportFilename(formData, format);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const generateDocument = async (format: 'docx' | 'pdf') => {
    try {
      // M-5216.5 export gate, HARD BLOCK. `block` severity is
      // documented as "export must refuse", and until now the only
      // caller was the signature ceremony: the ordinary PDF and DOCX
      // downloads ran the sensitive-data scan and nothing else, so a
      // window-envelope violation exported without complaint. Sits
      // above every branch below, the same place the scan sits, so no
      // download path routes around it.
      const blockers = getExportBlockers(formData, vias, references, paragraphs);
      if (blockers.length > 0) {
        onBlocked?.(blockers);
        toast?.({
          title: 'Export blocked',
          description:
            `${blockers.length} rule${blockers.length === 1 ? '' : 's'} must be cleared first. `
            + 'The Compliance Issues dialog lists them.',
        });
        return;
      }

      // Pre-export sensitive-data check. Sits above every branch below
      // (I-Type, SECNAV cap, official XFA form, standard pipeline) so no
      // download path skips it. A hit prompts, it does not block.
      const cleared = await clearedForExport({ formData, vias, references, enclosures, copyTos, paragraphs, distList });
      if (!cleared) {
        return;
      }

      // Route I-Type documents through unified export
      if (formData.documentType === 'i-type') {
        await downloadDocument(formData.documentType, formData, format);
        return;
      }

      // P4.3 — SECNAV 5-page text cap, HARD BLOCK (SECNAV M-5215.1;
      // audit lines 85, 115). The PDF engine is the shared paginator:
      // its page count is the verdict for BOTH formats — DOCX is not
      // re-counted (divergence guard). The counted blob is reused for
      // PDF export so the gated artifact is the downloaded artifact.
      let secnavCountedBlob: Blob | null = null;
      if (formData.documentType === 'secnav-instruction' || formData.documentType === 'secnav-notice') {
        secnavCountedBlob = await generatePdfForDocType({ formData, vias, references, enclosures, copyTos, paragraphs, distList });
        const { getPDFPageCount } = await import('@/lib/pdf-generator');
        const capIssue = secnavPageCapIssue(formData.documentType, await getPDFPageCount(secnavCountedBlob));
        if (capIssue) {
          // Was a native alert(): unstyled, uncopyable, naming no field
          // and offering no way back to the document (UX audit finding
          // 8). It routes through the compliance dialog now, the same
          // surface every other blocking rule reports to.
          onBlocked?.([capIssue]);
          toast?.({
            title: 'Export blocked',
            description: `${capIssue.rule}. ${capIssue.detail}`,
          });
          return;
        }
      }

      // XFA (Stephen's 2026-07-17 ruling): unsigned FORMS export onto
      // the OFFICIAL NAVMC form - fillable in Adobe, not a flattened
      // redraw. Signature fields or bound enclosure files force the
      // flattened path: the dynamic-XFA renderer ignores drawn
      // annotations and appended pages, so they would silently vanish.
      // NAVMC 10922 left this route on 2026-11-20 (owner decision; spec
      // section 11): it always exports the fillable AcroForm rebuild
      // through the standard path below, like the 10132 and 11106.
      const { exportsOfficialXfa } = await import('@/lib/official-form-route');
      if (format === 'pdf' && exportsOfficialXfa(formData.documentType)) {
        // The same two facts route the live preview (useLivePreview.ts), so
        // what the pane shows is what this delivers.
        const { signatureFieldCount, hasBoundEnclosureFiles } = await import('@/lib/official-form-route');
        const signatureFields = { length: signatureFieldCount(formData) };
        const hasBoundFiles = hasBoundEnclosureFiles(enclosureRows, enclosureFiles);
        // Page 11: the official NAVMC 118(11) is one page of two
        // columns. An entry which flows past them exports as the redraw,
        // which adds continuation pages (src/lib/page11-flow.ts).
        let page11Pages = 1;
        if (formData.documentType === 'page11') {
          const { flowPage11FormData } = await import('@/lib/page11-flow');
          page11Pages = flowPage11FormData(formData).pages.length;
        }
        if (page11Pages > 1) {
          toast?.({
            title: `Page 11 runs to ${page11Pages} pages`,
            description: 'The official fillable NAVMC 118(11) is a single page, so this export is the app\'s redraw with continuation pages carrying the same name and DoD ID. Shorten the entry to export the official form.',
          });
        }
        // NAVMC 10274: the same fit the compliance dialog reports, said
        // at export time like the Page 11 note above. Text past block 13
        // never reaches here (getExportBlockers refuses it).
        let aaNotes = '';
        if (formData.documentType === 'aa-form') {
          const { navmc10274FitReport, describeAaFit } = await import('@/lib/navmc10274-fit');
          const notes = describeAaFit(navmc10274FitReport({ formData, vias, references, enclosures, copyTos, paragraphs }));
          if (notes.length > 0) aaNotes = notes.join(' ') + ' The preview marks every clipped line.';
        }
        const officialRoute = signatureFields.length === 0 && !hasBoundFiles && page11Pages === 1;
        // The toaster shows one toast at a time, so on the official route
        // the notes ride the export toast below; the redraw has no toast
        // of its own and takes them here.
        if (aaNotes && !officialRoute) {
          toast?.({ title: 'NAVMC 10274 layout', description: aaNotes });
        }
        if (officialRoute) {
          const { exportOfficialForm } = await import('@/lib/xfa-form-fill');
          const formBlob = await exportOfficialForm({ formData, vias, references, enclosures, copyTos, paragraphs });
          deliver(formBlob, format);
          toast?.({
            title: 'Official Form Exported',
            description:
              'This is the fillable NAVMC form - open it in Adobe Acrobat or Reader. Browsers show a placeholder page. Add signature fields to export a flattened print PDF instead.' +
              (aaNotes ? ` ${aaNotes}` : ''),
          });
          return;
        }
      }

      // Route other document types through existing pipeline
      let blob: Blob;
      // NAVMC 10132: which path the fill took and what the signed file
      // refused, handed back by the pipeline so the toast below can say.
      let navmc10132Report: Navmc10132ExportReport | null = null;

      if (format === 'pdf') {
        // E.3 (M-5216.5 9-1): a same-page endorsement with the letter
        // attached exports as that letter with the endorsement placed,
        // the same render the preview showed.
        const { hostBytes, blockCtx } = await resolveSamePageRender(
          { formData, vias, references, enclosures, copyTos, paragraphs, distList },
          resolveSamePageHost,
        );
        if (hostBytes) {
          const { renderSamePageWithHost, describePlacement } = await import('@/lib/same-page-host');
          const endorsed = await renderSamePageWithHost(blockCtx, generatePdfForDocType, hostBytes);
          blob = new Blob([new Uint8Array(endorsed.bytes)], { type: 'application/pdf' });
          toast?.({
            title: endorsed.placement.status === 'fits' ? 'Same-page endorsement placed' : 'Exported as a new-page endorsement',
            description: describePlacement(endorsed.placement),
          });
        } else {
          const rendered = secnavCountedBlob ?? await generatePdfForDocType({
            formData, vias, references, enclosures, copyTos, paragraphs, distList,
            mode: 'export',
            onNavmc10132Report: (report) => { navmc10132Report = report; },
          });
          // A type switch keeps formData.signatureFields while the NAVMC 11106's
          // editors are hidden. Its signature blocks are the form's own.
          // The DD 1561 likewise: blocks 9b and 15d are its own /Sig fields.
          blob = SKIPS_LETTER_PASSES.has(formData.documentType) ? rendered : await applySignatureFields(rendered);
        }
      } else {
        // E.5 in Word. Written from scratch, the two halves go into one
        // document with Figure 9-1's rule between them. Onto an
        // attached letter, Word takes no PDF host, so the endorsement
        // exports as a page of its own, and the toast says which.
        if (isSamePageEndorsement(formData) && formData.samePageEndorsement) {
          const attached = formData.samePageHost ? await resolveSamePageHost?.() : null;
          if (attached) {
            const { endorsementContext } = await import('@/lib/same-page-composite');
            const { generateDocxBlob } = await import('@/lib/docx-generator');
            const block = endorsementContext({ formData, vias, references, enclosures, copyTos, paragraphs, distList });
            blob = await generateDocxBlob(block.formData, block.vias, block.references, block.enclosures, block.copyTos, block.paragraphs, block.distList);
            toast?.({
              title: 'Word carries the endorsement on a page of its own',
              description: 'The letter being endorsed is a PDF, which Word does not take as a host. The PDF export composes the two.',
            });
          } else {
            const { generateSamePageCompositeDocxBlob } = await import('@/lib/docx-generator');
            blob = await generateSamePageCompositeDocxBlob({ formData, vias, references, enclosures, copyTos, paragraphs, distList });
          }
        } else {
        const features = DOCUMENT_TYPES[formData.documentType]?.features;
        const paragraphsToRender = features?.isDirective
          ? mergeAdminSubsections(paragraphs, formData.adminSubsections)
          : paragraphs;

        const { generateDocxBlob } = await import('@/lib/docx-generator');
        blob = await generateDocxBlob(formData, vias, references, enclosures, copyTos, paragraphsToRender, distList);
        }
      }

      // ENC: merge bound enclosure files into the export (PDF only; the
      // panel states DOCX exports exclude them). Numbers derive from
      // row position - computeMergeItems is the single source.
      if (format === 'pdf' && !SKIPS_LETTER_PASSES.has(formData.documentType) && enclosureRows && enclosureFiles) {
        const { mergeAttachmentsIntoPdf, computeMergeItems } = await import('@/lib/enclosure-attachments');
        const startingNumber = parseInt(formData.startingEnclosureNumber || '1', 10);
        const items = computeMergeItems(enclosureRows, enclosureFiles, startingNumber);
        if (items.length > 0) {
          const cls = getClassification(formData);
          const mergedBytes = await mergeAttachmentsIntoPdf(await blob.arrayBuffer(), items, {
            coverPages: attachmentCoverPages ?? false,
            bannerText: cls.enabled ? bannerText(cls) : undefined,
          });
          blob = new Blob([new Uint8Array(mergedBytes)], { type: 'application/pdf' });
        }
      }

      // Title, author (the signer), subject and keywords on the file
      // itself, for whoever files it. See src/lib/document-properties.ts.
      // Best effort: a file the stamp cannot open still goes out as built.
      if (!KEEPS_OWN_PROPERTIES.has(formData.documentType)) {
        try {
          const props = documentProperties(formData);
          blob = format === 'pdf'
            ? new Blob([new Uint8Array(await applyPdfProperties(await blob.arrayBuffer(), props))], { type: 'application/pdf' })
            : await applyDocxProperties(blob, props);
        } catch (err) {
          console.warn('File properties were not written:', err);
        }
      }

      deliver(blob, format);

      // NAVMC 10132 needs no branch of its own above. It is a plain
      // AcroForm, so PIPELINE_MAP.navmc10132 already returns the OFFICIAL
      // blank filled and still editable - unlike the XFA forms, where the
      // pipeline returns a flattened redraw and the official form has to be
      // fetched on a separate path. Routing it through the standard path
      // keeps the signature-field pass and the enclosure merge, both of
      // which are safe on an AcroForm. Only the note differs, and the note
      // is written from the pipeline's REPORT (audit P6-5): a fill failure
      // now throws out of the pipeline into the catch below, so this branch
      // never describes a notice page as the filled form, and a field the
      // signed file refused to take is named here rather than left in the
      // console.
      if (format === 'pdf' && formData.documentType === 'navmc10132') {
        // Assigned inside the pipeline callback, which TypeScript's flow
        // analysis does not follow, hence the widening cast.
        const report = navmc10132Report as Navmc10132ExportReport | null;
        if (report?.path === 'incremental') {
          const refused = report.refused;
          toast?.({
            title: refused.length > 0 ? 'Signed Form Exported, With Fields Not Written' : 'Signed Form Exported',
            description:
              'This pass was written into the signed NAVMC 10132 you loaded, so its existing CAC '
              + 'signatures stay valid. '
              + (refused.length > 0
                ? `${refused.length} field${refused.length === 1 ? '' : 's'} could not be written `
                  + 'because a signature has closed them or the form does not carry them: '
                  + `${refused.join('; ')}. The file keeps its own values there.`
                : 'The remaining signature blocks are left open for a CAC signature.'),
          });
        } else {
          toast?.({
            title: 'Official Form Exported',
            description:
              (report?.baseMissing
                ? 'The signed file this document was loaded from is not in this browser, so the '
                  + 'bundled blank was filled instead; it carries none of the earlier signatures. '
                : '')
              + 'This is the official NAVMC 10132, filled and still editable in Adobe Acrobat or Reader. '
              + 'The seven signature blocks are left open so items 9 and 16 take a CAC signature. '
              + "Adobe's usage-rights signature was removed - it goes void the moment the file changes, "
              + 'and an invalid signature reads as tampering. Filling and signing are unaffected.',
          });
        }
      }
      // NAVMC 10922: the fillable rebuild (owner decision 2026-11-20). The
      // CUI line reports the FORM'S OWN artwork - the app adds no markings
      // (spec constraint 5; the form carries "CUI (when filled in)" / PRVCY
      // in its template, and the rebuild reproduces it).
      if (format === 'pdf' && formData.documentType === 'navmc10922') {
        toast?.({
          title: 'Fillable Form Exported',
          description:
            'This is a fillable rebuild of the NAVMC 10922, not the official XFA file. It opens and stays '
            + 'editable in any PDF viewer (Adobe, Edge, Chrome), so boxes and text can be adjusted before '
            + 'printing. Section 8 is left blank for the approving authority, and the three signature '
            + 'blocks are open for a CAC signature. The form\'s own artwork marks it CUI (when filled in) - '
            + 'handle the filled file accordingly.',
        });
      }
      if (format === 'pdf' && formData.documentType === 'navmc11106') {
        toast?.({
          title: 'Official Form Exported',
          description:
            'This is the NAVMC 11106 in plain fillable format, with EDIPI in block 4. It contains '
            + 'Privacy Act information, so handle the file accordingly. A commander completes Part D, '
            + 'and both signature blocks are open for a CAC signature. After approval, upload it to the '
            + 'OMPF Field Folder and keep a local copy (MARADMIN 015/20 par 4.b.3).',
        });
      }
      if (format === 'pdf' && formData.documentType === 'dd1561') {
        const { dd1561ContinuationRows } = await import('@/lib/dd1561-export');
        const extra = dd1561ContinuationRows(formData).length;
        toast?.({
          title: 'Official Form Exported',
          description:
            'This is the fillable DD 1561, still editable in any PDF viewer (Adobe, Edge, Chrome). Both '
            + 'signature blocks are left blank for a CAC signature: the member signs 9b and the certifying '
            + 'official signs 15d.'
            + (extra > 0
              ? ` Block 10 holds three rows, so a continuation page with the other ${extra} `
                + `row${extra === 1 ? '' : 's'} is attached behind the form.`
              : ''),
        });
      }
    } catch (error) {
      console.error(`Error generating ${format.toUpperCase()}:`, error);
      toast?.({
        title: `${format.toUpperCase()} export failed`,
        description:
          (formData.documentType === 'navmc10132' || formData.documentType === 'navmc11106' || formData.documentType === 'dd1561')
            && error instanceof Error && error.message
            ? `Nothing was downloaded. ${error.message}`
            : 'The document did not render. The browser console carries the detail.',
      });
    }
  };

  return { generateDocument };
}
