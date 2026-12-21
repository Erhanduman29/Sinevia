// Supabase Edge Functions istemci tarafı API'si.
//
// TMDB ve Gemini API anahtarları artık istemci değil,
// Supabase Edge Functions üzerinden sunucu tarafında saklanıp çağrılır.
// Bu dosya, tüm dış API çağrılarının tek bir noktadan geçmesini sağlar.

import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabase';

const FUNCTIONS_URL = `${SUPABASE_URL}/functions/v1`;

function authHeaders(): HeadersInit {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    'Content-Type': 'application/json',
  };
}

/**
 * TMDB Proxy üzerinden GET isteği.
 * `path` örn. '/search/movie', '/movie/123', '/tv/456/season/1'
 * Query parametreleri `params` ile iletilir; `api_key` otomatik eklenmez (sunucu tarafında eklenir).
 */
export async function tmdbGet<T = any>(
  path: string,
  params?: Record<string, string | number | boolean | undefined>
): Promise<T> {
  const qs = new URLSearchParams();
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value === undefined || value === null) continue;
      qs.set(key, String(value));
    }
  }
  const url = `${FUNCTIONS_URL}/tmdb-proxy?path=${encodeURIComponent(path)}${qs.toString() ? '&' + qs.toString() : ''}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: authHeaders(),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`tmdb-proxy ${res.status}: ${text}`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

/**
 * Gemini Proxy üzerinden POST isteği.
 * `body` Gemini API gövdesi (model, system_instruction, contents, generationConfig).
 */
export async function geminiGenerate<T = any>(body: unknown): Promise<T> {
  const url = `${FUNCTIONS_URL}/gemini-proxy`;

  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`gemini-proxy ${res.status}: ${text}`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}
