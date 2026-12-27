/**
 * The routing and decision block of a position or decision paper, as data.
 * The PDF and Word emitters both draw this, so neither can carry a line
 * the other lacks.
 */
import type { FormData, ParagraphData } from '@/types';
import { indexToRefLetter } from '@/lib/reference-letters';

export interface DecisionRow {
  /** "G-1 recommends:" or "CG decision:". */
  label: string;
  options: string[];
  bold: boolean;
  /** An extra blank line above the final decision. */
  gapBefore: boolean;
}

export interface DecisionGroup {
  /** "a.  Buy it." when the paper puts several recommendations. */
  item?: string;
  rows: DecisionRow[];
}

const AS_NOUN: Record<string, string> = { Approve: 'Approval', Disapprove: 'Disapproval' };

/** Empty when the paper has no decision block to draw. */
export function decisionBlock(formData: FormData): DecisionGroup[] {
  const grid = formData.decisionGrid;
  if (!['position-paper', 'decision-paper'].includes(formData.documentType) || !grid) return [];
  const several = formData.decisionMode === 'MULTIPLE_RECS';
  // Courses of action print as written. Approve and Disapprove read as nouns.
  const asNoun = formData.decisionMode !== 'MULTIPLE_CHOICE';

  const rows: DecisionRow[] = (grid.recommenders ?? []).map((rec: { role: string; options?: string[] }) => ({
    label: `${rec.role} recommends:`,
    options: (rec.options ?? []).map((option) => (asNoun ? AS_NOUN[option] ?? option : option)),
    bold: false,
    gapBefore: false,
  }));
  if (grid.finalDecision) {
    rows.push({ label: `${grid.finalDecision.role} decision:`, options: grid.finalDecision.options ?? [], bold: several, gapBefore: several });
  }
  if (!several) return rows.length > 0 ? [{ rows }] : [];
  return (grid.recommendationItems ?? []).map((item: { text: string }, index: number) => ({
    item: `${indexToRefLetter(index + 1)}.\u00A0\u00A0${item.text}`,
    rows,
  }));
}

/**
 * The paragraph the block prints under: the one titled Recommendation, or
 * the last when none is, so the block is never lost.
 */
export function decisionBlockIndex(paragraphs: ParagraphData[]): number {
  const titled = paragraphs.findIndex((p) => p.title?.toLowerCase().includes('recommendation'));
  return titled === -1 ? paragraphs.length - 1 : titled;
}
