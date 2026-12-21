// TMDB Proxy Edge Function
//
// İstemciden TMDB anahtarı kaldırıldı; tüm TMDB çağrıları bu proxyden geçer.
// - `path` zorunlu, izin verilen öneklerle sınırlı (SSRF koruması).
// - `api_key` istemciden gelirse silinir; sunucu tarafında Deno.env'ten eklenir.
// - CORS + OPTIONS preflight desteklenir.
// - Rate limit: 60 istek / dakika / IP.

import { corsOptionsResponse, CORS_HEADERS, withCors, handleCorsPreflight } from '../_shared/cors.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const ALLOWED_PREFIXES = [
  '/movie',
  '/tv',
  '/search',
  '/person',
  '/discover',
  '/find',
  '/genre',
  '/trending',
  '/collection',
  '/configuration',
];

function isValidPath(path: string): boolean {
  if (!path || !path.startsWith('/')) return false;
  if (path.includes('..')) return false;
  if (path.includes('http://') || path.includes('https://')) return false;
  if (path.length > 2048) return false;
  return ALLOWED_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function stripApiKey(params: URLSearchParams): URLSearchParams {
  const cleaned = new URLSearchParams();
  for (const [key, value] of params.entries()) {
    if (key.toLowerCase() === 'api_key') continue;
    cleaned.set(key, value);
  }
  return cleaned;
}

Deno.serve(async (req: Request): Promise<Response> => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const rateLimit = await checkRateLimit(req, 'tmdb', 60, 60);
  if (!rateLimit.allowed) {
    return new Response(
      JSON.stringify({ error: { code: 429, message: 'Çok fazla istek. Lütfen kısa süre sonra tekrar deneyin.' } }),
      withCors({ status: 429, headers: { 'content-type': 'application/json', 'retry-after': String(rateLimit.retryAfter) } }),
    );
  }

  if (req.method !== 'GET') {
    return new Response(
      JSON.stringify({ error: { code: 405, message: 'Yalnızca GET desteklenir.' } }),
      withCors({ status: 405, headers: { 'content-type': 'application/json' } }),
    );
  }

  const url = new URL(req.url);
  const path = url.searchParams.get('path') || '';
  if (!isValidPath(path)) {
    return new Response(
      JSON.stringify({ error: { code: 400, message: 'Geçersiz veya izin verilmeyen TMDB yolu.' } }),
      withCors({ status: 400, headers: { 'content-type': 'application/json' } }),
    );
  }

  const tmdbApiKey = Deno.env.get('TMDB_API_KEY');
  if (!tmdbApiKey) {
    return new Response(
      JSON.stringify({ error: { code: 500, message: 'Sunucu tarafında TMDB anahtarı yapılandırılmamış.' } }),
      withCors({ status: 500, headers: { 'content-type': 'application/json' } }),
    );
  }

  const params = stripApiKey(url.searchParams);
  params.set('api_key', tmdbApiKey);

  const targetUrl = `${TMDB_BASE}${path}?${params.toString()}`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    const upstreamRes = await fetch(targetUrl, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    });
    clearTimeout(timeout);

    const body = await upstreamRes.text();
    return new Response(body, {
      status: upstreamRes.status,
      headers: {
        'content-type': upstreamRes.headers.get('content-type') || 'application/json',
        ...CORS_HEADERS,
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: { code: 502, message: 'TMDBProxy: üst hizmet ile bağlantı hatası.' } }),
      withCors({ status: 502, headers: { 'content-type': 'application/json' } }),
    );
  }
});
