import { supabase } from './supabase';

export type AiWriteAction =
  | 'draft'
  | 'headlines'
  | 'proofread'
  | 'polish'
  | 'shorten'
  | 'cartoon_caption'
  | 'article_to_cartoon'
  | 'quote';

export type AiModelPreset = 'auto_burmese' | 'cf_fast' | 'openrouter_free';

export type AiImageStyle = 'editorial_cartoon' | 'vintage_sketch' | 'woodcut';

export type AiAspectRatio = '1:1' | '4:3' | '16:9';

export interface AiWriteRequest {
  action: AiWriteAction;
  notes: string;
  layoutType: string;
  currentHeadline: string;
  currentSubheadline: string;
  currentBody: string;
  modelPreset?: AiModelPreset;
}

export interface AiWriteResult {
  headline: string;
  subheadline: string;
  body: string;
  image_caption: string;
  suggested_image_prompt: string;
  headlineOptions?: string[];
  warnings?: string[];
  modelUsed?: string;
}

export interface AiImageRequest {
  prompt: string;
  style: AiImageStyle;
  aspectRatio?: AiAspectRatio;
  skipTranslation?: boolean;
}

export interface AiImageResult {
  imageBase64: string;
  mimeType: string;
  englishPromptUsed: string;
  translatedFromMyanmar: boolean;
  modelUsed?: string;
  translatorUsed?: string;
  warnings?: string[];
}

async function getAccessToken(): Promise<string> {
  if (!supabase) {
    throw new Error('Supabase ချိတ်ဆက်မှု မရှိပါ။');
  }
  const { data, error } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (error || !token) {
    throw new Error('ဝန်ထမ်းအကောင့် ပြန်ဝင်ရောက်ပေးပါ (Login session မတွေ့ပါ)။');
  }
  return token;
}

async function postAiApi<T>(path: string, payload: unknown): Promise<T> {
  const token = await getAccessToken();

  const res = await fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const contentType = res.headers.get('content-type') ?? '';
  if (res.status === 404 || contentType.includes('text/html')) {
    throw new Error(
      'AI API ကို မတွေ့ပါ။ (Local npm run dev တွင် /api/* အလုပ်မလုပ်ပါ — Vercel ပေါ် Push တင်ပြီး Live /cms သို့မဟုတ် npx vercel dev တွင် စမ်းသပ်ပါ။)',
    );
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    throw new Error(`AI API အဖြေ ဖတ်၍မရပါ (HTTP ${res.status})။`);
  }

  if (!res.ok) {
    const errMsg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : `AI တောင်းဆိုမှု မအောင်မြင်ပါ (HTTP ${res.status})။`;
    throw new Error(errMsg);
  }

  return data as unknown as T;
}

export function generateAiText(req: AiWriteRequest): Promise<AiWriteResult> {
  return postAiApi<AiWriteResult>('/api/ai-write', req);
}

export function generateAiCartoonImage(
  req: AiImageRequest,
): Promise<AiImageResult> {
  return postAiApi<AiImageResult>('/api/ai-image', req);
}

export function base64ToImageFile(
  base64: string,
  mimeType: string,
  prefix = 'ai-cartoon',
): File {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const ext =
    mimeType === 'image/png'
      ? 'png'
      : mimeType === 'image/webp'
        ? 'webp'
        : 'jpg';
  const blob = new Blob([bytes], { type: mimeType });
  return new File([blob], `${prefix}-${Date.now()}.${ext}`, {
    type: mimeType,
  });
}