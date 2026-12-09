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

// GenAI.mil (STARK) catalog, read from the published capability matrix on
// 2026-11-28. Evidence and the full matrix: docs/STARK_API_FINDINGS.md.
//
// Only the standard-lane -withtools models are listed. The default comes
// first and is the model in STARK's own quickstart. the previous
// entry, a model name from another service, is absent from the matrix and returned a model error on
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

const GENAIMIL_HOST = 'https://api.genai.mil';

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

// GenAI.mil is the only provider. Commercial providers were removed so
// that no draft text can leave for a commercial host from the browser.
export const PROVIDER_REGISTRY: Record<GunnyProviderId, ProviderAdapter> = {
  genaimil: genaimilAdapter,
};

/**
 * Resolve any provider value, including one persisted by an older build
 * ("gemini", "anthropic", "openai", "azure"), to a provider that exists.
 * There is exactly one, so everything resolves to GenAI.mil. Never throws.
 */
export function resolveProviderId(_value?: unknown): GunnyProviderId {
  return 'genaimil';
}

export function getAdapter(id: string): ProviderAdapter | null {
  return Object.prototype.hasOwnProperty.call(PROVIDER_REGISTRY, id)
    ? PROVIDER_REGISTRY[id as GunnyProviderId]
    : null;
}
