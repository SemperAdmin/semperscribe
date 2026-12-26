/**
 * The report lives in formData.investigationReport and the type's zod
 * schema leaves it out on purpose. These pin both halves of that choice:
 * no save path parses it away, and the header form never emits it, so it
 * can never write a stale copy over the report editor's own edits.
 */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { libLoadAll, libPut } from '@/lib/document-library';
import { loadSavedLetters, saveLetterToStorage } from '@/lib/storage-utils';
import { createNLDPFile, importNLDPFile } from '@/lib/nldp-utils';
import { InvestigationReportSchema } from '@/lib/schemas';
import { InvestigationReportTemplate } from '@/lib/templates/investigations';
import type { SavedLetter } from '@/types';

const form = InvestigationReportTemplate.defaultData;
const report = form.investigationReport;
const draft = { ...form, id: 'draft-1', savedAt: '2026-12-26T00:00:00.000Z' } as unknown as SavedLetter;
const reportIn = (value: unknown) => (value as { investigationReport?: unknown }).investigationReport;

beforeEach(() => localStorage.clear());

describe('investigation report persistence', () => {
  it('survives the document library', async () => {
    await libPut(draft);
    expect(reportIn((await libLoadAll()).find((l) => l.id === 'draft-1'))).toEqual(report);
  });

  it('survives the legacy localStorage drafts, which are parsed on read', () => {
    saveLetterToStorage(draft, []);
    expect(reportIn(loadSavedLetters()[0])).toEqual(report);
  });

  it('survives a data package', async () => {
    const file = await createNLDPFile(form, [], form.references, form.enclosures, [], []);
    const back = await importNLDPFile(JSON.stringify(file));
    expect(JSON.stringify(back)).toContain(JSON.stringify(report.findings[1].text));
    expect(reportIn(file.data.formData)).toEqual(report);
  });

  it('is never emitted by the header form', () => {
    const emitted = InvestigationReportSchema.partial().parse({ ...form, documentType: 'investigation-report' });
    expect('investigationReport' in emitted).toBe(false);
    expect(reportIn({ ...form, ...emitted })).toEqual(report);
  });
});
