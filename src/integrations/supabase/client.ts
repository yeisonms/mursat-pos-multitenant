import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL?.trim();
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

const hasPlaceholder = (value?: string) =>
  !value ||
  value.includes('tu-proyecto') ||
  value.includes('tu-anon-key') ||
  value.includes('REPLACE_WITH');

export function isValidSupabaseConfig(url?: string, anonKey?: string): boolean {
  return !hasPlaceholder(url?.trim()) && !hasPlaceholder(anonKey?.trim());
}

export const isSupabaseConfigured = isValidSupabaseConfig(SUPABASE_URL, SUPABASE_ANON_KEY);

export const supabase = createClient(
  isSupabaseConfigured ? SUPABASE_URL! : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? SUPABASE_ANON_KEY! : 'placeholder-anon-key'
);

