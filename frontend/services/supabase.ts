import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { getFrontendEnv } from './env';

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient {
  if (client) return client;
  const env = getFrontendEnv();

  // Fallback placeholder avoids throwing at import-time before .env is created;
  // runtime auth screens check env.isConfigured before calling Supabase.
  const url = env.supabaseUrl || 'https://placeholder.supabase.co';
  const key = env.supabaseAnonKey || 'placeholder-anon-key';

  client = createClient(url, key, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  return client;
}
