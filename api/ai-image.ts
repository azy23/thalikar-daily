type AiImageStyle = 'editorial_cartoon' | 'vintage_sketch' | 'woodcut';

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
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

interface CloudflareJsonResponse {
  success?: boolean;
  result?: {
    image?: string;
  };
  errors?: Array<{
    message?: string;
  }>;
}

const STYLE_PROMPTS: Record<AiImageStyle, string> = {
  editorial_cartoon:
    'classic vintage black-and-white newspaper editorial cartoon illustration, expressive hand-drawn fountain pen ink lines, light cross-hatching shading, warm off-white newsprint paper background, gentle Myanmar daily life humor tone',
  vintage_sketch:
    'classic vintage sepia pencil and ink newspaper editorial sketch, fine cross-hatch texture, warm parchment paper background, timeless journalistic illustration',
  woodcut:
    'traditional vintage monochrome woodcut engraving print illustration, crisp carved ink lines, high contrast classic broadsheet newspaper artwork, cream paper background',
};

const NO_TEXT_SUFFIX =
  'strictly no text, no letters, no words, no numbers, no speech bubbles, no captions, no signatures, no watermarks, clean visual storytelling only';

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

async function translateMyanmarPromptToEnglish(
  prompt: string,
  origin: string,
): Promise<string | null> {
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim() ?? '';
  if (!openRouterKey) return null;

  const preferredModel = process.env.OPENROUTER_MODEL?.trim() ?? '';
  const model = preferredModel || 'openrouter/free';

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
        model,
        temperature: 0.3,
        max_tokens: 180,
        messages: [
          {
            role: 'system',
            content:
              'Convert the user idea into ONE short English visual scene description (25-50 words) for an illustration generator. Keep Burmese cultural/setting details authentic if mentioned. Do NOT include any text, dialogue, words, or speech bubbles. Output only the English scene description.',
          },
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as OpenRouterResponse;
    const translated = data.choices?.[0]?.message?.content?.trim() ?? '';
    return translated ? translated.slice(0, 450) : null;
  } catch {
    return null;
  }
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

  const hasMyanmarScript = /[\u1000-\u109F]/.test(rawPrompt);
  const origin = getHeader(req.headers, 'origin') || 'https://thalikar-daily.vercel.app';

  let scenePrompt = rawPrompt;
  let translatedFromMyanmar = false;

  if (hasMyanmarScript) {
    const translated = await translateMyanmarPromptToEnglish(rawPrompt, origin);
    if (translated) {
      scenePrompt = translated;
      translatedFromMyanmar = true;
    }
  }

  const finalPrompt = `${scenePrompt}, ${STYLE_PROMPTS[style]}, ${NO_TEXT_SUFFIX}`;
  const model =
    process.env.CLOUDFLARE_IMAGE_MODEL?.trim() ||
    '@cf/black-forest-labs/flux-1-schnell';

  const payload = model.includes('flux-1-schnell')
    ? { prompt: finalPrompt, steps: 4 }
    : { prompt: finalPrompt };

  try {
    const cfRes = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(45000),
      },
    );

    if (!cfRes.ok) {
      const errText = await cfRes.text();
      if (cfRes.status === 429) {
        return res.status(429).json({
          error:
            'Cloudflare Workers AI နေ့စဉ် အခမဲ့ limit ပြည့်နေပါသည် — မနက်ဖြန် (00:00 UTC) တွင် ပြန်ပွင့်ပါမည်။',
        });
      }
      if (cfRes.status === 401 || cfRes.status === 403) {
        return res.status(502).json({
          error:
            'CLOUDFLARE_API_TOKEN (သို့) ACCOUNT_ID ခွင့်ပြုချက် မမှန်ကန်ပါ — Vercel Settings တွင် ပြန်စစ်ပါ။',
        });
      }
      let detail = '';
      try {
        const parsed = JSON.parse(errText) as CloudflareJsonResponse;
        detail = parsed.errors?.[0]?.message ?? '';
      } catch {
        detail = errText.slice(0, 140);
      }
      return res.status(502).json({
        error: `Cloudflare AI error (${cfRes.status})${detail ? `: ${detail}` : ''}`,
      });
    }

    const contentType = cfRes.headers.get('content-type') ?? '';
    let imageBase64 = '';

    if (contentType.includes('application/json')) {
      const json = (await cfRes.json()) as CloudflareJsonResponse;
      const rawImage = json.result?.image ?? '';
      if (!rawImage) {
        return res.status(502).json({
          error:
            json.errors?.[0]?.message ||
            'Cloudflare AI မှ ပုံဒေတာ ပြန်မရပါ။',
        });
      }
      imageBase64 = rawImage.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    } else if (contentType.includes('image/')) {
      const buffer = await cfRes.arrayBuffer();
      imageBase64 = Buffer.from(buffer).toString('base64');
    } else {
      return res.status(502).json({
        error: 'Cloudflare AI မှ မျှော်လင့်ထားသော ပုံပုံစံ ပြန်မရပါ။',
      });
    }

    const mimeType = detectImageMimeType(imageBase64);

    return res.status(200).json({
      imageBase64,
      mimeType,
      englishPromptUsed: scenePrompt,
      translatedFromMyanmar,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error && err.name === 'TimeoutError'
        ? 'ပုံဆွဲချိန် ကျော်လွန်သွားပါသည် — ထပ်စမ်းကြည့်ပါ။'
        : 'Cloudflare Workers AI နှင့် ချိတ်ဆက်၍မရပါ။';
    return res.status(502).json({ error: message });
  }
}