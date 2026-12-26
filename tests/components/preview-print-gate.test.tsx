/**
 * Print in the live preview puts the document on paper or into a PDF
 * file, so it asks the same sensitive-data question a download does.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LivePreview } from '@/components/layout/LivePreview';

function renderPreview(cleared: boolean) {
  const onBeforePrint = vi.fn(async () => cleared);
  const { container } = render(<LivePreview previewUrl="blob:x" documentType="basic" onBeforePrint={onBeforePrint} />);
  const print = vi.fn();
  Object.defineProperty(container.querySelector('iframe')!, 'contentWindow', { value: { focus: vi.fn(), print } });
  fireEvent.click(screen.getByRole('button', { name: 'Print preview' }));
  return { onBeforePrint, print };
}

describe('Print preview', () => {
  it('prints once the check clears', async () => {
    const { print } = renderPreview(true);
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
  });

  it('does not print when the user declines', async () => {
    const { onBeforePrint, print } = renderPreview(false);
    await waitFor(() => expect(onBeforePrint).toHaveBeenCalledOnce());
    await Promise.resolve();
    expect(print).not.toHaveBeenCalled();
  });
});
