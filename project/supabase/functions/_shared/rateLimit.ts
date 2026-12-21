// Durable rate limiting for Edge Functions.
//
// Tercih edilen yöntem: Supabase `bump_rate_limit` RPC (PostgreSQL)
// ile atomik sayaç. RPC/env yoksa, işlemler arası paylaşılmayan bir
// Map ile best-effort sınırlama yapılır (tek instance içinde geçerlidir).

const inMemory = new Map<string, { count: number; resetAt: number }>();

function keyFor(bucket: string, identifier: string): string {
  return `${bucket}:${identifier}`;
}

function cleanupInMemory(now: number): void {
  for (const [key, entry] of inMemory.entries()) {
    if (now > entry.resetAt) inMemory.delete(key);
  }
}

/**
 * IP'yi çıkarır: x-forwarded-for ilk değeri, yoksa 'unknown'.
 */
export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim() || 'unknown';
  return 'unknown';
}

interface RateLimitResult {
  allowed: boolean;
  retryAfter: number; // saniye
}

/**
 * İstek sayacını artırır ve izin verilir mi? döndürür.
 *
 * - `bucket`: 'tmdb' veya 'gemini' gibi fonksiyon kategorisi.
 * - `identifier`: genellikle clientIp(req).
 * - `limit`: pencere başına izin verilen istek sayısı.
 * - `windowSeconds`: pencere uzunluğu (saniye).
 *
 * Supabase env mevcutsa `bump_rate_limit` RPC'ye gidilir; yoksa in-memory.
 */
export async function checkRateLimit(
  req: Request,
  bucket: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const now = Date.now();
  const identifier = clientIp(req);
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (supabaseUrl && serviceRole) {
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/rpc/bump_rate_limit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: serviceRole,
          Authorization: `Bearer ${serviceRole}`,
        },
        body: JSON.stringify({
          p_bucket: bucket,
          p_identifier: identifier,
          p_window_seconds: windowSeconds,
          p_limit: limit,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const allowed = Boolean(data.allowed);
        const retryAfter = allowed ? 0 : Number(data.retry_after) || Math.ceil(windowSeconds);
        return { allowed, retryAfter };
      }
    } catch {
      // RPC erişilemez → in-memory fallback'e düş
    }
  }

  // Best-effort in-memory fallback (instance bazlı, paysız).
  cleanupInMemory(now);
  const key = keyFor(bucket, identifier);
  const entry = inMemory.get(key) || { count: 0, resetAt: now + windowSeconds * 1000 };

  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + windowSeconds * 1000;
  }

  entry.count++;
  inMemory.set(key, entry);

  const allowed = entry.count <= limit;
  const retryAfter = allowed ? 0 : Math.ceil((entry.resetAt - now) / 1000);
  return { allowed, retryAfter };
}
