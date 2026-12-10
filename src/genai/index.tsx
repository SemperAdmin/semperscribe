/**
 * GunnyBot, ENABLED build (GENAI_ENABLED=true).
 *
 * Every app module reaches GunnyBot through `@/genai` and nowhere else.
 * In a default build next.config.ts aliases `@/genai` to ./disabled.tsx,
 * so neither this file nor anything under src/lib/gunnybot or
 * src/components/gunnybot enters the bundle: no proxy calls, no key
 * handling, no GenAI.mil address, no loopback address. Only the literal
 * build-time value GENAI_ENABLED=true resolves `@/genai` here. There is
 * no runtime switch.
 *
 * Tests (vitest) do not read next.config.ts, so they resolve `@/genai`
 * to this file and keep exercising the real assistant code. The default
 * build's surface is tested through ./disabled.tsx directly.
 *
 * ./disabled.tsx must export the same names with the same types;
 * tests/genai-flag.test.ts holds the two together.
 */
import { useGunnyStore } from '@/store/gunnyStore';

export const GENAI_ENABLED: boolean = true;

export { GunnyBotPanel } from '@/components/gunnybot/GunnyBotPanel';
export { GunnyBotRuntime } from '@/components/gunnybot/GunnyBotRuntime';
export { GunnyBotSettings } from '@/components/gunnybot/GunnyBotSettings';
export { GunnyBotDraftControl } from '@/components/gunnybot/GunnyBotDraftControl';
export { GunnyBotRewriteControl } from '@/components/gunnybot/GunnyBotRewriteControl';
export { GunnyBotReviewSection } from '@/components/gunnybot/GunnyBotReviewSection';
export { reviewUnavailableReason } from '@/lib/gunnybot/document-scope';

/** Opens (true) or closes (false) the assistant panel. */
export function useOpenGunnyBot(): (open: boolean) => void {
  return useGunnyStore((s) => s.setPanelOpen);
}
