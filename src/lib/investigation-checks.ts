/**
 * Investigation report checks (JAGINST 5800.7G, Chapter II). A no-op for
 * every other document type. None is a blocker: a draft always prints.
 */
import type { FormData } from '@/types';
import type { ValidationIssue } from '@/lib/letter-validators';
import { findingNumbers, INVESTIGATION_REPORT_TYPE, lodApplies, reportOf } from '@/lib/investigation-report';

/** Titles that suggest material 0207d, 0208g(2) or 0209f keeps out of a report. */
const RESTRICTED_TITLE = /\b(ncis|polygraph|safety (investigation|report|board)|nonpunitive|non-punitive)\b/i;
const TYPED_NUMBER = /\b(encl(osure)?s?|ff|findings? of fact)\.?\s*\(?\d+\)?/i;
const SSN = /\b\d{3}-\d{2}-\d{4}\b/;
/** Two sentences, or a semicolon. Initials and common abbreviations do not end a sentence. */
const TWO_FACTS = /;|[a-z0-9)]{3,}[.!?]\s+[A-Z]/;

export function runInvestigationValidators(formData: FormData): ValidationIssue[] {
  if (formData.documentType !== INVESTIGATION_REPORT_TYPE) return [];
  const report = reportOf(formData);
  const issues: ValidationIssue[] = [];
  const add = (severity: 'fail' | 'warn', id: string, section: string, rule: string, detail: string) =>
    issues.push({ id: `investigation-${id}`, severity, rule, citation: section, detail });
  const jagman = (section: string) => `JAGINST 5800.7G ${section}`;

  const ff = findingNumbers(report);
  const findings = report.findings.filter((f) => f.text.trim());
  const opinions = report.opinions.filter((o) => o.text.trim());
  const recommendations = report.recommendations.filter((r) => r.text.trim());

  for (const f of findings) {
    const n = ff.get(f.id);
    if (f.enclosureIds.length === 0) {
      add('fail', `finding-uncited-${f.id}`, jagman('0208d'), 'Every finding of fact cites at least one enclosure', `Finding of fact ${n} cites no enclosure. Use Add enclosures on that finding.`);
    }
    if (TWO_FACTS.test(f.text.trim())) {
      add('warn', `finding-facts-${f.id}`, jagman('0208d'), 'Each finding states one fact', `Finding of fact ${n} may state more than one fact. Split it if so.`);
    }
  }
  opinions.forEach((o, i) => {
    if (o.findingIds.length === 0) {
      add('fail', `opinion-uncited-${o.id}`, jagman('0208e'), 'Every opinion cites the findings that support it', `Opinion ${i + 1} cites no finding of fact. Use Add findings on that opinion.`);
    }
  });
  if (report.enclosures[0]?.kind !== 'appointing-order') {
    add('fail', 'appointing-order', jagman('0208g(1)'), 'Enclosure (1) is the appointing order', 'No enclosure is marked as the appointing order.');
  }
  if (recommendations.length > 0 && !report.recommendationsRequested) {
    add('fail', 'recommendations', jagman('0208f'), 'Recommendations are made only when the convening authority asks for them', 'The report has recommendations, but Setup says none were requested.');
  }
  const determined = lodApplies(report) && Boolean(report.lineOfDuty?.determination);
  if (report.incidentType === 'line-of-duty' && !determined) {
    add('fail', 'lod', jagman('0217b'), 'A line of duty report states one of the three permitted opinions', 'No line of duty opinion is selected.');
  } else if (report.deathCase && !determined) {
    add('warn', 'lod-death', jagman('0212b'), 'A death case needs a line of duty opinion', 'No line of duty opinion is selected.');
  }

  const cited = new Set([...report.preliminaryStatement, ...report.findings].flatMap((p) => p.enclosureIds));
  report.enclosures.forEach((e, i) => {
    if (e.kind !== 'appointing-order' && !cited.has(e.id)) {
      add('warn', `encl-uncited-${e.id}`, jagman('0208g(1)'), 'Enclosures are listed in the order they are cited', `Enclosure (${i + 1}) is never cited.`);
    }
    if (RESTRICTED_TITLE.test(e.title)) {
      add('warn', `encl-restricted-${e.id}`, jagman('0207d, 0208g(2), 0209f'), 'Some material may not be attached to a report', `Enclosure (${i + 1}) may be an NCIS report, polygraph material, a safety investigation statement or a nonpunitive letter. Confirm it may be attached.`);
    }
  });

  if (!report.preliminaryStatement.some((p) => p.text.trim())) {
    add('warn', 'preliminary-statement', jagman('0208c'), 'A report opens with a preliminary statement', 'The preliminary statement is empty.');
  }
  const text = [...report.preliminaryStatement, ...findings, ...opinions, ...recommendations].map((p) => p.text);
  if (text.some((t) => TYPED_NUMBER.test(t))) {
    add('warn', 'typed-number', 'SemperScribe', 'Citations are added with the buttons', 'An enclosure or finding number is typed in the text. Typed numbers do not renumber. Use Add enclosures or Add findings.');
  }
  if (text.some((t) => /polygraph/i.test(t) && /refus|declin/i.test(t))) {
    add('warn', 'polygraph', jagman('0208g(2)'), 'A refusal to take a polygraph is not mentioned', 'The text appears to mention a refusal to take a polygraph examination.');
  }
  if (text.some((t) => SSN.test(t))) {
    add('warn', 'ssn', jagman('0207e'), 'Social Security numbers stay out of reports', 'The text contains a number in Social Security number format.');
  }
  return issues;
}
