import { supabase } from './supabase';

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const MAX_RAW_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_DIMENSION = 1400;
const WEBP_QUALITY = 0.82;
const GIF_PASSTHROUGH_BYTES = 1.5 * 1024 * 1024;

export interface UploadedImageResult {
  publicUrl: string;
  storagePath: string;
  sizeKb: number;
  mimeType: string;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('ပုံဖိုင်ကို ဖတ်၍မရပါ။ အခြားပုံဖိုင်တစ်ခု ပြန်ရွေးပါ။'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function compressImageForPress(file: File): Promise<{
  blob: Blob;
  mimeType: string;
  extension: string;
}> {
  if (file.type === 'image/gif' && file.size <= GIF_PASSTHROUGH_BYTES) {
    return { blob: file, mimeType: 'image/gif', extension: 'gif' };
  }

  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  if (!srcWidth || !srcHeight) {
    throw new Error('ပုံအရွယ်အစား စစ်ဆေး၍မရပါ။');
  }

  const scale = Math.min(1, MAX_DIMENSION / Math.max(srcWidth, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser Canvas စနစ်ကို ဖွင့်၍မရပါ။');
  }

  ctx.fillStyle = '#FAF4E6';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const webpBlob = await canvasToBlob(canvas, 'image/webp', WEBP_QUALITY);
  if (webpBlob && webpBlob.type === 'image/webp') {
    return { blob: webpBlob, mimeType: 'image/webp', extension: 'webp' };
  }

  const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', WEBP_QUALITY);
  if (jpegBlob) {
    return { blob: jpegBlob, mimeType: 'image/jpeg', extension: 'jpg' };
  }

  throw new Error('ပုံဖိုင် အရွယ်အစား ချုံ့၍မရပါ။');
}

function generateShortToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 8);
  }
  return Math.random().toString(36).slice(2, 10);
}

async function uploadToBucket(
  file: File,
  bucket: 'news-media' | 'ad-media',
  prefix: string,
): Promise<UploadedImageResult> {
  if (!supabase) {
    throw new Error('Supabase ချိတ်ဆက်မှု မရှိသေးပါ။');
  }

  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('JPG, PNG, WebP သို့မဟုတ် GIF ပုံဖိုင်များကိုသာ တင်နိုင်ပါသည်။');
  }

  if (file.size > MAX_RAW_SIZE_BYTES) {
    throw new Error('ပုံဖိုင်အရွယ်အစားသည် 10 MB ထက် မကြီးရပါ။');
  }

  const compressed = await compressImageForPress(file);
  const storagePath = `${prefix}/${Date.now()}-${generateShortToken()}.${compressed.extension}`;

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(storagePath, compressed.blob, {
      contentType: compressed.mimeType,
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`ပုံတင်၍မရပါ: ${uploadError.message}`);
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(storagePath);
  if (!data.publicUrl) {
    throw new Error('ပုံ URL ရယူ၍မရပါ။');
  }

  return {
    publicUrl: data.publicUrl,
    storagePath,
    sizeKb: Math.max(1, Math.round(compressed.blob.size / 1024)),
    mimeType: compressed.mimeType,
  };
}

export function uploadArticleImage(
  file: File,
  editionId: string,
): Promise<UploadedImageResult> {
  return uploadToBucket(file, 'news-media', `editions/${editionId}`);
}

export function uploadAdImage(
  file: File,
  scopeKey: string,
): Promise<UploadedImageResult> {
  const safeScope = scopeKey.replace(/[^a-zA-Z0-9_-]/g, '') || 'general';
  return uploadToBucket(file, 'ad-media', `contracts/${safeScope}`);
}