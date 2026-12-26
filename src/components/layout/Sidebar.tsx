import React, { useState, useMemo, useRef, useEffect, useId } from 'react';
import {
  FileText,
  Search,
  X,
  MessageSquare,
  Mail,
  ScrollText,
  ClipboardList,
  Notebook,
  Briefcase,
  FileInput,
  Type,
  Building2,
  Users,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ParagraphData } from '@/types';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { pickerTypeFor, SAME_PAGE_ENDORSEMENT_OPTION } from '@/lib/document-type-options';

interface SidebarProps {
  className?: string;
  documentType: string;
  onDocumentTypeChange: (type: string) => void;
  paragraphs?: ParagraphData[];
  formData?: Record<string, any>;
  /**
   * Optional callback fired after the user selects a document type.
   * Used by the mobile slide-out drawer to auto-close on selection.
   * Desktop callers omit this prop and behavior remains unchanged.
   */
  onItemSelect?: () => void;
  /** Desktop only: render the narrow icon rail instead of the full panel. */
  collapsed?: boolean;
  /** When passed, the sidebar shows collapse and expand buttons. */
  onToggleCollapsed?: () => void;
}

interface SearchResult {
  type: 'paragraph' | 'field';
  label: string;
  snippet: string;
  elementId?: string;
  fieldValue?: string;
}

const FIELD_LABELS: Record<string, string> = {
  from: 'From',
  to: 'To',
  subj: 'Subject',
  ssic: 'SSIC',
  sig: 'Signature',
  date: 'Date',
  originatorCode: 'Originator Code',
  delegationText: 'Delegation',
  line1: 'Unit Name',
  line1b: 'Unit Sub-Name',
  line2: 'Street Address',
  line3: 'City/State/Zip',
  directiveTitle: 'Designation Line',
  recipientName: 'Recipient Name',
  recipientTitle: 'Recipient Title',
  businessName: 'Business Name',
  salutation: 'Salutation',
  complimentaryClose: 'Complimentary Close',
  classification: 'Classification',
  drafterName: 'Drafter Name',
  drafterPhone: 'Drafter Phone',
  approverName: 'Approver Name',
  name: 'Name',
  edipi: 'DOD ID / EDIPI',
  remarksLeft: 'Left Column',
  remarksRight: 'Right Column',
  attentionLine: 'Attention Line',
  signerRank: 'Signer Rank',
  signerTitle: 'Signer Title',
};

const SKIP_FIELDS = new Set(['documentType', 'bodyFont', 'headerType', 'accentColor', 'adminSubsections']);

function formatFieldName(name: string): string {
  return name
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, s => s.toUpperCase())
    .trim();
}

function stripFormatting(text: string): string {
  return text.replace(/\*{1,3}|<\/?u>/g, '');
}

function getSnippet(text: string, query: string, maxLen = 60): string {
  const clean = stripFormatting(text);
  const lower = clean.toLowerCase();
  const idx = lower.indexOf(query.toLowerCase());
  if (idx === -1) return clean.slice(0, maxLen);
  const start = Math.max(0, idx - 20);
  const end = Math.min(clean.length, idx + query.length + 30);
  let snippet = clean.slice(start, end);
  if (start > 0) snippet = '...' + snippet;
  if (end < clean.length) snippet += '...';
  return snippet;
}

function collectFieldResults(
  data: any,
  query: string,
  results: SearchResult[],
  parentKey = ''
) {
  if (!data || typeof data !== 'object' || results.length >= 20) return;

  for (const [key, value] of Object.entries(data)) {
    if (results.length >= 20) return;
    if (SKIP_FIELDS.has(key)) continue;

    const fullKey = parentKey ? `${parentKey}.${key}` : key;

    if (typeof value === 'string' && value.length >= 2) {
      if (stripFormatting(value).toLowerCase().includes(query)) {
        const label = FIELD_LABELS[key] || formatFieldName(key);
        results.push({
          type: 'field',
          label,
          snippet: getSnippet(value, query),
          fieldValue: value,
        });
      }
    } else if (Array.isArray(value)) {
      value.forEach((item, i) => {
        if (results.length >= 20) return;
        if (typeof item === 'string' && item.length >= 2) {
          if (stripFormatting(item).toLowerCase().includes(query)) {
            const label = FIELD_LABELS[key] || formatFieldName(key);
            results.push({
              type: 'field',
              label: `${label} [${i + 1}]`,
              snippet: getSnippet(item, query),
              fieldValue: item,
            });
          }
        } else if (typeof item === 'object' && item !== null) {
          collectFieldResults(item, query, results, `${fullKey}[${i}]`);
        }
      });
    } else if (typeof value === 'object' && value !== null) {
      collectFieldResults(value, query, results, fullKey);
    }
  }
}

function scrollToResult(result: SearchResult, query: string) {
  // For paragraphs, scroll to the paragraph card
  if (result.elementId) {
    const el = document.getElementById(result.elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-primary', 'ring-offset-2');
      setTimeout(() => el.classList.remove('ring-2', 'ring-primary', 'ring-offset-2'), 2000);
      return;
    }
  }

  // For form fields, find the input/textarea with matching value
  if (result.type === 'field' && result.fieldValue) {
    const q = query.toLowerCase();
    const inputs = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea');
    for (const input of inputs) {
      if (input.value && stripFormatting(input.value).toLowerCase().includes(q)) {
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input.focus();
        const parent = input.closest('.space-y-2, .rounded-md, [class*="card"]');
        if (parent instanceof HTMLElement) {
          parent.classList.add('ring-2', 'ring-primary', 'ring-offset-2');
          setTimeout(() => parent.classList.remove('ring-2', 'ring-primary', 'ring-offset-2'), 2000);
        }
        return;
      }
    }
  }
}

export function Sidebar({ className, documentType, onDocumentTypeChange, paragraphs = [], formData, onItemSelect, collapsed = false, onToggleCollapsed }: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const contentId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const typeRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const railToggleRef = useRef<HTMLButtonElement>(null);
  const headerToggleRef = useRef<HTMLButtonElement>(null);
  // Where focus goes once the next collapse or expand has rendered.
  const pendingFocus = useRef<'rail' | 'header' | 'type' | 'search' | null>(null);
  const asideRef = useRef<HTMLElement>(null);
  // Focus was inside the sidebar when it last moved. Ctrl+\ and the
  // palette collapse it from outside, which hides a focused control.
  const focusInside = useRef(false);
  const collapsible = !!onToggleCollapsed;
  const isCollapsed = collapsible && collapsed;

  useEffect(() => {
    let target = pendingFocus.current;
    if (!target && isCollapsed && focusInside.current) {
      const active = document.activeElement;
      // A hidden control drops focus to <body>; send it to the rail instead
      // of leaving keyboard users at the top of the page.
      if (!active || active === document.body || asideRef.current?.contains(active)) target = 'rail';
    }
    if (!target) return;
    pendingFocus.current = null;
    if (target === 'rail') railToggleRef.current?.focus();
    else if (target === 'header') headerToggleRef.current?.focus();
    else if (target === 'type') typeRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    else searchRef.current?.focus();
  }, [isCollapsed]);

  const collapse = () => {
    pendingFocus.current = 'rail';
    onToggleCollapsed?.();
  };
  const expand = (focus: 'header' | 'type' | 'search') => {
    pendingFocus.current = focus;
    onToggleCollapsed?.();
  };

  // E.2: the endorsement's two placements (M-5216.5 9-1) are two
  // options here. The form still carries one document type, so the
  // selected option is read from the type and the placement together.
  const pickerType = pickerTypeFor({
    documentType,
    endorsementPlacement: formData?.endorsementPlacement,
  });

  // Wrap the document-type handler so the mobile drawer auto-closes on selection.
  // When onItemSelect is undefined (desktop), behavior is identical to a direct call.
  const handleSelect = (type: string) => {
    onDocumentTypeChange(type);
    onItemSelect?.();
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];

    const results: SearchResult[] = [];

    // Search paragraphs
    for (const p of paragraphs) {
      if (results.length >= 20) break;
      const contentClean = stripFormatting(p.content || '').toLowerCase();
      const titleClean = (p.title || '').toLowerCase();
      if (contentClean.includes(q) || titleClean.includes(q)) {
        results.push({
          type: 'paragraph',
          label: p.title ? `${p.title}` : `Paragraph`,
          snippet: getSnippet(p.content || p.title || '', searchQuery),
          elementId: `paragraph-${p.id}`,
        });
      }
    }

    // Search form data
    if (formData) {
      collectFieldResults(formData, q, results);
    }

    return results;
  }, [searchQuery, paragraphs, formData]);

  return (
    <aside
      ref={asideRef}
      onFocus={() => { focusInside.current = true; }}
      onBlur={(e) => {
        // relatedTarget is null when the focused control was hidden: keep the flag.
        if (e.relatedTarget && !asideRef.current?.contains(e.relatedTarget as Node)) focusInside.current = false;
      }}
      aria-label="Document types and search"
      className={cn(
        isCollapsed ? "w-12" : "w-64",
        "bg-card border-r border-border hidden md:flex flex-col h-full overflow-hidden transition-[width] motion-reduce:transition-none",
        className,
      )}
    >
      {isCollapsed && (
        <div className="flex flex-col items-center gap-1 py-2">
          <RailButton ref={railToggleRef} label="Expand sidebar" expanded={false} controls={contentId} onClick={() => expand('header')}>
            <PanelLeftOpen className="w-4 h-4" />
          </RailButton>
          <RailButton label="Document type" expanded={false} controls={contentId} onClick={() => expand('type')}>
            <FileText className="w-4 h-4" />
          </RailButton>
          <RailButton label="Find in document" expanded={false} controls={contentId} onClick={() => expand('search')}>
            <Search className="w-4 h-4" />
          </RailButton>
        </div>
      )}
      {collapsible && !isCollapsed && (
        <div className="flex justify-end px-2 pt-2">
          <RailButton ref={headerToggleRef} label="Collapse sidebar" expanded controls={contentId} onClick={collapse}>
            <PanelLeftClose className="w-4 h-4" />
          </RailButton>
        </div>
      )}
      <div
        id={contentId}
        ref={contentRef}
        hidden={isCollapsed}
        className="flex-1 min-h-0 overflow-y-auto native-scroll w-64"
      >
        {/* Document Type Selector */}
        <div className="p-4 border-b border-border">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Document Type</h2>
          <div ref={typeRef}>
          <Accordion
            type="multiple"
            defaultValue={[]}
            className="w-full"
          >
            {/* Standard Letter Group */}
            <AccordionItem value="standard-letter" className="border-none">
              <AccordionTrigger className="py-2 text-sm font-semibold text-foreground hover:no-underline">
                <span className="flex items-center">
                  <Mail className="w-4 h-4 mr-2 text-primary" />
                  Standard Letter
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="space-y-1 pl-2">
                  <DocumentTypeButton
                    active={documentType === 'basic'}
                    onClick={() => handleSelect('basic')}
                    label="Basic Letter"
                  />
                  <DocumentTypeButton
                    active={documentType === 'multiple-address'}
                    onClick={() => handleSelect('multiple-address')}
                    label="Multiple-Address Letter"
                  />
                  <DocumentTypeButton
                    active={pickerType === 'endorsement'}
                    onClick={() => handleSelect('endorsement')}
                    label="Endorsement"
                  />
                  <DocumentTypeButton
                    active={pickerType === SAME_PAGE_ENDORSEMENT_OPTION}
                    onClick={() => handleSelect(SAME_PAGE_ENDORSEMENT_OPTION)}
                    label="Same-Page Endorsement"
                  />
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Memorandums Group */}
            <AccordionItem value="memorandums" className="border-none">
              <AccordionTrigger className="py-2 text-sm font-semibold text-foreground hover:no-underline">
                <span className="flex items-center">
                  <Notebook className="w-4 h-4 mr-2 text-primary" />
                  Memorandums
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="space-y-1 pl-2">
                  <DocumentTypeButton
                    active={documentType === 'mfr'}
                    onClick={() => handleSelect('mfr')}
                    label="Memorandum for the Record"
                  />
                  <DocumentTypeButton
                    active={documentType === 'from-to-memo'}
                    onClick={() => handleSelect('from-to-memo')}
                    label="From-To Memorandum"
                  />
                  <DocumentTypeButton
                    active={documentType === 'letterhead-memo'}
                    onClick={() => handleSelect('letterhead-memo')}
                    label="Letterhead Memorandum"
                  />
                  <DocumentTypeButton
                    active={documentType === 'moa'}
                    onClick={() => handleSelect('moa')}
                    label="Memorandum of Agreement"
                  />
                  <DocumentTypeButton
                    active={documentType === 'mou'}
                    onClick={() => handleSelect('mou')}
                    label="Memorandum of Understanding"
                  />
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Staffing Papers Group */}
            <AccordionItem value="staffing-papers" className="border-none">
              <AccordionTrigger className="py-2 text-sm font-semibold text-foreground hover:no-underline">
                <span className="flex items-center">
                  <FileText className="w-4 h-4 mr-2 text-primary" />
                  Staffing Papers
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="space-y-1 pl-2">
                  <DocumentTypeButton
                    active={documentType === 'information-paper'}
                    onClick={() => handleSelect('information-paper')}
                    label="Information Paper"
                  />
                  <DocumentTypeButton
                    active={documentType === 'position-paper'}
                    onClick={() => handleSelect('position-paper')}
                    label="Position Paper"
                  />
                  <DocumentTypeButton
                    active={documentType === 'decision-paper'}
                    onClick={() => handleSelect('decision-paper')}
                    label="Decision Paper"
                  />
                  <DocumentTypeButton
                    active={documentType === 'coordination-page'}
                    onClick={() => handleSelect('coordination-page')}
                    label="Coordination Page"
                  />
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* External & Executive Group */}
            <AccordionItem value="external-executive" className="border-none">
              <AccordionTrigger className="py-2 text-sm font-semibold text-foreground hover:no-underline">
                <span className="flex items-center">
                  <Briefcase className="w-4 h-4 mr-2 text-primary" />
                  External & Executive
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="space-y-1 pl-2">
                  <DocumentTypeButton
                    active={documentType === 'business-letter'}
                    onClick={() => handleSelect('business-letter')}
                    label="Business Letter"
                  />
                  <DocumentTypeButton
                    active={documentType === 'executive-correspondence'}
                    onClick={() => handleSelect('executive-correspondence')}
                    label="Executive Correspondence"
                  />
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* DLA Correspondence Group */}
            <AccordionItem value="dla-correspondence" className="border-none">
              <AccordionTrigger className="py-2 text-sm font-semibold text-foreground hover:no-underline">
                <span className="flex items-center">
                  <Building2 className="w-4 h-4 mr-2 text-primary" />
                  DLA Correspondence
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="space-y-1 pl-2">
                  <DocumentTypeButton
                    active={documentType === 'dla-memorandum'}
                    onClick={() => handleSelect('dla-memorandum')}
                    label="Standard Memorandum"
                  />
                  <DocumentTypeButton
                    active={documentType === 'dla-business-letter'}
                    onClick={() => handleSelect('dla-business-letter')}
                    label="Business Letter (DLA)"
                  />
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Directives Group */}
            <AccordionItem value="directives" className="border-none">
              <AccordionTrigger className="py-2 text-sm font-semibold text-foreground hover:no-underline">
                <span className="flex items-center">
                  <ScrollText className="w-4 h-4 mr-2 text-primary" />
                  Directives
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="space-y-1 pl-2">
                  <DocumentTypeButton
                    active={documentType === 'mco'}
                    onClick={() => handleSelect('mco')}
                    label="Marine Corps Order"
                  />
                  <DocumentTypeButton
                    active={documentType === 'bulletin'}
                    onClick={() => handleSelect('bulletin')}
                    label="Marine Corps Bulletin"
                  />
                  <DocumentTypeButton
                    active={documentType === 'volume'}
                    onClick={() => handleSelect('volume')}
                    label="Volume"
                  />
                  <DocumentTypeButton
                    active={documentType === 'secnav-instruction'}
                    onClick={() => handleSelect('secnav-instruction')}
                    label="SECNAV Instruction"
                  />
                  <DocumentTypeButton
                    active={documentType === 'secnav-notice'}
                    onClick={() => handleSelect('secnav-notice')}
                    label="SECNAV Notice"
                  />
                  <DocumentTypeButton
                    active={documentType === 'change-transmittal'}
                    onClick={() => handleSelect('change-transmittal')}
                    label="Change Transmittal"
                  />
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Forms Group */}
            <AccordionItem value="forms" className="border-none">
              <AccordionTrigger className="py-2 text-sm font-semibold text-foreground hover:no-underline">
                <span className="flex items-center">
                  <ClipboardList className="w-4 h-4 mr-2 text-primary" />
                  Forms
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="space-y-1 pl-2">
                  <DocumentTypeButton
                    active={documentType === 'aa-form'}
                    onClick={() => handleSelect('aa-form')}
                    label="AA Form (NAVMC 10274)"
                  />
                  <DocumentTypeButton
                    active={documentType === 'page11'}
                    onClick={() => handleSelect('page11')}
                    label="Pg. 11 (NAVMC 118(11))"
                  />
                  <DocumentTypeButton
                    active={documentType === 'navmc10922'}
                    onClick={() => handleSelect('navmc10922')}
                    label="Dependency Application (NAVMC 10922)"
                  />
                  <DocumentTypeButton
                    active={documentType === 'navmc10132'}
                    onClick={() => handleSelect('navmc10132')}
                    label="Unit Punishment Book (NAVMC 10132)"
                  />
                  <DocumentTypeButton
                    active={documentType === 'navmc11106'}
                    onClick={() => handleSelect('navmc11106')}
                    label="COLA Application (NAVMC 11106)"
                  />
                  <DocumentTypeButton
                    active={documentType === 'dd1561'}
                    onClick={() => handleSelect('dd1561')}
                    label="Family Separation Allowance (DD 1561)"
                  />
                  <DocumentTypeButton
                    active={documentType === 'dd368'}
                    onClick={() => handleSelect('dd368')}
                    label="Conditional Release (DD 368)"
                  />
                  <DocumentTypeButton
                    active={documentType === 'tla-packet'}
                    onClick={() => handleSelect('tla-packet')}
                    label="TLA Packet"
                  />
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Counseling Worksheets Group. Not a form: MCO 1500.61 para
                5.b(1) prescribes none, so the entry is a guided session
                with a record at the end (docs/COUNSELING_FORM_PLAN.md). */}
            <AccordionItem value="counseling-worksheets" className="border-none">
              <AccordionTrigger className="py-2 text-sm font-semibold text-foreground hover:no-underline">
                <span className="flex items-center">
                  <Users className="w-4 h-4 mr-2 text-primary" />
                  Counseling Worksheets
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="space-y-1 pl-2">
                  <DocumentTypeButton
                    active={documentType === 'counseling'}
                    onClick={() => handleSelect('counseling')}
                    label="Counseling Worksheet"
                  />
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Technical Publication Group */}
            <AccordionItem value="technical-publication" className="border-none">
              <AccordionTrigger className="py-2 text-sm font-semibold text-foreground hover:no-underline">
                <span className="flex items-center">
                  <FileText className="w-4 h-4 mr-2 text-primary" />
                  Technical Publication
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="space-y-1 pl-2">
                  <DocumentTypeButton
                    active={documentType === 'i-type'}
                    onClick={() => handleSelect('i-type')}
                    label="I-Type"
                  />
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Investigations Group. The letters live under their own types;
                Browse Templates gathers them with its Investigations filter. */}
            <AccordionItem value="investigations" className="border-none">
              <AccordionTrigger className="py-2 text-sm font-semibold text-foreground hover:no-underline">
                <span className="flex items-center">
                  <Scale className="w-4 h-4 mr-2 text-primary" />
                  Investigations
                </span>
              </AccordionTrigger>
              <AccordionContent className="pb-2">
                <div className="space-y-1 pl-2">
                  <DocumentTypeButton
                    active={documentType === 'investigation-report'}
                    onClick={() => handleSelect('investigation-report')}
                    label="Investigation Report"
                  />
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          </div>

          {/* AMHS - Single Item Group */}
          <div className="border-none mt-1">
            <button
              onClick={() => handleSelect('amhs')}
              className={cn(
                "w-full flex items-center py-2 text-sm font-semibold hover:no-underline transition-all text-left",
                documentType === 'amhs' ? "text-primary" : "text-foreground hover:text-primary/80"
              )}
            >
              <MessageSquare className="w-4 h-4 mr-2 text-primary" />
              AMHS Message
            </button>
          </div>
        </div>

        {/* Find in Document */}
        <div className="p-4">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Find in Document</h2>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            {/* D.8: the audit counted this input among the five visible
                controls with no accessible name - a placeholder is not
                one, and it disappears the moment anything is typed. */}
            <input
              ref={searchRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              aria-label="Find in document"
              className="w-full pl-8 pr-8 py-1.5 text-sm rounded-md border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center max-sm:min-h-11 max-sm:min-w-11 text-muted-foreground hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {searchQuery.trim().length >= 2 && (
            <div className="mt-3 space-y-1">
              {searchResults.length > 0 ? (
                <>
                  <div className="text-[10px] font-bold text-muted-foreground uppercase mb-2">
                    {searchResults.length} result{searchResults.length !== 1 ? 's' : ''}
                  </div>
                  {searchResults.map((result, i) => (
                    <button
                      key={i}
                      onClick={() => scrollToResult(result, searchQuery)}
                      className="w-full text-left px-2 py-1.5 rounded-md hover:bg-muted transition-colors group"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground group-hover:text-primary">
                        {result.type === 'paragraph' ? (
                          <Type className="w-3 h-3 shrink-0 text-muted-foreground" />
                        ) : (
                          <FileInput className="w-3 h-3 shrink-0 text-muted-foreground" />
                        )}
                        {result.label}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate mt-0.5 pl-[18px]">
                        {result.snippet}
                      </div>
                    </button>
                  ))}
                </>
              ) : (
                <div className="text-xs text-muted-foreground text-center py-4">
                  No matches found
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

const RailButton = React.forwardRef<HTMLButtonElement, {
  label: string;
  expanded: boolean;
  controls: string;
  onClick: () => void;
  children: React.ReactNode;
}>(function RailButton({ label, expanded, controls, onClick, children }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-expanded={expanded}
      aria-controls={controls}
      className="inline-flex items-center justify-center h-9 w-9 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </button>
  );
});

function DocumentTypeButton({ active, onClick, label, isSpecial }: { active: boolean, onClick: () => void, label: string, isSpecial?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "w-full text-left flex items-center px-2 py-1.5 text-sm font-medium rounded-md group transition-colors",
        active
          ? "text-primary bg-primary/10 border border-primary/20 shadow-sm"
          : "text-muted-foreground hover:bg-muted hover:text-foreground border border-transparent"
      )}
    >
      <span className={cn(
        "w-4 h-4 rounded-full border mr-2 flex items-center justify-center transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-muted-foreground/30 group-hover:border-muted-foreground/50"
      )}>
        {active && <span className="w-1.5 h-1.5 rounded-full bg-background"></span>}
      </span>
      {label}
    </button>
  );
}
