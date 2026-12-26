/** The Add enclosures button, from click to numbered citation. */
import React, { useState } from 'react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { InvestigationSections } from '@/components/investigation/InvestigationSections';
import { alignRows, type InvestigationReport } from '@/lib/investigation-report';
import type { EnclosureAttachment, EnclosureRow } from '@/lib/enclosure-rows';
import { InvestigationReportTemplate } from '@/lib/templates/investigations';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const starter: InvestigationReport = InvestigationReportTemplate.defaultData.investigationReport;
const latest: { report: InvestigationReport; rows: EnclosureRow[] } = { report: starter, rows: [] };

/** Wires the editor the way page.tsx does. */
function Harness({ initial }: { initial: InvestigationReport }) {
  const [report, setReport] = useState(initial);
  const [rows, setRows] = useState<EnclosureRow[]>(initial.enclosures.map((e) => ({ key: e.id, title: e.title })));
  const [files, setFiles] = useState<ReadonlyMap<string, EnclosureAttachment>>(new Map());
  Object.assign(latest, { report, rows });
  return (
    <InvestigationSections
      report={report} rows={rows} files={files} onUnbindFile={() => {}}
      onChange={(next, added = new Map()) => {
        setRows((prev) => alignRows(prev, report, next, new Map([...added].map(([id, f]) => [id, f.id]))));
        setFiles((prev) => new Map([...prev, ...[...added.values()].map((f) => [f.id, f] as const)]));
        setReport(next);
      }}
    />
  );
}
const findingBox = (n: number) => screen.getByLabelText(`Finding ${n}`).closest('.rounded') as HTMLElement;

describe('InvestigationSections', () => {
  it('adds a new enclosure with a file, cites it and renumbers the rest', async () => {
    render(<Harness initial={starter} />);
    fireEvent.click(within(findingBox(1)).getByRole('button', { name: 'Add enclosures' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Duty log' } });
    fireEvent.change(screen.getByLabelText(/^File/), { target: { files: [new File([new TextEncoder().encode('%PDF-1.7 x')], 'log.pdf')] } });
    // The file is read asynchronously; unticking and Done must wait for it.
    await new Promise((r) => setTimeout(r, 50));
    fireEvent.click(screen.getByLabelText(/Statement of/));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(within(findingBox(1)).getByText('[Encl (2)]')).toBeInTheDocument());
    expect(within(findingBox(2)).getByText('[Encls (3), (4)]')).toBeInTheDocument();
    expect(latest.report.enclosures.map((e) => e.title)[1]).toBe('Duty log');
    expect(latest.rows[1]).toMatchObject({ title: 'Duty log', fileId: expect.stringMatching(/^att-/) });
    expect(latest.rows[2].fileId).toBeUndefined();
  });

  it('removes a citation from its chip', () => {
    render(<Harness initial={starter} />);
    fireEvent.click(within(findingBox(1)).getByRole('button', { name: 'Remove citation [Encl (2)]' }));
    expect(latest.report.findings[0].enclosureIds).toEqual([]);
  });

  it('names what cites an enclosure before deleting it, and keeps it on Cancel', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<Harness initial={starter} />);
    fireEvent.click(screen.getByRole('button', { name: 'Delete enclosure 2' }));
    expect(confirm.mock.calls[0][0]).toContain('finding of fact 1, finding of fact 2');
    expect(latest.report.enclosures).toHaveLength(3);
  });

  it('links findings to an opinion', () => {
    render(<Harness initial={{ ...starter, opinions: [{ id: 'o', text: 'So.', findingIds: [] }] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add findings' }));
    fireEvent.click(screen.getByLabelText(/State the next fact/));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByText('[FF (2)]')).toBeInTheDocument();
  });

  it('shows line of duty and the injury warning only when they apply', () => {
    render(<Harness initial={starter} />);
    expect(screen.queryByText('Line of Duty')).toBeNull();
    fireEvent.change(screen.getByLabelText('Incident type'), { target: { value: 'line-of-duty' } });
    expect(screen.getByText('Line of Duty')).toBeInTheDocument();
    expect(screen.getByText(/JAGMAN A-2-j/)).toBeInTheDocument();
  });
});
