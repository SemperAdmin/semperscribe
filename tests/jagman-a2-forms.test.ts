import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { JAGMAN_A2 } from '@/lib/jagman-appendix-a2';
import { injuryWarningLines, privacyActLines, renderInjuryWarning, renderPrivacyAct } from '@/lib/jagman-a2-forms';

const choices = { authorities: [4, 21], purposes: [0], voluntary: [0], determinations: ['personnel' as const] };
const flat = (lines: string[]) => lines.join(' ').replace(/\s+/g, ' ');

describe('JAGMAN interview forms', () => {
  it('match the extracted source', () => {
    expect(JAGMAN_A2).toEqual(JSON.parse(readFileSync('tools/aa-forms/jagman-a2.json', 'utf8')));
  });

  it('prints the instruction\'s words, relettered, with only the bracketed choice made', () => {
    const text = flat(privacyActLines(choices));
    expect(text).toContain(`a. ${JAGMAN_A2.privacyAct.authorities[4]} b. ${JAGMAN_A2.privacyAct.authorities[21]}`);
    expect(text).toContain(JAGMAN_A2.privacyAct.routineUses);
    expect(text).toContain('entitled to have the personnel determinations in paragraph 2, above, resolved in your favor');
    expect(text).not.toMatch(/\[/);
    expect(privacyActLines(choices).every((l) => l.length <= 78)).toBe(true);
  });

  it('fills only the two blanks of the injury warning', () => {
    const lines = injuryWarningLines({ name: 'Sgt Sample A. Marine', date: '3 Jan 27' });
    expect(lines).toContain('I, Sgt Sample A. Marine, have been advised that:');
    expect(lines).toContain('sustained or discovered on 3 Jan 27,');
    expect(lines.filter((l, i) => l !== JAGMAN_A2.injuryWarning[i])).toHaveLength(2);
  });

  it('renders both with no character lost', async () => {
    const all = { authorities: JAGMAN_A2.privacyAct.authorities.map((_, i) => i), purposes: JAGMAN_A2.privacyAct.purposes.map((_, i) => i), voluntary: [0, 1, 2, 3, 4], determinations: [] };
    for (const r of [await renderPrivacyAct('Sgt Sample', all), await renderInjuryWarning({ name: '', date: '' })]) {
      expect(r.replaced).toEqual([]);
      expect(r.pageCount).toBeGreaterThan(0);
    }
  });
});
