import { DocumentTemplate } from './types';
import { BasicLetterDefinition } from '@/lib/schemas';

/**
 * The two appointment letters of the Marine Corps Sponsorship Program,
 * MCO 1320.11H w/Admin CH-1 (19 Sep 2023, Admin CH-1 of 7 Mar 2025).
 *
 * The paragraph text is the order's own sample text, word for word:
 * enclosure (1) for the Sponsorship Coordinator and enclosure (7) for the
 * Sponsor. Two deliberate departures from the samples, both to fit the
 * standard naval letter (SECNAV M-5216.5):
 *
 * - Enclosure (7) lists the inbound Marine's name, unit and email as
 *   unnumbered lines under paragraph 1. Here they are subparagraphs a
 *   through c, the way the CDDM appointment template lists its contacts.
 * - Enclosure (7) closes with "Sincerely,". A naval letter carries no
 *   complimentary close, so it is left out.
 *
 * One addition: the coordinator letter is copied to the installation
 * IR&R Program Manager, because paragraph 4.b.(6)(e) of the order directs
 * the commanding officer to furnish them a copy of it.
 *
 * SSIC 1320 is the order's own. Every name, unit and number is a sample
 * placeholder for the drafter to replace.
 */

const ORDER = 'MCO 1320.11H w/Admin CH-1';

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

const FORMATTING = {
  dateStyle: 'standard',
  subjectCase: 'uppercase',
  font: 'Times New Roman',
} as const;

/** MCO 1320.11H enclosure (1). The unit commanding officer appoints the
 *  Sponsorship Coordinator in writing (paragraph 4.b.(6)(b)). */
export const SponsorshipCoordinatorAppointmentTemplate: DocumentTemplate = {
  id: 'sponsorship-coordinator-appointment',
  typeId: 'basic',
  name: 'Sponsorship Coordinator Appointment Letter',
  description:
    'Appoints the unit Sponsorship Coordinator in writing, from the MCO 1320.11H sample at enclosure (1).',
  definition: BasicLetterDefinition,
  defaultData: {
    documentType: 'basic',
    ssic: '1320',
    originatorCode: 'S-1',
    date: '12 Dec 26',
    from: 'Commanding Officer, Unit Name',
    to: 'Sergeant Sample A. Marine 0000000000/0111 USMC',
    subj: 'SPONSORSHIP COORDINATOR APPOINTMENT LETTER',
    paragraphs: [
      {
        id: 1,
        level: 1,
        content:
          'You are hereby appointed as the Sponsorship Coordinator for this command. You will be guided in your duties by the reference.',
      },
      {
        id: 2,
        level: 1,
        content:
          'Ensure all assigned Sponsors are informed that in accordance with the reference, they are authorized reimbursement for allowable expenses incurred in performing their sponsor duties.',
      },
      {
        id: 3,
        level: 1,
        content:
          'Questions related to sponsorship requirements should be directed to the installation Information, Referral and Relocation (IR&R) Program Manager. The IR&R Program Manager is a key resource for assisting you in the execution of your duties.',
      },
      {
        id: 4,
        level: 1,
        content:
          'Ensure your Deployment Readiness Coordinator (DRC) or Uniformed Readiness Coordinator (URC) is aware of your role as Sponsorship Coordinator.',
      },
    ],
    sig: 'I. M. COMMANDER',
    delegationText: '',
    vias: [],
    references: [ORDER],
    enclosures: [],
    copyTos: ['Installation IR&R Program Manager'],
    ...LETTER_DEFAULTS,
  },
  formatting: FORMATTING,
};

/** MCO 1320.11H enclosure (7). The Sponsorship Coordinator prepares it on
 *  receipt of NAVMC 11799 for the commanding officer's signature
 *  (paragraph 4.b.(7)(h)). */
export const SponsorshipAssignmentTemplate: DocumentTemplate = {
  id: 'sponsorship-assignment',
  typeId: 'basic',
  name: 'Sponsorship Assignment Letter',
  description:
    "Assigns a Sponsor to an inbound Marine, for the commanding officer's signature, from the MCO 1320.11H sample at enclosure (7).",
  definition: BasicLetterDefinition,
  defaultData: {
    documentType: 'basic',
    ssic: '1320',
    originatorCode: 'S-1',
    date: '12 Dec 26',
    from: 'Commanding Officer, Unit Name',
    to: 'Staff Sergeant Sample B. Sponsor 0000000000/0111 USMC',
    subj: 'SPONSORSHIP ASSIGNMENT',
    paragraphs: [
      {
        id: 1,
        level: 1,
        content:
          'You have been selected to sponsor the following inbound Marine who will be reporting to (command/unit). References (a) and (b) provide guidance for this assignment.',
      },
      { id: 2, level: 2, content: 'Name:' },
      { id: 3, level: 2, content: 'Unit:' },
      { id: 4, level: 2, content: 'Email:' },
      {
        id: 5,
        level: 1,
        content:
          "Assignment as a Sponsor is considered an honor, and as a Sponsor you provide that initial important contact between the inbound Marine, the family, the new home, and/or the new duty station. Easing the transition to a new assignment makes your role even more critical. You will provide the Marine with the first impression of our unit and installation. This initial impression is crucial to the Marine's long-term attitude and performance.",
      },
      {
        id: 6,
        level: 1,
        content:
          'Within ten (10) working days of receipt of this letter, you are directed to send a letter or email of introduction. Include a description of yourself and the unit.',
      },
      {
        id: 7,
        level: 1,
        content:
          'Contact the Information, Referral and Relocation office in Marine and Family Programs for information on the relocation services that are available, including Permanent Change of Station (PCS) workshops, Welcome Aboard workshops, and Lending Lockers services. For additional resources, contact the Deployment Readiness Coordinator (DRC) or Uniformed Readiness Coordinator (URC) to coordinate a welcome on behalf of the Unit, Personal and Family Readiness Program (UPFRP).',
      },
      {
        id: 8,
        level: 1,
        content:
          'You will be authorized reimbursement for mileage if using your privately owned vehicle to transport the inbound Marine and his or her family from the airport to temporary lodging, to include tolls and parking expenses related to this activity, in accordance with reference (c).',
      },
      {
        id: 9,
        level: 1,
        content:
          "I urge you to express a genuine interest in the Marine's needs while the Marine settles into our unit and area. If you need assistance with your sponsorship duties or have any questions, please contact your Sponsorship Coordinator and/or the installation Information, Referral and Relocation Manager.",
      },
    ],
    sig: 'I. M. COMMANDER',
    delegationText: '',
    vias: [],
    references: [ORDER, 'Command or unit sponsorship guidance, if any', 'Joint Travel Regulations (JTR)'],
    enclosures: [],
    copyTos: [],
    ...LETTER_DEFAULTS,
  },
  formatting: FORMATTING,
};
