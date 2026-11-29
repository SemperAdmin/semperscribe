import type {
  GunnyRequest,
  GunnyHttpRequest,
  GunnyStreamEvent,
  ProviderAdapter,
  GunnyModel,
  GunnyProviderId,
} from './types';

// Provider adapters. Each turns a GunnyRequest into an HTTP request and
// parses the provider's SSE data payloads into GunnyStreamEvents.
//
// Model IDs churn. These lists carry current defaults verified 2026-07-22.
// The UI also accepts a custom model string, and the provider Models API
// is the source of truth. Do not treat these as exhaustive.

const GEMINI_MODELS: GunnyModel[] = [
  { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', contextWindow: 1000000 },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', contextWindow: 1000000 },
];

// GenAI.mil (STARK) catalog, read from the published capability matrix on
// 2026-11-28. Evidence and the full matrix: docs/STARK_API_FINDINGS.md.
//
// Only the standard-lane -withtools models are listed. The default comes
// first and is the model in STARK's own quickstart. gemini-2.5-flash, the
// previous entry, is absent from the matrix and returned a model error on
// a valid key.
//
// Deliberately NOT listed: the five free assist-lane models (see
// GENAIMIL_ASSIST_MODEL_IDS below), which discard every system message,
// and gemini-embedding-2, which is not valid on /v1/chat/completions.
//
// contextWindow is UNVERIFIED. The matrix does not state context windows.
// 1000000 is carried over from the previous entry as a placeholder. Do not
// replace it with per-model figures until STARK publishes them.
const GENAIMIL_MODELS: GunnyModel[] = [
  { id: 'gemini-3.8-flash-withtools', label: 'Gemini 3.8 Flash (tools)', contextWindow: 1000000, lane: 'standard' },
  { id: 'gemini-4-argon-withtools', label: 'Gemini 4 Argon (tools)', contextWindow: 1000000, lane: 'standard' },
  { id: 'gemini-4-carbon-withtools', label: 'Gemini 4 Carbon (tools)', contextWindow: 1000000, lane: 'standard' },
  { id: 'gemini-4-hydrogen-withtools', label: 'Gemini 4 Hydrogen (tools)', contextWindow: 1000000, lane: 'standard' },
  { id: 'gemini-4-neon-withtools', label: 'Gemini 4 Neon (tools)', contextWindow: 1000000, lane: 'standard' },
  { id: 'gemini-3.5-flash-lite-withtools', label: 'Gemini 3.5 Flash Lite (tools)', contextWindow: 1000000, lane: 'standard' },
  { id: 'gemini-3.1-flash-lite-withtools', label: 'Gemini 3.1 Flash Lite (tools)', contextWindow: 1000000, lane: 'standard' },
];

// The free assist-lane models, read from the same matrix on 2026-11-28.
// They cost zero credits and DISCARD every role:'system' message, so a
// GunnyBot call on one loses the persona and the task instructions and
// returns a confident answer of the wrong shape. client.ts refuses that
// combination. This is an explicit list on purpose: no naming rule is
// inferred from the -withtools suffix, because the catalog is free to add
// a model that breaks it.
const GENAIMIL_ASSIST_MODEL_IDS: readonly string[] = [
  'gemini-3.8-flash',
  'gemini-4-argon',
  'gemini-4-carbon',
  'gemini-4-hydrogen',
  'gemini-4-neon',
];

/**
 * GenAI.mil billing lane for a model ID, from the static table above.
 * 'unknown' covers every ID in neither list, including models STARK adds
 * after 2026-11-28. Callers must let an unknown ID through.
 */
export function genaimilLane(modelId: string): 'standard' | 'assist' | 'unknown' {
  const id = modelId.trim();
  if (GENAIMIL_ASSIST_MODEL_IDS.includes(id)) return 'assist';
  if (GENAIMIL_MODELS.some(m => m.id === id)) return 'standard';
  return 'unknown';
}

const GEMINI_HOST = 'https://generativelanguage.googleapis.com';
const GENAIMIL_HOST = 'https://api.genai.mil';

interface GeminiContent {
  role: string;
  parts: { text: string }[];
}

interface GeminiGenerationConfig {
  maxOutputTokens: number;
  thinkingConfig?: { thinkingBudget: number };
}

interface GeminiBody {
  contents: GeminiContent[];
  generationConfig: GeminiGenerationConfig;
  // The Content schema declares parts as repeated. The live endpoint also
  // accepts a single object and coerces it, verified against the API on
  // 2026-07-30: both shapes returned identical output and an identical
  // promptTokenCount. The array is the documented form, so use it.
  systemInstruction?: { parts: { text: string }[] };
}

interface OpenAICompatibleBody {
  model: string;
  messages: { role: string; content: string }[];
  stream: boolean;
  max_tokens: number;
}

function joinSystem(req: GunnyRequest): string {
  return req.messages
    .filter(m => m.role === 'system')
    .map(m => m.content)
    .join('\n\n');
}

// Gemini: browser-direct CONDITIONAL per the Phase 0 verdict (0.6).
// The key rides the x-goog-api-key header, not the query string, so it stays
// out of URLs and logs. Google answers the preflight for it, so it adds no
// extra round trip.
export const geminiAdapter: ProviderAdapter = {
  id: 'gemini',
  label: 'Google Gemini',
  models: GEMINI_MODELS,
  browserDirect: true,

  // Google has issued more than one key format. A working key measured on
  // 2026-07-30 was 53 characters and did not start with "AIza", so the old
  // prefix requirement rejected a valid key and showed a misleading
  // warning. Check only for length and for another provider's prefix.
  validateKeyShape(key: string): boolean {
    const trimmed = key.trim();
    if (trimmed.length < 30) {
      return false;
    }
    // "sk-" covers Anthropic and OpenAI keys pasted into the wrong slot.
    return !trimmed.startsWith('sk-');
  },

  buildRequest(req: GunnyRequest): GunnyHttpRequest {
    const system = joinSystem(req);
    const contents: GeminiContent[] = req.messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
    const generationConfig: GeminiGenerationConfig = { maxOutputTokens: req.maxOutputTokens };
    if (req.disableReasoning === true) {
      generationConfig.thinkingConfig = { thinkingBudget: 0 };
    }
    const body: GeminiBody = { contents, generationConfig };
    if (system.length > 0) {
      body.systemInstruction = { parts: [{ text: system }] };
    }
    const host = req.proxyBaseUrl ?? GEMINI_HOST;
    const url =
      host +
      '/v1beta/models/' +
      req.model +
      ':streamGenerateContent?alt=sse';
    return {
      url,
      // Key rides a header, not the query string, so it stays out of
      // proxy/access logs. content-type already forces a CORS preflight,
      // so x-goog-api-key adds no extra round trip.
      headers: { 'content-type': 'application/json', 'x-goog-api-key': req.apiKey },
      body: JSON.stringify(body),
    };
  },

  parseStreamChunk(raw: string): GunnyStreamEvent[] {
    const trimmed = raw.trim();
    if (trimmed.length === 0 || trimmed === '[DONE]') {
      return [];
    }
    let json: any;
    try {
      json = JSON.parse(trimmed);
    } catch {
      return [];
    }
    const events: GunnyStreamEvent[] = [];
    const candidate = json.candidates?.[0];
    const parts = candidate?.content?.parts;
    if (Array.isArray(parts)) {
      for (const part of parts) {
        if (typeof part?.text === 'string' && part.text.length > 0) {
          events.push({ kind: 'token', text: part.text });
        }
      }
    }
    if (candidate?.finishReason) {
      events.push({ kind: 'done', stopReason: String(candidate.finishReason) });
    }
    return events;
  },
};

// GenAI.mil: the DoD GenAI gateway. OpenAI-compatible chat completions
// (Bearer auth, POST /v1/chat/completions).
//
// browserDirect is FALSE. This is measured, not assumed. From a
// government workstation on 2026-08-11, with a reachable-host control
// and an unroutable-host control both behaving:
//   no-cors GET  api.genai.mil/          -> opaque, 652 ms
//   no-cors POST /v1/chat/completions    -> opaque, 212 ms
//   cors    POST /v1/chat/completions    -> rejected, 212 ms
//   cors    GET  api.genai.mil/          -> rejected, 210 ms
// The opaque rows prove transport, TLS and the site proxy are healthy.
// The last row generates NO preflight at all and still fails, so the
// gateway omits Access-Control-Allow-Origin on ordinary responses on top
// of refusing the anonymous OPTIONS. Two independent defects, either one
// fatal to a browser client. Full evidence in
// docs/GENAI_MIL_CORS_DEFECT_REPORT.md.
//
// A proxy URL is therefore required. client.ts refuses to send without
// one. Do not flip this back without a re-run showing both cors rows
// passing from the deployed origin.
export const genaimilAdapter: ProviderAdapter = {
  id: 'genaimil',
  label: 'GenAI.mil',
  models: GENAIMIL_MODELS,
  browserDirect: false,
  streaming: false,

  // STARK documents keys as {PREFIX}_{random_64_chars}. Require a prefix,
  // an underscore, and a tail of at least 32 characters. Neither the exact
  // tail length nor its alphabet is enforced: a strict match risks
  // rejecting a valid key for the wrong reason, and the point is to catch
  // a truncated paste. A false result only shows a warning toast.
  validateKeyShape(key: string): boolean {
    return /^[^_\s]+_\S{32,}$/.test(key.trim());
  },

  buildRequest(req: GunnyRequest): GunnyHttpRequest {
    const body: OpenAICompatibleBody = {
      model: req.model,
      messages: req.messages.map(m => ({ role: m.role, content: m.content })),
      stream: false,
      max_tokens: req.maxOutputTokens,
    };
    const host = req.proxyBaseUrl ?? GENAIMIL_HOST;
    return {
      url: host + '/v1/chat/completions',
      headers: {
        'content-type': 'application/json',
        'authorization': 'Bearer ' + req.apiKey,
      },
      body: JSON.stringify(body),
    };
  },

  parseStreamChunk(raw: string): GunnyStreamEvent[] {
    const trimmed = raw.trim();
    if (trimmed.length === 0 || trimmed === '[DONE]') {
      return [];
    }
    let json: any;
    try {
      json = JSON.parse(trimmed);
    } catch {
      return [];
    }
    const choice = json.choices?.[0];
    const events: GunnyStreamEvent[] = [];
    const content = choice?.delta?.content;
    if (typeof content === 'string' && content.length > 0) {
      events.push({ kind: 'token', text: content });
    }
    if (choice?.finish_reason) {
      events.push({ kind: 'done', stopReason: String(choice.finish_reason) });
    }
    return events;
  },

  // GenAI.mil is used non-streaming (the working reference sends
  // stream:false). The client calls this with the full parsed JSON.
  //
  // A 200 carrying no content is a failure, not a silent success. Emitting
  // an unconditional done here made an empty or unrecognized body look
  // like a clean answer, which is how a broken provider passed Test
  // connection. Report it instead.
  parseFullResponse(json: unknown): GunnyStreamEvent[] {
    const data = json as {
      choices?: { message?: { content?: unknown }; finish_reason?: unknown }[];
    };
    const choice = data.choices?.[0];
    const content = choice?.message?.content;
    if (typeof content === 'string' && content.length > 0) {
      return [
        { kind: 'token', text: content },
        { kind: 'done', stopReason: choice?.finish_reason ? String(choice.finish_reason) : null },
      ];
    }
    const finish = choice?.finish_reason ? String(choice.finish_reason) : '';
    const why =
      finish.length > 0
        ? 'The provider stopped with finish_reason "' + finish + '".'
        : 'The response carried no choices[0].message.content.';
    return [{ kind: 'error', message: 'Provider returned no content. ' + why }];
  },
};

// OpenAI and Azure are NO-GO for direct browser calls per the Phase 0
// verdict. They stay null until the optional user-proxy path ships.
export const PROVIDER_REGISTRY: Record<GunnyProviderId, ProviderAdapter | null> = {
  gemini: geminiAdapter,
  genaimil: genaimilAdapter,
  openai: null,
  azure: null,
};

export function getAdapter(id: GunnyProviderId): ProviderAdapter | null {
  return PROVIDER_REGISTRY[id];
}
