'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Paperclip, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { openInvestigationTemplates } from '@/hooks/useTemplates';
import { fileToAttachment, type EnclosureAttachment, type EnclosureRow } from '@/lib/enclosure-rows';
import {
  citeEnclosures, deleteEnclosure, deleteFinding, enclosureCiters, enclosureNumbers, enclosureTitle, findingCiters,
  findingNumbers, formatCitation, LOD_COMBINATIONS, lodApplies, newReportId, orderEnclosures, renumberedCitations,
  type CitedSection, type EnclosureKind, type InvestigationReport, type LodDetermination,
} from '@/lib/investigation-report';
import { InterviewForms } from './InterviewForms';
import { ENCLOSURE_KINDS, LinkPicker } from './LinkPicker';

/** 0208c and A-2-e: what the preliminary statement covers. */
const STATEMENT_PROMPTS = [
  'Nature of the investigation, citing reference (a) and the appointing order',
  'Name and organization of any judge advocate consulted',
  'Extensions of time requested and granted',
  'Difficulties met, and evidence that could not be obtained',
  'If the matter was first referred to NCIS, that NCIS did not object to proceeding',
  'Location of original evidence, with the custodian\'s name and telephone number',
];

/** A-2-k. A working checklist that never prints. */
const LOD_CHECKLIST: readonly { id: string; label: string }[] = [
  { id: 'identity', label: 'Name, grade, occupation and station or residence of everyone killed or injured' },
  { id: 'facts', label: 'All facts leading up to and connected with the injury, disease or death' },
  { id: 'records', label: 'Police, hospital, clinical, autopsy and toxicology records, or where the originals are' },
  { id: 'site', label: 'Site and terrain, with photographs, maps or diagrams' },
  { id: 'duty-status', label: 'Duty, leave, liberty or unauthorized absence status at the time' },
  { id: 'reservist', label: 'Reservists: duty status, travel times, route and method' },
  { id: 'injuries', label: 'Nature and extent of injuries, hospitalization, civilian costs and lost time' },
  { id: 'impairment', label: 'Evidence of intoxication or impairment, with test results' },
  { id: 'mental', label: 'Mental competence, required in every suicide or attempted suicide' },
  { id: 'privacy-act', label: 'Privacy Act compliance for each enclosure with solicited personal information' },
  { id: 'warnings', label: 'Section 0212 warning before any injured member\'s statement' },
];

type TextSection = 'preliminaryStatement' | 'findings' | 'opinions' | 'recommendations';
type Picker = { section: CitedSection | 'opinions' | 'lineOfDuty'; id: string };

interface InvestigationSectionsProps {
  report: InvestigationReport;
  rows: readonly EnclosureRow[];
  files: ReadonlyMap<string, EnclosureAttachment>;
  /** `files` is keyed by enclosure id. */
  onChange: (next: InvestigationReport, files?: ReadonlyMap<string, EnclosureAttachment>) => void;
  onUnbindFile: (rowKey: string) => void;
}

function Section({ title, help, children }: { title: string; help?: string; children: React.ReactNode }) {
  return (
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {help && <p className="text-sm text-muted-foreground">{help}</p>}
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

export function InvestigationSections({ report, rows, files, onChange, onUnbindFile }: InvestigationSectionsProps) {
  const { toast } = useToast();
  const [picker, setPicker] = useState<Picker | null>(null);
  const encl = enclosureNumbers(report);
  const ff = findingNumbers(report);
  const patch = (next: Partial<InvestigationReport>) => onChange({ ...report, ...next });

  const setItems = (section: TextSection, items: { id: string; text: string }[]) =>
    onChange(orderEnclosures({ ...report, [section]: items } as InvestigationReport));

  const addItem = (section: TextSection) => {
    const base = { id: newReportId(section), text: '' };
    const item = section === 'opinions' ? { ...base, findingIds: [] } : section === 'recommendations' ? base : { ...base, enclosureIds: [] };
    setItems(section, [...report[section], item]);
  };

  const moveItem = (section: TextSection, index: number, by: -1 | 1) => {
    const items = [...report[section]] as { id: string; text: string }[];
    [items[index], items[index + by]] = [items[index + by], items[index]];
    setItems(section, items);
  };

  const removeItem = (section: TextSection, id: string) => {
    if (section !== 'findings') return setItems(section, report[section].filter((p) => p.id !== id));
    const citers = findingCiters(report, id);
    if (citers.length > 0 && !window.confirm(`This finding is cited by ${citers.join(', ')}. Delete it and remove those citations?`)) return;
    onChange(deleteFinding(report, id));
  };

  const removeEnclosure = (id: string) => {
    const citers = enclosureCiters(report, id);
    if (citers.length > 0 && !window.confirm(`Enclosure (${encl.get(id)}) is cited by ${citers.join(', ')}. Delete it and remove those citations?`)) return;
    onChange(deleteEnclosure(report, id));
  };

  const cite = (section: CitedSection, id: string, ids: string[], added: Parameters<typeof citeEnclosures>[4] = [], newFiles?: ReadonlyMap<string, EnclosureAttachment>) => {
    const next = citeEnclosures(report, section, id, ids, added);
    onChange(next, newFiles);
    const changed = renumberedCitations(report, next, id);
    if (changed > 0) {
      toast({ title: 'Enclosures renumbered', description: `Enclosures follow the order they are first cited. ${changed} other citation${changed === 1 ? '' : 's'} updated to match.` });
    }
  };

  const citeFindings = (target: Picker, ids: string[]) => {
    // Report order, so numbers read lowest first.
    const findingIds = report.findings.filter((f) => ids.includes(f.id)).map((f) => f.id);
    if (target.section === 'lineOfDuty') patch({ lineOfDuty: { determination: report.lineOfDuty?.determination ?? '', findingIds } });
    else patch({ opinions: report.opinions.map((o) => (o.id === target.id ? { ...o, findingIds } : o)) });
  };

  const linksOf = (target: Picker): string[] => {
    if (target.section === 'lineOfDuty') return report.lineOfDuty?.findingIds ?? [];
    if (target.section === 'opinions') return report.opinions.find((o) => o.id === target.id)?.findingIds ?? [];
    return report[target.section].find((p) => p.id === target.id)?.enclosureIds ?? [];
  };

  const citationBar = (target: Picker) => {
    const ids = linksOf(target);
    const isEncl = target.section === 'preliminaryStatement' || target.section === 'findings';
    const text = formatCitation(isEncl ? 'encl' : 'ff', ids, isEncl ? encl : ff);
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setPicker(target)}>
          <Plus className="mr-1 h-3 w-3" />{isEncl ? 'Add enclosures' : 'Add findings'}
        </Button>
        {text && (
          <span className="inline-flex items-center gap-1 rounded bg-muted px-2 py-1 text-sm">
            {text}
            <button
              type="button"
              aria-label={`Remove citation ${text}`}
              onClick={() => (target.section === 'preliminaryStatement' || target.section === 'findings'
                ? cite(target.section, target.id, [])
                : citeFindings(target, []))}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        )}
      </div>
    );
  };

  const paragraphs = (section: TextSection, noun: string) => (
    <>
      {report[section].map((p, i) => (
        <div key={p.id} className="space-y-2 rounded border border-border p-3">
          <div className="flex items-center justify-between">
            <Label htmlFor={p.id}>{noun} {section === 'findings' ? ff.get(p.id) ?? '(blank)' : i + 1}</Label>
            <div>
              <Button type="button" variant="ghost" size="sm" aria-label={`Move ${noun} ${i + 1} up`} disabled={i === 0} onClick={() => moveItem(section, i, -1)}><ChevronUp className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="sm" aria-label={`Move ${noun} ${i + 1} down`} disabled={i === report[section].length - 1} onClick={() => moveItem(section, i, 1)}><ChevronDown className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="sm" aria-label={`Delete ${noun} ${i + 1}`} onClick={() => removeItem(section, p.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </div>
          <Textarea
            id={p.id}
            value={p.text}
            onChange={(e) => setItems(section, (report[section] as { id: string; text: string }[]).map((x) => (x.id === p.id ? { ...x, text: e.target.value } : x)))}
          />
          {section !== 'recommendations' && citationBar({ section, id: p.id })}
        </div>
      ))}
      <Button type="button" variant="outline" onClick={() => addItem(section)}><Plus className="mr-1 h-4 w-4" />Add {noun.toLowerCase()}</Button>
    </>
  );

  const attach = async (id: string, file: File | undefined) => {
    if (!file) return;
    try {
      onChange(report, new Map([[id, await fileToAttachment(file)]]));
    } catch (e) {
      toast({ title: 'File not attached', description: e instanceof Error ? e.message : String(e), variant: 'destructive' });
    }
  };

  const pickingEnclosures = picker?.section === 'preliminaryStatement' || picker?.section === 'findings';
  const showRecommendations = report.recommendationsRequested || report.recommendations.some((r) => r.text.trim());

  return (
    <>
      <Section title="Setup" help="Include only the personal information the report needs (JAGMAN 0207e), and set any marking under Classification.">
        <Label htmlFor="incident-type">Incident type</Label>
        <select
          id="incident-type"
          className="w-full rounded border border-input bg-background p-2 text-sm"
          value={report.incidentType}
          onChange={(e) => patch({ incidentType: e.target.value as InvestigationReport['incidentType'] })}
        >
          <option value="general">General</option>
          <option value="line-of-duty">Line of duty</option>
        </select>
        <div className="flex items-center gap-2">
          <Switch id="death-case" checked={report.deathCase} onCheckedChange={(deathCase) => patch({ deathCase })} />
          <Label htmlFor="death-case">Death case</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id="recs-requested" checked={report.recommendationsRequested} onCheckedChange={(recommendationsRequested) => patch({ recommendationsRequested })} />
          <Label htmlFor="recs-requested">The convening authority asked for recommendations</Label>
        </div>
        <Button type="button" variant="link" className="h-auto p-0" onClick={openInvestigationTemplates}>Browse investigation letters</Button>
      </Section>

      <Section title="Preliminary Statement" help="State how the investigation was done, not what it found.">
        <ul className="list-disc pl-5 text-sm text-muted-foreground">{STATEMENT_PROMPTS.map((p) => <li key={p}>{p}</li>)}</ul>
        {paragraphs('preliminaryStatement', 'Paragraph')}
      </Section>

      <Section title="Findings of Fact" help="One fact each, specific about time, place and person. Every finding cites at least one enclosure.">
        {paragraphs('findings', 'Finding')}
      </Section>

      <Section title="Opinions" help="Reasonable conclusions drawn from the findings. Every opinion cites the findings that support it.">
        {paragraphs('opinions', 'Opinion')}
      </Section>

      <Section title="Enclosures" help="Numbered in the order they are first cited. The appointing order is always enclosure (1).">
        {report.enclosures.map((e, i) => {
          const row = rows[i];
          const file = row?.fileId ? files.get(row.fileId) : undefined;
          const citers = enclosureCiters(report, e.id);
          return (
            <div key={e.id} className="space-y-2 rounded border border-border p-3">
              <div className="flex items-center gap-2">
                <Label htmlFor={e.id}>({i + 1})</Label>
                <Input id={e.id} value={e.title} aria-label={`Enclosure ${i + 1} title`} onChange={(ev) => patch({ enclosures: report.enclosures.map((x) => (x.id === e.id ? { ...x, title: ev.target.value } : x)) })} />
                <select
                  aria-label={`Enclosure ${i + 1} kind`}
                  className="rounded border border-input bg-background p-2 text-sm"
                  value={e.kind}
                  onChange={(ev) => onChange(orderEnclosures({ ...report, enclosures: report.enclosures.map((x) => (x.id === e.id ? { ...x, kind: ev.target.value as EnclosureKind } : x)) }))}
                >
                  {ENCLOSURE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
                </select>
                <Button type="button" variant="ghost" size="sm" aria-label={`Delete enclosure ${i + 1}`} onClick={() => removeEnclosure(e.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>
              <p className="text-sm text-muted-foreground">{citers.length > 0 ? `Cited by ${citers.join(', ')}` : 'Not cited yet'}</p>
              {file ? (
                <p className="flex items-center gap-2 text-sm">
                  <Paperclip className="h-4 w-4" />{file.fileName}
                  <Button type="button" variant="ghost" size="sm" onClick={() => onUnbindFile(row.key)}>Remove file</Button>
                </p>
              ) : (
                <Input type="file" accept=".pdf,.jpg,.jpeg,.png" aria-label={`Attach a file to enclosure ${i + 1}`} onChange={(ev) => void attach(e.id, ev.target.files?.[0])} />
              )}
            </div>
          );
        })}
      </Section>

      {showRecommendations && (
        <Section title="Recommendations" help="Only when the convening authority asked for them. Never recommend or attach a nonpunitive letter.">
          {paragraphs('recommendations', 'Recommendation')}
        </Section>
      )}

      {lodApplies(report) && (
        <Section
          title="Line of Duty"
          help="You give an opinion, not the determination. An adverse finding needs clear and convincing evidence (JAGMAN 0214). In a death case the general court-martial convening authority decides (0229d)."
        >
          {LOD_COMBINATIONS.map((c) => (
            <Label key={c.value} className="flex items-start gap-2 font-normal">
              <input
                type="radio"
                name="lod"
                checked={report.lineOfDuty?.determination === c.value}
                onChange={() => patch({ lineOfDuty: { determination: c.value as LodDetermination, findingIds: report.lineOfDuty?.findingIds ?? [] } })}
              />
              {c.label.charAt(0).toUpperCase() + c.label.slice(1)}
            </Label>
          ))}
          {citationBar({ section: 'lineOfDuty', id: 'lod' })}
          <p className="text-sm font-medium">Checklist (JAGMAN A-2-k, does not print)</p>
          {LOD_CHECKLIST.map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-2 text-sm">
              <Label htmlFor={`check-${item.id}`} className="font-normal">{item.label}</Label>
              <select
                id={`check-${item.id}`}
                className="rounded border border-input bg-background p-1"
                value={report.checklist[item.id] ?? ''}
                onChange={(e) => {
                  const checklist = { ...report.checklist };
                  if (e.target.value) checklist[item.id] = e.target.value as 'done' | 'not-applicable';
                  else delete checklist[item.id];
                  patch({ checklist });
                }}
              >
                <option value="">Open</option>
                <option value="done">Done</option>
                <option value="not-applicable">Not applicable</option>
              </select>
            </div>
          ))}
        </Section>
      )}

      <Section title="Interview Forms"><InterviewForms lineOfDuty={report.incidentType === 'line-of-duty'} /></Section>

      {picker && (
        <LinkPicker
          title={pickingEnclosures ? 'Add enclosures' : 'Add findings'}
          description={pickingEnclosures ? 'Choose what supports this paragraph, or add a new enclosure. Numbers are set for you.' : 'Choose the findings that support this opinion.'}
          options={pickingEnclosures
            ? report.enclosures.map((e, i) => ({ id: e.id, label: `(${i + 1}) ${enclosureTitle(e)}` }))
            : report.findings.filter((f) => ff.has(f.id)).map((f) => ({ id: f.id, label: `(${ff.get(f.id)}) ${f.text}` }))}
          selected={linksOf(picker)}
          allowNew={pickingEnclosures}
          onClose={() => setPicker(null)}
          onConfirm={(ids, added) => {
            if (picker.section === 'preliminaryStatement' || picker.section === 'findings') {
              cite(picker.section, picker.id, ids, added.map((a) => a.enclosure), new Map(added.flatMap((a) => (a.file ? [[a.enclosure.id, a.file] as const] : []))));
            } else {
              citeFindings(picker, ids);
            }
            setPicker(null);
          }}
        />
      )}
    </>
  );
}
