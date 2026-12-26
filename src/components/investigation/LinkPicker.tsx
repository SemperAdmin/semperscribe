'use client';

import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { fileToAttachment, type EnclosureAttachment } from '@/lib/enclosure-rows';
import { newReportId, type EnclosureKind, type ReportEnclosure } from '@/lib/investigation-report';

export const ENCLOSURE_KINDS: readonly { value: EnclosureKind; label: string }[] = [
  { value: 'statement', label: 'Statement' },
  { value: 'document', label: 'Document' },
  { value: 'photo', label: 'Photograph' },
  { value: 'physical', label: 'Physical evidence' },
  { value: 'appointing-order', label: 'Appointing order' },
  { value: 'other', label: 'Other' },
];

export interface NewEnclosure { enclosure: ReportEnclosure; file?: EnclosureAttachment }

interface LinkPickerProps {
  title: string;
  description: string;
  options: readonly { id: string; label: string }[];
  selected: readonly string[];
  /** Offers the new-enclosure fields. Off when picking findings. */
  allowNew?: boolean;
  onConfirm: (ids: string[], added: NewEnclosure[]) => void;
  onClose: () => void;
}

/** Picks what a paragraph cites. Mounted only while open, so it always starts from the current links. */
export function LinkPicker({ title, description, options, selected, allowNew, onConfirm, onClose }: LinkPickerProps) {
  const [ids, setIds] = useState<string[]>([...selected]);
  const [added, setAdded] = useState<NewEnclosure[]>([]);
  const [draft, setDraft] = useState<{ title: string; kind: EnclosureKind }>({ title: '', kind: 'statement' });
  const [file, setFile] = useState<EnclosureAttachment>();
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const draftEnclosure = (): NewEnclosure[] =>
    draft.title.trim() ? [{ enclosure: { id: newReportId('encl'), title: draft.title.trim(), kind: draft.kind }, file }] : [];

  const addAnother = () => {
    setAdded((prev) => [...prev, ...draftEnclosure()]);
    setDraft({ title: '', kind: 'statement' });
    setFile(undefined);
    if (fileInput.current) fileInput.current.value = '';
  };

  const pickFile = async (picked: File | undefined) => {
    setError('');
    if (!picked) return setFile(undefined);
    try {
      const attachment = await fileToAttachment(picked);
      setFile(attachment);
      setDraft((d) => (d.title.trim() ? d : { ...d, title: attachment.title }));
    } catch (e) {
      setFile(undefined);
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {options.length === 0 && <p className="text-sm text-muted-foreground">Nothing to pick yet.</p>}
          {options.map((o) => (
            <Label key={o.id} className="flex items-start gap-2 font-normal">
              <Checkbox
                checked={ids.includes(o.id)}
                onCheckedChange={(on) => setIds((prev) => (on ? [...prev, o.id] : prev.filter((id) => id !== o.id)))}
              />
              {o.label}
            </Label>
          ))}
          {added.map((a) => (
            <p key={a.enclosure.id} className="text-sm">New: {a.enclosure.title}{a.file ? ` (${a.file.fileName})` : ''}</p>
          ))}
        </div>
        {allowNew && (
          <fieldset className="space-y-2 rounded border border-border p-3">
            <legend className="px-1 text-sm font-medium">New enclosure</legend>
            <Label htmlFor="new-encl-title">Title</Label>
            <Input id="new-encl-title" value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} />
            <Label htmlFor="new-encl-kind">Kind</Label>
            <select
              id="new-encl-kind"
              className="w-full rounded border border-input bg-background p-2 text-sm"
              value={draft.kind}
              onChange={(e) => setDraft((d) => ({ ...d, kind: e.target.value as EnclosureKind }))}
            >
              {ENCLOSURE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
            <Label htmlFor="new-encl-file">File (optional: PDF, JPG or PNG)</Label>
            <Input id="new-encl-file" ref={fileInput} type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => void pickFile(e.target.files?.[0])} />
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="button" variant="outline" size="sm" disabled={!draft.title.trim()} onClick={addAnother}>Add another</Button>
          </fieldset>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" onClick={() => onConfirm(ids, [...added, ...(allowNew ? draftEnclosure() : [])])}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
