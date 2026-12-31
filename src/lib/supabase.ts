import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const APP_NAME =
  (import.meta.env.VITE_APP_NAME ?? '').trim() || 'သာလိကာ သတင်းစဉ်';

const isPlaceholderUrl =
  !supabaseUrl || supabaseUrl.includes('YOUR_PROJECT_REF');
const isPlaceholderKey =
  !supabaseAnonKey || supabaseAnonKey.includes('YOUR_SUPABASE_ANON_KEY');

export const isSupabaseConfigured = !isPlaceholderUrl && !isPlaceholderKey;

export const supabaseConfigError: string | null = isSupabaseConfigured
  ? null
  : 'Project root ထဲက .env.local ဖိုင်တွင် VITE_SUPABASE_URL နှင့် VITE_SUPABASE_ANON_KEY အမှန်ကို ဖြည့်သွင်းပြီး npm run dev ကို ပြန်စပါ။';

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;