/**
 * The endorsement identification line, read back into the fields the
 * Endorsement editor writes it from.
 *
 * SECNAV M-5216.5 9-2.1.a puts the line at the left margin, two lines
 * below the date, and 9-2.1.b words it as the ordinal, "ENDORSEMENT on",
 * then the basic letter identified in reference style:
 *
 *   FIRST ENDORSEMENT on CO 3d MarDiv ltr 5216 Ser G1/123 of 16 Feb 26
 *
 * The app's own output reads "CO, 3d MarDiv's ltr 5216 dtd 16 Feb 26"
 * (StructuredReferenceInput), so both "of" and "dtd" are accepted. A
 * same-page endorsement that takes the 9-2.1.a omission prints the
 * ordinal and the word alone, which parses with an empty reference.
 */

export const ENDORSEMENT_LEVELS = [
  'FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH',
  'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH',
] as const;

export type EndorsementLevelWord = (typeof ENDORSEMENT_LEVELS)[number];

/** Matches the whole line; group 1 is the ordinal, group 2 the reference. */
export const ENDORSEMENT_LINE_RE = new RegExp(
  `^(${ENDORSEMENT_LEVELS.join('|')})\\s+ENDORSEMENT\\b(?:\\s+on\\s+(.+))?$`,
  'i',
);

/**
 * Reference types the editor offers (src/lib/constants.ts REFERENCE_TYPES),
 * with "letter" accepted for "ltr". Longest first so "AA Form" wins over
 * a shorter word.
 */
const TYPE_WORDS: [RegExp, string][] = [
  [/^aa\s+form$/i, 'AA Form'],
  [/^(ltr|letter)$/i, 'ltr'],
  [/^memo(randum)?$/i, 'memo'],
  [/^msg$/i, 'msg'],
  [/^request$/i, 'request'],
  [/^report$/i, 'report'],
  [/^instruction$/i, 'instruction'],
  [/^notice$/i, 'notice'],
  [/^order$/i, 'order'],
  [/^directive$/i, 'directive'],
  [/^endorsement$/i, 'endorsement'],
];

const REFERENCE_RE =
  /^(.+?)(?:['’]s)?\s+(AA\s+Form|ltr|letter|memorandum|memo|msg|request|report|instruction|notice|order|directive|endorsement)\b\s*(.*?)\s*(?:\b(?:of|dtd|dated)\s+(.+))?$/i;

export interface ParsedEndorsementLine {
  /** Upper-case ordinal, e.g. "FIRST". */
  level: EndorsementLevelWord;
  /** Everything after "ENDORSEMENT on", verbatim. Empty for the omission. */
  reference: string;
  /** Originator of the basic letter, e.g. "CO 3d MarDiv". */
  who?: string;
  /** One of the editor's reference types, e.g. "ltr". */
  type?: string;
  /** The basic letter's SSIC, when one is cited. */
  ssic?: string;
  /** The basic letter's date as written, e.g. "16 Feb 26". */
  date?: string;
}

/** Reads one line, or returns null when it is not an endorsement line. */
export function parseEndorsementLine(line: string): ParsedEndorsementLine | null {
  const m = ENDORSEMENT_LINE_RE.exec(line.trim());
  if (!m) return null;
  const level = m[1].toUpperCase() as EndorsementLevelWord;
  const reference = (m[2] ?? '').trim();
  const out: ParsedEndorsementLine = { level, reference };
  if (!reference) return out;

  const r = REFERENCE_RE.exec(reference);
  if (!r) return out;
  out.who = r[1].trim().replace(/,$/, '');
  const typeWord = r[2].replace(/\s+/g, ' ');
  out.type = TYPE_WORDS.find(([re]) => re.test(typeWord))?.[1];
  const ssic = /(?<![\d.])(\d{4,5})(?![\d])/.exec(r[3] ?? '');
  if (ssic) out.ssic = ssic[1];
  if (r[4]) out.date = r[4].trim();
  return out;
}
