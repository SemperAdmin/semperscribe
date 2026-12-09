import { describe, it, expect } from 'vitest';
import { toPlainText } from '@/lib/gunnybot/plain-text';
import { dataNotice } from '@/lib/gunnybot/data-notice';
import { getSystemPrompt } from '@/lib/gunnybot/prompts';

describe('toPlainText', () => {
  it('drops heading marks', () => {
    expect(toPlainText('### Findings\nbody')).toBe('Findings\nbody');
  });
  it('drops bold and italic marks', () => {
    expect(toPlainText('A **bold** and *italic* and ***both*** and __under__ word')).toBe(
      'A bold and italic and both and under word',
    );
  });
  it('turns bullets into hyphens', () => {
    expect(toPlainText('* one\n+ two\n  * nested\n- three')).toBe('- one\n- two\n  - nested\n- three');
  });
  it('removes horizontal rules and fence lines', () => {
    expect(toPlainText('a\n\n---\n\nb\n```text\ncode\n```')).toBe('a\n\nb\n\ncode');
  });
  it('removes backticks around inline code', () => {
    expect(toPlainText('Use `SSIC 1000` here')).toBe('Use SSIC 1000 here');
  });
  it('keeps the link address', () => {
    expect(toPlainText('See [the order](https://example.mil/o)')).toBe('See the order (https://example.mil/o)');
  });
  it('keeps [n] citations and multiplication', () => {
    expect(toPlainText('Per the manual [1] and [2], 3 * 4 = 12')).toBe('Per the manual [1] and [2], 3 * 4 = 12');
  });
  it('is safe on a partial stream', () => {
    expect(toPlainText('## Head\n**half bold')).toBe('Head\n**half bold');
    expect(toPlainText('')).toBe('');
  });
});

describe('GunnyBot data notice and prompt', () => {
  it('says GenAI.mil is authorized for CUI and PII but not PHI', () => {
    const n = dataNotice('genaimil');
    expect(n).toContain('authorized for CUI and PII');
    expect(n).toContain('SSNs and DoD ID numbers');
    expect(n).toContain('not authorized for PHI or classified');
  });
  it('keeps the stricter notice for an unrecognised provider', () => {
    expect(dataNotice('gemini' as never)).toContain('not authorized for CUI, PII');
  });
  it('asks for plain text', () => {
    for (const t of ['qa', 'proofread', 'rewrite', 'draft'] as const) {
      expect(getSystemPrompt(t)).toContain('Write plain text only. Do not use Markdown');
    }
  });
});
