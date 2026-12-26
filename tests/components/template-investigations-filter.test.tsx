/** The Investigations filter spans document types, so it lists every letter whatever is open. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { HeaderActions } from '@/components/layout/HeaderActions';
import { openInvestigationTemplates } from '@/hooks/useTemplates';

const INDEX = [
  { id: 'mfr-1', title: 'Memorandum for the Record', documentType: 'mfr', url: '/m.nldp' },
  { id: 'order', title: 'Convening Order', documentType: 'basic', category: 'investigations', url: '/o.nldp' },
  { id: 'ca', title: 'CA Endorsement', documentType: 'endorsement', category: 'investigations', url: '/c.nldp' },
];

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    ({ ok: true, json: async () => (url.includes('/templates/global/') ? INDEX : []) })));
  render(
    <HeaderActions
      onSave={vi.fn()} onLoadDraft={vi.fn()} onImport={vi.fn()} onExportDocx={vi.fn()} onGeneratePdf={vi.fn()}
      onClearForm={vi.fn()} savedLetters={[]} onLoadTemplateUrl={vi.fn()} documentType="mfr"
    />,
  );
});
afterEach(() => { vi.unstubAllGlobals(); cleanup(); });

const label = () => screen.getByTestId('template-filter-label').textContent;

describe('Investigations filter', () => {
  it('replaces the type filter while on, and gives it back when off', async () => {
    fireEvent.click(screen.getByRole('button', { name: /Templates/ }));
    await waitFor(() => expect(label()).toContain('Showing 1 of 3'));
    fireEvent.click(screen.getByRole('switch', { name: 'Investigations' }));
    expect(label()).toBe('Showing 2 of 3, investigations only.');
    expect(screen.getByText('CA Endorsement')).toBeInTheDocument();
    expect(screen.queryByText('Memorandum for the Record')).toBeNull();
    expect(screen.getByRole('switch', { name: /Matches this document type/ })).toBeDisabled();
    fireEvent.click(screen.getByRole('switch', { name: 'Investigations' }));
    expect(label()).toContain('Showing 1 of 3');
  });

  it('opens already filtered from the report editor', async () => {
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    act(() => openInvestigationTemplates());
    await waitFor(() => expect(label()).toBe('Showing 2 of 3, investigations only.'));
  });
});
