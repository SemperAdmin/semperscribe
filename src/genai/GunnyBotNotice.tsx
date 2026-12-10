import React from 'react';
import { Bot } from 'lucide-react';

/**
 * What the default build shows wherever GunnyBot would appear (POA&M 05).
 * A notice only: no input, button, link or working action. The wording is
 * fixed by the POA&M brief. It names no address or port on purpose:
 * scripts/check-genai-strings.mjs fails a build that carries one.
 */
export const GUNNYBOT_NOTICE_TITLE = 'GunnyBot helper not yet available';
export const GUNNYBOT_NOTICE_BODY =
  'GunnyBot explains your work using GenAI.mil through a small helper that runs on your own computer. ' +
  'The helper is not available for download until this app is approved for official use.';
export const GUNNYBOT_NOTICE_HOW =
  'How it would work: the helper runs only on your computer, talks only to GenAI.mil, and keeps your key in memory only.';

export function GunnyBotNotice() {
  return (
    <section
      aria-labelledby="gunnybot-notice-title"
      data-testid="gunnybot-notice"
      className="mt-4 rounded-md border border-border bg-muted/30 p-4 space-y-2"
    >
      <h3 id="gunnybot-notice-title" className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Bot className="w-4 h-4 shrink-0" aria-hidden="true" />
        {GUNNYBOT_NOTICE_TITLE}
      </h3>
      <p className="text-sm text-foreground">{GUNNYBOT_NOTICE_BODY}</p>
      <p className="text-xs text-muted-foreground">{GUNNYBOT_NOTICE_HOW}</p>
    </section>
  );
}
