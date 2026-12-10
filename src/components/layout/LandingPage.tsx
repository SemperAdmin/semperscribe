import React from 'react';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  FileText,
  FileUp,
  Landmark,
  Layers,
  Lock,
  MonitorDown,
  Paperclip,
  Radio,
  Sparkles,
  ShieldCheck,
  Stamp,
  Undo2,
  Wand2,
} from 'lucide-react';
import { DOCUMENT_TYPES } from '@/lib/schemas';
import { GENAI_ENABLED } from '@/genai';

interface LandingPageProps {
  /** Starts a document of the given type (same path as the sidebar). */
  onSelectType?: (type: string) => void;
  /**
   * D.8: loads the shipped example .nldp through the template-URL
   * import path, the same one the File menu uses for a .nldp file.
   */
  onLoadExample?: () => void;
}

/** D.8: the one example package shipped with the app. */
export const EXAMPLE_DOCUMENT_URL = '/examples/sample-training-schedule.nldp';

/**
 * Counted from the registry so the landing copy cannot drift from the
 * sidebar. The hard-coded "26" fell behind as types were added. The
 * same-page endorsement is a placement of the endorsement type, not a
 * type of its own, so it is not counted.
 */
export const DOCUMENT_TYPE_COUNT = Object.keys(DOCUMENT_TYPES).length;

const QUICK_STARTS = [
  { type: 'basic', icon: FileText, name: 'Standard Naval Letter', blurb: 'The workhorse of official correspondence' },
  { type: 'endorsement', icon: Stamp, name: 'Endorsement', blurb: 'Route a package up or down the chain' },
  { type: 'mfr', icon: BookOpen, name: 'Memo for the Record', blurb: 'Document a call or decision for the file' },
  { type: 'amhs', icon: Radio, name: 'AMHS Message', blurb: 'GENADMIN with wrapping and DTG built in' },
];

/**
 * What the landing page says about the assistant. A default build
 * (GENAI_ENABLED unset, every deployed build) carries no GunnyBot, so it
 * says the assistant is not yet available, matching the notice in
 * Settings > Assistant. Only a GENAI_ENABLED=true build names the opt-in.
 */
export function landingAssistantCopy(genaiEnabled: boolean): { chip: string; offline: string } {
  return genaiEnabled
    ? {
        chip: 'On-device, AI assistant opt-in',
        offline: 'Nothing leaves your machine unless you turn on the GunnyBot assistant.',
      }
    : {
        chip: 'On-device, AI assistant not yet available',
        offline: 'Nothing leaves your machine. The GunnyBot assistant is not yet available.',
      };
}

const FEATURES = [
  {
    icon: BadgeCheck,
    title: 'Compliance engine',
    body: 'Live validation against SECNAV M-5216.5 and MCO 5215.1K while you type - reference citations, paragraph structure, window-envelope rules. Hard violations block export before they reach a reviewer.',
  },
  {
    icon: ShieldCheck,
    title: 'Classification markings',
    body: 'Banner lines, CUI designation block, and per-paragraph portion markings on every page of PDF and DOCX output - with consistency validation that flags a portion exceeding the banner.',
  },
  {
    icon: Lock,
    title: 'Encrypted sharing',
    body: 'Share links are AES-256 encrypted in your browser with a password and optional expiry. The payload never touches a server log, and the password travels separately.',
  },
  {
    icon: Layers,
    title: 'Library and auto backup',
    body: 'Every draft saves to an on-device library - search, rename, duplicate, no cap. Point auto backup at a folder and each save mirrors a portable file that re-imports anywhere.',
  },
  {
    icon: MonitorDown,
    title: 'Installs and works offline',
    body: `Install as a desktop app and keep working with zero connectivity - author, validate, and export in disconnected spaces. ${landingAssistantCopy(GENAI_ENABLED).offline}`,
  },
  {
    icon: Wand2,
    title: 'Power tools',
    body: 'Batch-generate one PDF per row of a CSV into a single ZIP. Import an existing Word or PDF letter and it reformats with the type auto-detected. Find and replace, undo across every edit, reusable clauses, and a searchable reference library.',
  },
];

const WORKFLOW = [
  { step: '1', title: 'Pick a type', body: `${DOCUMENT_TYPE_COUNT} document types from the sidebar - letters, directives, staffing papers, forms, counseling worksheets, technical publications, messages.` },
  { step: '2', title: 'Fill guided sections', body: 'Unit lookup, profile auto-fill, reference suggestions, clause inserts.' },
  { step: '3', title: 'Validate live', body: 'The preview and compliance banner update as you type. Fix issues before anyone kicks it back.' },
  { step: '4', title: 'Export or share', body: 'Formatted PDF or DOCX, merged enclosures, batch runs, or an encrypted share link.' },
];

export function LandingPage({ onSelectType, onLoadExample }: LandingPageProps) {
  return (
    <div className="max-w-5xl mx-auto space-y-10 py-8 animate-in fade-in duration-700">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-secondary via-secondary to-primary/40 px-8 py-12 text-center shadow-lg">
        <div className="relative space-y-4">
          {/* Text on the navy `secondary` gradient takes secondary-foreground
              (white in BOTH modes). primary-foreground flips to near-black in
              dark mode (it sits on gold), which made this hero unreadable. */}
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-secondary-foreground/60">
            Semper Admin Suite
          </p>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight text-primary font-headline">
            Semper Scribe
          </h1>
          <p className="text-lg md:text-xl text-secondary-foreground/90 max-w-2xl mx-auto">
            Naval correspondence, formatted to standard and validated as you type.
            You bring the content - the formatting, citations, and compliance checks are handled.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {/* Handoff N-02 (22 Oct 26): "100% on-device - no server" was
                false once GunnyBot has a key. The chip states the default
                and, per build, either names the opt-in path (GENAI_ENABLED)
                or says the assistant is not yet available (POA&M 05). */}
            {[`${DOCUMENT_TYPE_COUNT} document types`, 'SECNAV M-5216.5 aligned', 'Live compliance checks', landingAssistantCopy(GENAI_ENABLED).chip].map((chip) => (
              <span
                key={chip}
                className="rounded-full border border-secondary-foreground/20 bg-secondary-foreground/10 px-3 py-1 text-xs font-medium text-secondary-foreground/90"
              >
                {chip}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Quick start */}
      <section aria-labelledby="quick-start-heading" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 id="quick-start-heading" className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Start something
          </h2>
          <span className="text-xs text-muted-foreground">Every type lives in the sidebar</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {QUICK_STARTS.map(({ type, icon: Icon, name, blurb }) => (
            <button
              key={type}
              type="button"
              onClick={() => onSelectType?.(type)}
              disabled={!onSelectType}
              className="group rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-ring disabled:pointer-events-none"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </span>
                <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
              </div>
              <p className="mt-3 text-sm font-semibold text-foreground">{name}</p>
              <p className="mt-1 text-xs text-muted-foreground">{blurb}</p>
            </button>
          ))}
        </div>

        {/* D.8 (UX audit finding 7, the brand-new join): the first run
            taught the warning system and never showed a letter. This
            card opens a finished, validator-clean basic letter so the
            format is visible before anything is typed. */}
        {onLoadExample && (
          <button
            type="button"
            onClick={onLoadExample}
            className="group flex w-full items-start gap-3 rounded-xl border border-dashed border-primary/50 bg-primary/5 p-4 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-md focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="h-5 w-5" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-foreground">Start from a filled example</span>
              {/* muted-foreground on bg-primary/5 measured 4.45:1 once the
                  acknowledged banner lifted this card into view. */}
              <span className="mt-1 block text-xs text-foreground/70">
                Opens a complete standard naval letter, header to signature, with every compliance check already passing. Edit it or clear it and start your own.
              </span>
            </span>
            <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
          </button>
        )}
      </section>

      {/* Workflow */}
      <section aria-labelledby="workflow-heading" className="space-y-3">
        <h2 id="workflow-heading" className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          How it works
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {WORKFLOW.map(({ step, title, body }) => (
            <div key={step} className="rounded-xl border border-border bg-card/60 p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  {step}
                </span>
                <p className="text-sm font-semibold text-foreground">{title}</p>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Capabilities */}
      <section aria-labelledby="capabilities-heading" className="space-y-3">
        <h2 id="capabilities-heading" className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Built in
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <div key={title} className="rounded-xl border border-border bg-card p-5 shadow-sm">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-4 w-4" />
                </span>
                <h3 className="text-sm font-semibold text-foreground">{title}</h3>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Coverage strip */}
      <section aria-label="Document coverage" className="rounded-xl border border-border bg-muted/30 px-5 py-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><FileText className="h-3.5 w-3.5" /> Letters, endorsements, memorandums</span>
          <span className="flex items-center gap-1.5"><Landmark className="h-3.5 w-3.5" /> Directives (MCO, MCBul, SECNAV)</span>
          <span className="flex items-center gap-1.5"><Layers className="h-3.5 w-3.5" /> Staffing and decision papers</span>
          <span className="flex items-center gap-1.5"><Paperclip className="h-3.5 w-3.5" /> Forms (NAVMC 10274, 10922, 10132, 11106, Page 11, DD 368)</span>
          <span className="flex items-center gap-1.5"><Radio className="h-3.5 w-3.5" /> AMHS messages</span>
          <span className="flex items-center gap-1.5"><FileUp className="h-3.5 w-3.5" /> Word/PDF import</span>
          <span className="flex items-center gap-1.5"><Undo2 className="h-3.5 w-3.5" /> Full undo history</span>
        </div>
      </section>

      <p className="pb-4 text-center text-sm text-muted-foreground">
        Pick a document type from the sidebar - or use a quick start above.
      </p>
    </div>
  );
}
