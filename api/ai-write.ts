type AiWriteAction =
  | 'draft'
  | 'headlines'
  | 'proofread'
  | 'polish'
  | 'shorten'
  | 'cartoon_caption'
  | 'article_to_cartoon'
  | 'quote';

type AiModelPreset = 'auto_burmese' | 'cf_fast' | 'openrouter_free';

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
  headlineOptions: string[];
}

type ProviderAttemptResult =
  | {
      ok: true;
      data: AiWritePayload;
      modelUsed: string;
      truncated: boolean;
      parseRecovered: boolean;
    }
  | {
      ok: false;
      status: number;
      error: string;
      quotaExhausted?: boolean;
    };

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
    finish_reason?: string | null;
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

interface CandidateStep {
  provider: 'cloudflare' | 'openrouter';
  model: string;
}

const DEFAULT_CLOUDFLARE_BURMESE_MODEL = '@cf/aisingapore/gemma-sea-lion-v4-27b-it';
const DEFAULT_CLOUDFLARE_FAST_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const DEFAULT_OPENROUTER_FREE_MODELS = [
  'google/gemma-4-26b-a4b-it:free',
  'google/gemma-4-31b-it:free',
];
const DEFAULT_CLOUDFLARE_MAX_TOKENS = 3000;

const LEGACY_CLOUDFLARE_MODELS = new Set([
  '@cf/meta/llama-3.2-1b-instruct',
  '@cf/meta/llama-4-scout-17b-16e-instruct',
]);

const MAX_LEN = {
  notes: 4000,
  headline: 500,
  subheadline: 800,
  body: 12000,
  imageCaption: 800,
  imagePrompt: 800,
} as const;

const MYANMAR_DIGITS = '၀၁၂၃၄၅၆၇၈၉';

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
    value === 'headlines' ||
    value === 'proofread' ||
    value === 'polish' ||
    value === 'shorten' ||
    value === 'cartoon_caption' ||
    value === 'article_to_cartoon' ||
    value === 'quote'
  );
}

function isValidPreset(value: string): value is AiModelPreset {
  return (
    value === 'auto_burmese' ||
    value === 'cf_fast' ||
    value === 'openrouter_free'
  );
}

function cleanBurmeseText(input: string, preserveNewlines: boolean): string {
  let out = input
    .normalize('NFC')
    .replace(/[\u200B\uFEFF\uFFFD]/g, '')
    .replace(/[«»]/g, '')
    .replace(/[ \t]+([။၊])/g, '$1');

  if (preserveNewlines) {
    out = out
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
      .join('\n')
      .replace(/\n{3,}/g, '\n\n');
  } else {
    out = out.replace(/\s+/g, ' ');
  }

  return out.trim();
}

function sanitizePayload(payload: AiWritePayload): AiWritePayload {
  const headlineOptions = Array.from(
    new Set(
      payload.headlineOptions
        .map((opt) => cleanBurmeseText(opt, false).slice(0, MAX_LEN.headline))
        .filter(Boolean),
    ),
  ).slice(0, 5);

  return {
    headline: cleanBurmeseText(payload.headline, false).slice(0, MAX_LEN.headline),
    subheadline: cleanBurmeseText(payload.subheadline, false).slice(
      0,
      MAX_LEN.subheadline,
    ),
    body: cleanBurmeseText(payload.body, true).slice(0, MAX_LEN.body),
    image_caption: cleanBurmeseText(payload.image_caption, false).slice(
      0,
      MAX_LEN.imageCaption,
    ),
    suggested_image_prompt: payload.suggested_image_prompt
      .replace(/[\u200B\uFEFF\uFFFD]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_LEN.imagePrompt),
    headlineOptions,
  };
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

function extractCloudflareText(data: CloudflareTextResponse): {
  text: string;
  finishReason: string;
} {
  const result = data.result;
  if (typeof result === 'string') {
    return { text: result.trim(), finishReason: 'unknown' };
  }

  if (result && typeof result === 'object') {
    if (typeof result.response === 'string' && result.response.trim()) {
      return { text: result.response.trim(), finishReason: 'unknown' };
    }
    if (result.response && typeof result.response === 'object') {
      return { text: JSON.stringify(result.response), finishReason: 'unknown' };
    }
    const firstChoice = result.choices?.[0];
    const fromChoice = extractOpenAiMessageText(firstChoice?.message);
    if (fromChoice) {
      return {
        text: fromChoice,
        finishReason: firstChoice?.finish_reason ?? 'unknown',
      };
    }

    const nestedResponse = result.result?.response;
    if (typeof nestedResponse === 'string' && nestedResponse.trim()) {
      return { text: nestedResponse.trim(), finishReason: 'unknown' };
    }
    if (nestedResponse && typeof nestedResponse === 'object') {
      return { text: JSON.stringify(nestedResponse), finishReason: 'unknown' };
    }
    if (typeof result.output_text === 'string' && result.output_text.trim()) {
      return { text: result.output_text.trim(), finishReason: 'unknown' };
    }
  }

  if (typeof data.output_text === 'string' && data.output_text.trim()) {
    return { text: data.output_text.trim(), finishReason: 'unknown' };
  }
  return { text: '', finishReason: 'unknown' };
}

function hasAnyContent(payload: AiWritePayload): boolean {
  return Boolean(
    payload.headline ||
      payload.subheadline ||
      payload.body ||
      payload.image_caption ||
      payload.suggested_image_prompt ||
      payload.headlineOptions.length > 0,
  );
}

function extractHeadlineOptionsArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, 5);
}

function extractHeadlinesFromBody(body: string): string[] {
  return body
    .split('\n')
    .map((line) =>
      line
        .replace(/^\s*(?:[0-9၀-၉]+[.)။၊\-]\s*|[-•*]\s*)/, '')
        .trim(),
    )
    .filter((line) => line.length >= 4 && line.length <= 220)
    .slice(0, 5);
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
      headlineOptions: extractHeadlineOptionsArray(parsed.headline_options),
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
  key: 'headline' | 'subheadline' | 'body' | 'image_caption' | 'suggested_image_prompt',
  maxLen: number,
): string {
  const pattern = new RegExp(`"${key}"\\s*:\\s*"`);
  const match = pattern.exec(text);
  if (!match) return '';
  const valueStart = match.index + match[0].length;
  return readJsonStringValue(text, valueStart).slice(0, maxLen);
}

function extractJsonObject(
  raw: string,
  action: AiWriteAction,
): { payload: AiWritePayload; recovered: boolean } {
  const parsed = tryParseStrictJson(raw);
  if (parsed) {
    const cleaned = sanitizePayload(parsed);
    if (
      action === 'headlines' &&
      cleaned.headlineOptions.length === 0 &&
      cleaned.body
    ) {
      cleaned.headlineOptions = extractHeadlinesFromBody(cleaned.body);
      if (!cleaned.headline && cleaned.headlineOptions[0]) {
        cleaned.headline = cleaned.headlineOptions[0];
      }
    }
    return { payload: cleaned, recovered: false };
  }

  const stripped = raw
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  const partial: AiWritePayload = {
    headline: extractPartialJsonField(stripped, 'headline', MAX_LEN.headline),
    subheadline: extractPartialJsonField(
      stripped,
      'subheadline',
      MAX_LEN.subheadline,
    ),
    body: extractPartialJsonField(stripped, 'body', MAX_LEN.body),
    image_caption: extractPartialJsonField(
      stripped,
      'image_caption',
      MAX_LEN.imageCaption,
    ),
    suggested_image_prompt: extractPartialJsonField(
      stripped,
      'suggested_image_prompt',
      MAX_LEN.imagePrompt,
    ),
    headlineOptions: [],
  };

  if (hasAnyContent(partial)) {
    const cleaned = sanitizePayload(partial);
    if (action === 'headlines' && cleaned.body) {
      cleaned.headlineOptions = extractHeadlinesFromBody(cleaned.body);
      if (!cleaned.headline && cleaned.headlineOptions[0]) {
        cleaned.headline = cleaned.headlineOptions[0];
      }
    }
    return { payload: cleaned, recovered: true };
  }

  const fallbackPayload = sanitizePayload({
    headline: '',
    subheadline: '',
    body: stripped.slice(0, MAX_LEN.body),
    image_caption: '',
    suggested_image_prompt: '',
    headlineOptions:
      action === 'headlines' ? extractHeadlinesFromBody(stripped) : [],
  });
  return { payload: fallbackPayload, recovered: true };
}

function toAsciiDigits(text: string): string {
  return text.replace(/[၀-၉]/g, (ch) => {
    const idx = MYANMAR_DIGITS.indexOf(ch);
    return idx >= 0 ? String(idx) : ch;
  });
}

function extractNumbers(text: string): string[] {
  const ascii = toAsciiDigits(text);
  const matches = ascii.match(/\d+(?:[.,]\d+)*/g) ?? [];
  return matches.map((m) => m.replace(/,/g, ''));
}

function looksLikeZawgyi(text: string): boolean {
  const zawgyiPattern =
    /(?:^|[\s,၊။(\[])\u1031[\u1000-\u1021]|\u1033|\u1034|[\u1060-\u1064\u1066-\u1069\u1070-\u1074\u107B-\u1081\u1085-\u1089]/;
  return zawgyiPattern.test(text);
}

function hasForeignScriptArtifacts(text: string): boolean {
  return /[\u0400-\u04FF\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF\u0600-\u06FF\u0900-\u097F]/.test(
    text,
  );
}

function buildQualityWarnings(
  action: AiWriteAction,
  sourceText: string,
  payload: AiWritePayload,
  truncated: boolean,
  parseRecovered: boolean,
): string[] {
  const warnings: string[] = [];
  const combinedBurmese = [
    payload.headline,
    payload.subheadline,
    payload.body,
    payload.image_caption,
    ...payload.headlineOptions,
  ]
    .filter(Boolean)
    .join('\n');

  if (truncated || parseRecovered) {
    warnings.push(
      'AI အဖြေတစ်ဝက် ပြတ်တောက်သွားနိုင်သဖြင့် အဆုံးပိုင်း စာသားကို ပြန်စစ်ပေးပါ။',
    );
  }

  if (looksLikeZawgyi(combinedBurmese)) {
    warnings.push(
      'Zawgyi သင်္ကေတနှင့် တူသော စာလုံးအချို့ တွေ့ရပါသည် — Unicode အမှန်အကန် ပြန်စစ်ပါ။',
    );
  }

  if (hasForeignScriptArtifacts(combinedBurmese)) {
    warnings.push(
      'မြန်မာစာကြားတွင် မဆိုင်သော ဘာသာခြား အက္ခရာအချို့ ပါဝင်နေနိုင်သဖြင့် စစ်ဆေးပါ။',
    );
  }

  if (
    action === 'draft' ||
    action === 'proofread' ||
    action === 'polish' ||
    action === 'shorten'
  ) {
    const sourceNums = new Set(extractNumbers(sourceText));
    const outputNums = Array.from(new Set(extractNumbers(combinedBurmese)));
    const unseen = outputNums.filter(
      (num) => num.replace(/\./g, '').length >= 2 && !sourceNums.has(num),
    );
    if (unseen.length > 0) {
      warnings.push(
        `မူရင်းမှတ်စုထဲ မပါသော ဂဏန်းများ (${unseen.slice(0, 6).join(', ')}) တွေ့ရပါသည် — အမှန်အကန် ဟုတ်/မဟုတ် အတည်ပြုပါ။`,
      );
    }
  }

  return warnings;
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
    'သင်သည် "သာလိကာ သတင်းစဉ်" (Thalikar Daily) မြန်မာနေ့စဉ်သတင်းစာ၏ ဝါရင့်အယ်ဒီတာအကူဖြစ်သည်။',
    'မြန်မာ Unicode စစ်စစ်ဖြင့်သာ သဘာဝကျကျ၊ တိကျသေသပ်စွာ ရေးပါ။ Zawgyi လုံးဝမသုံးပါနှင့်။ « » ကဲ့သို့ ထူးဆန်းသော သင်္ကေတများ မထည့်ပါနှင့်။',
    'အယ်ဒီတာ မပေးထားသော ရက်စွဲ၊ ဂဏန်း၊ ဈေးနှုန်း၊ နေရာ၊ လူအမည်နှင့် အဖြစ်အပျက်များကို လုံးဝ မခန့်မှန်း မတီထွင်ပါနှင့်။',
    'နမူနာပုံစံ (Format example only — ဤအချက်အလက်ကို ပြန်မကူးပါနှင့်):',
    '{"headline":"ရပ်ကွက်စာကြည့်တိုက်တွင် စနေနေ့တိုင်း စာဖတ်ဝိုင်း ပြုလုပ်မည်","subheadline":"လူငယ်များနှင့် စာပေဝါသနာရှင်များ အခမဲ့ တက်ရောက်နိုင်","body":"ရပ်ကွက်စာကြည့်တိုက်အနေဖြင့် လူငယ်များ စာဖတ်အလေ့အထ တိုးပွားစေရန် အပတ်စဉ် စနေနေ့တိုင်း စာဖတ်ဝိုင်း ပြုလုပ်သွားမည်ဖြစ်ကြောင်း သိရသည်။\\n\\nတက်ရောက်လိုသူများအနေဖြင့် သက်ဆိုင်ရာ စာကြည့်တိုက်တွင် ကြိုတင်စာရင်းပေးသွင်းနိုင်ကြောင်း တာဝန်ရှိသူက ပြောကြားသည်။","image_caption":"","suggested_image_prompt":"","headline_options":[]}',
    'Respond with ONLY one valid, complete JSON object using these exact 6 keys:',
    '{"headline":"","subheadline":"","body":"","image_caption":"","suggested_image_prompt":"","headline_options":[]}',
    'No markdown fences, no chain-of-thought, and no extra commentary before or after the JSON.',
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
        'Draft a complete, faithful classic Burmese newspaper article strictly using ONLY facts provided in the editor notes above. Fill headline, concise subheadline, and body (2-3 complete short paragraphs). Do not invent names, dates, places, or incidents.';
      break;
    case 'headlines':
      task =
        'Generate 3 catchy yet truthful Burmese newspaper headline options based on the provided notes or article. Put all 3 strings inside "headline_options", and set "headline" to the strongest option. Leave body empty unless helpful.';
      break;
    case 'proofread':
      task =
        'PROOFREAD ONLY: Fix clear Burmese spelling, Unicode ordering, and punctuation errors in current headline, subheadline, and body. Keep sentence structure, tone, paragraphs, and every single fact/number unchanged.';
      break;
    case 'polish':
      task =
        'Proofread and polish the Burmese spelling, grammar, and classic newspaper tone of the current headline, subheadline, and body while preserving every factual detail, number, and paragraph.';
      break;
    case 'shorten':
      task =
        'Shorten the current Burmese headline, subheadline, and body into crisp mobile-friendly newspaper copy without losing core facts.';
      break;
    case 'cartoon_caption':
      task =
        'Create a tasteful, humorous everyday-life Myanmar newspaper editorial cartoon idea from the notes (avoid foreign political symbols, flags, or military uniforms unless requested). Put the cartoon title in "headline", short punchy dialogue/context in "body", a crisp Burmese caption in "image_caption", and write a concrete ENGLISH visual scene description (30-55 words, authentic Myanmar cues like tea shop, longyi, htamein, thanaka, plastic stools, brick shopfront when fitting, NO text, NO words, NO speech bubbles) in "suggested_image_prompt".';
      break;
    case 'article_to_cartoon':
      task =
        'Read the current article above and turn its main relatable theme into a gentle, witty Myanmar newspaper editorial cartoon concept. Put a punchy Burmese caption in "image_caption", an optional cartoon title in "headline", and a concrete ENGLISH visual scene description (30-55 words, everyday Myanmar visual setting, NO foreign flags/emblems/uniforms, NO text, NO speech bubbles) in "suggested_image_prompt". Keep body empty.';
      break;
    case 'quote':
      task =
        'Suggest a thoughtful Burmese proverb, traditional saying, or daily reflection suitable for a newspaper quote box based on the topic notes. Put the quote in "headline", attribution style (e.g. မြန်မာဆိုရိုးစကား သို့မဟုတ် နေ့စဉ်မှတ်စု — do not fabricate fake historical attributions) in "subheadline", and a short 2-sentence reflection in "body".';
      break;
  }

  return {
    system,
    user: `${task}\n\n---\n${contextBlock}`,
  };
}

function getTemperatureForAction(action: AiWriteAction): number {
  switch (action) {
    case 'proofread':
      return 0.1;
    case 'polish':
    case 'shorten':
      return 0.2;
    case 'draft':
    case 'article_to_cartoon':
      return 0.25;
    case 'headlines':
      return 0.45;
    case 'cartoon_caption':
    case 'quote':
      return 0.55;
  }
}

function isFreeOpenRouterModel(model: string): boolean {
  return model.trim().endsWith(':free');
}

function buildCandidatePlan(
  preset: AiModelPreset,
  hasCloudflare: boolean,
  openRouterKey: string,
  envCfTextModel: string,
  envCfBurmeseModel: string,
  envCfFastModel: string,
  envOpenRouterModel: string,
): { steps: CandidateStep[]; configWarnings: string[] } {
  const configWarnings: string[] = [];
  const burmeseCf = envCfBurmeseModel || DEFAULT_CLOUDFLARE_BURMESE_MODEL;
  const fastCf = envCfFastModel || DEFAULT_CLOUDFLARE_FAST_MODEL;

  const cfModels: string[] = [];
  if (hasCloudflare) {
    const validCustomText =
      envCfTextModel && !LEGACY_CLOUDFLARE_MODELS.has(envCfTextModel)
        ? envCfTextModel
        : '';

    if (preset === 'cf_fast') {
      cfModels.push(fastCf, burmeseCf);
      if (validCustomText) cfModels.push(validCustomText);
    } else if (preset === 'openrouter_free') {
      cfModels.push(fastCf, burmeseCf);
    } else {
      if (validCustomText) {
        cfModels.push(validCustomText);
      }
      cfModels.push(burmeseCf, fastCf);
    }
  }

  const orModels: string[] = [];
  if (openRouterKey) {
    if (envOpenRouterModel) {
      if (isFreeOpenRouterModel(envOpenRouterModel)) {
        orModels.push(envOpenRouterModel);
      } else {
        configWarnings.push(
          `OPENROUTER_MODEL (${envOpenRouterModel}) သည် :free မဟုတ်သဖြင့် ငွေမဖြတ်စေရန် ကျော်သွားပြီး :free model ကိုသာ သုံးထားပါသည်။`,
        );
      }
    }
    orModels.push(...DEFAULT_OPENROUTER_FREE_MODELS);
  }

  const uniqueCf = Array.from(new Set(cfModels));
  const uniqueOr = Array.from(new Set(orModels)).filter(isFreeOpenRouterModel);

  const steps: CandidateStep[] = [];
  if (preset === 'openrouter_free') {
    uniqueOr.forEach((model) => steps.push({ provider: 'openrouter', model }));
    uniqueCf.forEach((model) => steps.push({ provider: 'cloudflare', model }));
  } else {
    uniqueCf.forEach((model) => steps.push({ provider: 'cloudflare', model }));
    uniqueOr.forEach((model) => steps.push({ provider: 'openrouter', model }));
  }

  return { steps, configWarnings };
}

async function callOpenRouterFree(
  apiKey: string,
  model: string,
  system: string,
  user: string,
  temperature: number,
  maxTokens: number,
  timeoutMs: number,
  origin: string,
  action: AiWriteAction,
): Promise<ProviderAttemptResult> {
  if (!isFreeOpenRouterModel(model)) {
    return {
      ok: false,
      status: 400,
      error: `OpenRouter paid model (${model}) ကို ငွေမဖြတ်စေရန် ပိတ်ထားပါသည်။`,
    };
  }

  const makeRequest = async (includeReasoningOff: boolean) => {
    const bodyObj: Record<string, unknown> = {
      model,
      temperature,
      max_tokens: maxTokens,
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    };
    if (includeReasoningOff) {
      bodyObj.reasoning = { enabled: false };
    }

    return fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': origin,
        'X-Title': 'Thalikar Daily CMS',
      },
      body: JSON.stringify(bodyObj),
      signal: AbortSignal.timeout(timeoutMs),
    });
  };

  try {
    let res = await makeRequest(true);
    if (!res.ok && res.status === 400) {
      const errPreview = await res.clone().text();
      if (/reasoning|unknown|unsupported|invalid/i.test(errPreview)) {
        res = await makeRequest(false);
      }
    }

    if (!res.ok) {
      const errText = await res.text();
      if (res.status === 429) {
        return {
          ok: false,
          status: 429,
          error: `OpenRouter (${model}) နေ့စဉ် အခမဲ့ limit ပြည့်နေပါသည်။`,
          quotaExhausted: true,
        };
      }
      if (res.status === 401) {
        return {
          ok: false,
          status: 502,
          error:
            'OPENROUTER_API_KEY မမှန်ကန်ပါ — Vercel Settings တွင် ပြန်စစ်ပါ။',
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
        error: `OpenRouter (${model}) error (${res.status})${detail ? `: ${detail}` : ''}`,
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
          data: sanitizePayload(recovered),
          modelUsed: `openrouter:${usedModel}`,
          truncated: finishReason === 'length',
          parseRecovered: true,
        };
      }
      return {
        ok: false,
        status: 502,
        error: `OpenRouter (${usedModel}) မှ စာသားအလွတ် ပြန်ပို့လာပါသည် (finish: ${finishReason})။`,
      };
    }

    const { payload, recovered } = extractJsonObject(content, action);
    if (!hasAnyContent(payload)) {
      return {
        ok: false,
        status: 502,
        error: `OpenRouter (${usedModel}) မှ အကွက်အလွတ် JSON ပြန်ပို့လာပါသည်။`,
      };
    }

    return {
      ok: true,
      data: payload,
      modelUsed: `openrouter:${usedModel}`,
      truncated: finishReason === 'length',
      parseRecovered: recovered,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      status: 504,
      error:
        err instanceof Error && err.name === 'TimeoutError'
          ? `OpenRouter (${model}) အဖြေစောင့်ချိန် ကျော်လွန်သွားပါသည်။`
          : `OpenRouter (${model}) နှင့် ချိတ်ဆက်၍မရပါ။`,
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
  action: AiWriteAction,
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
        /quota|daily free allocation|neurons.*exceed|rate limit|too many requests/i.test(
          errText,
        )
      ) {
        return {
          ok: false,
          status: 429,
          quotaExhausted: true,
          error:
            'ယနေ့အတွက် Cloudflare Workers Free အခမဲ့ limit ပြည့်သွားနိုင်ပါသည် (00:00 UTC တွင် ပြန်ပွင့်ပါမည်)။',
        };
      }
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          status: 502,
          error:
            'CLOUDFLARE_API_TOKEN (သို့) ACCOUNT_ID ခွင့်ပြုချက် မမှန်ကန်ပါ — Vercel Settings တွင် ပြန်စစ်ပါ။',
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
        error: `Cloudflare (${model}) error (${res.status})${detail ? `: ${detail}` : ''}`,
      };
    }

    const data = (await res.json()) as CloudflareTextResponse;
    if (data.success === false) {
      const detail = data.errors?.[0]?.message ?? 'အဖြေထုတ်မရပါ။';
      return {
        ok: false,
        status: 502,
        error: `Cloudflare (${model}) error: ${detail}`,
      };
    }

    const { text, finishReason } = extractCloudflareText(data);
    if (!text) {
      return {
        ok: false,
        status: 502,
        error: `Cloudflare (${model}) မှ စာသားအလွတ် ပြန်ပို့လာပါသည်။`,
      };
    }

    const { payload, recovered } = extractJsonObject(text, action);
    if (!hasAnyContent(payload)) {
      return {
        ok: false,
        status: 502,
        error: `Cloudflare (${model}) မှ အကွက်အလွတ် JSON ပြန်ပို့လာပါသည်။`,
      };
    }

    return {
      ok: true,
      data: payload,
      modelUsed: `cloudflare:${model}`,
      truncated: finishReason === 'length',
      parseRecovered: recovered,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      status: 504,
      error:
        err instanceof Error && err.name === 'TimeoutError'
          ? `Cloudflare (${model}) အဖြေစောင့်ချိန် ကျော်လွန်သွားပါသည်။`
          : `Cloudflare (${model}) နှင့် ချိတ်ဆက်၍မရပါ။`,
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

  const cfAccountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? '';
  const cfApiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() ?? '';
  const cfTextModel = process.env.CLOUDFLARE_TEXT_MODEL?.trim() ?? '';
  const cfBurmeseModel = process.env.CLOUDFLARE_BURMESE_MODEL?.trim() ?? '';
  const cfFastModel = process.env.CLOUDFLARE_FAST_MODEL?.trim() ?? '';
  const cfMaxTokens = parsePositiveInt(
    process.env.CLOUDFLARE_MAX_TOKENS,
    DEFAULT_CLOUDFLARE_MAX_TOKENS,
    600,
    6000,
  );
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim() ?? '';
  const openRouterModel = process.env.OPENROUTER_MODEL?.trim() ?? '';
  const hasCloudflare = Boolean(cfAccountId && cfApiToken);

  if (!hasCloudflare && !openRouterKey) {
    return res.status(500).json({
      error:
        'Vercel Environment Variables ထဲတွင် CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN သို့မဟုတ် OPENROUTER_API_KEY ထည့်ပေးပါ။',
    });
  }

  const body = parseJsonBody(req);
  const rawAction = asString(body.action, 40) || 'draft';
  if (!isValidAction(rawAction)) {
    return res
      .status(400)
      .json({ error: 'AI လုပ်ဆောင်ချက် အမျိုးအစား မမှန်ကန်ပါ။' });
  }

  const rawPreset = asString(body.modelPreset, 40) || 'auto_burmese';
  const modelPreset: AiModelPreset = isValidPreset(rawPreset)
    ? rawPreset
    : 'auto_burmese';

  const notes = asString(body.notes, MAX_LEN.notes);
  const layoutType = asString(body.layoutType, 40);
  const currentHeadline = asString(body.currentHeadline, MAX_LEN.headline);
  const currentSubheadline = asString(
    body.currentSubheadline,
    MAX_LEN.subheadline,
  );
  const currentBody = asString(body.currentBody, MAX_LEN.body);

  if (rawAction === 'draft' && notes.length < 15) {
    return res.status(400).json({
      error:
        'သတင်းမူကြမ်း စိတ်ကူးယဉ် မထွက်စေရန် အနည်းဆုံး အချက်အလက် ၂–၃ ချက် (ဘယ်သူ၊ ဘယ်နေရာ၊ ဘယ်အချိန်၊ ဘာဖြစ်ပျက်) စာလုံး ၁၅ လုံးနှင့်အထက် ထည့်ပေးပါ။',
    });
  }

  if (
    (rawAction === 'proofread' ||
      rawAction === 'polish' ||
      rawAction === 'shorten' ||
      rawAction === 'article_to_cartoon') &&
    !currentHeadline &&
    !currentBody
  ) {
    return res.status(400).json({
      error:
        'လက်ရှိ ခေါင်းစီး (သို့မဟုတ်) စာကိုယ် တစ်ခုခု အရင်ရိုက်ထည့်ပေးပါ။',
    });
  }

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
  const temperature = getTemperatureForAction(rawAction);
  const origin =
    getHeader(req.headers, 'origin') || 'https://thalikar-daily.vercel.app';
  const sourceText = [notes, currentHeadline, currentSubheadline, currentBody]
    .filter(Boolean)
    .join('\n');

  const { steps, configWarnings } = buildCandidatePlan(
    modelPreset,
    hasCloudflare,
    openRouterKey,
    cfTextModel,
    cfBurmeseModel,
    cfFastModel,
    openRouterModel,
  );

  const totalDeadline = Date.now() + 50000;
  const errors: string[] = [];
  let lastStatus = 502;
  let cfQuotaExhausted = false;

  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i];
    if (step.provider === 'cloudflare' && cfQuotaExhausted) continue;

    const remaining = totalDeadline - Date.now();
    if (remaining < 5000) break;

    const timeoutMs =
      step.provider === 'cloudflare'
        ? Math.min(28000, remaining)
        : Math.min(18000, remaining);

    const result =
      step.provider === 'cloudflare'
        ? await callCloudflareText(
            cfAccountId,
            cfApiToken,
            step.model,
            system,
            user,
            temperature,
            cfMaxTokens,
            timeoutMs,
            rawAction,
          )
        : await callOpenRouterFree(
            openRouterKey,
            step.model,
            system,
            user,
            temperature,
            3000,
            timeoutMs,
            origin,
            rawAction,
          );

    if (result.ok) {
      const warnings = [
        ...configWarnings,
        ...buildQualityWarnings(
          rawAction,
          sourceText,
          result.data,
          result.truncated,
          result.parseRecovered,
        ),
      ];
      if (i > 0) {
        warnings.push(
          `အရန် အခမဲ့ Model (${result.modelUsed}) သို့ အလိုအလျောက် ပြောင်းလဲထုတ်ပေးထားပါသည်။`,
        );
      }

      return res.status(200).json({
        ...result.data,
        modelUsed: result.modelUsed,
        warnings,
      });
    }

    if (step.provider === 'cloudflare' && result.quotaExhausted) {
      cfQuotaExhausted = true;
    }
    lastStatus = result.status;
    errors.push(result.error);
  }

  return res
    .status(lastStatus === 429 ? 429 : lastStatus === 504 ? 504 : 502)
    .json({
      error: errors.join(' | ') || 'အခမဲ့ AI Model များမှ အဖြေပြန်မရပါ။',
    });
}