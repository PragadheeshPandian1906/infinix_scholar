import { getFrontendEnv } from './env';
import { getSupabaseClient } from './supabase';

async function getAccessToken(): Promise<string | null> {
  const { data } = await getSupabaseClient().auth.getSession();
  return data.session?.access_token ?? null;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    requireAuth?: boolean;
  } = {},
): Promise<T> {
  const env = getFrontendEnv();
  if (!env.backendUrl) {
    throw new Error('EXPO_PUBLIC_BACKEND_URL is not configured in frontend/.env');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.requireAuth !== false) {
    const token = await getAccessToken();
    if (!token) {
      throw new Error('Session expired. Please sign in again.');
    }
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${env.backendUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = payload?.error || `Request failed with status ${res.status}`;
    throw new Error(message);
  }

  return payload.data as T;
}

export async function apiUploadFile<T>(
  path: string,
  method: 'POST' | 'PUT',
  formData: FormData,
): Promise<T> {
  const env = getFrontendEnv();
  if (!env.backendUrl) {
    throw new Error('EXPO_PUBLIC_BACKEND_URL is not configured in frontend/.env');
  }

  const token = await getAccessToken();
  if (!token) {
    throw new Error('Session expired. Please sign in again.');
  }

  const res = await fetch(`${env.backendUrl}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload?.error || `Upload failed with status ${res.status}`);
  }
  return payload.data as T;
}
