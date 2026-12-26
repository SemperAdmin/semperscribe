import { describe, it, expect } from 'vitest';
import {
  alignRows, citeEnclosures, deleteEnclosure, deleteFinding, emptyReport, enclosureCiters, findingCiters,
  formatCitation, orderEnclosures, projectDocument, projectReport, renumberedCitations, reportFromRows, reportOf,
  type InvestigationReport,
} from '@/lib/investigation-report';
import type { FormData } from '@/types';

/** Order (1), a statement (2) and a log (3), cited in that order by findings 1 and 2. */
function sample(over: Partial<InvestigationReport> = {}): InvestigationReport {
  return {
    ...emptyReport(),
    preliminaryStatement: [{ id: 'ps1', text: 'This completes the investigation.', enclosureIds: ['order'] }],
    enclosures: [
      { id: 'order', title: 'Appointing order', kind: 'appointing-order' },
      { id: 'stmt', title: 'Statement of Sgt Sample', kind: 'statement' },
      { id: 'log', title: 'Duty log', kind: 'document' },
    ],
    findings: [
      { id: 'f1', text: 'The vehicle left at 0800.', enclosureIds: ['stmt'] },
      { id: 'f2', text: 'The duty logged the return at 0930.', enclosureIds: ['log'] },
    ],
    opinions: [{ id: 'o1', text: 'The trip was authorized.', findingIds: ['f2', 'f1'] }],
    ...over,
  };
}

describe('citations', () => {
  const n = new Map([['a', 2], ['b', 4]]);
  it('formats one, several and none', () => {
    expect(formatCitation('encl', ['a'], n)).toBe('[Encl (2)]');
    expect(formatCitation('encl', ['b', 'a'], n)).toBe('[Encls (2), (4)]');
    expect(formatCitation('ff', ['a'], n)).toBe('[FF (2)]');
    expect(formatCitation('encl', [], n)).toBe('');
    expect(formatCitation('encl', ['gone'], n)).toBe('');
  });
});

describe('Add enclosures', () => {
  it('moves a new enclosure ahead of ones cited later, and says what renumbered', () => {
    const before = sample();
    const photo = { id: 'photo', title: 'Photograph of the gate', kind: 'photo' as const };
    const after = citeEnclosures(before, 'findings', 'f1', [], [photo]);
    // stmt lost its only citation, so it goes last.
    expect(after.enclosures.map((e) => e.id)).toEqual(['order', 'photo', 'log', 'stmt']);
    const both = citeEnclosures(before, 'findings', 'f1', ['stmt'], [photo]);
    expect(both.enclosures.map((e) => e.id)).toEqual(['order', 'stmt', 'photo', 'log']);
    expect(projectReport(both).paragraphs.map((p) => p.content)).toContain('The vehicle left at 0800. [Encls (2), (3)]');
    expect(renumberedCitations(before, both, 'f1')).toBe(1);
  });

  it('keeps the appointing order at (1) even when it is cited late', () => {
    const r = sample({ preliminaryStatement: [] });
    expect(citeEnclosures(r, 'findings', 'f2', ['log', 'order']).enclosures[0].id).toBe('order');
  });

  it('carries each file with its enclosure', () => {
    const before = sample();
    const rows = [{ key: 'k1', title: 'Appointing order' }, { key: 'k2', title: 'Statement of Sgt Sample', fileId: 'F-stmt' }, { key: 'k3', title: 'Duty log', fileId: 'F-log' }];
    const photo = { id: 'photo', title: 'Photo', kind: 'photo' as const };
    const after = citeEnclosures(before, 'preliminaryStatement', 'ps1', ['order'], [photo]);
    expect(alignRows(rows, before, after, new Map([['photo', 'F-photo']])).map((r) => [r.title, r.fileId])).toEqual([
      ['Appointing order', undefined], ['Photo', 'F-photo'], ['Statement of Sgt Sample', 'F-stmt'], ['Duty log', 'F-log'],
    ]);
  });

  it('returns the same object when the order already holds', () => {
    const r = sample();
    expect(orderEnclosures(r)).toBe(r);
  });
});

describe('delete', () => {
  it('names the citers, then removes the links', () => {
    const r = sample();
    expect(enclosureCiters(r, 'log')).toEqual(['finding of fact 2']);
    expect(deleteEnclosure(r, 'log').findings[1].enclosureIds).toEqual([]);
    expect(findingCiters(r, 'f1')).toEqual(['opinion 1']);
    expect(deleteFinding(r, 'f1').opinions[0].findingIds).toEqual(['f2']);
  });
});

describe('projection', () => {
  it('prints sections in order with computed citations', () => {
    expect(projectReport(sample()).paragraphs.map((p) => [p.section, p.content])).toEqual([
      ['Preliminary Statement', 'This completes the investigation. [Encl (1)]'],
      ['Findings of Fact', 'The vehicle left at 0800. [Encl (2)]'],
      ['Findings of Fact', 'The duty logged the return at 0930. [Encl (3)]'],
      ['Opinions', 'The trip was authorized. [FF (1), (2)]'],
    ]);
  });

  it('skips a blank finding without leaving a gap in the numbers', () => {
    const r = sample();
    r.findings.unshift({ id: 'blank', text: ' ', enclosureIds: [] });
    expect(projectReport(r).paragraphs.at(-1)!.content).toBe('The trip was authorized. [FF (1), (2)]');
  });

  it('prints the line of duty opinion only when the step applies', () => {
    const lineOfDuty = { determination: 'ild-not-misconduct' as const, findingIds: ['f1'] };
    expect(projectReport(sample({ lineOfDuty })).paragraphs).toHaveLength(4);
    expect(projectReport(sample({ lineOfDuty, incidentType: 'line-of-duty' })).paragraphs.at(-1)!.content)
      .toBe("The injury or disease was incurred in line of duty and not due to the member's own misconduct. [FF (1)]");
    expect(projectReport(sample({ lineOfDuty, deathCase: true })).paragraphs.at(-1)!.content).toMatch(/^The death occurred in line of duty/);
  });

  it('leaves every other document type untouched', () => {
    const doc = { formData: { documentType: 'basic' } as FormData, paragraphs: [], enclosures: ['x'] };
    expect(projectDocument(doc)).toBe(doc);
  });

  it('reads a damaged or missing report without throwing', () => {
    expect(projectReport(reportOf({ investigationReport: { findings: 'x', opinions: [{ id: 'o', text: 'T' }] } })).paragraphs)
      .toEqual([{ id: 1, level: 1, content: 'T', section: 'Opinions' }]);
    expect(projectReport(reportOf({}))).toEqual({ paragraphs: [], enclosures: [] });
  });
});

it('adopts the enclosures of the document already open, files included', () => {
  const { report, rows } = reportFromRows([{ key: 'a', title: 'Duty log', fileId: 'F' }, { key: 'b', title: '' }]);
  expect(report.enclosures.map((e) => e.kind)).toEqual(['appointing-order', 'document']);
  expect(rows.map((r) => [r.title, r.fileId])).toEqual([['Appointing order', undefined], ['Duty log', 'F']]);
});
