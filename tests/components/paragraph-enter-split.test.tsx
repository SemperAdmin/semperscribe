/**
 * Field report: "when you hit enter to create a new line, Semper Scribe
 * automatically moves it back to the previous line." The store strips a
 * line break to a space (M-5216.5 has none inside a paragraph), so Enter
 * now starts the next paragraph at the cursor, and a multi-line paste
 * lands one paragraph per line.
 */
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { ParagraphSection } from '@/components/letter/ParagraphSection';
import { useParagraphs, getUiCitation, validateParagraphNumbering, cleanParagraphContent } from '@/hooks/useParagraphs';
import type { ParagraphData } from '@/types';

afterEach(cleanup);

function Harness({ initial }: { initial: ParagraphData[] }) {
  const h = useParagraphs(initial);
  return (
    <>
      <ParagraphSection
        paragraphs={h.paragraphs}
        documentType="basic"
        activeVoiceInput={null}
        validateParagraphNumbering={validateParagraphNumbering}
        getUiCitation={getUiCitation}
        moveParagraphUp={h.moveParagraphUp}
        moveParagraphDown={h.moveParagraphDown}
        updateParagraphContent={h.updateParagraphContent}
        splitParagraph={h.splitParagraph}
        toggleVoiceInput={() => {}}
        addParagraph={h.addParagraph}
        removeParagraph={h.removeParagraph}
      />
      <pre data-testid="state">{JSON.stringify(h.paragraphs.map(p => [p.id, p.level, p.content, p.marking ?? null]))}</pre>
    </>
  );
}

const state = () => JSON.parse(screen.getByTestId('state').textContent || '[]');

async function openFirst(): Promise<HTMLTextAreaElement> {
  fireEvent.click(screen.getAllByRole('button', { name: /body$/ })[0]);
  return (await screen.findByRole('textbox', { name: /body$/ })) as HTMLTextAreaElement;
}

function paste(ta: HTMLTextAreaElement, text: string) {
  fireEvent.paste(ta, { clipboardData: { getData: () => text } });
}

describe('Enter in a paragraph', () => {
  it('splits at the cursor into a new paragraph at the same level', async () => {
    render(<Harness initial={[{ id: 1, level: 2, content: 'First line Second line', marking: 'CUI' }]} />);
    const ta = await openFirst();
    ta.setSelectionRange(11, 11);
    fireEvent.keyDown(ta, { key: 'Enter' });
    expect(state()).toEqual([
      [1, 2, 'First line', 'CUI'],
      [2, 2, 'Second line', 'CUI'],
    ]);
  });

  it('opens the new paragraph with the cursor at its start', async () => {
    render(<Harness initial={[{ id: 1, level: 1, content: 'One Two' }]} />);
    const ta = await openFirst();
    ta.setSelectionRange(3, 3);
    fireEvent.keyDown(ta, { key: 'Enter' });
    await act(() => new Promise(r => setTimeout(r, 10)));
    const active = document.activeElement as HTMLTextAreaElement;
    expect(active.value).toBe('Two');
    expect(active.selectionStart).toBe(0);
  });

  it('Enter at the end starts an empty paragraph', async () => {
    render(<Harness initial={[{ id: 1, level: 1, content: 'Done.' }]} />);
    const ta = await openFirst();
    ta.setSelectionRange(5, 5);
    fireEvent.keyDown(ta, { key: 'Enter' });
    expect(state()).toEqual([[1, 1, 'Done.', null], [2, 1, '', null]]);
  });

  it('shows the hint while editing', async () => {
    render(<Harness initial={[{ id: 1, level: 1, content: '' }]} />);
    const ta = await openFirst();
    const hint = screen.getByText('Enter starts a new paragraph. Letters do not use line breaks inside a paragraph.');
    expect(ta.getAttribute('aria-describedby')).toBe(hint.id);
  });

  it('leaves Ctrl+Enter alone', async () => {
    render(<Harness initial={[{ id: 1, level: 1, content: 'Text' }]} />);
    const ta = await openFirst();
    fireEvent.keyDown(ta, { key: 'Enter', ctrlKey: true });
    expect(state()).toHaveLength(1);
  });
});

describe('pasting lines into a paragraph', () => {
  it('makes one paragraph per line and drops blank lines', async () => {
    render(<Harness initial={[{ id: 1, level: 1, content: 'Intro: end.' }]} />);
    const ta = await openFirst();
    ta.setSelectionRange(7, 7);
    paste(ta, 'alpha\r\n\r\nbravo\ncharlie ');
    expect(state()).toEqual([
      [1, 1, 'Intro: alpha', null],
      [2, 1, 'bravo', null],
      [3, 1, 'charlie end.', null],
    ]);
  });

  it('a single line pastes inline with no new paragraph', async () => {
    render(<Harness initial={[{ id: 1, level: 1, content: 'ab' }]} />);
    const ta = await openFirst();
    ta.setSelectionRange(1, 1);
    paste(ta, 'X\n');
    expect(state()).toEqual([[1, 1, 'aXb', null]]);
  });
});

describe('cleanParagraphContent', () => {
  it('still turns any line break into a space', () => {
    expect(cleanParagraphContent('a\nb\r\nc d')).toBe('a b  c d');
  });
});
