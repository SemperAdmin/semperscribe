import { create } from 'zustand';
import type { GunnyProviderId, GunnyMessage } from '@/lib/gunnybot/types';
import { resolveProviderId } from '@/lib/gunnybot/providers';

/**
 * GunnyBot UI state. The API key never lives here - it stays in the
 * session-only keyring. This store holds provider and model selection,
 * the panel open flag, a key-presence mirror, and the conversation.
 */
interface GunnyState {
  panelOpen: boolean;
  provider: GunnyProviderId;
  model: string;
  keyPresent: boolean;
  streaming: boolean;
  messages: GunnyMessage[];
  setPanelOpen: (open: boolean) => void;
  setProvider: (provider: GunnyProviderId) => void;
  setModel: (model: string) => void;
  setKeyPresent: (present: boolean) => void;
  setStreaming: (streaming: boolean) => void;
  addMessage: (message: GunnyMessage) => void;
  appendToLast: (text: string) => void;
  resetConversation: () => void;
}

// GenAI.mil is the default. It is the DoD-hosted gateway and the only
// provider cleared for EDMS-bound drafts, so a first-run user lands on
// the government path rather than a commercial API.
//
// The model must be the first GenAI.mil catalog entry in
// lib/gunnybot/providers.ts. The previous value, gemini-2.5-flash, is not
// in the STARK catalog, so every first-run call failed with a model error.
// tests/gunnybot-core.test.ts fails if the two drift apart again.
const DEFAULT_MODEL = 'gemini-3.8-flash-withtools';

export const useGunnyStore = create<GunnyState>((set) => ({
  panelOpen: false,
  provider: 'genaimil',
  model: DEFAULT_MODEL,
  keyPresent: false,
  streaming: false,
  messages: [],
  setPanelOpen: (open) => set({ panelOpen: open }),
  setProvider: (provider) => set({ provider: resolveProviderId(provider) }),
  setModel: (model) => set({ model }),
  setKeyPresent: (present) => set({ keyPresent: present }),
  setStreaming: (streaming) => set({ streaming }),
  addMessage: (message) => set((state) => ({ messages: [...state.messages, message] })),
  appendToLast: (text) =>
    set((state) => {
      if (state.messages.length === 0) {
        return state;
      }
      const next = state.messages.slice();
      const last = next[next.length - 1];
      next[next.length - 1] = { role: last.role, content: last.content + text };
      return { messages: next };
    }),
  resetConversation: () => set({ messages: [] }),
}));
