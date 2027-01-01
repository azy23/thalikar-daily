type AiImageStyle = 'editorial_cartoon' | 'vintage_sketch' | 'woodcut';
type AiAspectRatio = '1:1' | '4:3' | '16:9';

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

interface OpenRouterResponse {
  model?: string;
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

interface CloudflareTextResponse {
  success?: boolean;
  result?:
    | string
    | {
        response?: string | null;
        choices?: Array<{
          message?: {
            content?: string | null;
          };
        }>;
      };
  errors?: Array<{
    message?: string;
  }>;
}

interface CloudflareImageJsonResponse {
  success?: boolean;
  result?: {
    image?: string;
  };
  errors?: Array<{
    message?: string;
  }>;
}

const DEFAULT_IMAGE_MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const LEGACY_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const DEFAULT_TRANSLATOR_FAST_MODEL = '@cf/google/gemma-4-26b-a4b-it';
const DEFAULT_TRANSLATOR_BURMESE_MODEL = '@cf/aisingapore/gemma-sea-lion-v4-27b-it';
const DEFAULT_OPENROUTER_FREE_MODEL = 'google/gemma-4-26b-a4b-it:free';

const ASPECT_DIMENSIONS: Record<
  AiAspectRatio,
  { width: number; height: number }
> = {
  '1:1': { width: 1024, height: 1024 },
  '4:3': { width: 1024, height: 768 },
  '16:9': { width: 1024, height: 576 },
};

const STYLE_PROMPTS: Record<AiImageStyle, string> = {
  editorial_cartoon:
    'classic hand-drawn black-and-white Myanmar daily newspaper editorial cartoon illustration, expressive fountain pen ink lines, delicate cross-hatching, warm off-white newsprint background, gentle relatable everyday Myanmar humor',
  vintage_sketch:
    'classic vintage sepia pencil and ink newspaper sketch illustration, fine cross-hatch texture, warm parchment paper background, authentic everyday Myanmar storytelling scene',
  woodcut:
    'traditional monochrome woodcut engraving print illustration, crisp carved ink lines, high contrast classic broadsheet newspaper artwork, cream paper background',
};

const NO_TEXT_SUFFIX =
  'strictly no text, no letters, no words, no numbers, no speech bubbles, no captions, no signatures, no watermarks, no foreign flags, no political emblems, no crests, no military uniforms unless explicitly described, clean visual storytelling only';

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

function isValidStyle(value: string): value is AiImageStyle {
  return (
    value === 'editorial_cartoon' ||
    value === 'vintage_sketch' ||
    value === 'woodcut'
  );
}

function isValidAspectRatio(value: string): value is AiAspectRatio {
  return value === '1:1' || value === '4:3' || value === '16:9';
}

function extractCloudflareText(data: CloudflareTextResponse): string {
  const result = data.result;
  if (typeof result === 'string') return result.trim();
  if (result && typeof result === 'object') {
    if (typeof result.response === 'string' && result.response.trim()) {
      return result.response.trim();
    }
    const content = result.choices?.[0]?.message?.content;
    if (typeof content === 'string' && content.trim()) {
      return content.trim();
    }
  }
  return '';
}

function sanitizeEnglishScene(raw: string): string {
  return raw
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

async function translateMyanmarPromptToEnglish(
  prompt: string,
  accountId: string,
  apiToken: string,
  origin: string,
): Promise<{
  englishPrompt: string | null;
  translatorUsed: string;
  warnings: string[];
}> {
  const warnings: string[] = [];
  const systemInstruction = [
    'Convert the user idea into ONE concise, vivid English visual scene description (30-55 words) for a newspaper illustration generator.',
    'Ground everyday scenes authentically in Myanmar when appropriate (e.g. local tea shop, low plastic stools, brass teapot, longyi, htamein, thanaka, brick shopfronts, trishaw/tuk-tuk, palm trees).',
    'Describe concrete people, posture, facial expressions, objects, and setting.',
    'Strictly avoid foreign flags, Soviet/Western political emblems, crests, uniforms, readable signage, letters, words, or speech bubbles unless explicitly requested.',
    'Output ONLY the English scene description.',
  ].join(' ');

  const cfFast =
    process.env.CLOUDFLARE_FAST_MODEL?.trim() || DEFAULT_TRANSLATOR_FAST_MODEL;
  const cfBurmese =
    process.env.CLOUDFLARE_BURMESE_MODEL?.trim() ||
    DEFAULT_TRANSLATOR_BURMESE_MODEL;
  const cfModels = Array.from(new Set([cfFast, cfBurmese]));

  for (const model of cfModels) {
    try {
      const cfRes = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: prompt },
            ],
            temperature: 0.25,
            max_tokens: 220,
          }),
          signal: AbortSignal.timeout(15000),
        },
      );

      if (!cfRes.ok) {
        if (cfRes.status === 429) break;
        continue;
      }

      const data = (await cfRes.json()) as CloudflareTextResponse;
      const translated = sanitizeEnglishScene(extractCloudflareText(data));
      if (translated && !/[\u1000-\u109F]/.test(translated)) {
        return {
          englishPrompt: translated,
          translatorUsed: `cloudflare:${model}`,
          warnings,
        };
      }
    } catch {
      continue;
    }
  }

  // Fallback to OpenRouter :free only
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim() ?? '';
  if (openRouterKey) {
    const envOrModel = process.env.OPENROUTER_MODEL?.trim() ?? '';
    const orModel = envOrModel.endsWith(':free')
      ? envOrModel
      : DEFAULT_OPENROUTER_FREE_MODEL;

    if (envOrModel && !envOrModel.endsWith(':free')) {
      warnings.push(
        `OPENROUTER_MODEL (${envOrModel}) သည် :free မဟုတ်သဖြင့် ဘာသာပြန်ရာတွင် ကျော်သွားပါသည်။`,
      );
    }

    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openRouterKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': origin,
          'X-Title': 'Thalikar Daily CMS',
        },
        body: JSON.stringify({
          model: orModel,
          temperature: 0.25,
          max_tokens: 220,
          messages: [
            { role: 'system', content: systemInstruction },
            { role: 'user', content: prompt },
          ],
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (res.ok) {
        const data = (await res.json()) as OpenRouterResponse;
        const translated = sanitizeEnglishScene(
          data.choices?.[0]?.message?.content ?? '',
        );
        if (translated && !/[\u1000-\u109F]/.test(translated)) {
          return {
            englishPrompt: translated,
            translatorUsed: `openrouter:${data.model || orModel}`,
            warnings,
          };
        }
      }
    } catch {
      // fall through
    }
  }

  warnings.push(
    'မြန်မာ Prompt ကို အင်္ဂလိပ်သို့ ဘာသာပြန်မရခဲ့ပါ — ပုံအရည်အသွေး ပိုကောင်းစေရန် အောက်ပါ Prompt အကွက်ထဲတွင် အင်္ဂလိပ်လို ပြင်ပြီး ပြန်ဆွဲနိုင်ပါသည်။',
  );
  return {
    englishPrompt: null,
    translatorUsed: '',
    warnings,
  };
}

function detectImageMimeType(base64: string): string {
  const sample = Buffer.from(base64.slice(0, 32), 'base64');
  if (
    sample.length >= 4 &&
    sample[0] === 0x89 &&
    sample[1] === 0x50 &&
    sample[2] === 0x4e &&
    sample[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    sample.length >= 3 &&
    sample[0] === 0xff &&
    sample[1] === 0xd8 &&
    sample[2] === 0xff
  ) {
    return 'image/jpeg';
  }
  if (
    sample.length >= 4 &&
    sample[0] === 0x52 &&
    sample[1] === 0x49 &&
    sample[2] === 0x46 &&
    sample[3] === 0x46
  ) {
    return 'image/webp';
  }
  return 'image/jpeg';
}

type ImageAttemptResult =
  | { ok: true; imageBase64: string; mimeType: string; modelUsed: string }
  | {
      ok: false;
      status: number;
      error: string;
      fatal: boolean;
    };

async function callCloudflareImageModel(
  accountId: string,
  apiToken: string,
  model: string,
  finalPrompt: string,
  aspectRatio: AiAspectRatio,
): Promise<ImageAttemptResult> {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`;
  const isFlux2 = model.includes('flux-2');
  const dims = ASPECT_DIMENSIONS[aspectRatio];

  const sendRequest = async (promptOnlyMultipart: boolean) => {
    if (isFlux2) {
      const form = new FormData();
      form.append('prompt', finalPrompt);
      if (!promptOnlyMultipart) {
        form.append('width', String(dims.width));
        form.append('height', String(dims.height));
      }
      return fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
        },
        body: form,
        signal: AbortSignal.timeout(45000),
      });
    }

    const payload = model.includes('flux-1-schnell')
      ? { prompt: finalPrompt, steps: 4 }
      : { prompt: finalPrompt };

    return fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45000),
    });
  };

  try {
    let cfRes = await sendRequest(false);

    if (isFlux2 && !cfRes.ok && cfRes.status === 400) {
      const errPreview = await cfRes.clone().text();
      if (/width|height|dimension|size/i.test(errPreview)) {
        cfRes = await sendRequest(true);
      }
    }

    if (!cfRes.ok) {
      const errText = await cfRes.text();
      if (
        cfRes.status === 429 ||
        /quota|daily free allocation|neurons.*exceed|rate limit|too many requests/i.test(
          errText,
        )
      ) {
        return {
          ok: false,
          status: 429,
          fatal: true,
          error:
            'Cloudflare Workers Free နေ့စဉ် အခမဲ့ limit ပြည့်နေပါသည် — မနက်ဖြန် (00:00 UTC) တွင် ပြန်ပွင့်ပါမည်။',
        };
      }
      if (cfRes.status === 401 || cfRes.status === 403) {
        return {
          ok: false,
          status: 502,
          fatal: true,
          error:
            'CLOUDFLARE_API_TOKEN (သို့) ACCOUNT_ID ခွင့်ပြုချက် မမှန်ကန်ပါ — Vercel Settings တွင် ပြန်စစ်ပါ။',
        };
      }
      let detail = '';
      try {
        const parsed = JSON.parse(errText) as CloudflareImageJsonResponse;
        detail = parsed.errors?.[0]?.message ?? '';
      } catch {
        detail = errText.slice(0, 140);
      }
      return {
        ok: false,
        status: 502,
        fatal: false,
        error: `Cloudflare (${model}) error (${cfRes.status})${detail ? `: ${detail}` : ''}`,
      };
    }

    const contentType = cfRes.headers.get('content-type') ?? '';
    let imageBase64 = '';

    if (contentType.includes('application/json')) {
      const json = (await cfRes.json()) as CloudflareImageJsonResponse;
      const rawImage = json.result?.image ?? '';
      if (!rawImage) {
        return {
          ok: false,
          status: 502,
          fatal: false,
          error:
            json.errors?.[0]?.message ||
            `Cloudflare (${model}) မှ ပုံဒေတာ ပြန်မရပါ။`,
        };
      }
      imageBase64 = rawImage.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    } else if (contentType.includes('image/')) {
      const buffer = await cfRes.arrayBuffer();
      imageBase64 = Buffer.from(buffer).toString('base64');
    } else {
      return {
        ok: false,
        status: 502,
        fatal: false,
        error: `Cloudflare (${model}) မှ မျှော်လင့်ထားသော ပုံပုံစံ ပြန်မရပါ။`,
      };
    }

    const mimeType = detectImageMimeType(imageBase64);
    return {
      ok: true,
      imageBase64,
      mimeType,
      modelUsed: `cloudflare:${model}`,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      status: 504,
      fatal: false,
      error:
        err instanceof Error && err.name === 'TimeoutError'
          ? 'ပုံဆွဲချိန် ကျော်လွန်သွားပါသည် — ထပ်စမ်းကြည့်ပါ။'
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

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() ?? '';
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() ?? '';

  if (!accountId || !apiToken) {
    return res.status(500).json({
      error:
        'Vercel Environment Variables ထဲတွင် CLOUDFLARE_ACCOUNT_ID သို့မဟုတ် CLOUDFLARE_API_TOKEN မထည့်ရသေးပါ။',
    });
  }

  const body = parseJsonBody(req);
  const rawPrompt = asString(body.prompt, 800);
  if (!rawPrompt) {
    return res.status(400).json({
      error: 'ဆွဲလိုသည့် ကာတွန်း/သရုပ်ဖော်ပုံ အကြောင်းအရာကို ရိုက်ထည့်ပေးပါ။',
    });
  }

  const rawStyle = asString(body.style, 40) || 'editorial_cartoon';
  const style: AiImageStyle = isValidStyle(rawStyle)
    ? rawStyle
    : 'editorial_cartoon';

  const rawAspect = asString(body.aspectRatio, 10) || '1:1';
  const aspectRatio: AiAspectRatio = isValidAspectRatio(rawAspect)
    ? rawAspect
    : '1:1';

  const skipTranslation = body.skipTranslation === true;
  const hasMyanmarScript = /[\u1000-\u109F\uAA60-\uAA7F\uA9E0-\uA9FF]/.test(
    rawPrompt,
  );
  const origin =
    getHeader(req.headers, 'origin') || 'https://thalikar-daily.vercel.app';

  let scenePrompt = rawPrompt;
  let translatedFromMyanmar = false;
  let translatorUsed = '';
  const warnings: string[] = [];

  if (hasMyanmarScript && !skipTranslation) {
    const tr = await translateMyanmarPromptToEnglish(
      rawPrompt,
      accountId,
      apiToken,
      origin,
    );
    warnings.push(...tr.warnings);
    if (tr.englishPrompt) {
      scenePrompt = tr.englishPrompt;
      translatedFromMyanmar = true;
      translatorUsed = tr.translatorUsed;
    }
  }

  const finalPrompt = `${scenePrompt}, ${STYLE_PROMPTS[style]}, ${NO_TEXT_SUFFIX}`;
  const envImageModel = process.env.CLOUDFLARE_IMAGE_MODEL?.trim() ?? '';
  const modelsToTry = Array.from(
    new Set(
      [envImageModel || DEFAULT_IMAGE_MODEL, LEGACY_IMAGE_MODEL].filter(
        Boolean,
      ),
    ),
  );

  const errors: string[] = [];
  let lastStatus = 502;

  for (let i = 0; i < modelsToTry.length; i += 1) {
    const model = modelsToTry[i];
    const result = await callCloudflareImageModel(
      accountId,
      apiToken,
      model,
      finalPrompt,
      aspectRatio,
    );

    if (result.ok) {
      if (i > 0) {
        warnings.push(
          `အဓိက ပုံဆွဲ model အသုံးမပြုနိုင်သဖြင့် အရန် အခမဲ့ model (${model}) ဖြင့် ဆွဲပေးထားပါသည်။`,
        );
      }
      return res.status(200).json({
        imageBase64: result.imageBase64,
        mimeType: result.mimeType,
        englishPromptUsed: scenePrompt,
        translatedFromMyanmar,
        modelUsed: result.modelUsed,
        translatorUsed,
        warnings,
      });
    }

    lastStatus = result.status;
    errors.push(result.error);
    if (result.fatal) break;
  }

  return res.status(lastStatus).json({
    error: errors.join(' | ') || 'Cloudflare AI မှ ပုံဆွဲ၍မရပါ။',
  });
}