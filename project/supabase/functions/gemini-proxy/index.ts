// Gemini Proxy Edge Function
//
// İstemciden GEMINI anahtarı kaldırıldı; tüm Gemini çağrıları bu proxyden geçer.
// - Yalnızca POST.
// - Model allowlist: gemini-3.6-flash.
// - İstek gövdesi maksimum ~100 KB, en fazla 40 içerik.
// - stream / tools gibi alanlar reddedilir.
// - CORS + OPTIONS preflight desteklenir.
// - Rate limit: 20 istek / dakika / IP (Gemini maliyetli olduğu için daha sıkı).

import { corsOptionsResponse, CORS_HEADERS, withCors, handleCorsPreflight } from '../_shared/cors.ts';
import { checkRateLimit } from '../_shared/rateLimit.ts';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const ALLOWED_MODELS = ['gemini-3.6-flash'];
const MAX_BODY_BYTES = 100_000;
const MAX_CONTENTS = 40;

function isValidModel(model: string): boolean {
  return ALLOWED_MODELS.includes(model);
}

function sanitizeBody(body: unknown): { ok: boolean; body?: unknown; error?: { code: number; message: string } } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: { code: 400, message: 'Geçersiz istek gövdesi.' } };
  }

  const raw = body as Record<string, unknown>;
  const model = typeof raw.model === 'string' ? raw.model : '';
  if (!isValidModel(model)) {
    return { ok: false, error: { code: 400, message: `İzin verilmeyen model: ${model || '(yok)'}.` } };
  }

  const contents = raw.contents;
  if (contents && Array.isArray(contents) && contents.length > MAX_CONTENTS) {
    return { ok: false, error: { code: 400, message: `En fazla ${MAX_CONTENTS} içerik izin verilir.` } };
  }

  // Yalnızca izin verilen alanları geç; stream, tools vb. reddedilir.
  const sanitized: Record<string, unknown> = {};
  for (const key of ['model', 'system_instruction', 'contents', 'generationConfig']) {
    if (key in raw) sanitized[key] = raw[key];
  }

  return { ok: true, body: sanitized };
}

Deno.serve(async (req: Request): Promise<Response> => {
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  const rateLimit = await checkRateLimit(req, 'gemini', 20, 60);
  if (!rateLimit.allowed) {
    return new Response(
      JSON.stringify({ error: { code: 429, message: 'Çok fazla istek. Lütfen kısa süre sonra tekrar deneyin.' } }),
      withCors({ status: 429, headers: { 'content-type': 'application/json', 'retry-after': String(rateLimit.retryAfter) } }),
    );
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: { code: 405, message: 'Yalnızca POST desteklenir.' } }),
      withCors({ status: 405, headers: { 'content-type': 'application/json' } }),
    );
  }

  const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
  if (!geminiApiKey) {
    return new Response(
      JSON.stringify({ error: { code: 500, message: 'Sunucu tarafında Gemini anahtarı yapılandırılmamış.' } }),
      withCors({ status: 500, headers: { 'content-type': 'application/json' } }),
    );
  }

  const contentLength = Number(req.headers.get('content-length') || '0');
  if (contentLength > MAX_BODY_BYTES) {
    return new Response(
      JSON.stringify({ error: { code: 413, message: 'İstek gövdesi çok büyük.' } }),
      withCors({ status: 413, headers: { 'content-type': 'application/json' } }),
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return new Response(
      JSON.stringify({ error: { code: 400, message: 'Geçersiz JSON.' } }),
      withCors({ status: 400, headers: { 'content-type': 'application/json' } }),
    );
  }

  const sanitized = sanitizeBody(body);
  if (!sanitized.ok) {
    return new Response(
      JSON.stringify({ error: sanitized.error }),
      withCors({ status: sanitized.error.code, headers: { 'content-type': 'application/json' } }),
    );
  }

  const model = (sanitized.body as Record<string, unknown>).model as string;
  const targetUrl = `${GEMINI_BASE}/${encodeURIComponent(model)}:generateContent?key=${geminiApiKey}`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    const upstreamRes = await fetch(targetUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify(sanitized.body),
    });
    clearTimeout(timeout);

    const upstreamBody = await upstreamRes.text();
    return new Response(upstreamBody, {
      status: upstreamRes.status,
      headers: {
        'content-type': upstreamRes.headers.get('content-type') || 'application/json',
        ...CORS_HEADERS,
      },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: { code: 502, message: 'GeminiProxy: üst hizmet ile bağlantı hatası.' } }),
      withCors({ status: 502, headers: { 'content-type': 'application/json' } }),
    );
  }
});
