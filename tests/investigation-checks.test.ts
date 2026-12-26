import { describe, it, expect } from 'vitest';
import { runInvestigationValidators } from '@/lib/investigation-checks';
import { runLetterValidators } from '@/lib/letter-validators';
import { InvestigationReportTemplate } from '@/lib/templates/investigations';
import type { InvestigationReport } from '@/lib/investigation-report';
import type { FormData } from '@/types';

const starter = InvestigationReportTemplate.defaultData;
const clean: InvestigationReport = starter.investigationReport;
const form = (over: Partial<InvestigationReport> = {}) =>
  ({ ...starter, investigationReport: { ...clean, ...over } }) as unknown as FormData;
const ids = (over: Partial<InvestigationReport> = {}) =>
  runInvestigationValidators(form(over)).map((i) => `${i.severity}:${i.id.replace('investigation-', '')}`);
const finding = (text: string, enclosureIds = ['encl-statement', 'encl-photo']) => [{ id: 'x', text, enclosureIds }];

describe('investigation report checks', () => {
  it('passes the starter report, and the general letter rules pass it too', () => {
    expect(ids()).toEqual([]);
    const issues = runLetterValidators(form(), [], starter.references, [], { enclosures: starter.enclosures });
    expect(issues.filter((i) => i.severity !== 'warn')).toEqual([]);
  });

  it('never blocks export', () => {
    const all = runInvestigationValidators(form({ enclosures: [], findings: finding('A.', []), opinions: [{ id: 'o', text: 'B', findingIds: [] }], preliminaryStatement: [] }));
    expect(all.length).toBeGreaterThan(3);
    expect(all.every((i) => i.severity !== 'block')).toBe(true);
  });

  it.each<[string, Partial<InvestigationReport>]>([
    ['fail:finding-uncited-x', { findings: finding('The gate was open.', []) }],
    ['fail:opinion-uncited-o', { opinions: [{ id: 'o', text: 'It was safe.', findingIds: [] }] }],
    ['fail:appointing-order', { enclosures: clean.enclosures.slice(1) }],
    ['fail:recommendations', { recommendationsRequested: false }],
    ['fail:lod', { incidentType: 'line-of-duty' }],
    ['warn:lod-death', { deathCase: true }],
    ['warn:finding-facts-x', { findings: finding('The gate was open. The guard was absent.') }],
    ['warn:encl-uncited-encl-photo', { findings: finding('The gate was open.', ['encl-statement']) }],
    ['warn:typed-number', { findings: finding('The gate was open per encl (3).') }],
    ['warn:encl-restricted-encl-photo', { enclosures: clean.enclosures.map((e) => (e.id === 'encl-photo' ? { ...e, title: 'NCIS report of investigation' } : e)) }],
    ['warn:polygraph', { findings: finding('Sgt Sample refused a polygraph.') }],
    ['warn:ssn', { findings: finding('The number was 123-45-6789.') }],
    ['warn:preliminary-statement', { preliminaryStatement: [] }],
  ])('reports %s', (expected, over) => {
    expect(ids(over)).toContain(expected);
  });

  it('does not read a rank or initial as a second fact', () => {
    expect(ids({ findings: finding('Sgt. S. A. Marine left the gate at 0800.') })).toEqual([]);
  });

  it('is silent on every other type', () => {
    expect(runInvestigationValidators({ documentType: 'basic' } as FormData)).toEqual([]);
  });
});
