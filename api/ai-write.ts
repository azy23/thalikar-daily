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

function extractMessageText(message?: OpenRouterMessage): string {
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
      headline: asString(parsed.headline, 300),
      subheadline: asString(parsed.subheadline, 400),
      body: asString(parsed.body, 4000),
      image_caption: asString(parsed.image_caption, 400),
      suggested_image_prompt: asString(parsed.suggested_image_prompt, 500),
    };
    return hasAnyContent(payload) ? payload : null;
  } catch {
    return null;
  }
}

function extractJsonObject(raw: string): AiWritePayload {
  const parsed = tryParseStrictJson(raw);
  if (parsed) return parsed;

  const cleaned = raw
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  return {
    headline: '',
    subheadline: '',
    body: cleaned.slice(0, 4000),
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
    'You are a senior Burmese newspaper editor for "သာလိကာ သတင်းစဉ်" (Thalikar Daily), a classic Myanmar daily newspaper.',
    'Write natural, clear, accurate Burmese Unicode (never Zawgyi). Avoid stiff literal translations and unnecessary English words.',
    'Do NOT invent real-world breaking facts, official dates, prices, statistics, or real people names that the editor did not provide.',
    'Respond directly with ONLY a valid JSON object containing these exact 5 string keys:',
    '{"headline":"","subheadline":"","body":"","image_caption":"","suggested_image_prompt":""}',
    'No markdown fences, no chain-of-thought, and no extra explanation before or after the JSON.',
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
        'Draft a classic Burmese newspaper item strictly based on the editor notes above. Fill headline, concise subheadline, and readable body (2-4 short paragraphs). Keep image_caption and suggested_image_prompt empty unless useful.';
      break;
    case 'polish':
      task =
        'Proofread and polish the Burmese spelling, grammar, and classic newspaper tone of the current headline, subheadline, and body while preserving every factual detail unchanged. Apply any extra editor notes.';
      break;
    case 'shorten':
      task =
        'Tighten and shorten the current Burmese headline, subheadline, and body into concise mobile-friendly newspaper copy without losing core facts.';
      break;
    case 'cartoon_caption':
      task =
        'Create a tasteful, humorous Burmese newspaper editorial cartoon idea based on the notes. Put the cartoon title in "headline", short punchy context or dialogue in "body", a crisp caption in "image_caption", and write a concise ENGLISH visual scene description (30-55 words, NO text, NO words, NO speech bubbles) in "suggested_image_prompt".';
      break;
    case 'quote':
      task =
        'Suggest a thoughtful Burmese proverb, classic saying, or daily reflection suitable for a newspaper quote box based on the topic notes. Put the quote in "headline", attribution/source style (e.g. မြန်မာဆိုရိုးစကား သို့မဟုတ် နေ့စဉ်မှတ်စု — do not fabricate fake historical quotes if uncertain) in "subheadline", and a short 2-sentence reflection in "body".';
      break;
  }

  return {
    system,
    user: `${task}\n\n---\n${contextBlock}`,
  };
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

  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim() ?? '';
  if (!openRouterKey) {
    return res.status(500).json({
      error:
        'Vercel Environment Variables ထဲတွင် OPENROUTER_API_KEY မထည့်ရသေးပါ။',
    });
  }

  const body = parseJsonBody(req);
  const rawAction = asString(body.action, 40) || 'draft';
  if (!isValidAction(rawAction)) {
    return res.status(400).json({ error: 'AI လုပ်ဆောင်ချက် အမျိုးအစား မမှန်ကန်ပါ။' });
  }

  const notes = asString(body.notes, 2000);
  const layoutType = asString(body.layoutType, 40);
  const currentHeadline = asString(body.currentHeadline, 300);
  const currentSubheadline = asString(body.currentSubheadline, 400);
  const currentBody = asString(body.currentBody, 4000);

  if (!notes && !currentHeadline && !currentBody) {
    return res.status(400).json({
      error: 'အချက်အလက်အတို (သို့မဟုတ်) လက်ရှိ ခေါင်းစီး/စာကိုယ် တစ်ခုခု အရင်ထည့်ပေးပါ။',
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

  const preferredModel = process.env.OPENROUTER_MODEL?.trim() ?? '';
  const attempts = preferredModel
    ? [preferredModel, 'openrouter/free', 'openrouter/free']
    : ['openrouter/free', 'openrouter/free', 'openrouter/free'];

  const origin =
    getHeader(req.headers, 'origin') || 'https://thalikar-daily.vercel.app';
  const totalDeadline = Date.now() + 50000;

  let lastStatus = 502;
  let lastError = 'OpenRouter AI မှ အဖြေပြန်မရပါ။';

  for (const model of attempts) {
    const remainingMs = totalDeadline - Date.now();
    if (remainingMs < 8000) break;

    const timeoutMs = Math.min(35000, remainingMs);

    try {
      const orRes = await fetch(
        'https://openrouter.ai/api/v1/chat/completions',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${openRouterKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': origin,
            'X-Title': 'Thalikar Daily CMS',
          },
          body: JSON.stringify({
            model,
            temperature:
              rawAction === 'polish' || rawAction === 'shorten' ? 0.3 : 0.7,
            max_tokens: 3000,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ],
          }),
          signal: AbortSignal.timeout(timeoutMs),
        },
      );

      if (!orRes.ok) {
        const errText = await orRes.text();
        lastStatus = orRes.status;
        if (orRes.status === 429) {
          lastError =
            'OpenRouter အခမဲ့ အသုံးပြုခွင့် ခေတ္တပြည့်နေပါသည် — ခဏစောင့်ပြီး ပြန်စမ်းပါ။';
        } else if (orRes.status === 401) {
          return res.status(502).json({
            error:
              'OPENROUTER_API_KEY မမှန်ကန်ပါ — Vercel Settings တွင် ပြန်စစ်ပါ။',
          });
        } else {
          let detail = '';
          try {
            const parsed = JSON.parse(errText) as OpenRouterResponse;
            detail = parsed.error?.message ?? '';
          } catch {
            detail = errText.slice(0, 140);
          }
          lastError = `OpenRouter error (${orRes.status})${detail ? `: ${detail}` : ''}`;
        }
        continue;
      }

      const data = (await orRes.json()) as OpenRouterResponse;
      const choice = data.choices?.[0];
      const usedModel = data.model || model;
      const finishReason = choice?.finish_reason ?? 'unknown';
      const content = extractMessageText(choice?.message);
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
          return res.status(200).json({
            ...recovered,
            modelUsed: usedModel,
          });
        }

        lastStatus = 502;
        if (reasoningText && finishReason === 'length') {
          lastError = `AI model (${usedModel}) သည် စဉ်းစားခန်း (reasoning) အတွင်း Token ကုန်သွားသဖြင့် အဖြေအလွတ် ပြန်လာပါသည် — Vercel ၏ OPENROUTER_MODEL တွင် reasoning မပါသော :free model တစ်ခု သတ်မှတ်ပါ။`;
        } else {
          lastError = `AI မှ စာသားအလွတ် ပြန်ပို့လာပါသည် (model: ${usedModel}, finish: ${finishReason}) — ထပ်စမ်းကြည့်ပါ။`;
        }
        continue;
      }

      const result = extractJsonObject(content);
      if (!hasAnyContent(result)) {
        lastStatus = 502;
        lastError = `AI (${usedModel}) မှ အကွက်အလွတ် JSON ပြန်ပို့လာပါသည် — ထပ်စမ်းကြည့်ပါ။`;
        continue;
      }

      return res.status(200).json({
        ...result,
        modelUsed: usedModel,
      });
    } catch (err: unknown) {
      lastStatus = 504;
      lastError =
        err instanceof Error && err.name === 'TimeoutError'
          ? 'OpenRouter အဖြေစောင့်ချိန် ကျော်လွန်သွားပါသည် — ထပ်စမ်းကြည့်ပါ။'
          : 'OpenRouter နှင့် ချိတ်ဆက်၍မရပါ။';
    }
  }

  return res.status(lastStatus === 429 ? 429 : 502).json({ error: lastError });
}