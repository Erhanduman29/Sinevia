// CORS yardımcıları — tüm Edge Function'lar tarafından paylaşılır.
// Supabase Edge Functions'te CORS preflight (OPTIONS) için gereklidir.

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-webhook-secret, x-agent-token, x-network-session',
  'Access-Control-Max-Age': '86400',
};

/**
 * CORS preflight (OPTIONS) yanıtı üretir.
 */
export function corsOptionsResponse(): Response {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * Yanıta CORS başlıkları ekler.
 */
export function withCors(init: ResponseInit = {}): ResponseInit {
  return {
    ...init,
    headers: { ...CORS_HEADERS, ...(init.headers || {}) },
  };
}

/**
 * İstek methodu OPTIONS ise preflight yanıtı döner; aksi takdirde null.
 */
export function handleCorsPreflight(req: Request): Response | null {
  if (req.method === 'OPTIONS') return corsOptionsResponse();
  return null;
}
