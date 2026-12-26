import { DocumentTemplate } from './types';
import { BasicLetterDefinition, EndorsementDefinition, InvestigationReportDefinition } from '@/lib/schemas';
import { projectReport, type InvestigationReport } from '@/lib/investigation-report';
import { SAME_PAGE_ENDORSEMENT_OPTION } from '@/lib/document-type-options';

/**
 * JAGMAN investigation letters (JAGINST 5800.7G, Chapter II and Appendix A-2).
 *
 * Two follow a JAGMAN sample: the convening order (A-2-d) and the
 * preliminary inquiry report (A-2-c). The JAGMAN has no sample for the
 * inquiry appointment, the convening authority endorsement or the extension
 * request, so those are written from the sections cited beside each
 * paragraph, and their descriptions say so.
 *
 * A-2-c prints its endorsement on the report. Ours is a separate new-page
 * endorsement (owner ruling, 26 Dec 2026).
 *
 * Every name, unit, date and incident is a placeholder.
 */

const JAGMAN = 'JAGINST 5800.7G (JAGMAN), Chapter II';
const INCIDENT = '(DESCRIPTION OF INCIDENT)';

const LETTER_DEFAULTS = {
  line1: '',
  line1b: '',
  line2: '',
  line3: '',
  endorsementLevel: '',
  basicLetterReference: '',
  referenceWho: '',
  referenceType: '',
  referenceDate: '',
  startingReferenceLevel: '',
  startingEnclosureNumber: '',
  startingPageNumber: 1,
  previousPackagePageCount: 0,
  headerType: 'USMC',
  bodyFont: 'times',
  accentColor: 'black',
} as const;

const FORMATTING = { dateStyle: 'standard', subjectCase: 'uppercase', font: 'Times New Roman' } as const;

/** Numbers the paragraphs so the letters below read as text. */
const body = (...items: (string | [level: number, content: string])[]) =>
  items.map((item, i) => (typeof item === 'string'
    ? { id: i + 1, level: 1, content: item }
    : { id: i + 1, level: item[0], content: item[1] }));

export const PreliminaryInquiryAppointmentTemplate: DocumentTemplate = {
  id: 'preliminary-inquiry-appointment',
  typeId: 'basic',
  category: 'investigations',
  name: 'Preliminary Inquiry Appointment',
  description:
    'Appoints an officer to conduct a preliminary inquiry. Written from JAGMAN 0203; the JAGMAN has no sample for this letter.',
  definition: BasicLetterDefinition,
  defaultData: {
    documentType: 'basic',
    ssic: '5830',
    originatorCode: 'CO',
    date: '26 Dec 26',
    from: 'Commanding Officer, Unit Name',
    to: 'Captain Sample A. Marine 0000000000/0000 USMC',
    subj: `PRELIMINARY INQUIRY INTO ${INCIDENT}`,
    paragraphs: body(
      // 0203a, 0203c
      'Per reference (a), you are appointed to conduct a preliminary inquiry into the facts and circumstances surrounding (description of incident) that occurred at (location) on (date).',
      // 0203a: an initial look, not a full investigation
      'The purpose of this inquiry is to determine what happened, how serious it is, and whether further investigation is warranted. Limit your inquiry to what is needed to support a recommendation.',
      // 0203e
      'Submit a written report in the format of Appendix A-2-c of reference (a) by (date), normally three calendar days after the command learned of the incident. Request more time before that date if you need it.',
      // 0203c
      'Preserve all evidence you obtain. Record where each item is stored and the name and telephone number of the person responsible for it.',
      'Consult (name and telephone number of judge advocate) before you begin and whenever a legal question arises.',
      // 0203c, 0204: criminal misconduct goes to law enforcement first
      'If you suspect criminal misconduct at any point, stop, do not question the person suspected, and report to me immediately.',
    ),
    sig: 'I. M. COMMANDER',
    delegationText: '',
    vias: [],
    references: [JAGMAN],
    enclosures: [],
    copyTos: ['Staff Judge Advocate'],
    ...LETTER_DEFAULTS,
  },
  formatting: FORMATTING,
};

export const CommandInvestigationConveningOrderTemplate: DocumentTemplate = {
  id: 'command-investigation-convening-order',
  typeId: 'basic',
  category: 'investigations',
  name: 'Command Investigation Convening Order',
  description:
    'Appoints an investigating officer to conduct a command investigation. From the JAGMAN sample at A-2-d, with the further instructions 0206c calls for.',
  definition: BasicLetterDefinition,
  defaultData: {
    documentType: 'basic',
    ssic: '5830',
    originatorCode: 'CO',
    date: '26 Dec 26',
    from: 'Commanding Officer, Unit Name',
    to: 'Captain Sample A. Marine 0000000000/0000 USMC',
    subj: `COMMAND INVESTIGATION OF ${INCIDENT}`,
    paragraphs: body(
      // A-2-d para 1
      'This appoints you, per reference (a), to inquire into the facts and circumstances surrounding (description of incident) that occurred at (location) on (date).',
      // A-2-d para 2, first half
      'Investigate the cause of the incident, resulting injuries and damages, and any fault, neglect, or responsibility therefor. If you have not previously done so, read Chapter II of reference (a) in its entirety before beginning your investigation.',
      // 0206c: findings explain who, what, where, when, how and why
      'Report findings of fact that explain, as fully as the evidence allows, who was involved, what happened, and where, when, how and why it happened.',
      // 0206c: only when the convening authority wants them. Delete if not.
      'Include your opinions and recommendations, and recommend appropriate administrative or disciplinary action.',
      // A-2-d para 2; 0206c, 0206d; 0225e for deaths
      'Submit your report in letter form by (date), normally within 30 calendar days of this order, or within 20 days of the death or its discovery in a death case. Request any extension from me before that date and state the reason.',
      // 0206c, 0207
      'Comply with the following when you collect information:',
      [2, 'Give a Privacy Act statement to each person from whom you request personal information.'],
      [2, 'Handle protected health information as the Health Insurance Portability and Accountability Act (HIPAA) requires.'],
      [2, 'Advise any service member you suspect of an offense of their rights under Article 31, Uniform Code of Military Justice (UCMJ), before questioning. Consult a judge advocate first.'],
      // 0212c
      [2, 'Before asking an injured member about the origin of a disease or injury, give the warning section 0212 of reference (a) requires.'],
      // 0206c; 0204
      'Coordinate with the Naval Criminal Investigative Service (NCIS) if it is investigating the same matter. Report any conflict between the two investigations to me immediately.',
      // A-2-d para 3
      'You may seek legal advice from (name and telephone number), the command staff judge advocate, during the course of your investigation.',
      // A-2-d para 4
      'By copy of this appointing order, Commanding Officer, Headquarters Company, is directed to furnish necessary clerical assistance.',
    ),
    sig: 'I. M. COMMANDER',
    delegationText: '',
    vias: [],
    references: [JAGMAN],
    enclosures: [],
    copyTos: ['Staff Judge Advocate', 'Commanding Officer, Headquarters Company'],
    ...LETTER_DEFAULTS,
  },
  formatting: FORMATTING,
};

export const PreliminaryInquiryReportTemplate: DocumentTemplate = {
  id: 'preliminary-inquiry-report',
  typeId: 'basic',
  category: 'investigations',
  name: 'Preliminary Inquiry Report',
  description: 'Documents a completed preliminary inquiry and recommends the next step. From the JAGMAN sample at A-2-c.',
  definition: BasicLetterDefinition,
  defaultData: {
    documentType: 'basic',
    ssic: '5830',
    originatorCode: 'S-3',
    date: '26 Dec 26',
    from: 'Captain Sample A. Marine 0000000000/0000 USMC',
    to: 'Commanding Officer, Unit Name',
    subj: `PRELIMINARY INQUIRY INTO ${INCIDENT}`,
    paragraphs: body(
      // A-2-c paras 1 to 5
      'This reports completion of the preliminary inquiry conducted in accordance with reference (a) and enclosure (1) into (description of incident).',
      'Personnel contacted: (list each person by name, rank, title, unit and telephone number).',
      'Materials reviewed: (list documents, objects and other materials reviewed. For anything of probable evidentiary value, state where it is stored and the name and telephone number of the person responsible for it). See enclosure (2).',
      'Summary of findings: (summarize what occurred in enough detail to support the recommendation, and state what is not known).',
      'Recommendation: (choose one: consult a judge advocate; no further investigation warranted; command investigation; litigation-report investigation; board of inquiry; or court of inquiry).',
    ),
    sig: 'S. A. MARINE',
    delegationText: '',
    vias: [],
    references: ['JAGINST 5800.7G (JAGMAN), Section 0203'],
    enclosures: ['Appointing order', '(Statement, document, record or photograph reviewed)'],
    copyTos: [],
    ...LETTER_DEFAULTS,
  },
  formatting: FORMATTING,
};

const ENDORSEMENT_DEFAULTS = {
  ...LETTER_DEFAULTS,
  documentType: 'endorsement',
  endorsementLevel: 'FIRST',
  ssic: '5830',
  basicLetterSsic: '5830',
  originatorCode: 'CO',
  date: '30 Dec 26',
  from: 'Commanding Officer, Unit Name',
  samePageOmitsIdentification: true,
} as const;

export const PreliminaryInquiryEndorsementTemplate: DocumentTemplate = {
  id: 'preliminary-inquiry-endorsement',
  typeId: 'endorsement',
  category: 'investigations',
  name: 'Preliminary Inquiry Endorsement',
  description:
    "Records the commander's decision on a preliminary inquiry report. From the endorsement block of the JAGMAN sample at A-2-c.",
  definition: EndorsementDefinition,
  defaultData: {
    ...ENDORSEMENT_DEFAULTS,
    to: 'File',
    subj: `PRELIMINARY INQUIRY INTO ${INCIDENT}`,
    basicLetterReference: "Capt S. A. Marine's ltr 5830 S-3 of 26 Dec 26",
    referenceWho: "Capt S. A. Marine's",
    referenceType: 'ltr',
    referenceDate: '26 Dec 26',
    startingReferenceLevel: 'b',
    startingEnclosureNumber: '3',
    startingPageNumber: 2,
    previousPackagePageCount: 1,
    endorsementPlacement: 'new-page',
    paragraphs: body(
      // A-2-c: "Concur with recommendation" or "Other". Keep one.
      'Concur with the recommendation.',
      'Other: (state the action directed instead).',
    ),
    sig: 'I. M. COMMANDER',
    delegationText: '',
    vias: [],
    references: [],
    enclosures: [],
    copyTos: [],
  },
  formatting: FORMATTING,
};

export const ConveningAuthorityEndorsementTemplate: DocumentTemplate = {
  id: 'convening-authority-endorsement',
  typeId: 'endorsement',
  category: 'investigations',
  name: 'Convening Authority Endorsement',
  description:
    "Forwards a command investigation with the convening authority's action. Written from JAGMAN 0209; the JAGMAN has no sample for this endorsement.",
  definition: EndorsementDefinition,
  defaultData: {
    ...ENDORSEMENT_DEFAULTS,
    to: 'General Court-Martial Convening Authority, Command Name',
    subj: `COMMAND INVESTIGATION OF ${INCIDENT}`,
    basicLetterReference: "Capt S. A. Marine's ltr 5830 of 26 Dec 26",
    referenceWho: "Capt S. A. Marine's",
    referenceType: 'ltr',
    referenceDate: '26 Dec 26',
    startingReferenceLevel: 'b',
    startingEnclosureNumber: '2',
    startingPageNumber: 2,
    previousPackagePageCount: 1,
    endorsementPlacement: 'new-page',
    paragraphs: body(
      // 0209f
      'Readdressed and forwarded.',
      'The findings of fact, opinions and recommendations of the investigating officer are approved, except as follows: (state each one modified, disapproved or added, and why. If none, end the sentence at "approved").',
      'Corrective action: (state the action taken or to be taken, the person responsible, and the completion date).',
      // 0209f: nonpunitive letters are never mentioned or attached
      'Punitive or administrative action: (state the action taken or contemplated, or that none is warranted. Do not mention or attach a nonpunitive letter).',
      // 0209g(6)
      'The original evidence is held at (location) by (name and telephone number of custodian). It will be kept until its release is authorized.',
      // Injury or disease, 0223a. Delete unless line of duty is at issue.
      "Injury or disease only: I have determined that the injury or disease of (name) was incurred (in line of duty and not due to the member's own misconduct). (If the determination may be adverse: The member was notified on (date), was given up to 10 calendar days to respond, and (did / did not) respond.)",
      // Death, 0229d: recommendation only. Delete unless it is a death case.
      "Death only: I recommend a determination that the death of (name) occurred (in line of duty and not due to the member's own misconduct). The determination rests with the general court-martial convening authority.",
    ),
    sig: 'I. M. COMMANDER',
    delegationText: '',
    vias: [],
    references: [],
    enclosures: [],
    copyTos: ['Staff Judge Advocate'],
  },
  formatting: FORMATTING,
};

export const InvestigationExtensionRequestTemplate: DocumentTemplate = {
  id: 'investigation-extension-request',
  typeId: 'endorsement',
  pickerType: SAME_PAGE_ENDORSEMENT_OPTION,
  category: 'investigations',
  name: 'Investigation Extension Request',
  description:
    "The investigating officer's request for more time, with the convening authority's decision on the same page. Written from JAGMAN 0206d; the JAGMAN has no sample for this letter.",
  definition: EndorsementDefinition,
  defaultData: {
    ...ENDORSEMENT_DEFAULTS,
    originatorCode: 'S-3',
    date: '15 Jan 27',
    from: 'Captain Sample A. Marine 0000000000/0000 USMC',
    to: 'Commanding Officer, Unit Name',
    subj: 'EXTENSION REQUEST FOR COMMAND INVESTIGATION',
    startingReferenceLevel: 'a',
    startingEnclosureNumber: '1',
    endorsementPlacement: 'same-page',
    // 0206d(3)
    paragraphs: body(
      'Per references (a) and (b), I request an extension of the due date for the subject investigation from (current due date) to (requested due date).',
      'The extension is needed because (reason).',
      'Work completed: (summary). Work remaining: (summary).',
      // 0225e. Delete unless it is a death case.
      'Death case only: This request was coordinated with (next reviewing authority) on (date).',
    ),
    sig: 'S. A. MARINE',
    delegationText: '',
    vias: [],
    references: [JAGMAN, 'CO, Unit Name ltr 5830 CO of 26 Dec 26'],
    enclosures: [],
    copyTos: [],
    samePageEndorsement: {
      from: 'Commanding Officer, Unit Name',
      to: 'Captain Sample A. Marine 0000000000/0000 USMC',
      vias: [],
      originatorCode: 'CO',
      date: '16 Jan 27',
      paragraphs: body('(Approved / Disapproved). The report is due (date). Record this extension in the preliminary statement of your report.'),
      sig: 'I. M. COMMANDER',
      delegationText: '',
      copyTos: [],
      references: [],
      enclosures: [],
      addressingEdited: false,
      basicLetterReference: '',
    },
  },
  formatting: FORMATTING,
};

/** Fixed ids keep the published file identical from one run to the next. */
const STARTER_REPORT: InvestigationReport = {
  incidentType: 'general',
  deathCase: false,
  recommendationsRequested: true,
  preliminaryStatement: [
    { id: 'ps-1', text: 'This reports completion of the investigation conducted per reference (a) into (description of incident), as directed by the appointing order.', enclosureIds: ['encl-order'] },
    { id: 'ps-2', text: '(Name and organization of judge advocate) was consulted. (State any extension granted, difficulty met, and where original evidence is held, with the name and telephone number of its custodian.)', enclosureIds: [] },
  ],
  enclosures: [
    { id: 'encl-order', title: 'Appointing order', kind: 'appointing-order' },
    { id: 'encl-statement', title: 'Statement of (name of witness)', kind: 'statement' },
    { id: 'encl-photo', title: 'Photograph of (scene or item)', kind: 'photo' },
  ],
  findings: [
    { id: 'ff-1', text: '(State one fact, with the time, place and person).', enclosureIds: ['encl-statement'] },
    { id: 'ff-2', text: '(State the next fact).', enclosureIds: ['encl-statement', 'encl-photo'] },
  ],
  opinions: [{ id: 'op-1', text: '(State a conclusion the findings support).', findingIds: ['ff-1', 'ff-2'] }],
  recommendations: [{ id: 'rec-1', text: '(State the recommended action).' }],
  checklist: {},
};

export const InvestigationReportTemplate: DocumentTemplate = {
  id: 'investigation-report',
  typeId: 'investigation-report',
  category: 'investigations',
  name: 'Investigation Report',
  description: 'A starter command investigation report with one of everything. Based on the JAGMAN sample at A-2-e.',
  definition: InvestigationReportDefinition,
  defaultData: {
    documentType: 'investigation-report',
    ssic: '5830',
    originatorCode: 'S-3',
    date: '20 Jan 27',
    from: 'Captain Sample A. Marine 0000000000/0000 USMC',
    to: 'Commanding Officer, Unit Name',
    subj: `COMMAND INVESTIGATION OF ${INCIDENT}`,
    investigationReport: STARTER_REPORT,
    paragraphs: [],
    sig: 'S. A. MARINE',
    delegationText: '',
    vias: [],
    references: [JAGMAN],
    enclosures: projectReport(STARTER_REPORT).enclosures,
    copyTos: [],
    ...LETTER_DEFAULTS,
  },
  formatting: FORMATTING,
};

export const INVESTIGATION_LETTERS = {
  'preliminary-inquiry-appointment': PreliminaryInquiryAppointmentTemplate,
  'command-investigation-convening-order': CommandInvestigationConveningOrderTemplate,
  'preliminary-inquiry-report': PreliminaryInquiryReportTemplate,
  'preliminary-inquiry-endorsement': PreliminaryInquiryEndorsementTemplate,
  'convening-authority-endorsement': ConveningAuthorityEndorsementTemplate,
  'investigation-extension-request': InvestigationExtensionRequestTemplate,
} satisfies Record<string, DocumentTemplate>;
