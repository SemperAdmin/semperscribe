import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { streamChat } from '@/lib/gunnybot/client';
import { setEdmsContext, clearEdmsContext, resetEdmsCacheForTests } from '@/lib/edms-mode';
import type { GunnyStreamEvent } from '@/lib/gunnybot/types';

/**
 * The EDMS egress restriction.
 *
 * streamChat is the only place GunnyBot calls fetch, so it is the only
 * place worth testing. GenAI.mil is the only provider the registry knows,
 * so EDMS mode needs no separate gate: anything else has no adapter and is
 * refused before any network call.
 */

function collect() {
  const events: GunnyStreamEvent[] = [];
  return { events, onEvent: (e: GunnyStreamEvent) => { events.push(e); } };
}

function req(provider: string) {
  return {
    provider: provider as 'genaimil',
    model: 'test-model',
    apiKey: 'k',
    messages: [{ role: 'user' as const, content: 'draft a letter' }],
    maxOutputTokens: 64,
    proxyBaseUrl: 'http://127.0.0.1:8443',
  };
}

const okResponse = () =>
  new Response(JSON.stringify({ choices: [{ message: { content: 'ready' } }] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

describe('EDMS egress restriction', () => {
  let fetchSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    clearEdmsContext();
    resetEdmsCacheForTests();
    window.sessionStorage.clear();
    fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  // Fail closed. A provider the registry does not know, including the
  // removed Gemini and Anthropic ones, never reaches fetch in any mode.
  it.each(['gemini', 'anthropic', 'openai', 'azure', 'unknown'])(
    'blocks %s before any network call, in EDMS mode and outside it',
    async provider => {
      for (const edms of [true, false]) {
        if (edms) {
          setEdmsContext({ requestId: '482', ruc: '12345', ssic: '1650', docType: 'basic-letter' });
        } else {
          clearEdmsContext();
        }
        resetEdmsCacheForTests();
        const h = collect();
        await streamChat(req(provider), h);
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(h.events).toHaveLength(1);
        expect(h.events[0].kind).toBe('error');
        expect((h.events[0] as { message: string }).message).toContain('GenAI.mil');
      }
    },
  );

  // GenAI.mil needs a proxy (browserDirect false), so req() supplies one.
  it('lets GenAI.mil through in EDMS mode', async () => {
    setEdmsContext({ requestId: '482', ruc: '12345', ssic: '1650', docType: 'basic-letter' });
    resetEdmsCacheForTests();
    fetchSpy.mockResolvedValue(okResponse());
    const h = collect();
    await streamChat(req('genaimil'), h);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(h.events.some(e => e.kind === 'error')).toBe(false);
  });

  it('lets GenAI.mil through outside EDMS mode', async () => {
    fetchSpy.mockResolvedValue(okResponse());
    const h = collect();
    await streamChat(req('genaimil'), h);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
