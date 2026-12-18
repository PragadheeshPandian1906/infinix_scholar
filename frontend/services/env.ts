export interface FrontendEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  backendUrl: string;
  isConfigured: boolean;
  missingKeys: string[];
}

export function getFrontendEnv(): FrontendEnv {
  const supabaseUrl = (process.env.EXPO_PUBLIC_SUPABASE_URL || '').trim();
  const supabaseAnonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  const configuredBackendUrl = (process.env.EXPO_PUBLIC_BACKEND_URL || '').trim().replace(/\/+$/, '');
  const webHostname = typeof window === 'undefined' ? '' : window.location.hostname;
  const backendUrl =
    webHostname === 'localhost' || webHostname === '127.0.0.1'
      ? `http://${webHostname}:5000`
      : configuredBackendUrl;

  const missingKeys: string[] = [];
  if (!supabaseUrl || supabaseUrl.includes('your-project-ref')) missingKeys.push('EXPO_PUBLIC_SUPABASE_URL');
  if (!supabaseAnonKey || supabaseAnonKey.includes('your-supabase')) missingKeys.push('EXPO_PUBLIC_SUPABASE_ANON_KEY');
  if (!backendUrl || backendUrl.includes('YOUR_LAN_IP')) missingKeys.push('EXPO_PUBLIC_BACKEND_URL');

  return {
    supabaseUrl,
    supabaseAnonKey,
    backendUrl,
    isConfigured: missingKeys.length === 0,
    missingKeys,
  };
}
