'use client';

/**
 * GunnyBot, DEFAULT build (GENAI_ENABLED unset or anything but `true`).
 *
 * next.config.ts aliases `@/genai` to this file at build time, so the
 * real assistant (src/lib/gunnybot, src/components/gunnybot, the store)
 * never enters the bundle. GunnyBot stays in the source as a planned
 * capability, non-functional and absent from every deployed build until
 * the app is approved for official use (POA&M 05).
 *
 * What this build shows: the Settings > Assistant tab renders the notice
 * and nothing else. Every other entry point (header button, menu items,
 * panel, draft, rewrite and review controls) renders nothing.
 *
 * The runtime slot removes what older builds stored for the assistant,
 * once per load. See lib/genai-storage-cleanup.ts.
 *
 * Exports and types match ./index.tsx; tests/genai-flag.test.ts checks it.
 */
import { useEffect } from 'react';
import { GunnyBotNotice } from './GunnyBotNotice';
import { clearStoredAssistantSettings } from '@/lib/genai-storage-cleanup';

export const GENAI_ENABLED: boolean = false;

export function GunnyBotPanel(_props: { documentType?: string } = {}): null {
  return null;
}

export function GunnyBotRuntime(): null {
  useEffect(() => {
    void clearStoredAssistantSettings();
  }, []);
  return null;
}

export function GunnyBotSettings() {
  return <GunnyBotNotice />;
}

export function GunnyBotDraftControl(_props: { documentType: string; onInsert: (text: string) => void }): null {
  return null;
}

export function GunnyBotRewriteControl(_props: { content: string; onAccept: (text: string) => void }): null {
  return null;
}

export function GunnyBotReviewSection(_props: {
  documentType: string;
  subject: string;
  body: string;
  unavailableReason?: string | null;
}): null {
  return null;
}

export function reviewUnavailableReason(_documentType: string | undefined): string | null {
  return null;
}

export function useOpenGunnyBot(): (open: boolean) => void {
  return noop;
}

function noop(): void {}
