/**
 * GunnyBot Phase 1 logic core (docs/GUNNYBOT_PLAN.md, docs/GUNNYBOT_PHASE0_CORS.md).
 *
 * Covers the shippable provider adapters (Gemini CONDITIONAL per Phase 0,
 * GenAI.mil non-streaming), the fetch-streaming client, the session-only
 * keyring, and the pre-send redaction gate. No network: fetch and the
 * response stream are mocked.
 *
 * Anthropic was removed 2026-08-10 on a policy ruling. Gemini is now the
 * streaming fixture everywhere the Anthropic adapter used to be one.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { geminiAdapter, genaimilAdapter, getAdapter, genaimilLane } from '@/lib/gunnybot/providers';
import { useGunnyStore } from '@/store/gunnyStore';
import { streamChat } from '@/lib/gunnybot/client';
import * as keyring from '@/lib/gunnybot/keyring';
import { setProxyUrl, clearAllProxyUrls, normalizeProxyUrl, defaultLoopbackProxyUrl } from '@/lib/gunnybot/proxy-config';
import { screenOutbound, clearedForEgress } from '@/lib/gunnybot/redaction';
import { registerEgressAckHandler, hasEgressAckHandler, requestEgressAck } from '@/lib/gunnybot/egress-gate';
import { buildContext } from '@/lib/gunnybot/context-builder';
import type { GunnyRequest, GunnyStreamEvent } from '@/lib/gunnybot/types';

function sseStream(full: string, size = 7): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  let pos = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (pos >= full.length) {
        controller.close();
        return;
      }
      controller.enqueue(enc.encode(full.slice(pos, pos + size)));
      pos += size;
    },
  });
}

const TEST_KEY = 'AIzaTESTKEY0123456789ABCDEFGHIJ';

const baseReq: GunnyRequest = {
  provider: 'gemini',
  model: 'gemini-2.5-flash',
  apiKey: TEST_KEY,
  messages: [
    { role: 'system', content: 'SYS' },
    { role: 'user', content: 'hi' },
  ],
  maxOutputTokens: 256,
};

const GEMINI_SSE = [
  'data: {"candidates":[{"content":{"role":"model","parts":[{"text":"Hello"}]}}]}\n\n',
  'data: {"candidates":[{"content":{"role":"model","parts":[{"text":" world"}]}}]}\n\n',
  'data: {"candidates":[{"content":{"role":"model","parts":[]},"finishReason":"STOP"}]}\n\n',
].join('');

// vitest's jsdom environment exposes its JSDOM instance as a global, and
// reconfigure is the only way to move the page origin. The default origin,
// http://localhost:3000, is loopback, which makes the send path derive a
// proxy (defaultLoopbackProxyUrl), so cases about the no-proxy path move
// off it. JSDOM_DEFAULT_URL restores it.
const JSDOM_DEFAULT_URL = window.location.href;
function setPageUrl(url: string): void {
  (globalThis as unknown as { jsdom: { reconfigure(o: { url: string }): void } }).jsdom.reconfigure({ url });
}

async function collect(req: GunnyRequest): Promise<GunnyStreamEvent[]> {
  const events: GunnyStreamEvent[] = [];
  await streamChat(req, { onEvent: e => events.push(e) });
  return events;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  keyring.clearAllKeys();
  registerEgressAckHandler(null);
});

describe('gunnybot adapters: buildRequest', () => {
  it('honors a proxy base URL for Gemini', () => {
    const http = geminiAdapter.buildRequest({ ...baseReq, proxyBaseUrl: 'https://proxy.example' });
    expect(http.url).toBe(
      'https://proxy.example/v1beta/models/gemini-2.5-flash:streamGenerateContent?alt=sse',
    );
  });

  it('builds the Gemini SSE request, key in the query, only content-type header, assistant mapped to model', () => {
    const http = geminiAdapter.buildRequest({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      apiKey: 'AIzaTESTKEY0123456789ABCDEFGHIJ',
      messages: [
        { role: 'system', content: 'SYS' },
        { role: 'assistant', content: 'prior' },
        { role: 'user', content: 'hi' },
      ],
      maxOutputTokens: 256,
    });
    const body = JSON.parse(http.body);
    expect(http.url).toContain(':streamGenerateContent?alt=sse');
    expect(http.url).not.toContain('AIzaTESTKEY0123456789ABCDEFGHIJ');
    expect(Object.keys(http.headers)).toEqual(['content-type', 'x-goog-api-key']);
    expect(http.headers['x-goog-api-key']).toBe('AIzaTESTKEY0123456789ABCDEFGHIJ');
    expect(body.contents[0].role).toBe('model');
    // parts is a repeated field. The live endpoint coerces a single object
    // too (verified 2026-07-30), but the array is the documented form.
    expect(body.systemInstruction.parts).toEqual([{ text: 'SYS' }]);
    expect(body.generationConfig.maxOutputTokens).toBe(256);
    // Reasoning stays on unless a caller opts out.
    expect(body.generationConfig.thinkingConfig).toBeUndefined();
  });

  it('disables Gemini reasoning only when the caller asks', () => {
    const off = JSON.parse(
      geminiAdapter.buildRequest({
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        apiKey: 'AIzaTESTKEY0123456789ABCDEFGHIJ',
        messages: [{ role: 'user', content: 'hi' }],
        maxOutputTokens: 256,
        disableReasoning: true,
      }).body,
    );
    // Measured 2026-07-30: gemini-2.5-flash spent 13 of a 16-token budget
    // on reasoning and returned HTTP 200 with a zero-byte body.
    expect(off.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
    expect(off.generationConfig.maxOutputTokens).toBe(256);
  });
});

describe('gunnybot adapters: validateKeyShape and parseStreamChunk', () => {
  it('validates key shapes', () => {
    expect(geminiAdapter.validateKeyShape('AIzaSyABCDEFGHIJKLMNOPQRSTUVWXYZ012345')).toBe(true);
    expect(geminiAdapter.validateKeyShape('nope')).toBe(false);
    expect(genaimilAdapter.validateKeyShape('STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV')).toBe(true);
    expect(genaimilAdapter.validateKeyShape('short')).toBe(false);
  });

  // STARK documents keys as {PREFIX}_{random_64_chars}. The check wants a
  // prefix, an underscore and a tail of at least 32, so a truncated paste
  // warns. The exact length and alphabet are deliberately not enforced.
  it('checks the STARK key shape: prefix, underscore, long tail', () => {
    const stark = 'STARK_' + 'aB3dE5gH7jK9mN1p'.repeat(4);
    expect(stark.length).toBe(6 + 64);
    expect(genaimilAdapter.validateKeyShape(stark)).toBe(true);
    expect(genaimilAdapter.validateKeyShape('  ' + stark + '\n')).toBe(true);
    // Truncated paste.
    expect(genaimilAdapter.validateKeyShape(stark.slice(0, 20))).toBe(false);
    // Long enough, but no prefix and underscore.
    expect(genaimilAdapter.validateKeyShape('aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bC1eF3hJ5kL7n')).toBe(false);
    expect(genaimilAdapter.validateKeyShape('_' + 'a'.repeat(40))).toBe(false);
    // An inner space is a bad paste, not a key.
    expect(genaimilAdapter.validateKeyShape('STARK_' + 'a'.repeat(20) + ' ' + 'a'.repeat(20))).toBe(false);
  });

  it('accepts a non-AIza Google key and still rejects a wrong-provider key', () => {
    // A working key measured 2026-07-30 was 53 chars with no AIza prefix.
    // The old prefix rule warned on a valid key.
    const modern = 'x'.repeat(53);
    expect(geminiAdapter.validateKeyShape(modern)).toBe(true);
    expect(geminiAdapter.validateKeyShape('sk-ant-' + 'a'.repeat(40))).toBe(false);
    expect(geminiAdapter.validateKeyShape('short')).toBe(false);
  });

  it('ignores a frame carrying no candidate', () => {
    expect(geminiAdapter.parseStreamChunk('{"type":"ping"}')).toEqual([]);
    expect(geminiAdapter.parseStreamChunk('[DONE]')).toEqual([]);
    expect(geminiAdapter.parseStreamChunk('not json')).toEqual([]);
  });

  it('parses Gemini candidate text and finishReason', () => {
    expect(geminiAdapter.parseStreamChunk('{"candidates":[{"content":{"parts":[{"text":"Hi"}]}}]}')).toEqual([
      { kind: 'token', text: 'Hi' },
    ]);
    const withFin = geminiAdapter.parseStreamChunk('{"candidates":[{"content":{"parts":[{"text":"x"}]},"finishReason":"STOP"}]}');
    expect(withFin[withFin.length - 1]).toEqual({ kind: 'done', stopReason: 'STOP' });
  });
});

describe('gunnybot registry', () => {
  it('exposes Gemini and GenAI.mil, leaves OpenAI and Azure null', () => {
    expect(getAdapter('gemini')).toBe(geminiAdapter);
    expect(getAdapter('genaimil')).toBe(genaimilAdapter);
    expect(getAdapter('openai')).toBeNull();
    expect(getAdapter('azure')).toBeNull();
  });
});

describe('gunnybot client: streaming', () => {
  it('assembles tokens across chunk boundaries and emits one done', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/event-stream' }),
        body: sseStream(GEMINI_SSE),
        text: async () => '',
      })),
    );
    const events = await collect(baseReq);
    const text = events.filter(e => e.kind === 'token').map(e => (e as { text: string }).text).join('');
    const dones = events.filter(e => e.kind === 'done');
    expect(text).toBe('Hello world');
    expect(dones).toHaveLength(1);
    expect((dones[0] as { stopReason: string | null }).stopReason).toBe('STOP');
  });

  it('summarizes a non-ok response with a short reason and redacts the key', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 401,
        body: null,
        text: async () => JSON.stringify({ error: { message: 'invalid key ' + TEST_KEY, status: 'UNAUTHENTICATED' } }),
      })),
    );
    const events = await collect(baseReq);
    const err = events.find(e => e.kind === 'error') as { message: string } | undefined;
    expect(err).toBeDefined();
    expect(err!.message).toContain('API key invalid or not authorized');
    expect(err!.message).toContain('HTTP 401');
    expect(err!.message).not.toContain(TEST_KEY);
    expect(err!.message).toContain('[redacted-key]');
  });

  it('labels a Google 400 API_KEY_INVALID and a 429 quota clearly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 400,
        body: null,
        text: async () =>
          JSON.stringify({ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }),
      })),
    );
    const e1 = (await collect(baseReq)).find(e => e.kind === 'error') as { message: string };
    expect(e1.message).toContain('API key invalid or not authorized');
    expect(e1.message).toContain('API key not valid');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 429,
        body: null,
        text: async () => JSON.stringify({ error: { code: 429, message: 'You exceeded your current quota.', status: 'RESOURCE_EXHAUSTED' } }),
      })),
    );
    const e2 = (await collect(baseReq)).find(e => e.kind === 'error') as { message: string };
    expect(e2.message).toContain('Rate limit or quota exceeded');
    expect(e2.message).toContain('HTTP 429');
  });

  it('reports a clean done when the fetch aborts', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const e = new Error('aborted');
        e.name = 'AbortError';
        throw e;
      }),
    );
    const events = await collect(baseReq);
    expect(events).toEqual([{ kind: 'done', stopReason: 'aborted' }]);
  });

  it('errors clearly when the provider has no browser-direct adapter', async () => {
    const events = await collect({ ...baseReq, provider: 'openai' });
    expect(events).toHaveLength(1);
    expect(events[0].kind).toBe('error');
  });

  // Regression: gemini-2.5-flash with maxOutputTokens 16 returns HTTP 200,
  // content-type text/event-stream, and a zero-byte body once reasoning
  // consumes the allowance. This used to emit nothing at all, and the only
  // symptom the user ever saw was the words "No response."
  it('reports a 2xx response that streams zero bytes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/event-stream' }),
        body: sseStream(''),
        text: async () => '',
      })),
    );
    const events = await collect(baseReq);
    expect(events).toHaveLength(1);
    const err = events[0] as { kind: string; message: string };
    expect(err.kind).toBe('error');
    expect(err.message).toContain('HTTP 200');
    expect(err.message).toContain('empty body');
    expect(err.message).toContain('text/event-stream');
    expect(err.message).toContain('reasoning');
  });

  it('reports a 2xx stream whose frames carry nothing usable', async () => {
    // Well-formed SSE, but no delta the adapter recognizes.
    const noise = 'event: ping\ndata: {"type":"ping"}\n\n';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/event-stream' }),
        body: sseStream(noise),
        text: async () => '',
      })),
    );
    const events = await collect(baseReq);
    expect(events).toHaveLength(1);
    const err = events[0] as { kind: string; message: string };
    expect(err.kind).toBe('error');
    expect(err.message).toContain('no readable content');
  });

  it('stays silent about the guard when the stream is healthy', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/event-stream' }),
        body: sseStream(GEMINI_SSE),
        text: async () => '',
      })),
    );
    const events = await collect(baseReq);
    expect(events.some(e => e.kind === 'error')).toBe(false);
  });
});

describe('gunnybot keyring: memory only', () => {
  it('never writes keys to sessionStorage or localStorage', () => {
    const storageSpy = vi.spyOn(Storage.prototype, 'setItem');
    keyring.setKey('gemini', 'k1');
    expect(keyring.getKey('gemini')).toBe('k1');
    expect(keyring.hasKey('gemini')).toBe(true);
    expect(storageSpy).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem('gunnybot-key-gemini')).toBeNull();
    expect(window.localStorage.getItem('gunnybot-key-gemini')).toBeNull();
    keyring.clearKey('gemini');
    expect(keyring.getKey('gemini')).toBeNull();
    storageSpy.mockRestore();
  });

  it('purges keys left behind by the old sessionStorage mirror on load', async () => {
    // The legacy prefix is a raw storage string, not a GunnyProviderId,
    // so an Anthropic entry is still the realistic case to purge: a user
    // who saved one before both changes has a cleartext commercial key
    // sitting in sessionStorage, and no provider selection reaches it now.
    window.sessionStorage.setItem('gunnybot-key-anthropic', 'stale-key');
    window.sessionStorage.setItem('unrelated', 'kept');
    vi.resetModules();
    await import('@/lib/gunnybot/keyring');
    expect(window.sessionStorage.getItem('gunnybot-key-anthropic')).toBeNull();
    expect(window.sessionStorage.getItem('unrelated')).toBe('kept');
  });
});

describe('gunnybot redaction: pre-send scan', () => {
  it('flags an EDIPI and an SSN, passes clean text', () => {
    const edipi = screenOutbound('member EDIPI 1234567890 attached');
    expect(edipi.requiresAck).toBe(true);
    expect(edipi.findings.length).toBeGreaterThan(0);

    const ssn = screenOutbound('SSN 123-45-6789 on file');
    expect(ssn.requiresAck).toBe(true);

    expect(screenOutbound('This is a clean unclassified draft paragraph.').requiresAck).toBe(false);
  });

  it('no longer flags ordinary correspondence vocabulary', () => {
    // These all hard-blocked under the old PHI substring list. Word
    // boundaries were absent, so "hospitality" matched "hospital".
    const benign = [
      'Request support from Branch Health Clinic aboard the installation.',
      'Naval Hospital Camp Lejeune will host the ceremony.',
      'Thank the command for its hospitality during the visit.',
      'All hands will complete annual medical readiness screening.',
      'Coordinate with the water treatment facility on the schedule.',
      'The outpatient appointment schedule is attached.',
    ];
    for (const text of benign) {
      expect(screenOutbound(text).requiresAck).toBe(false);
    }
  });

  it('leaves SSIC codes, UICs, DTGs, and formatted phone numbers alone', () => {
    const safe = [
      'SSIC 5216.5 refers.',
      'Reference MCO 5215.1K, UIC 12345.',
      'DTG 301200ZJUL25 applies.',
      'Contact the office at 703-555-1234 or DSN 312-555-1234.',
      'Effective 20250730 per the order.',
    ];
    for (const text of safe) {
      expect(screenOutbound(text).requiresAck).toBe(false);
    }
  });
});

describe('gunnybot egress gate: consent, not a block', () => {
  it('clears clean text without asking', async () => {
    const handler = vi.fn(async () => true);
    registerEgressAckHandler(handler);
    expect(await clearedForEgress('a clean unclassified paragraph')).toBe(true);
    expect(handler).not.toHaveBeenCalled();
  });

  it('asks on a flagged payload and honors acknowledge', async () => {
    const seen: string[][] = [];
    registerEgressAckHandler(async (findings: string[]) => {
      seen.push(findings);
      return true;
    });
    expect(await clearedForEgress('EDIPI 1234567890')).toBe(true);
    expect(seen).toHaveLength(1);
    expect(seen[0].length).toBeGreaterThan(0);
    expect(seen[0].join(' ')).toContain('EDIPI');
  });

  it('asks on a flagged payload and honors cancel', async () => {
    registerEgressAckHandler(async () => false);
    expect(await clearedForEgress('SSN 123-45-6789')).toBe(false);
  });

  it('fails closed when no gate is mounted', async () => {
    expect(hasEgressAckHandler()).toBe(false);
    expect(await clearedForEgress('EDIPI 1234567890')).toBe(false);
    // An empty finding list still needs no consent.
    expect(await requestEgressAck([])).toBe(true);
  });

  it('unregisters cleanly', async () => {
    registerEgressAckHandler(async () => true);
    expect(hasEgressAckHandler()).toBe(true);
    registerEgressAckHandler(null);
    expect(hasEgressAckHandler()).toBe(false);
  });
});

describe('gunnybot context-builder: egress surface', () => {
  it('includes documentType, subject, and body for a proofread', () => {
    const ctx = buildContext({ task: 'proofread', documentType: 'basic', subject: 'TEST', body: 'para one' });
    expect(ctx.task).toBe('proofread');
    expect(ctx.text).toContain('Document type: basic');
    expect(ctx.text).toContain('Subject: TEST');
    expect(ctx.text).toContain('Draft:\npara one');
  });

  it('omits empty subject and body, keeps a question', () => {
    const ctx = buildContext({ task: 'qa', documentType: 'mco', subject: '', body: '', question: 'why' });
    expect(ctx.text).toContain('Question: why');
    expect(ctx.text).not.toContain('Subject:');
    expect(ctx.text).not.toContain('Draft:');
  });
});

describe('gunnybot genaimil adapter (OpenAI-compatible)', () => {
  it('builds a bearer-auth chat-completions request keeping system in messages', () => {
    const http = genaimilAdapter.buildRequest({
      provider: 'genaimil',
      model: 'gemini-3.8-flash-withtools',
      apiKey: 'STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV',
      messages: [
        { role: 'system', content: 'SYS' },
        { role: 'user', content: 'hi' },
      ],
      maxOutputTokens: 128,
    });
    const body = JSON.parse(http.body);
    expect(http.url).toBe('https://api.genai.mil/v1/chat/completions');
    expect(http.headers['authorization']).toBe('Bearer STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV');
    expect(body.stream).toBe(false);
    expect(body.max_tokens).toBe(128);
    expect(body.messages).toHaveLength(2);
    expect(body.messages[0].role).toBe('system');
  });

  it('honors a proxy base URL', () => {
    const http = genaimilAdapter.buildRequest({
      provider: 'genaimil',
      model: 'x',
      apiKey: 'STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV',
      messages: [{ role: 'user', content: 'hi' }],
      maxOutputTokens: 16,
      proxyBaseUrl: 'https://proxy.example',
    });
    expect(http.url).toBe('https://proxy.example/v1/chat/completions');
  });

  it('parses OpenAI-style delta content and finish_reason, ignores [DONE]', () => {
    expect(genaimilAdapter.parseStreamChunk('{"choices":[{"delta":{"content":"Hi"}}]}')).toEqual([{ kind: 'token', text: 'Hi' }]);
    expect(genaimilAdapter.parseStreamChunk('{"choices":[{"delta":{},"finish_reason":"stop"}]}')).toEqual([{ kind: 'done', stopReason: 'stop' }]);
    expect(genaimilAdapter.parseStreamChunk('[DONE]')).toEqual([]);
  });

  it('is non-streaming and parses a full JSON response', () => {
    expect(genaimilAdapter.streaming).toBe(false);
    const events = genaimilAdapter.parseFullResponse!({ choices: [{ message: { content: 'Hello' }, finish_reason: 'stop' }] });
    expect(events).toEqual([{ kind: 'token', text: 'Hello' }, { kind: 'done', stopReason: 'stop' }]);
  });

  it('reports an error, not a clean done, when a 200 carries no content', () => {
    const empty = genaimilAdapter.parseFullResponse!({ choices: [{ message: { content: '' }, finish_reason: 'length' }] });
    expect(empty.every(e => e.kind !== 'done')).toBe(true);
    const err = empty.find(e => e.kind === 'error') as { message: string };
    expect(err.message).toContain('no content');
    expect(err.message).toContain('length');

    const shapeless = genaimilAdapter.parseFullResponse!({});
    expect(shapeless).toHaveLength(1);
    expect(shapeless[0].kind).toBe('error');
  });

  it('streamChat reads a non-streaming GenAI.mil response', async () => {
    // A proxy URL is mandatory for this provider now. browserDirect is
    // false, measured 2026-08-11, so the send path refuses without one.
    // Passing it on the request keeps this case about response parsing.
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        text: async () => JSON.stringify({ choices: [{ message: { content: 'ready' }, finish_reason: 'stop' }] }),
      })),
    );
    const events: GunnyStreamEvent[] = [];
    await streamChat(
      { provider: 'genaimil', model: 'gemini-3.8-flash-withtools', apiKey: 'STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV', messages: [{ role: 'user', content: 'hi' }], maxOutputTokens: 64, proxyBaseUrl: 'http://127.0.0.1:8443' },
      { onEvent: e => events.push(e) },
    );
    expect(events.filter(e => e.kind === 'token').map(e => (e as { text: string }).text).join('')).toBe('ready');
    expect(events.some(e => e.kind === 'done')).toBe(true);
  });
});

// The proxy requirement. GenAI.mil refuses every browser client, measured
// on a government workstation 2026-08-11 with controls. browserDirect
// false makes that refusal a readable message instead of the bare
// "Failed to fetch" a CORS abort produces.
describe('gunnybot proxy requirement', () => {
  beforeEach(() => {
    clearAllProxyUrls();
  });

  afterEach(() => {
    clearAllProxyUrls();
    vi.unstubAllGlobals();
    setPageUrl(JSDOM_DEFAULT_URL);
  });

  it('marks GenAI.mil as needing a proxy and Gemini as not', () => {
    expect(genaimilAdapter.browserDirect).toBe(false);
    expect(geminiAdapter.browserDirect).toBe(true);
  });

  it('refuses to send to a proxy-required provider with no proxy set', async () => {
    // A public origin, as on GitHub Pages. On loopback the send path
    // derives a proxy instead, covered in the change-6 block below.
    setPageUrl('https://semperadmin.github.io/semperscribe/');
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const events: GunnyStreamEvent[] = [];
    await streamChat(
      { provider: 'genaimil', model: 'gemini-3.8-flash-withtools', apiKey: 'STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV', messages: [{ role: 'user', content: 'hi' }], maxOutputTokens: 64 },
      { onEvent: e => events.push(e) },
    );
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(events).toHaveLength(1);
    const err = events[0] as { kind: string; message: string };
    expect(err.kind).toBe('error');
    expect(err.message).toContain('needs a proxy');
  });

  it('routes through the stored proxy when no proxy rides on the request', async () => {
    setProxyUrl('genaimil', 'http://127.0.0.1:8443/');
    const fetchSpy = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => JSON.stringify({ choices: [{ message: { content: 'ready' }, finish_reason: 'stop' }] }),
    }));
    vi.stubGlobal('fetch', fetchSpy);
    const events: GunnyStreamEvent[] = [];
    await streamChat(
      { provider: 'genaimil', model: 'gemini-3.8-flash-withtools', apiKey: 'STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV', messages: [{ role: 'user', content: 'hi' }], maxOutputTokens: 64 },
      { onEvent: e => events.push(e) },
    );
    // Trailing slash normalised away, so no doubled slash in the route.
    expect(fetchSpy.mock.calls[0][0]).toBe('http://127.0.0.1:8443/v1/chat/completions');
    expect(events.some(e => e.kind === 'token')).toBe(true);
  });

  it('leaves a browser-direct provider on its own host when a proxy is stored for another', async () => {
    setProxyUrl('genaimil', 'http://127.0.0.1:8443');
    const fetchSpy = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/event-stream' }),
      body: null,
    }));
    vi.stubGlobal('fetch', fetchSpy);
    await streamChat(
      { provider: 'gemini', model: 'gemini-2.5-flash', apiKey: 'AIzaTESTKEY0123456789', messages: [{ role: 'user', content: 'hi' }], maxOutputTokens: 64 },
      { onEvent: () => {} },
    );
    expect(String(fetchSpy.mock.calls[0][0])).toContain('generativelanguage.googleapis.com');
    expect(String(fetchSpy.mock.calls[0][0])).not.toContain('127.0.0.1');
  });

  it('rejects a proxy URL that is not a usable http base', () => {
    expect(normalizeProxyUrl('')).toBeNull();
    expect(normalizeProxyUrl('127.0.0.1:8443')).toBeNull();
    expect(normalizeProxyUrl('ftp://127.0.0.1:8443')).toBeNull();
    expect(normalizeProxyUrl('http://127.0.0.1:8443?a=1')).toBeNull();
    expect(normalizeProxyUrl('http://127.0.0.1:8443#x')).toBeNull();
    expect(normalizeProxyUrl('  http://127.0.0.1:8443///  ')).toBe('http://127.0.0.1:8443');
    // P2-2: a remote host is refused in every mode. The proxy receives
    // the API key, and no key goes to a remote URL (owner ruling 2026-10-21).
    expect(normalizeProxyUrl('https://proxy.example/gw/')).toBeNull();
    expect(normalizeProxyUrl('http://10.0.0.5:8443')).toBeNull();
  });
});

// GenAI.mil catalog and default model (2026-11-28). The previous catalog
// and the store default both named gemini-2.5-flash, which is not in the
// STARK catalog, so a valid key failed on every first-run call.
describe('gunnybot GenAI.mil catalog and default model', () => {
  it('lists the STARK standard-lane default first and no dead model', () => {
    const models = getAdapter('genaimil')!.models;
    expect(models.map(m => m.id)).not.toContain('gemini-2.5-flash');
    expect(models[0].id).toBe('gemini-3.8-flash-withtools');
  });

  it('offers no assist-lane or embeddings model in the dropdown', () => {
    for (const m of getAdapter('genaimil')!.models) {
      expect(m.id.endsWith('-withtools')).toBe(true);
      expect(genaimilLane(m.id)).toBe('standard');
    }
    expect(getAdapter('genaimil')!.models.map(m => m.id)).not.toContain('gemini-embedding-2');
  });

  // The test which would have caught the shipped defect. It reads the
  // store's real initial state, so any future drift between the store
  // default and the catalog fails here.
  it('starts the store on a provider and model the catalog actually lists', () => {
    const initial = useGunnyStore.getInitialState();
    const adapter = getAdapter(initial.provider);
    expect(adapter).not.toBeNull();
    expect(adapter!.models.map(m => m.id)).toContain(initial.model);
  });
});

describe('gunnybot GenAI.mil lane lookup', () => {
  it.each(['gemini-3.8-flash', 'gemini-4-argon', 'gemini-4-carbon', 'gemini-4-hydrogen', 'gemini-4-neon'])(
    'reports %s as assist',
    id => {
      expect(genaimilLane(id)).toBe('assist');
    },
  );

  it('reports a -withtools model as standard and an invented one as unknown', () => {
    expect(genaimilLane('gemini-3.8-flash-withtools')).toBe('standard');
    expect(genaimilLane('gemini-3.1-flash-lite-withtools')).toBe('standard');
    expect(genaimilLane('gemini-9-xenon-withtools')).toBe('unknown');
    // No suffix rule: an unlisted ID without -withtools is unknown, not assist.
    expect(genaimilLane('gemini-9-xenon')).toBe('unknown');
  });
});

// The lane guard in client.ts. Assist-lane models discard every system
// message, so the send path refuses a known assist ID carrying one.
describe('gunnybot GenAI.mil lane guard', () => {
  const okResponse = () => ({
    ok: true,
    status: 200,
    headers: new Headers({ 'content-type': 'application/json' }),
    text: async () => JSON.stringify({ choices: [{ message: { content: 'ready' }, finish_reason: 'stop' }] }),
  });
  const guardReq = (model: string, withSystem: boolean): GunnyRequest => ({
    provider: 'genaimil',
    model,
    apiKey: 'STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV',
    messages: withSystem
      ? [{ role: 'system', content: 'SYS' }, { role: 'user', content: 'hi' }]
      : [{ role: 'user', content: 'hi' }],
    maxOutputTokens: 64,
    proxyBaseUrl: 'http://127.0.0.1:8443',
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('blocks an assist-lane model carrying a system message before fetch', async () => {
    const fetchSpy = vi.fn(async () => okResponse());
    vi.stubGlobal('fetch', fetchSpy);
    const events = await collect(guardReq('gemini-3.8-flash', true));
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(events).toHaveLength(1);
    const err = events[0] as { kind: string; message: string };
    expect(err.kind).toBe('error');
    expect(err.message).toContain('-withtools');
    expect(err.message).not.toContain('STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV');
  });

  it('lets the same assist-lane model through with no system message', async () => {
    const fetchSpy = vi.fn(async () => okResponse());
    vi.stubGlobal('fetch', fetchSpy);
    const events = await collect(guardReq('gemini-3.8-flash', false));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(events.some(e => e.kind === 'token')).toBe(true);
  });

  it('lets an unknown model through with a system message', async () => {
    const fetchSpy = vi.fn(async () => okResponse());
    vi.stubGlobal('fetch', fetchSpy);
    await collect(guardReq('gemini-9-xenon', true));
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('does not apply to another provider using an assist-lane name', async () => {
    const fetchSpy = vi.fn(async () => ({ ok: true, status: 200, headers: new Headers(), body: null }));
    vi.stubGlobal('fetch', fetchSpy);
    await collect({ ...guardReq('gemini-3.8-flash', true), provider: 'gemini', proxyBaseUrl: undefined });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

// Change 6: when the SemperScribe local host serves the page, the proxy is
// the page origin plus /api, so the user types no port.
describe('gunnybot proxy derived from a loopback page origin', () => {
  beforeEach(() => {
    clearAllProxyUrls();
  });

  afterEach(() => {
    clearAllProxyUrls();
    vi.unstubAllGlobals();
    setPageUrl(JSDOM_DEFAULT_URL);
  });

  it('returns origin plus /api on a loopback origin and null elsewhere', () => {
    setPageUrl('http://127.0.0.1:51234/');
    expect(defaultLoopbackProxyUrl('genaimil')).toBe('http://127.0.0.1:51234/api');
    setPageUrl('http://localhost:8080/some/page');
    expect(defaultLoopbackProxyUrl('genaimil')).toBe('http://localhost:8080/api');
    setPageUrl('https://semperadmin.github.io/semperscribe/');
    expect(defaultLoopbackProxyUrl('genaimil')).toBeNull();
    setPageUrl('https://10.0.0.5/');
    expect(defaultLoopbackProxyUrl('genaimil')).toBeNull();
  });

  // The host forwards to api.genai.mil only and passes Authorization
  // through. A derived proxy for any other provider hands its key to the
  // wrong service.
  it('never derives a proxy for a provider other than GenAI.mil', async () => {
    setPageUrl('http://127.0.0.1:51234/');
    expect(defaultLoopbackProxyUrl('gemini')).toBeNull();
    expect(defaultLoopbackProxyUrl('openai')).toBeNull();
    expect(defaultLoopbackProxyUrl('azure')).toBeNull();
    const fetchSpy = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'text/event-stream' }),
      body: null,
    }));
    vi.stubGlobal('fetch', fetchSpy);
    await collect({ ...baseReq, messages: [{ role: 'user', content: 'hi' }] });
    expect(String(fetchSpy.mock.calls[0][0])).toContain('generativelanguage.googleapis.com');
  });

  it('sends through the derived proxy when nothing is stored', async () => {
    setPageUrl('http://127.0.0.1:51234/');
    const fetchSpy = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => JSON.stringify({ choices: [{ message: { content: 'ready' }, finish_reason: 'stop' }] }),
    }));
    vi.stubGlobal('fetch', fetchSpy);
    await collect({
      provider: 'genaimil',
      model: 'gemini-3.8-flash-withtools',
      apiKey: 'STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV',
      messages: [{ role: 'user', content: 'hi' }],
      maxOutputTokens: 64,
    });
    expect(fetchSpy.mock.calls[0][0]).toBe('http://127.0.0.1:51234/api/v1/chat/completions');
  });

  it('prefers a stored proxy over the derived one', async () => {
    setPageUrl('http://127.0.0.1:51234/');
    setProxyUrl('genaimil', 'http://127.0.0.1:8443');
    const fetchSpy = vi.fn(async (_url: string, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => JSON.stringify({ choices: [{ message: { content: 'ready' }, finish_reason: 'stop' }] }),
    }));
    vi.stubGlobal('fetch', fetchSpy);
    await collect({
      provider: 'genaimil',
      model: 'gemini-3.8-flash-withtools',
      apiKey: 'STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV',
      messages: [{ role: 'user', content: 'hi' }],
      maxOutputTokens: 64,
    });
    expect(fetchSpy.mock.calls[0][0]).toBe('http://127.0.0.1:8443/v1/chat/completions');
  });
});

// The local host writes its errors as {"error": "<sentence>"}. Before
// 2026-11-28 the client read only error.message, so the host's reason and
// the STARK request ID never reached the user.
describe('gunnybot host error bodies', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const hostError = (status: number, text: string) =>
    vi.fn(async () => ({
      ok: false,
      status,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => JSON.stringify({ error: text }),
    }));
  const send = () =>
    collect({
      provider: 'genaimil',
      model: 'gemini-3.8-flash-withtools',
      apiKey: 'STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV',
      messages: [{ role: 'user', content: 'hi' }],
      maxOutputTokens: 64,
      proxyBaseUrl: 'http://127.0.0.1:8443',
    });

  it('shows the host sentence for a dial failure', async () => {
    vi.stubGlobal('fetch', hostError(502, 'api.genai.mil did not resolve. Confirm you are on the government network.'));
    const events = await send();
    const err = events[0] as { kind: string; message: string };
    expect(err.kind).toBe('error');
    expect(err.message).toContain('HTTP 502');
    expect(err.message).toContain('did not resolve');
  });

  it('keeps the request ID at the end of a long host 503 sentence', async () => {
    const text =
      'GenAI.mil returned its block page. This workstation is not on a government network right now. ' +
      'Connect to the government network and retry. GenAI.mil is fenced and refuses everything outside it, ' +
      'which is also why no cloud-hosted backend reaches it. Request ID req-7f3a, quote it on a STARK support ticket.';
    expect(text.length).toBeGreaterThan(240);
    vi.stubGlobal('fetch', hostError(503, text));
    const events = await send();
    expect((events[0] as { message: string }).message).toContain('req-7f3a');
  });

  it('still labels a host 401 as a key problem and redacts the key', async () => {
    vi.stubGlobal(
      'fetch',
      hostError(401, 'GenAI.mil refused the key STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV with 401. STARK keys expire.'),
    );
    const events = await send();
    const msg = (events[0] as { message: string }).message;
    expect(msg).toContain('API key invalid or not authorized');
    expect(msg).toContain('STARK keys expire');
    expect(msg).not.toContain('STARK_TESTKEY0123456789ABCDEFGHIJKLMNOPQRSTUV');
  });
});
