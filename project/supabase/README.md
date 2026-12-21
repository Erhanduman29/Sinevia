# Sinevia Supabase — Şema ve Fonksiyonlar

Bu klasör, Sinevia 5.4+ için kanonik Supabase şeması, fonksiyonları ve Edge Function'larını içerir.

## Klasör Yapısı

| Klasör/Dosya | Açıklama |
|---|---|
| `schema/01_core.sql` | Tablolar, kısıtlar, index'ler |
| `schema/02_functions.sql` | Fonksiyonlar, RPC'ler, sync mantığı |
| `schema/03_security.sql` | Yetkiler, RLS politikaları, trigger'lar |
| `schema/04_edge_rate_limit.sql` | Edge Function rate limiting tablosu ve RPC (`bump_rate_limit`) |
| `schema.sql` | 01–04 parçalarının **üretilen birleşimi** (kullanıcı eliyle düzenlenmez) |
| `archive/` | Tek seferlik SQL dosyaları (tarihsel, çalıştırılmamalı) |
| `diagnostics/` | Salt okunur kontrol dosyaları (`preflight.sql`, `verify.sql`, `verify_ozet.sql`) |
| `ops/` | Tek seferlik operasyon dosyaları (`cleanup_legacy_archives.sql`, `delete_agent_cleanup.sql`) |
| `functions/tmdb-proxy/` | TMDB API proxy Edge Function |
| `functions/gemini-proxy/` | Gemini API proxy Edge Function |
| `functions/send-push/` | Web Push bildirim Edge Function |
| `functions/_shared/` | Paylaşılan Edge Function modülleri (CORS, rate limit) |
| `config.toml` | Edge Function yapılandırması (`verify_jwt = false`) |

## Kanonik Şema Oluşturma

`schema.sql` dosyası `schema/01_core.sql`, `02_functions.sql`, `03_security.sql` ve `04_edge_rate_limit.sql` parçalarının sıralı birleşimidir. Parçalarda değişiklik yapıldığında `schema.sql` yeniden üretilmeli:

```bash
cd project
npm run schema:build   # schema.sql'ı parçalardan üretir
npm run schema:check   # schema.sql'ın parçalarla uyuşup uyuşmadığını doğrular
```

**Asla** `supabase db dump` çıktısıyla `schema.sql`'in üzerine yazılmamalıdır. Canlı DB doğrulaması ayrı bir geçici dosyaya alınır ve parçalarla karşılaştırılır.

## Güvenlik Kuralı

Şema dosyalarında **yoktur**:

- `DROP TABLE` / `TRUNCATE` / `DROP ... CASCADE`
- `DISABLE RLS`
- `GRANT ALL`

Mevcut tüm veriler korunur; yalnızca eksik nesneler eklenir.

## Uygulama

`schema.sql`'in tamamı Supabase SQL Editor'de çalıştırılır. Önce `diagnostics/preflight.sql` (salt okunur), sonra `schema.sql`, sonrada `diagnostics/verify.sql` çalıştırılır.

## Edge Function'ları

Tüm Edge Function'lar `verify_jwt = false` ile yapılandırılmıştır (`config.toml`). Uygulama kendi kimlik doğrulamasını kullanır; Supabase JWT doğrulaması gerekmez.

### Deploy

```bash
npx supabase secrets set TMDB_API_KEY=... GEMINI_API_KEY=...
npx supabase functions deploy tmdb-proxy --no-verify-jwt
npx supabase functions deploy gemini-proxy --no-verify-jwt
npx supabase functions deploy send-push --no-verify-jwt
```

### Rate Limiting

`tmdb-proxy` ve `gemini-proxy` için durable rate limiting `edge_rate_limits` tablosu ve `bump_rate_limit` RPC ile sağlanır. Bu iki tablo `schema/04_edge_rate_limit.sql` ile oluşturulur ve `schema.sql`'e dahil edilir.

Rate limit sadece en-memoryMap ile değil, veritabanı tabanlıdır; tüm Edge Function instance'ları arasında paylaşılır.

## Diğer Notlar

- `SUPABASE_SERVICE_ROLE_KEY` yalnızca sunucu tarafı/RPC çağrıları için kullanılır; istemci kodunda asla görünmez.
- İstemci tarafında `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` kullanılır. `VITE_TMDB_API_KEY` ve `VITE_GEMINI_API_KEY` istemcide yoktur (Edge Functions üzerinden sunucu tarafında saklanır).
