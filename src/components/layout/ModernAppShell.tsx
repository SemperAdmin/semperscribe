import React from 'react';
import type { PreviewKind } from '@/hooks/useLivePreview';
import Link from 'next/link';
import { Menu, Eye } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { LivePreview } from './LivePreview';
import { HeaderActions } from './HeaderActions';
import { PreviewModal } from './PreviewModal';
import { ComplianceBanner, type PreviewIssue } from './ComplianceBanner';
import { ParagraphData, SavedLetter, FormData } from '@/types';
import { getExportFilename } from '@/lib/naval-format-utils';
import { requiredFieldStatus, isDocumentUnstarted } from '@/lib/required-fields';
import { FEEDBACK_URL, PORTAL_URL } from '@/lib/app-links';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { useCommandPaletteHint } from '@/hooks/useCommandPaletteHint';
import { pickerTypeFor } from '@/lib/document-type-options';
import { useSidebarCollapsed } from '@/hooks/useSidebarCollapsed';
import { useWarningBannerAcknowledged } from '@/hooks/useWarningBannerAcknowledged';

interface ModernAppShellProps {
  children: React.ReactNode;
  documentType: string;
  onDocumentTypeChange: (type: string) => void;
  previewUrl?: string;
  previewBlob?: Blob | null;
  previewKind?: PreviewKind;
  previewFieldValues?: Readonly<Record<string, string>>;
  /** P6-13: the last render failed; the pane shows the previous render with a notice. */
  previewError?: string | null;
  validationIssues?: PreviewIssue[];
  isGeneratingPreview?: boolean;
  onExportDocx: () => void;
  onGeneratePdf: () => void;
  onBeforePrint?: () => Promise<boolean>;
  onSave: () => void;
  paragraphs?: ParagraphData[];
  // New props for HeaderActions
  onLoadDraft: (id: string) => void;
  onImport: (data: any) => void;
  onImportDocument?: (file: File) => void;
  isImportingDocument?: boolean;
  /** R11 (D.7): opens the import review modal on its paste step. */
  onPasteImport?: () => void;
  onClearForm: () => void;
  savedLetters: SavedLetter[];
  /** P1.2: opens the document library dialog */
  onOpenLibrary?: () => void;
  onLoadTemplateUrl: (url: string, templateDocumentType?: string) => void;
  currentUnitCode?: string;
  currentUnitName?: string;
  onExportNldp: () => void;
  onUpdatePreview: () => void;
  customRightPanel?: React.ReactNode;
  // AMHS Actions
  onCopyAMHS?: () => void;
  onExportAMHS?: () => void;
  // Share link
  onShareLink?: () => void;
  // For mobile preview modal
  formData?: FormData;
  onAddSignature?: () => void;
  onBatchGenerate?: () => void;
  onProofread?: () => void;
  /** R5: opens the compliance issues + autofix dialog */
  onCompliance?: () => void;
  /** R2: opens the revision compare dialog */
  onCompare?: () => void;
  /** R4: opens the package assembly dialog */
  onPackage?: () => void;
  /** P3.1 / P3.3 / P3.2 */
  onFindReplace?: () => void;
  onGuide?: () => void;
  onVideos?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onSettings?: () => void;
  isDirty?: boolean;
  lastSavedAt?: Date | null;
  /** D.7: opens the Ctrl+K command palette from the header hint. */
  onOpenCommandPalette?: () => void;
}

export function ModernAppShell({
  children,
  documentType,
  onDocumentTypeChange,
  previewUrl,
  previewBlob,
  previewKind,
  previewFieldValues,
  previewError,
  validationIssues,
  isGeneratingPreview,
  onExportDocx,
  onGeneratePdf,
  onBeforePrint,
  onSave,
  paragraphs,
  onLoadDraft,
  onImport,
  onImportDocument,
  isImportingDocument,
  onPasteImport,
  onClearForm,
  savedLetters,
  onOpenLibrary,
  onLoadTemplateUrl,
  currentUnitCode,
  currentUnitName,
  onExportNldp,
  onUpdatePreview,
  customRightPanel,
  onCopyAMHS,
  onExportAMHS,
  onShareLink,
  formData,
  onAddSignature,
  onBatchGenerate,
  onProofread,
  onCompliance,
  onCompare,
  onPackage,
  onFindReplace,
  onGuide,
  onVideos,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onSettings,
  isDirty,
  lastSavedAt,
  onOpenCommandPalette,
}: ModernAppShellProps) {
  const [showPreview, setShowPreview] = React.useState(true);
  const [showPreviewModal, setShowPreviewModal] = React.useState(false);
  const [showMobileSidebar, setShowMobileSidebar] = React.useState(false);
  // Build-time base path (next.config.ts env), identical on the server
  // render and the client, so the first paint requests the right URL.
  // The previous state-plus-effect version rendered "/logo.png" first,
  // which 404s on GitHub Pages before the effect corrected it (caught by
  // the e2e smoke test's zero-console-error assertion).
  const logoSrc = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/logo.png`;
  const paletteShortcut = useCommandPaletteHint();
  const { acknowledged: bannerAcknowledged, acknowledge: acknowledgeBanner, restore: restoreBanner } = useWarningBannerAcknowledged();
  const { collapsed: sidebarCollapsed, toggle: toggleSidebar } = useSidebarCollapsed();

  // Ctrl/Cmd+\ and the palette's "Toggle sidebar" (a window event, so the
  // palette needs no callback from the page).
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('semperscribe:toggle-sidebar', toggleSidebar);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('semperscribe:toggle-sidebar', toggleSidebar);
    };
  }, [toggleSidebar]);

  // E.2/E.4: the option on screen. A same-page endorsement is the
  // endorsement type with its placement set, and the header badge and
  // the templates filter follow the option, not the type.
  const pickerType = pickerTypeFor({ documentType, endorsementPlacement: formData?.endorsementPlacement });

  // D.8 (UX audit finding 9): a chosen type with nothing typed gets a
  // list of what the preview is waiting for rather than a blank page.
  // Null once anything has been entered.
  const emptyStateFields = React.useMemo(() => {
    if (!documentType || !formData) return null;
    const fields = requiredFieldStatus(documentType, formData as Record<string, unknown>);
    return isDocumentUnstarted(fields, paragraphs) ? fields : null;
  }, [documentType, formData, paragraphs]);

  return (
    <div className="flex flex-col h-screen bg-background text-foreground font-sans overflow-hidden">
      {/* F3 (SECTION_508_FINDINGS): skip link - first focusable element */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:text-foreground focus:shadow-lg"
      >
        Skip to document form
      </a>

      {/* Compliance banner. Maps to COMPLIANCE_REMEDIATION_PLAN.md Phase 4 P4-1,
          as amended 2026-11-20: Acknowledge hides it for this browser
          session (laptop screen space). It returns in every new session,
          and the footer's "Show warning" brings it back at once. */}
      {!bannerAcknowledged && (
      <div
        role="alert"
        aria-live="polite"
        className="bg-yellow-400 text-black border-b-2 border-yellow-600 px-4 py-1.5 text-xs sm:text-sm shrink-0 z-30 text-center"
      >
        {/* REWRITTEN 2026-08-26, Stephen's ruling, and the reason is that the
            old line was false in both directions.
 
            It said "Do not enter CUI, PII, or other sensitive information" on
            an app whose whole purpose is a unit punishment book: the accused's
            name, EDIPI, offenses and punishment. The workflow it was built for
            violates it on the first upload. A warning everybody walks past is
            a warning nobody reads, and it also misdescribed the app.
 
            The proposal it replaced was worse. Moving from "do not enter" to
            "you are responsible for its use" does not relocate the obligation:
            for CUI the duty attaches to the system under 32 CFR 2002 and DoDI
            5200.48, and for PII to the agency under 5 USC 552a. Consent does
            not create an ATO, a SORN, or a PIA. It would have been an
            invitation to put CUI in an unaccredited system.
 
            SO IT NOW STATES WHAT THE APP DOES, which is a true sentence and a
            stronger position. There is no server and no transmission. Every
            fetch in this codebase is same-origin: bundled blanks, templates,
            the app's own assets. What the user types is written to IndexedDB
            and localStorage on their own machine, so the machine is what has
            to be approved for the content, and a government workstation
            already is.
 
            NOT "stores no data", which was the first draft and is false. The
            uploaded signed UPB is five megabytes in the enclosureFiles store
            (navmc10132-base-file.ts) until Clear Form removes it. Telling a
            user nothing persists gets them to close a tab on a shared
            workstation with a Marine's signed record still in the browser.
 
            Checked again 2026-12-10 (POA&M 05). The default build carries
            no GunnyBot (GENAI_ENABLED unset aliases it to a notice-only
            stub), so it has no AI egress at all. The share dialog warns at
            the point a link is made; a share link is built in the browser
            and goes nowhere unless the user sends it. A caveat crammed in
            here would be read by nobody and would make this sentence hedge
            instead of state. */}
        <strong className="font-bold uppercase mr-2">Warning</strong>
        Non-official Proof of Concept with no CUI authorization of its own. No server and no transmission: your documents are saved in this browser on this computer and stay there until you clear them. Never enter classified information. Enter CUI only if your authorizing official has approved this application for it on your system. PII is at your discretion and risk and is scanned before export. Outputs constitute Federal records under 44 USC 3301 when used in official business. Route through your CDRM.
        <Link href="/privacy" className="ml-2 underline font-semibold hover:no-underline">Privacy and Security Notice</Link>
        <button
          type="button"
          onClick={acknowledgeBanner}
          className="ml-3 inline-flex items-center rounded border border-black/60 px-2 py-0.5 font-semibold hover:bg-black/10 focus:outline-none focus:ring-2 focus:ring-black max-sm:min-h-11"
        >
          Acknowledge
        </button>
      </div>
      )}
      {/* Top Header / Toolbar */}
      <header className="h-16 bg-secondary text-primary-foreground border-b border-secondary-foreground/10 flex items-center justify-between gap-2 px-2 sm:px-4 z-20 shrink-0 shadow-md">
        <div className="flex items-center space-x-2 sm:space-x-4 shrink-0">
          {/* Mobile-only hamburger. Opens the Sidebar as a slide-out drawer below the md breakpoint. */}
          <button
            type="button"
            onClick={() => setShowMobileSidebar(true)}
            className="md:hidden inline-flex items-center justify-center h-10 w-10 max-sm:min-h-11 max-sm:min-w-11 -ml-2 rounded-md text-primary-foreground hover:bg-primary/20 focus:outline-none focus:ring-2 focus:ring-primary/50"
            aria-label="Open document menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-3">
            {/* The seal is the way back to the Semper Admin portal. A linked
                image takes its accessible name from the alt text (WCAG H30),
                so alt names the destination, not the picture. */}
            <a
              href={PORTAL_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="relative block h-10 w-10 overflow-hidden rounded-full border-2 border-primary/50 shadow-sm bg-white/10 hover:border-primary focus:outline-none focus:ring-2 focus:ring-primary/50"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- static export with images.unoptimized; next/image would render the same <img> with no optimisation */}
              <img
                src={logoSrc}
                alt="Semper Admin Portal (opens in a new tab)"
                width={40}
                height={40}
                className="object-cover w-full h-full"
              />
            </a>
            
            {/* Wordmark hidden on phones: the actions row needs the width,
                and the seal + page hero carry the brand there. P8-12: the
                h1 stays in the tree at phone width, screen-reader only,
                so the heading outline never starts at h2. */}
            <div className="flex flex-col">
              {/* P8-11: the light-theme gold (--primary, 31% lightness) measures
                  3.14:1 on the navy header. This is the dark theme's gold, which
                  measures 7.8:1 on the same ground, used in both themes. */}
              <h1 className="sr-only sm:not-sr-only text-[hsl(42,72%,52%)] font-bold text-lg leading-tight tracking-tight font-headline">Semper Scribe</h1>
            </div>
          </div>

          <div className="h-8 w-px bg-primary-foreground/20 hidden sm:block mx-2"></div>

          <div className="hidden sm:flex items-center space-x-2 text-sm">
            <span className="px-2 py-1 rounded bg-primary text-primary-foreground font-medium border border-primary-foreground/20 text-xs shadow-sm">
              {documentType === 'navmc10274' ? 'AA FORM' : (documentType ? pickerType.toUpperCase() : 'HOME')}
            </span>
            {documentType && (
              <>
                <span className="text-primary-foreground/50">/</span>
                {/* D.2: the save state, live at last. "Saved" means an
                    explicit Save Draft, never the autosaved working copy,
                    which the user did not choose to keep. */}
                <span role="status">
                  {isDirty ? (
                    <span className="text-amber-300 font-medium text-xs flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                      Unsaved changes
                    </span>
                  ) : lastSavedAt ? (
                    <span className="text-emerald-300 font-medium text-xs flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Saved {lastSavedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  ) : (
                    <span className="text-secondary-foreground/80 font-medium text-xs">Draft</span>
                  )}
                </span>
              </>
            )}
          </div>

          {/* D.7: the palette hint. R8 shipped Ctrl+K with nothing on
              screen naming it, so the audit's admin corporal never found
              it. The kbd is the advertisement, and the button around it
              is the way in for a pointer or a touch screen. */}
          <div className="hidden lg:flex items-center ml-3">
            {onOpenCommandPalette ? (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title={`Command palette (${paletteShortcut})`}
                className="inline-flex items-center gap-1.5 rounded-md border border-secondary-foreground/20 px-2 py-1 text-secondary-foreground/80 hover:text-secondary-foreground hover:border-secondary-foreground/40 transition-colors"
              >
                <span className="text-[11px]">Commands</span>
                <kbd className="font-sans text-[10px] font-medium tracking-wide rounded bg-secondary-foreground/10 px-1.5 py-0.5">
                  {paletteShortcut}
                </kbd>
              </button>
            ) : (
              <span
                title={`Command palette (${paletteShortcut})`}
                className="inline-flex items-center gap-1.5 text-secondary-foreground/80"
              >
                <span className="text-[11px]">Commands</span>
                <kbd className="font-sans text-[10px] font-medium tracking-wide rounded bg-secondary-foreground/10 px-1.5 py-0.5">
                  {paletteShortcut}
                </kbd>
              </span>
            )}
          </div>
        </div>

        <HeaderActions
            className="text-primary-foreground"
            documentType={pickerType}
            onSave={onSave}
            onLoadDraft={onLoadDraft}
            onImport={onImport}
            onImportDocument={onImportDocument}
            isImportingDocument={isImportingDocument}
            onPasteImport={onPasteImport}
            onExportDocx={onExportDocx}
            onGeneratePdf={onGeneratePdf}
            onClearForm={onClearForm}
            savedLetters={savedLetters}
            onOpenLibrary={onOpenLibrary}
            onLoadTemplateUrl={onLoadTemplateUrl}
            currentUnitCode={currentUnitCode}
            currentUnitName={currentUnitName}
            isGenerating={isGeneratingPreview}
            onExportNldp={onExportNldp}
            onShareLink={documentType ? onShareLink : undefined}
            showPreview={showPreview}
            onTogglePreview={() => setShowPreview(!showPreview)}
            onOpenPreviewModal={documentType ? () => setShowPreviewModal(true) : undefined}
            onCopyAMHS={onCopyAMHS}
            onExportAMHS={onExportAMHS}
            onAddSignature={onAddSignature}
            onBatchGenerate={onBatchGenerate}
            onProofread={onProofread}
            onCompliance={onCompliance}
            onCompare={onCompare}
            onPackage={onPackage}
            onFindReplace={onFindReplace}
            onGuide={onGuide}
            onVideos={onVideos}
            onUndo={onUndo}
            onRedo={onRedo}
            canUndo={canUndo}
            canRedo={canRedo}
            onSettings={onSettings}
          />
      </header>

      {/* Main Content Area (3-Pane Grid) */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Pane: Sidebar - desktop only. Hidden below md to free horizontal space on phones. */}
        <Sidebar
          documentType={documentType}
          onDocumentTypeChange={onDocumentTypeChange}
          paragraphs={paragraphs}
          formData={formData as Record<string, any>}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={toggleSidebar}
        />

        {/* Mobile slide-out drawer hosting the same Sidebar. Closes automatically on selection. */}
        <Sheet open={showMobileSidebar} onOpenChange={setShowMobileSidebar}>
          <SheetContent side="left" className="p-0 w-80 max-w-[85vw] md:hidden">
            <div className="h-full overflow-hidden">
              <Sidebar
                className="!flex w-full border-r-0"
                documentType={documentType}
                onDocumentTypeChange={onDocumentTypeChange}
                paragraphs={paragraphs}
                formData={formData as Record<string, any>}
                onItemSelect={() => setShowMobileSidebar(false)}
              />
            </div>
          </SheetContent>
        </Sheet>

        {/* Center Pane: Editor */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* D.2: compliance feedback at every viewport width. This is
              the one announced copy - the preview sheet renders a silent
              one, and the preview aside no longer carries it at all. */}
          {documentType && (
            <ComplianceBanner issues={validationIssues} onOpenIssues={onCompliance} />
          )}

          {/* F2 (SECTION_508_FINDINGS): app/layout.tsx owns the main
              landmark - this is a labeled region, not a second main. */}
          <div id="main-content" tabIndex={-1} role="region" aria-label="Document form" className="flex-1 overflow-y-auto bg-muted/10 p-4 md:p-6 lg:p-8 relative scroll-smooth">
            <div className="max-w-4xl mx-auto space-y-6 pb-8">
               {children}
            </div>
          </div>
        </div>

        {/* Right Pane: Live Preview or Custom Panel */}
        {showPreview && documentType && (
          customRightPanel ? (
            <aside aria-label="Live preview" className="w-[45%] max-w-[900px] min-w-[500px] bg-muted/20 border-l border-border hidden xl:flex flex-col h-full overflow-hidden">
              <div className="h-12 bg-card border-b border-border flex items-center justify-between px-4 shrink-0">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Live Preview</h3>
              </div>
              <div className="flex-1 overflow-y-auto relative bg-muted/40">
                {customRightPanel}
              </div>
            </aside>
          ) : (
            <LivePreview
              previewUrl={previewUrl}
              previewBlob={previewBlob}
              previewKind={previewKind}
              previewFieldValues={previewFieldValues}
              isLoading={isGeneratingPreview}
              onUpdatePreview={onUpdatePreview}
              documentType={documentType}
              downloadFileName={formData ? getExportFilename(formData, 'pdf') : undefined}
              onDownloadExport={onGeneratePdf}
              onBeforePrint={onBeforePrint}
              emptyStateFields={emptyStateFields}
              previewError={previewError}
            />
          )
        )}
      </div>

      {/* P4.5: floating preview button - phones and tablets have no
          preview pane (hidden below xl), this opens the modal. */}
      {documentType && (
        <button
          type="button"
          onClick={() => setShowPreviewModal(true)}
          className="xl:hidden fixed bottom-16 right-4 z-40 rounded-full bg-primary text-primary-foreground shadow-lg px-4 py-2.5 text-sm font-medium flex items-center gap-1.5 hover:bg-primary/90 focus:outline-none focus:ring-2 focus:ring-ring"
          aria-label="Open document preview"
        >
          <Eye className="w-4 h-4" /> Preview
        </button>
      )}

      {/* Compliance footer. Maps to COMPLIANCE_REMEDIATION_PLAN.md Phase 4 P4-2. */}
      {/* P8-11: muted-foreground on this ground measured 4.49:1; foreground/70 is 6:1. */}
      <footer className="shrink-0 border-t bg-muted/40 text-foreground/70 text-xs px-4 py-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
        <span>SemperScribe non-official Proof of Concept.</span>
        {bannerAcknowledged && (
          <button type="button" onClick={restoreBanner} className="underline hover:no-underline">
            Show warning
          </button>
        )}
        <Link href="/privacy" className="underline hover:no-underline">Privacy and Security Notice</Link>
        <a href="https://github.com/SemperAdmin/semperscribe/blob/main/SECURITY.md" target="_blank" rel="noopener noreferrer" className="underline hover:no-underline">Security disclosure</a>
        <a href="https://github.com/SemperAdmin/semperscribe/blob/main/LICENSE" target="_blank" rel="noopener noreferrer" className="underline hover:no-underline">License (MIT)</a>
        <a href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer" className="underline hover:no-underline">Send Feedback</a>
      </footer>

      {/* Mobile Preview Modal */}
      <PreviewModal
        open={showPreviewModal}
        onOpenChange={setShowPreviewModal}
        documentType={documentType}
        formData={formData}
        amhsReferences={formData?.amhsReferences}
        previewUrl={previewUrl}
        previewBlob={previewBlob}
        previewKind={previewKind}
        previewFieldValues={previewFieldValues}
        isLoading={isGeneratingPreview}
        onUpdatePreview={onUpdatePreview}
        issues={validationIssues}
        emptyStateFields={emptyStateFields}
      />
    </div>
  );
}
