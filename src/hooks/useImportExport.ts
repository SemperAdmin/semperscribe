'use client';

import { stripCitationPrefix, stripCitationPrefixes } from '@/lib/citation-prefix';
import { newRow } from '@/lib/enclosure-rows';
import { useCallback } from 'react';
import { FormData, ParagraphData, ValidationState } from '@/types';
import { generateShareableUrl, generateEncryptedShareUrl, copyToClipboard, ShareableState } from '@/lib/url-state';
import type { ShareLinkOptions } from '@/components/ShareLinkDialog';
import { generateFullMessage, validateAMHSMessage } from '@/services/amhs/amhsFormatter';
import { getBasePath } from '@/lib/path-utils';
import { findLetterById } from '@/lib/storage-utils';
import { validateSSIC, validateSubject, validateFromTo } from '@/lib/validation-utils';
import { migrateLegacySamePage } from '@/lib/same-page-composite';
import { debugUserAction } from '@/lib/console-utils';
import { createNLDPFile, generateNLDPFilename } from '@/lib/nldp-utils';
import type { NLDPLifecycle } from '@/lib/nldp-format';
import { clearedForExport } from '@/lib/export-gate';
import { useVolumeStore } from '@/store/volumeStore';
import { VolumeSchema } from '@/lib/schemas/volume-schema';

interface ImportExportDeps {
  formData: FormData;
  setFormData: React.Dispatch<React.SetStateAction<FormData>>;
  paragraphs: ParagraphData[];
  setParagraphs: React.Dispatch<React.SetStateAction<ParagraphData[]>>;
  vias: string[];
  setVias: React.Dispatch<React.SetStateAction<string[]>>;
  references: string[];
  setReferences: React.Dispatch<React.SetStateAction<string[]>>;
  enclosures: string[];
  setEnclosures: React.Dispatch<React.SetStateAction<string[]>>;
  copyTos: string[];
  setCopyTos: React.Dispatch<React.SetStateAction<string[]>>;
  distList: string[];
  setDistList: React.Dispatch<React.SetStateAction<string[]>>;
  setFormKey: React.Dispatch<React.SetStateAction<number>>;
  setValidation: React.Dispatch<React.SetStateAction<ValidationState>>;
  savedLetters: any[];
  /** R1: comments travel on the share link. */
  comments?: import('@/lib/review-comments').ReviewComment[];
  /** ENC: imported documents carrying file bindings hydrate through
   * this (drafts, recovery). Absent on .nldp and share links. */
  onEnclosureBindings?: (bindings: { key: string; title: string; fileId?: string }[]) => void;
  /**
   * P6-9: builds the app's blank document from the one being replaced
   * (its document type and letterhead carry; nothing else does). When
   * given, an import REPLACES the document: stale keys of the previous
   * one - signatureFields, samePageHost, the NAVMC 10132 base id and
   * load report, stage - never reach the new one. Absent, the legacy
   * merge-over-previous behaviour stands.
   */
  blankFormData?: (previous: FormData) => FormData;
  toast: (opts: { title: string; description: string; variant?: 'default' | 'destructive' }) => void;
}

/**
 * Hook for import, export, share, and AMHS clipboard operations.
 */
export function useImportExport(deps: ImportExportDeps) {
  const {
    formData, setFormData,
    paragraphs, setParagraphs,
    vias, setVias,
    references, setReferences,
    enclosures, setEnclosures,
    copyTos, setCopyTos,
    distList, setDistList,
    setFormKey, setValidation,
    savedLetters, toast, comments, onEnclosureBindings, blankFormData,
  } = deps;

  const handleImport = useCallback((inputData: any) => {
    try {
      const data = inputData.data ? inputData.data : inputData;
      let formDataToMerge = data.formData || data;

      // Canonical NLDP files carry list items as {text, order} objects;
      // the editor state uses plain strings. Accept both shapes.
      const toStrings = (arr: unknown): string[] | null =>
        Array.isArray(arr)
          ? arr.map((item: any) =>
              typeof item === 'string' ? item
              : item && typeof item.text === 'string' ? item.text
              : ''
            )
          : null;

      if (formDataToMerge.type && !formDataToMerge.documentType) {
        formDataToMerge.documentType = formDataToMerge.type.toLowerCase();
      }
      if (formDataToMerge.subject && !formDataToMerge.subj) {
        formDataToMerge.subj = formDataToMerge.subject;
      }

      if (formDataToMerge.documentType === 'moa' || formDataToMerge.documentType === 'mou') {
        const defaultMoaData = {
          activityA: '',
          activityB: '',
          seniorSigner: { name: '', title: '', activity: '', date: '' },
          juniorSigner: { name: '', title: '', activity: '', date: '' },
          activityAHeader: {},
          activityBHeader: {},
        };

        formDataToMerge.moaData = {
          ...defaultMoaData,
          ...(formDataToMerge.moaData || {}),
          seniorSigner: { ...defaultMoaData.seniorSigner, ...(formDataToMerge.moaData?.seniorSigner || {}) },
          juniorSigner: { ...defaultMoaData.juniorSigner, ...(formDataToMerge.moaData?.juniorSigner || {}) },
          activityAHeader: { ...(formDataToMerge.moaData?.activityAHeader || {}) },
          activityBHeader: { ...(formDataToMerge.moaData?.activityBHeader || {}) },
        };
      }

      // E.5: a same-page endorsement saved before the two-half model
      // kept the endorsement in the main fields. Move them into the
      // endorsement part so the main sections become the letter.
      let incomingParagraphs = data.paragraphs as ParagraphData[] | undefined;
      let incomingVias = data.vias ? toStrings(data.vias)! : undefined;
      let incomingReferences = data.references ? toStrings(data.references)! : undefined;
      let incomingEnclosures = data.enclosures ? toStrings(data.enclosures)! : undefined;
      let incomingCopyTos = data.copyTos ? toStrings(data.copyTos)! : undefined;
      const migrated = migrateLegacySamePage(formDataToMerge as FormData, {
        vias: incomingVias ?? [], references: incomingReferences ?? [], enclosures: incomingEnclosures ?? [],
        copyTos: incomingCopyTos ?? [], paragraphs: incomingParagraphs ?? [],
      });
      if (migrated) {
        formDataToMerge = migrated.formData;
        incomingParagraphs = migrated.paragraphs;
        incomingVias = migrated.vias;
        incomingReferences = migrated.references;
        incomingEnclosures = migrated.enclosures;
        incomingCopyTos = migrated.copyTos;
      }

      // P6-9: start from the blank default, not the previous document.
      setFormData(prev => ({ ...(blankFormData ? blankFormData(prev) : prev), ...formDataToMerge }));

      // An import replaces the document, so a list it leaves out (most form
      // templates carry none) is blank, never the previous document's.
      setParagraphs(incomingParagraphs ?? [{ id: 1, level: 1, content: '', acronymError: '' }]);
      setVias(incomingVias ?? ['']);
      // A hand-typed "(a) " or "Encl (1) " in a loaded or imported list
      // would print twice beside the app's own lettering. Every load path
      // (file, draft, template, share link, Word/PDF import) lands here.
      setReferences(stripCitationPrefixes(incomingReferences ?? ['']));
      setEnclosures(stripCitationPrefixes(incomingEnclosures ?? ['']));
      setCopyTos(incomingCopyTos ?? ['']);
      // Canonical exports tuck distList inside formData; the ad-hoc
      // legacy shape carried it at the data level. Accept both.
      const distListIn = data.distList ?? formDataToMerge.distList;
      setDistList(toStrings(distListIn) ?? ['']);
      if ('distList' in formDataToMerge) delete formDataToMerge.distList;
      // ENC: bindings override the plain title reconcile above.
      if (data.enclosureBindings && onEnclosureBindings) {
        onEnclosureBindings(data.enclosureBindings.map((b: { title?: unknown }) =>
          typeof b?.title === 'string' ? { ...b, title: stripCitationPrefix(b.title) } : b));
      } else if (onEnclosureBindings) {
        // A template or .nldp carries titles only. Without this, the files
        // of the document being replaced stayed attached by position and
        // went out inside the new one.
        onEnclosureBindings(stripCitationPrefixes(incomingEnclosures ?? []).map((title) => newRow(title)));
      }

      // 1.2: Volume travels as its own payload (see nldp-format.ts) since
      // it is authored through useVolumeStore, not the fields merged
      // above. Validate before writing so a malformed payload never
      // clobbers the live document.
      if (data.volume) {
        try {
          const parsedVolume = VolumeSchema.parse(data.volume);
          useVolumeStore.getState().loadDoc(parsedVolume);
        } catch (error) {
          console.error('Volume import failed validation', error);
        }
      }

      if (formDataToMerge.ssic) setValidation(prev => ({ ...prev, ssic: validateSSIC(formDataToMerge.ssic) }));
      if (formDataToMerge.subj) setValidation(prev => ({ ...prev, subj: validateSubject(formDataToMerge.subj) }));
      if (formDataToMerge.from) setValidation(prev => ({ ...prev, from: validateFromTo(formDataToMerge.from) }));
      if (formDataToMerge.to) setValidation(prev => ({ ...prev, to: validateFromTo(formDataToMerge.to) }));

      setFormKey(prev => prev + 1);
      debugUserAction('Import Data', { source: 'File/Template' });
    } catch (error) {
      console.error('Import failed', error);
      alert('Failed to import data structure.');
    }
  }, [setFormData, setParagraphs, setVias, setReferences, setEnclosures, setCopyTos, setDistList, setFormKey, setValidation, onEnclosureBindings, blankFormData]);

  const handleLoadDraft = useCallback((id: string) => {
    const letter = findLetterById(id, savedLetters);
    if (letter) handleImport(letter);
  }, [savedLetters, handleImport]);

  const handleLoadTemplateUrl = useCallback(async (url: string) => {
    try {
      const basePath = getBasePath();
      const fullUrl = url.startsWith('/') ? `${basePath}${url}` : url;
      const res = await fetch(fullUrl);
      if (!res.ok) throw new Error(`Failed to load template: ${res.statusText}`);
      const data = await res.json();
      // Header preservation: a template with no letterhead of its own ships
      // empty line fields. Drop the empty ones so the merge keeps the unit the
      // user already selected instead of blanking it. A template that carries
      // its own letterhead keeps its non-empty values and applies them.
      const inner = data?.data ?? data;
      const fd = inner?.formData ?? inner;
      if (fd && typeof fd === 'object') {
        for (const k of ['line1', 'line1b', 'line2', 'line3', 'headingLines']) {
          const v = fd[k];
          if (v == null || v === '' || (Array.isArray(v) && v.length === 0)) delete fd[k];
        }
      }
      handleImport(data);
      debugUserAction('Load Template', { url: fullUrl });
    } catch (error) {
      console.error('Template load failed', error);
      alert('Failed to load template. Please try again.');
    }
  }, [handleImport]);

  // Canonical NLDP export (lib/nldp-utils.ts). The previous ad-hoc
  // shape (packageId / formatVersion "1.0.0") bypassed the spec module
  // entirely; the module is the specification, so the app now emits it.
  // The lifecycle is chosen in ExportNLDPDialog and asserted by the
  // drafter. Defaulting to 'draft' keeps a caller that supplies nothing
  // on the safe side: understating status never publishes a draft as
  // policy, overstating it does.
  const handleExportNldp = useCallback(async (status: NLDPLifecycle = 'draft') => {
    // The data package carries the whole letter: the same scan and the same
    // prompt as a PDF, by the owner's ruling of 2026-10-21 (a warning, never
    // a block; the user owns what they type).
    if (!(await clearedForExport({ formData, vias, references, enclosures, copyTos, paragraphs, distList }))) return;
    const nldpFile = await createNLDPFile(
      // distList is app-local UI state, not part of the NLDP contract;
      // it rides inside formData-adjacent app exports only.
      { ...formData, distList },
      vias,
      references,
      enclosures,
      copyTos,
      paragraphs,
      {
        package: {
          title: formData.subj || 'Untitled Package',
          description: 'Exported from Naval Letter Formatter',
        },
        status,
        // 1.2: Volume is authored through its own store, not the letter
        // fields above - carry it through as data.volume.
        ...(formData.documentType === 'volume'
          ? { volumeDoc: useVolumeStore.getState().doc }
          : {}),
      }
    );

    const blob = new Blob([JSON.stringify(nldpFile, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = generateNLDPFilename(formData, {});
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    debugUserAction('Export Data', { format: 'nldp', status });
  }, [formData, vias, references, enclosures, copyTos, distList, paragraphs]);

  // P1.1 (DONDOCS_PARITY_PLAN): password-encrypted links by default,
  // legacy unprotected format behind an explicit opt-out.
  const handleShareLink = useCallback(async (options: ShareLinkOptions = {}) => {
    if (!formData.documentType) {
      toast({ title: "No Document", description: "Please select a document type first.", variant: "destructive" });
      return;
    }

    // P2-1: the same sensitive-data gate every download path runs, before
    // the link (plain or encrypted) is built.
    if (!(await clearedForExport({ formData, vias, references, enclosures, copyTos, paragraphs, distList }))) return;

    const state: ShareableState = { formData, paragraphs, references, enclosures, vias, copyTos, distList, version: 1 };
    // R1: carry review comments so the reviewer's notes reach the drafter.
    if (comments && comments.length > 0) state.comments = comments;
    if (options.password && options.expiresDays) {
      state.expires = new Date(Date.now() + options.expiresDays * 24 * 60 * 60 * 1000).toISOString();
    }

    const { url, isLong, wrapRisk, error } = options.password
      ? await generateEncryptedShareUrl(state, options.password)
      : generateShareableUrl(state);

    if (error && !url) {
      toast({ title: "Failed to Generate Link", description: error, variant: "destructive" });
      return;
    }

    const success = await copyToClipboard(url);
    if (success) {
      // A cut link decodes to nothing and the recipient sees an empty
      // document, so the warning comes at the length mail and chat apps
      // start cutting, not only at the browser cap.
      const lengthNote = isLong
        ? " Note: This link is very long and may not work in all applications."
        : wrapRisk
          ? " This link is long enough for mail and chat apps to cut it. If the recipient sees an empty document, send the .nldp file instead."
          : "";
      toast({
        title: "Link Copied!",
        description: options.password
          ? `Encrypted link copied. Share the password through a separate channel.${lengthNote}`
          : `Unprotected link copied. Anyone with this link can view and edit the document.${lengthNote}`,
      });
    } else {
      toast({ title: "Copy Failed", description: "Could not copy to clipboard. Please try again.", variant: "destructive" });
    }
  }, [formData, paragraphs, references, enclosures, vias, copyTos, distList, comments, toast]);

  // P6-10: the copy is awaited and the toast follows the result. The
  // previous version fired "Copied" on an unawaited clipboard write, so a
  // denied clipboard (insecure context, permission) still read as done.
  const handleCopyAMHS = useCallback(async () => {
    const validation = validateAMHSMessage(formData, formData.amhsReferences || []);
    if (!validation.isValid) {
      toast({ title: "Validation Failed", description: validation.errors.join('. '), variant: "destructive" });
      return;
    }

    const message = generateFullMessage(formData, formData.amhsReferences || [], formData.amhsPocs || []);
    if (!(await clearedForExport({ formData, message }))) return;
    const copied = await copyToClipboard(message);
    if (copied) {
      toast({ title: "Copied to Clipboard", description: "Message text is ready to paste into AMHS." });
    } else {
      toast({ title: "Copy Failed", description: "Could not copy the message to the clipboard. Use Export AMHS to download it instead.", variant: "destructive" });
    }
  }, [formData, toast]);

  const handleExportAMHS = useCallback(async () => {
    const validation = validateAMHSMessage(formData, formData.amhsReferences || []);
    if (!validation.isValid) {
      toast({ title: "Validation Failed", description: validation.errors.join('. '), variant: "destructive" });
      return;
    }

    const message = generateFullMessage(formData, formData.amhsReferences || [], formData.amhsPocs || []);
    if (!(await clearedForExport({ formData, message }))) return;
    const blob = new Blob([message], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const msgType = formData.amhsMessageType || 'MSG';
    a.download = `SEMPERADMIN_${msgType}_${dateStr}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [formData, toast]);

  return {
    handleImport,
    handleLoadDraft,
    handleLoadTemplateUrl,
    handleExportNldp,
    handleShareLink,
    handleCopyAMHS,
    handleExportAMHS,
  };
}
