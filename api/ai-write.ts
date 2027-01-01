type AiWriteAction =
  | 'draft'
  | 'polish'
  | 'shorten'
  | 'cartoon_caption'
  | 'quote';

interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  json(payload: unknown): void;
  setHeader(name: string, value: string): void;
}

interface AiWritePayload {
  headline: string;
  subheadline: string;
  body: string;
  image_caption: string;
  suggested_image_prompt: string;
}

type ProviderAttemptResult =
  | { ok: true; data: AiWritePayload; modelUsed: string }
  | { ok: false; status: number; error: string };

interface OpenRouterContentPart {
  type?: string;
  text?: string;
}

interface OpenRouterMessage {
  content?: string | OpenRouterContentPart[] | null;
  reasoning?: string | null;
  reasoning_content?: string | null;
}

interface OpenRouterResponse {
  model?: string;
  choices?: Array<{
    finish_reason?: string | null;
    message?: OpenRouterMessage;
  }>;
  error?: {
    message?: string;
  };
}

interface CloudflareResultObject {
  response?: string | Record<string, unknown> | null;
  choices?: Array<{
    message?: OpenRouterMessage;
  }>;
  result?: {
    response?: string | Record<string, unknown> | null;
  };
  output_text?: string | null;
}

interface CloudflareTextResponse {
  success?: boolean;
  result?: string | CloudflareResultObject;
  output_text?: string | null;
  errors?: Array<{
    message?: string;
  }>;
}

const DEFAULT_CLOUDFLARE_TEXT_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
const DEFAULT_CLOUDFLARE_MAX_TOKENS = 3000;

const MAX_LEN = {
  notes: 4000,
  headline: 500,
  subheadline: 800,
  body: 12000,
  imageCaption: 800,
  imagePrompt: 800,
} as const;

function parsePositiveInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string {
  const lower = name.toLowerCase();
  const value = headers[lower] ?? headers[name];
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

function parseJsonBody(req: ApiRequest): Record<string, unknown> {
  if (!req.body) return {};
  if (typeof req.body === 'string') {
    try {
      const parsed: unknown = JSON.parse(req.body);
      return parsed && typeof parsed === 'object'
        ? (parsed as Record<string, unknown>)
        : {};
    } catch {
      return {};
    }
  }
  if (typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  return {};
}

async function verifyStaff(
  req: ApiRequest,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const authHeader = getHeader(req.headers, 'authorization');
  if (!authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'ဝန်ထမ်းအကောင့် ဝင်ရောက်ထားရန် လိုအပ်ပါသည်။',
    };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'ဝန်ထမ်း Login token မမှန်ကန်ပါ။',
    };
  }

  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    ''
  ).replace(/\/+$/, '');
  const supabaseAnonKey =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

  if (!supabaseUrl || !supabaseAnonKey) {
    return {
      ok: false,
      status: 500,
      error: 'Server တွင် Supabase URL / Anon Key သတ်မှတ်ထားခြင်း မရှိပါ။',
    };
  }

  try {
    const rpcRes = await fetch(`${supabaseUrl}/rest/v1/rpc/is_staff`, {
      method: 'POST',
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
      signal: AbortSignal.timeout(10000),
    });

    if (!rpcRes.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Login သက်တမ်းကုန်နေပါသည် — စာမျက်နှာ Refresh လုပ်ပြီး ပြန်ဝင်ပါ။',
      };
    }

    const isStaff = (await rpcRes.json()) as unknown;
    if (isStaff !== true) {
      return {
        ok: false,
        status: 403,
        error: 'ဝန်ထမ်းအကောင့် (Editor / Manager / Super Admin) သာ သုံးခွင့်ရှိပါသည်။',
      };
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Supabase အကောင့်စစ်ဆေးမှု ခေတ္တ မအောင်မြင်ပါ။',
    };
  }
}

function asString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidAction(value: string): value is AiWriteAction {
  return (
    value === 'draft' ||
    value === 'polish' ||
    value === 'shorten' ||
    value === 'cartoon_caption' ||
    value === 'quote'
  );
}

function extractOpenAiMessageText(message?: OpenRouterMessage): string {
  if (!message) return '';
  const raw = message.content;
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw)) {
    return raw
      .map((part) => (typeof part?.text === 'string' ? part.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function extractCloudflareText(data: CloudflareTextResponse): string {
  const result = data.result;
  if (typeof result === 'string') return result.trim();

  if (result && typeof result === 'object') {
    if (typeof result.response === 'string' && result.response.trim()) {
      return result.response.trim();
    }
    if (result.response && typeof result.response === 'object') {
      return JSON.stringify(result.response);
    }
    const fromChoice = extractOpenAiMessageText(result.choices?.[0]?.message);
    if (fromChoice) return fromChoice;

    const nestedResponse = result.result?.response;
    if (typeof nestedResponse === 'string' && nestedResponse.trim()) {
      return nestedResponse.trim();
    }
    if (nestedResponse && typeof nestedResponse === 'object') {
      return JSON.stringify(nestedResponse);
    }
    if (typeof result.output_text === 'string' && result.output_text.trim()) {
      return result.output_text.trim();
    }
  }

  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return data.output_text.trim();
  }
  return '';
}

function hasAnyContent(payload: AiWritePayload): boolean {
  return Boolean(
    payload.headline ||
      payload.subheadline ||
      payload.body ||
      payload.image_caption ||
      payload.suggested_image_prompt,
  );
}

function tryParseStrictJson(raw: string): AiWritePayload | null {
  const cleaned = raw
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) return null;

  try {
    const parsed = JSON.parse(
      cleaned.slice(firstBrace, lastBrace + 1),
    ) as Record<string, unknown>;
    const payload: AiWritePayload = {
      headline: asString(parsed.headline, MAX_LEN.headline),
      subheadline: asString(parsed.subheadline, MAX_LEN.subheadline),
      body: asString(parsed.body, MAX_LEN.body),
      image_caption: asString(parsed.image_caption, MAX_LEN.imageCaption),
      suggested_image_prompt: asString(
        parsed.suggested_image_prompt,
        MAX_LEN.imagePrompt,
      ),
    };
    return hasAnyContent(payload) ? payload : null;
  } catch {
    return null;
  }
}

function readJsonStringValue(input: string, startIndex: number): string {
  let result = '';
  let i = startIndex;
  while (i < input.length) {
    const ch = input[i];
    if (ch === '\\') {
      const next = input[i + 1];
      if (next === undefined) break;
      if (next === 'n') {
        result += '\n';
        i += 2;
      } else if (next === 'r') {
        result += '\r';
        i += 2;
      } else if (next === 't') {
        result += '\t';
        i += 2;
      } else if (next === '"' || next === '\\' || next === '/') {
        result += next;
        i += 2;
      } else if (next === 'b') {
        result += '\b';
        i += 2;
      } else if (next === 'f') {
        result += '\f';
        i += 2;
      } else if (next === 'u') {
        const hex = input.slice(i + 2, i + 6);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) {
          result += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else {
          break;
        }
      } else {
        result += next;
        i += 2;
      }
    } else if (ch === '"') {
      break;
    } else {
      result += ch;
      i += 1;
    }
  }
  return result.trim();
}

function extractPartialJsonField(
  text: string,
  key: keyof AiWritePayload,
  maxLen: number,
): string {
  const pattern = new RegExp(`"${key}"\\s*:\\s*"`);
  const match = pattern.exec(text);
  if (!match) return '';
  const valueStart = match.index + match[0].length;
  return readJsonStringValue(text, valueStart).slice(0, maxLen);
}

function extractJsonObject(raw: string): AiWritePayload {
  const parsed = tryParseStrictJson(raw);
  if (parsed) return parsed;

  const cleaned = raw
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  // Recover fields cleanly if the model truncated before closing the JSON object
  const partial: AiWritePayload = {
    headline: extractPartialJsonField(cleaned, 'headline', MAX_LEN.headline),
    subheadline: extractPartialJsonField(
      cleaned,
      'subheadline',
      MAX_LEN.subheadline,
    ),
    body: extractPartialJsonField(cleaned, 'body', MAX_LEN.body),
    image_caption: extractPartialJsonField(
      cleaned,
      'image_caption',
      MAX_LEN.imageCaption,
    ),
    suggested_image_prompt: extractPartialJsonField(
      cleaned,
      'suggested_image_prompt',
      MAX_LEN.imagePrompt,
    ),
  };
  if (hasAnyContent(partial)) return partial;

  return {
    headline: '',
    subheadline: '',
    body: cleaned.slice(0, MAX_LEN.body),
    image_caption: '',
    suggested_image_prompt: '',
  };
}

function buildInstruction(
  action: AiWriteAction,
  notes: string,
  layoutType: string,
  currentHeadline: string,
  currentSubheadline: string,
  currentBody: string,
): { system: string; user: string } {
  const system = [
    'သင်သည် "သာလိကာ သတင်းစဉ်" (Thalikar Daily) မြန်မာသတင်းစာ၏ အယ်ဒီတာအကူဖြစ်သည်။',
    'မြန်မာ Unicode ဖြင့် သဘာဝကျကျ၊ ရှင်းလင်းစွာနှင့် ပြည့်စုံစွာ ရေးပါ။ မေးခွန်းကို ပြန်မကူးပါနှင့်။ ထပ်ခါထပ်ခါ မရေးပါနှင့်။ Zawgyi မသုံးပါနှင့်။',
    'အယ်ဒီတာ မပေးထားသော ရက်စွဲ၊ ဂဏန်း၊ ဈေးနှုန်းနှင့် လူအမည်များကို မခန့်မှန်း မထည့်သွင်းပါနှင့်။',
    'Respond with ONLY a valid, complete JSON object containing these exact 5 string keys:',
    '{"headline":"","subheadline":"","body":"","image_caption":"","suggested_image_prompt":""}',
    'Keep sentences complete and close the JSON object properly. No markdown fences and no extra commentary.',
  ].join('\n');

  const contextBlock = [
    `Layout type: ${layoutType || 'standard'}`,
    currentHeadline ? `Current headline: ${currentHeadline}` : '',
    currentSubheadline ? `Current subheadline: ${currentSubheadline}` : '',
    currentBody ? `Current body: ${currentBody}` : '',
    notes ? `Editor notes / request: ${notes}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  let task = '';
  switch (action) {
    case 'draft':
      task =
        'Draft a complete, well-structured classic Burmese newspaper item based only on the notes above. Fill headline, concise subheadline, and body (2-4 complete paragraphs). Finish cleanly and close the JSON object.';
      break;
    case 'polish':
      task =
        'Proofread and polish the Burmese spelling, grammar, and newspaper tone of the current headline, subheadline, and body without changing facts or dropping paragraphs. Close the JSON object cleanly.';
      break;
    case 'shorten':
      task =
        'Shorten the current Burmese headline, subheadline, and body into concise mobile-friendly copy without losing core facts. Close the JSON object cleanly.';
      break;
    case 'cartoon_caption':
      task =
        'Create a tasteful humorous Burmese newspaper cartoon idea from the notes. Fill headline, short body, crisp image_caption, and an ENGLISH visual scene description (25-45 words, NO text, NO speech bubbles) in suggested_image_prompt.';
      break;
    case 'quote':
      task =
        'Suggest a thoughtful Burmese proverb or daily reflection for a newspaper quote box based on the notes. Fill headline (the quote), subheadline (e.g. မြန်မာဆိုရိုးစကား သို့မဟုတ် နေ့စဉ်မှတ်စု), and a short 2-sentence body.';
      break;
  }

  return {
    system,
    user: `${task}\n\n---\n${contextBlock}`,
  };
}

async function callOpenAiCompatible(
  providerName: string,
  endpoint: string,
  apiKey: string,
  model: string,
  system: string,
  user: string,
  temperature: number,
  maxTokens: number,
  timeoutMs: number,
  extraHeaders?: Record<string, string>,
): Promise<ProviderAttemptResult> {
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(extraHeaders ?? {}),
      },
      body: JSON.stringify({
        model,
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      const errText = await res.text();
      if (res.status === 429) {
        return {
          ok: false,
          status: 429,
          error: `${providerName} အခမဲ့ limit ခေတ္တပြည့်နေပါသည်။`,
        };
      }
      if (res.status === 401) {
        return {
          ok: false,
          status: 502,
          error: `${providerName} API Key မမှန်ကန်ပါ — Vercel Settings တွင် ပြန်စစ်ပါ။`,
        };
      }
      let detail = '';
      try {
        const parsed = JSON.parse(errText) as OpenRouterResponse;
        detail = parsed.error?.message ?? '';
      } catch {
        detail = errText.slice(0, 140);
      }
      return {
        ok: false,
        status: 502,
        error: `${providerName} error (${res.status})${detail ? `: ${detail}` : ''}`,
      };
    }

    const data = (await res.json()) as OpenRouterResponse;
    const choice = data.choices?.[0];
    const usedModel = data.model || model;
    const finishReason = choice?.finish_reason ?? 'unknown';
    const content = extractOpenAiMessageText(choice?.message);
    const reasoningText =
      typeof choice?.message?.reasoning === 'string'
        ? choice.message.reasoning.trim()
        : typeof choice?.message?.reasoning_content === 'string'
          ? choice.message.reasoning_content.trim()
          : '';

    if (!content) {
      const recovered = reasoningText
        ? tryParseStrictJson(reasoningText)
        : null;
      if (recovered) {
        return {
          ok: true,
          data: recovered,
          modelUsed: usedModel,
        };
      }
      return {
        ok: false,
        status: 502,
        error:
          reasoningText && finishReason === 'length'
            ? `${providerName} (${usedModel}) သည် reasoning ထဲ Token ကုန်သွားပါသည်။`
            : `${providerName} (${usedModel}) မှ စာသားအလွတ် ပြန်ပို့လာပါသည် (finish: ${finishReason})။`,
      };
    }

    const parsed = extractJsonObject(content);
    if (!hasAnyContent(parsed)) {
      return {
        ok: false,
        status: 502,
        error: `${providerName} (${usedModel}) မှ အကွက်အလွတ် JSON ပြန်ပို့လာပါသည်။`,
      };
    }

    return {
      ok: true,
      data: parsed,
      modelUsed: usedModel,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      status: 504,
      error:
        err instanceof Error && err.name === 'TimeoutError'
          ? `${providerName} အဖြေစောင့်ချိန် ကျော်လွန်သွားပါသည်။`
          : `${providerName} နှင့် ချိတ်ဆက်၍မရပါ။`,
    };
  }
}

async function callCloudflareText(
  accountId: string,
  apiToken: string,
  model: string,
  system: string,
  user: string,
  temperature: number,
  maxTokens: number,
  timeoutMs: number,
): Promise<ProviderAttemptResult> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model.trim()}`;

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        temperature,
        max_tokens: maxTokens,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      const errText = await res.text();
      if (
        res.status === 429 ||
        /quota|limit|exceed|resource exhausted|billing|too many requests/i.test(
          errText,
        )
      ) {
        return {
          ok: false,
          status: 429,
          error:
            'ယနေ့အတွက် Cloudflare Workers AI အခမဲ့အသုံးပြုခွင့် ပြည့်သွားနိုင်ပါသည် (00:00 UTC တွင် ပြန်ပွင့်ပါမည်)။',
        };
      }
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: 502,
          error:
            'CLOUDFLARE_API_TOKEN (သို့) CLOUDFLARE_ACCOUNT_ID ခွင့်ပြုချက် မမှန်ကန်ပါ — Vercel Settings တွင် ပြန်စစ်ပါ။',
        };
      }
      let detail = '';
      try {
        const parsed = JSON.parse(errText) as CloudflareTextResponse;
        detail = parsed.errors?.[0]?.message ?? '';
      } catch {
        detail = errText.slice(0, 140);
      }
      return {
        ok: false,
        status: 502,
        error: `Cloudflare AI error (${res.status})${detail ? `: ${detail}` : ''}`,
      };
    }

    const data = (await res.json()) as CloudflareTextResponse;
    if (data.success === false) {
      const detail = data.errors?.[0]?.message ?? 'အဖြေထုတ်မရပါ။';
      return {
        ok: false,
        status: 502,
        error: `Cloudflare AI error: ${detail}`,
      };
    }

    const text = extractCloudflareText(data);
    if (!text) {
      return {
        ok: false,
        status: 502,
        error: `Cloudflare (${model}) မှ စာသားအလွတ် ပြန်ပို့လာပါသည်။`,
      };
    }

    const parsed = extractJsonObject(text);
    if (!hasAnyContent(parsed)) {
      return {
        ok: false,
        status: 502,
        error: `Cloudflare (${model}) မှ အကွက်အလွတ် JSON ပြန်ပို့လာပါသည်။`,
      };
    }

    return {
      ok: true,
      data: parsed,
      modelUsed: `cloudflare:${model}`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      status: 504,
      error:
        err instanceof Error && err.name === 'TimeoutError'
          ? 'Cloudflare AI အဖြေစောင့်ချိန် ကျော်လွန်သွားပါသည်။'
          : 'Cloudflare Workers AI နှင့် ချိတ်ဆက်၍မရပါ။',
    };
  }
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'POST method ဖြင့်သာ ခေါ်ဆိုရပါမည်။' });
  }

  const auth = await verifyStaff(req);
  if (!auth.ok) {
    return res.status(auth.status).json({ error: auth.error });
  }

  const groqKey = process.env.GROQ_API_KEY?.trim() ?? '';
  const groqModel = process.env.GROQ_MODEL?.trim() ?? '';
  const cfAccountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? '';
  const cfApiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() ?? '';
  const cfTextModel =
    process.env.CLOUDFLARE_TEXT_MODEL?.trim() || DEFAULT_CLOUDFLARE_TEXT_MODEL;
  const cfMaxTokens = parsePositiveInt(
    process.env.CLOUDFLARE_MAX_TOKENS,
    DEFAULT_CLOUDFLARE_MAX_TOKENS,
    500,
    6000,
  );
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim() ?? '';
  const openRouterModel = process.env.OPENROUTER_MODEL?.trim() ?? '';

  const hasCloudflareText = Boolean(cfAccountId && cfApiToken);

  if (!groqKey && !hasCloudflareText && !openRouterKey) {
    return res.status(500).json({
      error:
        'Vercel Environment Variables ထဲတွင် CLOUDFLARE_ACCOUNT_ID နှင့် CLOUDFLARE_API_TOKEN (သို့) GROQ_API_KEY / OPENROUTER_API_KEY ထည့်ပေးပါ။',
    });
  }

  const body = parseJsonBody(req);
  const rawAction = asString(body.action, 40) || 'draft';
  if (!isValidAction(rawAction)) {
    return res
      .status(400)
      .json({ error: 'AI လုပ်ဆောင်ချက် အမျိုးအစား မမှန်ကန်ပါ။' });
  }

  const notes = asString(body.notes, MAX_LEN.notes);
  const layoutType = asString(body.layoutType, 40);
  const currentHeadline = asString(body.currentHeadline, MAX_LEN.headline);
  const currentSubheadline = asString(
    body.currentSubheadline,
    MAX_LEN.subheadline,
  );
  const currentBody = asString(body.currentBody, MAX_LEN.body);

  if (!notes && !currentHeadline && !currentBody) {
    return res.status(400).json({
      error:
        'အချက်အလက်အတို (သို့မဟုတ်) လက်ရှိ ခေါင်းစီး/စာကိုယ် တစ်ခုခု အရင်ထည့်ပေးပါ။',
    });
  }

  const { system, user } = buildInstruction(
    rawAction,
    notes,
    layoutType,
    currentHeadline,
    currentSubheadline,
    currentBody,
  );
  const temperature =
    rawAction === 'polish' || rawAction === 'shorten' ? 0.2 : 0.4;
  const origin =
    getHeader(req.headers, 'origin') || 'https://thalikar-daily.vercel.app';

  const totalDeadline = Date.now() + 50000;
  const errors: string[] = [];
  let lastStatus = 502;

  // 1) Groq (optional — fastest if configured later)
  if (groqKey) {
    if (!groqModel) {
      errors.push('GROQ_MODEL မထည့်ရသေးပါ (Groq Console မှ model ID ထည့်ပါ)။');
    } else {
      const remaining = totalDeadline - Date.now();
      if (remaining >= 5000) {
        const result = await callOpenAiCompatible(
          'Groq',
          'https://api.groq.com/openai/v1/chat/completions',
          groqKey,
          groqModel,
          system,
          user,
          temperature,
          3000,
          Math.min(20000, remaining),
        );
        if (result.ok) {
          return res.status(200).json({
            ...result.data,
            modelUsed: result.modelUsed,
          });
        }
        lastStatus = result.status;
        errors.push(result.error);
      }
    }
  }

  // 2) Cloudflare Workers AI (primary free provider)
  if (hasCloudflareText) {
    const remaining = totalDeadline - Date.now();
    if (remaining >= 5000) {
      const result = await callCloudflareText(
        cfAccountId,
        cfApiToken,
        cfTextModel,
        system,
        user,
        temperature,
        cfMaxTokens,
        Math.min(35000, remaining),
      );
      if (result.ok) {
        return res.status(200).json({
          ...result.data,
          modelUsed: result.modelUsed,
        });
      }
      lastStatus = result.status;
      errors.push(result.error);
    }
  }

  // 3) OpenRouter (backup fallback)
  if (openRouterKey) {
    const model = openRouterModel || 'openrouter/free';
    const remaining = totalDeadline - Date.now();
    if (remaining >= 5000) {
      const result = await callOpenAiCompatible(
        'OpenRouter',
        'https://openrouter.ai/api/v1/chat/completions',
        openRouterKey,
        model,
        system,
        user,
        temperature,
        3000,
        Math.min(12000, remaining),
        {
          'HTTP-Referer': origin,
          'X-Title': 'Thalikar Daily CMS',
        },
      );
      if (result.ok) {
        return res.status(200).json({
          ...result.data,
          modelUsed: result.modelUsed,
        });
      }
      lastStatus = result.status;
      errors.push(result.error);
    }
  }

  return res
    .status(lastStatus === 429 ? 429 : lastStatus === 504 ? 504 : 502)
    .json({
      error: errors.join(' | ') || 'AI မှ အဖြေပြန်မရပါ။',
    });
}