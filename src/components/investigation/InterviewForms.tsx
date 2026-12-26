'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { clearedForExport } from '@/lib/export-gate';
import { JAGMAN_A2 } from '@/lib/jagman-appendix-a2';

const toggle = (list: number[], n: number, on: boolean) => (on ? [...list, n].sort((a, b) => a - b) : list.filter((x) => x !== n));

function Choices({ legend, items, picked, onChange }: { legend: string; items: readonly string[]; picked: number[]; onChange: (next: number[]) => void }) {
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-medium">{legend}</legend>
      {items.map((item, i) => (
        <Label key={item} className="flex items-start gap-2 text-sm font-normal">
          <Checkbox checked={picked.includes(i)} onCheckedChange={(on) => onChange(toggle(picked, i, on === true))} />
          {item}
        </Label>
      ))}
    </fieldset>
  );
}

/** Asks first when the details hold sensitive data, like every other download. */
async function download(details: unknown, bytes: Uint8Array, fileName: string) {
  if (!(await clearedForExport(details))) return;
  const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** One PDF per person interviewed. Names and dates live in this component only and are never saved. */
export function InterviewForms({ lineOfDuty }: { lineOfDuty: boolean }) {
  const [name, setName] = useState('');
  const [injuryDate, setInjuryDate] = useState('');
  const [authorities, setAuthorities] = useState<number[]>([]);
  const [purposes, setPurposes] = useState<number[]>([]);
  const [voluntary, setVoluntary] = useState<number[]>([]);
  const [determinations, setDeterminations] = useState<('personnel' | 'disciplinary')[]>(['personnel']);
  const P = JAGMAN_A2.privacyAct;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Print one for each person you interview. These details are not saved.</p>
      <Label htmlFor="interviewee">Person interviewed</Label>
      <Input id="interviewee" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      <details>
        <summary className="cursor-pointer text-sm font-medium">Privacy Act statement (JAGMAN A-2-h)</summary>
        <div className="mt-2 space-y-4">
          <Choices legend="Other authorities that apply" items={P.authorities} picked={authorities} onChange={setAuthorities} />
          <Choices legend="Purposes" items={P.purposes} picked={purposes} onChange={setPurposes} />
          <Choices legend="Disclosure statement" items={P.voluntary.map((v) => v.when)} picked={voluntary} onChange={setVoluntary} />
          {voluntary.includes(0) && (
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Determinations named in that statement</legend>
              {(['personnel', 'disciplinary'] as const).map((k) => (
                <Label key={k} className="flex items-center gap-2 text-sm font-normal">
                  <Checkbox checked={determinations.includes(k)} onCheckedChange={(on) => setDeterminations((prev) => (on ? [...prev, k] : prev.filter((x) => x !== k)))} />
                  {k} determinations
                </Label>
              ))}
            </fieldset>
          )}
          <p className="text-sm text-muted-foreground">If a law or order makes disclosure mandatory, see a judge advocate. That statement must be tailored.</p>
          <Button
            type="button"
            disabled={purposes.length === 0 || voluntary.length === 0}
            onClick={async () => {
              const { renderPrivacyAct } = await import('@/lib/jagman-a2-forms');
              await download({ name }, (await renderPrivacyAct(name, { authorities, purposes, voluntary, determinations })).bytes, 'Privacy Act statement.pdf');
            }}
          >
            Download Privacy Act statement
          </Button>
        </div>
      </details>
      {lineOfDuty && (
        <details>
          <summary className="cursor-pointer text-sm font-medium">Injury statement warning (JAGMAN A-2-j)</summary>
          <div className="mt-2 space-y-2">
            <Label htmlFor="injury-date">Date the injury or disease was sustained or discovered</Label>
            <Input id="injury-date" autoComplete="off" value={injuryDate} onChange={(e) => setInjuryDate(e.target.value)} />
            <Button
              type="button"
              onClick={async () => {
                const { renderInjuryWarning } = await import('@/lib/jagman-a2-forms');
                await download({ name, injuryDate }, (await renderInjuryWarning({ name, date: injuryDate })).bytes, 'Injury statement warning.pdf');
              }}
            >
              Download injury statement warning
            </Button>
          </div>
        </details>
      )}
    </div>
  );
}
