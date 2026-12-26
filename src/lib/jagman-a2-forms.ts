/**
 * The two interview forms an investigating officer hands out: the Privacy
 * Act statement (JAGMAN A-2-h) and the injury statement warning (A-2-j).
 * The wording is the extracted appendix text. Only the instruction's own
 * bracketed choices and blanks are filled.
 */
import { JAGMAN_A2 } from '@/lib/jagman-appendix-a2';
import { wrapHanging } from '@/lib/jagman-a1-wrap';
import { renderMonospacePdf, type MonospacePdfResult } from '@/lib/monospace-pdf';

const WIDTH = 78;
const P = JAGMAN_A2.privacyAct;
const letter = (i: number) => String.fromCharCode(97 + i);

export interface PrivacyActChoices {
  /** Positions in JAGMAN_A2.privacyAct.authorities. */
  authorities: readonly number[];
  /** Positions in JAGMAN_A2.privacyAct.purposes. */
  purposes: readonly number[];
  /** Positions in JAGMAN_A2.privacyAct.voluntary. */
  voluntary: readonly number[];
  /** The bracketed choice in voluntary statement (1). */
  determinations: readonly ('personnel' | 'disciplinary')[];
}

function disclosureText(index: number, choices: PrivacyActChoices): string {
  const kinds = choices.determinations.length > 0 ? choices.determinations : (['personnel', 'disciplinary'] as const);
  return P.voluntary[index].statement.replace(
    '[personnel determinations] [disciplinary determinations]',
    kinds.map((k) => `${k} determinations`).join(' and '),
  );
}

export function privacyActLines(choices: PrivacyActChoices): string[] {
  const list = (all: readonly string[], picked: readonly number[]) =>
    picked.flatMap((n, i) => ['', ...wrapHanging(all[n], WIDTH, `   ${letter(i)}. `)]);
  return [
    ...wrapHanging(P.authorityLead, WIDTH),
    ...list(P.authorities, choices.authorities),
    '',
    ...wrapHanging(P.purposeLead, WIDTH),
    ...list(P.purposes, choices.purposes),
    '',
    ...wrapHanging(P.routineUses, WIDTH),
    '',
    ...wrapHanging(P.disclosureLead, WIDTH),
    ...choices.voluntary.flatMap((n) => ['', ...wrapHanging(disclosureText(n, choices), WIDTH)]),
  ];
}

export interface InjuryWarningBlanks { name: string; date: string }

/** A blank left empty prints as a rule to fill in by hand. */
export function injuryWarningLines({ name, date }: InjuryWarningBlanks): string[] {
  return JAGMAN_A2.injuryWarning.map((line) => {
    if (/^I, {5,}, have been advised/.test(line)) return `I, ${name.trim() || '_'.repeat(35)}, have been advised that:`;
    if (/^sustained or discovered on {5,}/.test(line)) return `sustained or discovered on ${date.trim() || '_'.repeat(20)},`;
    return line;
  });
}

const furniture = (designator: string, title: string) => ({
  title,
  subject: `${JAGMAN_A2.source.instruction}, Appendix ${designator}`,
  header: `${JAGMAN_A2.source.instruction}, Appendix ${designator}`,
  footerLeft: designator,
  footerRight: `${JAGMAN_A2.source.instruction} ${JAGMAN_A2.source.edition}`,
});

export function renderPrivacyAct(name: string, choices: PrivacyActChoices): Promise<MonospacePdfResult> {
  return renderMonospacePdf(privacyActLines(choices), {
    ...furniture('A-2-h', 'Privacy Act Statement'),
    caption: name.trim() ? `PRIVACY ACT STATEMENT - ${name.trim()}` : 'PRIVACY ACT STATEMENT',
  });
}

export function renderInjuryWarning(blanks: InjuryWarningBlanks): Promise<MonospacePdfResult> {
  return renderMonospacePdf(injuryWarningLines(blanks), furniture('A-2-j', 'Injury Statement Warning'));
}
