/**
 * Investigation report model (JAGINST 5800.7G, 0208 and Appendix A-2-e).
 *
 * Links between paragraphs are ids. Numbers are computed here, at render
 * time, and never stored, so nothing goes stale when the order changes.
 * Pure: no React, no PDF or Word dependency.
 */
import type { FormData, ParagraphData } from '@/types';
import { newRow, type EnclosureRow } from '@/lib/enclosure-rows';

export const INVESTIGATION_REPORT_TYPE = 'investigation-report';

export type EnclosureKind = 'appointing-order' | 'statement' | 'document' | 'photo' | 'physical' | 'other';
export type LodDetermination = 'ild-not-misconduct' | 'nild-not-misconduct' | 'nild-misconduct';

export interface ReportEnclosure { id: string; title: string; kind: EnclosureKind }
export interface CitedParagraph { id: string; text: string; enclosureIds: string[] }
export interface Opinion { id: string; text: string; findingIds: string[] }
export interface Recommendation { id: string; text: string }

export interface InvestigationReport {
  incidentType: 'general' | 'line-of-duty';
  deathCase: boolean;
  recommendationsRequested: boolean;
  preliminaryStatement: CitedParagraph[];
  enclosures: ReportEnclosure[];
  findings: CitedParagraph[];
  opinions: Opinion[];
  recommendations: Recommendation[];
  lineOfDuty?: { determination: LodDetermination | ''; findingIds: string[] };
  checklist: Record<string, 'done' | 'not-applicable'>;
}

export type CitedSection = 'preliminaryStatement' | 'findings';

export const SECTION_HEADINGS = {
  preliminaryStatement: 'Preliminary Statement',
  findings: 'Findings of Fact',
  opinions: 'Opinions',
  recommendations: 'Recommendations',
} as const;

/** The only combinations 0217b allows. */
export const LOD_COMBINATIONS: readonly { value: LodDetermination; label: string }[] = [
  { value: 'ild-not-misconduct', label: 'in line of duty and not due to the member\'s own misconduct' },
  { value: 'nild-not-misconduct', label: 'not in line of duty and not due to the member\'s own misconduct' },
  { value: 'nild-misconduct', label: 'not in line of duty and due to the member\'s own misconduct' },
];

export function newReportId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function emptyReport(): InvestigationReport {
  return {
    incidentType: 'general',
    deathCase: false,
    recommendationsRequested: false,
    preliminaryStatement: [{ id: newReportId('ps'), text: '', enclosureIds: [] }],
    enclosures: [{ id: newReportId('encl'), title: 'Appointing order', kind: 'appointing-order' }],
    findings: [{ id: newReportId('ff'), text: '', enclosureIds: [] }],
    opinions: [{ id: newReportId('op'), text: '', findingIds: [] }],
    recommendations: [],
    checklist: {},
  };
}

/** The stored report with every missing list filled in. Imported files are not trusted to be whole. */
export function reportOf(formData: Record<string, unknown>): InvestigationReport {
  const raw = (formData.investigationReport ?? {}) as Partial<InvestigationReport>;
  const list = <T,>(value: T[] | undefined): T[] => (Array.isArray(value) ? value : []);
  return {
    incidentType: raw.incidentType === 'line-of-duty' ? 'line-of-duty' : 'general',
    deathCase: raw.deathCase === true,
    recommendationsRequested: raw.recommendationsRequested === true,
    preliminaryStatement: list(raw.preliminaryStatement).map((p) => ({ ...p, text: p.text ?? '', enclosureIds: list(p.enclosureIds) })),
    enclosures: list(raw.enclosures),
    findings: list(raw.findings).map((p) => ({ ...p, text: p.text ?? '', enclosureIds: list(p.enclosureIds) })),
    opinions: list(raw.opinions).map((p) => ({ ...p, text: p.text ?? '', findingIds: list(p.findingIds) })),
    recommendations: list(raw.recommendations).map((p) => ({ ...p, text: p.text ?? '' })),
    lineOfDuty: raw.lineOfDuty ? { ...raw.lineOfDuty, findingIds: list(raw.lineOfDuty.findingIds) } : undefined,
    checklist: raw.checklist ?? {},
  };
}

/** The line of duty step applies to LOD incidents and to every death case (0212b). */
export function lodApplies(report: InvestigationReport): boolean {
  return report.incidentType === 'line-of-duty' || report.deathCase;
}

/** A blank paragraph prints only when it already cites something. */
const prints = (text: string, links: readonly string[]) => text.trim() !== '' || links.length > 0;

/** Finding id to printed number. Blank findings hold no number. */
export function findingNumbers(report: InvestigationReport): Map<string, number> {
  const printed = report.findings.filter((f) => prints(f.text, f.enclosureIds));
  return new Map(printed.map((f, i) => [f.id, i + 1]));
}

/** Enclosure id to number: its position in the list. */
export function enclosureNumbers(report: InvestigationReport): Map<string, number> {
  return new Map(report.enclosures.map((e, i) => [e.id, i + 1]));
}

/** `[Encl (2)]`, `[Encls (2), (4)]`, `[FF (1), (6)]`, or '' with nothing to cite. */
export function formatCitation(kind: 'encl' | 'ff', ids: readonly string[], numbers: ReadonlyMap<string, number>): string {
  const cited = [...new Set(ids.map((id) => numbers.get(id)).filter((n): n is number => n !== undefined))].sort((a, b) => a - b);
  if (cited.length === 0) return '';
  const label = kind === 'ff' ? 'FF' : cited.length === 1 ? 'Encl' : 'Encls';
  return `[${label} ${cited.map((n) => `(${n})`).join(', ')}]`;
}

/**
 * Puts enclosures in the order they are first cited (0208g(1)). The
 * appointing order stays enclosure (1) and uncited enclosures go last.
 * Returns the same object when the order already holds.
 */
export function orderEnclosures(report: InvestigationReport): InvestigationReport {
  const firstCited = new Map<string, number>();
  for (const p of [...report.preliminaryStatement, ...report.findings]) {
    for (const id of p.enclosureIds) if (!firstCited.has(id)) firstCited.set(id, firstCited.size);
  }
  const appointing = report.enclosures.find((e) => e.kind === 'appointing-order');
  const rank = (e: ReportEnclosure) => (e === appointing ? -1 : firstCited.get(e.id) ?? Number.MAX_SAFE_INTEGER);
  const enclosures = [...report.enclosures].sort((a, b) => rank(a) - rank(b));
  return enclosures.every((e, i) => e === report.enclosures[i]) ? report : { ...report, enclosures };
}

/** The Add enclosures button: replaces one paragraph's links, adds new enclosures, and reorders. */
export function citeEnclosures(
  report: InvestigationReport,
  section: CitedSection,
  paragraphId: string,
  enclosureIds: readonly string[],
  added: readonly ReportEnclosure[] = [],
): InvestigationReport {
  const enclosures = [...report.enclosures, ...added];
  // List order, so the lowest number is always cited first.
  const linked = enclosures.filter((e) => enclosureIds.includes(e.id) || added.includes(e)).map((e) => e.id);
  return orderEnclosures({
    ...report,
    enclosures,
    [section]: report[section].map((p) => (p.id === paragraphId ? { ...p, enclosureIds: linked } : p)),
  });
}

/** Where an enclosure is cited, in the words the delete prompt shows. */
export function enclosureCiters(report: InvestigationReport, id: string): string[] {
  const numbers = findingNumbers(report);
  return [
    ...report.preliminaryStatement.flatMap((p, i) => (p.enclosureIds.includes(id) ? [`preliminary statement paragraph ${i + 1}`] : [])),
    ...report.findings.flatMap((f) => (f.enclosureIds.includes(id) ? [`finding of fact ${numbers.get(f.id)}`] : [])),
  ];
}

/** Where a finding is cited, in the words the delete prompt shows. */
export function findingCiters(report: InvestigationReport, id: string): string[] {
  return [
    ...report.opinions.flatMap((o, i) => (o.findingIds.includes(id) ? [`opinion ${i + 1}`] : [])),
    ...(report.lineOfDuty?.findingIds.includes(id) ? ['the line of duty opinion'] : []),
  ];
}

export function deleteEnclosure(report: InvestigationReport, id: string): InvestigationReport {
  const unlink = (p: CitedParagraph) => ({ ...p, enclosureIds: p.enclosureIds.filter((e) => e !== id) });
  return orderEnclosures({
    ...report,
    enclosures: report.enclosures.filter((e) => e.id !== id),
    preliminaryStatement: report.preliminaryStatement.map(unlink),
    findings: report.findings.map(unlink),
  });
}

export function deleteFinding(report: InvestigationReport, id: string): InvestigationReport {
  const keep = (ids: string[]) => ids.filter((f) => f !== id);
  return orderEnclosures({
    ...report,
    findings: report.findings.filter((f) => f.id !== id),
    opinions: report.opinions.map((o) => ({ ...o, findingIds: keep(o.findingIds) })),
    lineOfDuty: report.lineOfDuty && { ...report.lineOfDuty, findingIds: keep(report.lineOfDuty.findingIds) },
  });
}

/** How many paragraphs other than the edited one now print a different enclosure citation. */
export function renumberedCitations(before: InvestigationReport, after: InvestigationReport, editedId: string): number {
  const texts = (r: InvestigationReport) => {
    const numbers = enclosureNumbers(r);
    return new Map([...r.preliminaryStatement, ...r.findings].map((p) => [p.id, formatCitation('encl', p.enclosureIds, numbers)]));
  };
  const old = texts(before);
  return [...texts(after)].filter(([id, text]) => id !== editedId && old.has(id) && old.get(id) !== text).length;
}

export function lodOpinionText(report: InvestigationReport): string {
  const found = LOD_COMBINATIONS.find((c) => c.value === report.lineOfDuty?.determination);
  if (!found) return '';
  return `${report.deathCase ? 'The death occurred' : 'The injury or disease was incurred'} ${found.label}.`;
}

export const enclosureTitle = (e: ReportEnclosure) => e.title.trim() || 'Untitled enclosure';

/** The report as letter paragraphs and enclosure titles, for both renderers. */
export function projectReport(report: InvestigationReport): { paragraphs: ParagraphData[]; enclosures: string[] } {
  const encl = enclosureNumbers(report);
  const ff = findingNumbers(report);
  const paragraphs: ParagraphData[] = [];
  const add = (section: string, text: string, citation = '') => {
    const content = [text.trim(), citation].filter(Boolean).join(' ');
    if (content) paragraphs.push({ id: paragraphs.length + 1, level: 1, content, section });
  };
  for (const p of report.preliminaryStatement) add(SECTION_HEADINGS.preliminaryStatement, p.text, formatCitation('encl', p.enclosureIds, encl));
  for (const f of report.findings) add(SECTION_HEADINGS.findings, f.text, formatCitation('encl', f.enclosureIds, encl));
  for (const o of report.opinions) add(SECTION_HEADINGS.opinions, o.text, formatCitation('ff', o.findingIds, ff));
  if (lodApplies(report)) {
    const text = lodOpinionText(report);
    if (text) add(SECTION_HEADINGS.opinions, text, formatCitation('ff', report.lineOfDuty?.findingIds ?? [], ff));
  }
  for (const r of report.recommendations) add(SECTION_HEADINGS.recommendations, r.text);
  return { paragraphs, enclosures: report.enclosures.map(enclosureTitle) };
}

/** Any other document type passes through untouched. */
export function projectDocument<T extends { formData: FormData; paragraphs: ParagraphData[]; enclosures: string[] }>(doc: T): T {
  if (doc.formData.documentType !== INVESTIGATION_REPORT_TYPE) return doc;
  return { ...doc, ...projectReport(reportOf(doc.formData)) };
}

/**
 * The page's enclosure rows after a report edit. Row i belongs to
 * enclosure i of the report BEFORE the edit; each row, with its file,
 * follows its enclosure to the new position.
 */
export function alignRows(
  rows: readonly EnclosureRow[],
  before: InvestigationReport,
  after: InvestigationReport,
  newFileIds: ReadonlyMap<string, string> = new Map(),
): EnclosureRow[] {
  const byId = new Map(before.enclosures.map((e, i) => [e.id, rows[i]]));
  return after.enclosures.map((e) => {
    const title = enclosureTitle(e);
    const row = byId.get(e.id) ?? newRow(title);
    const fileId = newFileIds.get(e.id) ?? row.fileId;
    return row.title === title && row.fileId === fileId ? row : { ...row, title, fileId };
  });
}

/** Opening the report type over an existing document: its enclosures join the list with their files. */
export function reportFromRows(rows: readonly EnclosureRow[]): { report: InvestigationReport; rows: EnclosureRow[] } {
  const base = emptyReport();
  const kept = rows.filter((r) => r.title.trim() !== '' || r.fileId);
  const adopted = kept.map((r): ReportEnclosure => ({ id: newReportId('encl'), title: r.title, kind: 'document' }));
  const report = { ...base, enclosures: [...base.enclosures, ...adopted] };
  return { report, rows: [newRow(enclosureTitle(base.enclosures[0])), ...kept.map((r, i) => ({ ...r, title: enclosureTitle(adopted[i]) }))] };
}

/** Returning to a report after another type was open: rows are matched back by title. */
export function rowsForReport(rows: readonly EnclosureRow[], report: InvestigationReport): EnclosureRow[] {
  const pool = [...rows];
  return report.enclosures.map((e) => {
    const title = enclosureTitle(e);
    const at = pool.findIndex((r) => r.title === title);
    return at < 0 ? newRow(title) : pool.splice(at, 1)[0];
  });
}
