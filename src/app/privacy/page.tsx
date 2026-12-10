import type { Metadata } from 'next';
import Link from 'next/link';
import { getBasePath } from '@/lib/path-utils';

export const metadata: Metadata = {
  title: 'Privacy and Security Notice | SemperScribe',
  description: 'SemperScribe Privacy and Security Notice. Non-official Proof of Concept disclosures.',
};

const LAST_REVIEWED = '2026-12-10';
const DOC_VERSION = '1.6';
/** Inlined at build time from package.json via next.config.ts. */
const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? 'dev';

export default function PrivacyAndSecurityNoticePage() {
  const home = getBasePath() || '/';
  return (
    <div className="min-h-screen bg-background text-foreground py-12 px-6 sm:px-10">
      <div className="max-w-3xl mx-auto space-y-6 text-sm leading-relaxed">
        <header className="border-b pb-4 mb-4">
          <h1 className="text-2xl sm:text-3xl font-bold font-headline">SemperScribe Privacy and Security Notice</h1>
          <p className="text-xs text-muted-foreground mt-2">
            Last reviewed: {LAST_REVIEWED}. Document version: {DOC_VERSION}. Application version: {APP_VERSION}.
          </p>
          <p className="mt-2">
            <Link href={home} className="text-primary underline hover:no-underline">Return to the application</Link>
          </p>
        </header>

        <section>
          <h2 className="text-lg font-semibold mb-2">1. Status of This Application</h2>
          <p>
            SemperScribe is a non-official Proof of Concept (PoC) maintained on a personal basis. It is not official USMC, DON, or DoD software. It does not carry an Authority to Operate (ATO) and holds no CUI authorization of its own. Use is at the user's discretion and risk.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">2. What the Application Processes</h2>
          <p>
            SemperScribe processes only the text that the user enters or imports into the in-browser form. All document formatting occurs locally within the browser, and the application performs no server-side processing of user input. The planned GunnyBot assistant is not part of this application as deployed; see Section 5A.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">3. What the Application Does Not Do</h2>
          <p className="mb-2">
            The following statements describe the application as deployed. The planned GunnyBot assistant is not built into it (Section 5A).
          </p>
          <ul className="list-disc list-inside space-y-1 pl-2">
            <li>The formatter transmits nothing. No document, and no part of one, reaches any system the operator controls.</li>
            <li>The application emits no telemetry, no analytics, and no usage beacons to any third-party host at runtime.</li>
            <li>The formatter calls no backend, database, or external API at runtime. No data leaves the browser for GenAI.mil or any other AI service.</li>
            <li>The application sets no cookies, first-party or third-party.</li>
          </ul>
          <p className="mt-2">
            Two claims left this list on 26 August 2026 because they were not true. It said the formatter does not <em>store</em> PII and does not <em>process</em> CUI. It does both, on the user&apos;s own machine: what the user enters is written to browser storage, and the application reads and formats it. What it does not do is send any of it anywhere. Section 3A states what persists and where.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">3A. What Persists, and Where</h2>
          <p className="mb-2">
            Everything below is written to the browser profile on the computer the application is opened on. None of it leaves that computer.
          </p>
          <ul className="list-disc list-inside space-y-1 pl-2">
            <li>Saved drafts, in the IndexedDB database named <code>semperscribe</code>, object store <code>documents</code>. Each carries the full contents of the document.</li>
            <li>Files bound to a document, in the <code>enclosureFiles</code> store. This includes an uploaded NAVMC 10132, retained in full so later exports write into the signed original rather than a copy of it. A signed unit punishment book runs to several megabytes and carries the accused&apos;s name and DoD ID.</li>
            <li>Application settings and the unit profile, in the <code>settings</code> store and in local storage.</li>
          </ul>
          <p className="mt-2">
            Clearing the form, or starting a new case, deletes the uploaded file and resets the document. Deleting a document from the library removes it and its bound files. Neither reaches any other copy the user has made, including exported PDFs saved elsewhere on the computer.
          </p>
          <p className="mt-2">
            Because this persists on the user&apos;s own machine, the machine is what has to be approved for the information entered. A government furnished workstation already accredited for a Marine&apos;s service record is approved for a document drawn from it. A personally owned computer is not.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">4. User Responsibilities</h2>
          <p className="mb-2">
            The application has no technical mechanism to recognize or reject sensitive input, and does not attempt one. The user decides what to enter, on a computer approved for it, and bears sole responsibility for the content they enter and the use they make of generated output.
          </p>
          <p>
            Classified material is never permitted. CUI is governed by the system, not by this application: DoDI 5200.48 paragraph 3.3.c requires CUI to be processed on a DoD information system at the moderate confidentiality level, and paragraph 3.10.b bars non-DoD information systems for official business involving CUI unless approved. Whether this application, served from a non-DoD host and run in a browser on your system, is permitted for CUI is your authorizing official's decision. Until your command has granted that approval, do not enter CUI. Personally Identifiable Information (PII) such as names and EDIPI, and Protected Health Information (PHI), may be entered at the user's discretion and risk: the formatter never transmits it, and every export is scanned for SSN and EDIPI patterns and PHI keyword clusters before the file is written (Section 5B). A name or an EDIPI is not CUI on its own. Whether a completed record about a real Marine, such as a NAVMC 10132, a NAVMC 118(11) entry, a NAVMC 10274 or a Counseling Worksheet, is CUI in the Privacy category of the DoD CUI Registry (marking PRVCY, authorities 5 USC 552a(b), OMB M-17-12, DoDI 5400.11) is determined by your command's CUI and Privacy Act guidance, not by this application, which serves every command and applies no marking of its own. Where your command treats such a record as CUI, the condition above on your system and your authorizing official's approval applies to it. Sample data and drafts about no real person are not CUI. The user bears sole responsibility for the content they enter, for any Privacy Act obligation it creates (Section 7), and for the use they make of generated output.
          </p>
          <p>
            One feature can move a document off the computer, and it warns where it is used rather than here. A share link carries the whole document inside the link itself, so the document travels wherever the user sends the link.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">5. Outbound Network Calls</h2>
          <p>
            The webfonts are local files bundled with the application, so no font is downloaded from Google or any other site, at build time or at runtime. At runtime, the browser fetches only assets served from the same origin as the application. The Content Security Policy on cloud.gov limits connections to that origin (<code>connect-src &apos;self&apos;</code>). Reference: Phase 2 of <code>docs/COMPLIANCE_REMEDIATION_PLAN.md</code>.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">5A. The GunnyBot Assistant (Planned, Not Available)</h2>
          <p>
            GunnyBot is a planned AI assistant that would explain the user&apos;s work using GenAI.mil, the DoD-hosted service, through a small helper running on the user&apos;s own computer. It is disabled and absent from every deployed build of SemperScribe until the application is approved for official use. The deployed application contains no GunnyBot code, offers no helper download, accepts no API key, and sends no text to GenAI.mil or any other AI service. Settings, Assistant shows a notice saying so and nothing else.
          </p>
          <p className="mt-2">
            On load, the application removes any GunnyBot setting an earlier version stored in this browser (a saved helper address in local storage, and any key copy in session storage).
          </p>
          <p className="mt-2">
            If GunnyBot is approved and enabled in a future version, this notice will describe what it sends, where, and under what controls before that version is deployed.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">5B. The Pre-Export Scan</h2>
          <p>
            Before any file carrying a document leaves the browser, whether a PDF, DOCX, official form, batch ZIP, data package (.nldp), AMHS message, NAVMC 10132 sheet, merged package, or the copy written to the optional backup folder, the application scans the document in the browser for the Social Security number digit pattern, the ten-digit EDIPI, and clusters of medical keywords. A match opens a dialog naming the finding, and the file is written only if the user acknowledges it. The scan never leaves the browser and records nothing.
          </p>
          <p className="mt-2">
            This scan is the control behind Section 4. Several document types exist to carry identifiers, among them the NAVMC 10132 Unit Punishment Book, the NAVMC 118(11) Page 11, the NAVMC 10274 Administrative Action form, and the Counseling Worksheet, each of which asks for a Marine&apos;s EDIPI. The scan does not block those exports. It makes the user say, at the moment of export, that a file carrying a personal identifier is leaving the browser and is now subject to their command&apos;s handling rules. It is a tripwire, not a certification: it does not detect CUI, classification markings, or any identifier outside those patterns, and it produces occasional false matches on unrelated ten-digit numbers.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">6. Output as Federal Record</h2>
          <p>
            When a user takes a document generated by SemperScribe and uses it to transact official business, that document becomes a Federal record under 44 USC 3301. Records management is the user's responsibility through their Command Designated Records Manager per MCO 5210.11F. SemperScribe does not perform records-management functions and is not registered as an Electronic Information System (EIS).
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">6A. Retention and Deletion</h2>
          <p>
            The application keeps what you enter in this browser only: the document library, the autosaved working copy of each open tab, uploaded enclosure and form files, your profile, and the optional backup folder link. Nothing expires on its own. The retention and disposition of the records you produce with it belong to your command&apos;s records schedule, through your CDRM; the application applies none. A Counseling Worksheet is destroyed when the senior and junior relationship ends (NAVMC 2795 para 3005.1.i), and it is your action, not the application&apos;s, which does that. Settings, Data, &quot;Delete all local data&quot; removes every store the application keeps and reloads; use it before another person uses this computer. Auto-backup keeps the newest five snapshots of each document in the folder you chose and warns when that folder name suggests a sync client, because a synced folder does leave the machine.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">7. Privacy Act Posture</h2>
          <p>
            Because the application does not collect or maintain a system of records, the Privacy Act of 1974 (5 USC 552a) does not apply to SemperScribe as operated. The application is also not registered under any System of Records Notice (SORN). If a user enters real PII into the form, the user assumes any resulting Privacy Act obligations personally. See SECNAVINST 5211.5F paragraph 5b for context on DON privacy responsibilities.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">8. Security Posture</h2>
          <p>
            The application is statically exported and hosted on cloud.gov (semperscribe.app.cloud.gov) and on GitHub Pages. It has no backend. There is no authentication, no session management, and no server-side state. Browser security is the user&apos;s first and last line of defense. For vulnerability reporting, see the SECURITY.md document at the repository root.
          </p>
          <p className="mt-2">
            Having no backend is not the same as nothing being logged. The hosting platforms (cloud.gov and GitHub) serve the pages and see the request for each one, including the full address requested. Anything placed in a URL by this application therefore reaches the hosting platforms&apos; logs. Share links are built so the document rides in the fragment after the <code>#</code>, which browsers do not send to the server, rather than in the query string, which they do. Links created before 26 August 2026 used the query string and their contents reached those logs.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">9. Compliance References</h2>
          <ul className="list-disc list-inside space-y-1 pl-2">
            <li>Privacy Act of 1974, 5 USC 552a.</li>
            <li>44 USC 3301, Definition of Records.</li>
            <li>SECNAVINST 5211.5F, DON Privacy Program, 20 May 2019, paragraph 5b.</li>
            <li>MCO 5210.11F, Marine Corps Records Management Program, 7 April 2015.</li>
            <li>MCO 5211.5, USMC Privacy Program, 28 August 2024.</li>
            <li>DoDI 5200.48, Controlled Unclassified Information, 6 March 2020.</li>
            <li>NIST SP 800-218 (SSDF v1.1), practices PO.5.1 and PS.1.</li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-semibold mb-2">10. Updates to This Notice</h2>
          <p>
            This notice is reviewed when material changes to the application's data handling occur. The Last reviewed date at the top reflects the most recent review. Substantive revisions also bump the Document version field.
          </p>
        </section>

        <footer className="border-t pt-4 mt-8 text-xs text-muted-foreground">
          <p>
            SemperScribe Privacy and Security Notice. Last reviewed {LAST_REVIEWED}. Document version {DOC_VERSION}.
            Application version {APP_VERSION}. Cite the application version in any bug or security report.
          </p>
          <p className="mt-1">
            <Link href={home} className="text-primary underline hover:no-underline">Return to the application</Link>
          </p>
        </footer>
      </div>
    </div>
  );
}
