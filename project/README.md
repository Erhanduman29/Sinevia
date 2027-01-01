# Sinevia — Film ve Dizi Takip Uygulaması

Sinevia, film ve dizi koleksiyonunu tek bir yerde tutmak; izleme sürecini kaydetmek, puanlamak, yorumlamak, istatistikleştirmek ve arkadaşlarınla paylaşmak için geliştirilmiş, oyunlaştırılmış bir **PWA (Progressive Web App)** uygulamasıdır.

Uygulama tamamen tarayıcıda çalışır; veriler önce yerel olarak saklanır, istenirse Supabase üzerinden buluta senkronize edilir. Böylece çevrimdışı kullanım, hızlı açılış ve çoklu cihaz desteği bir arada sunulur.

> **Sürüm:** 6.5
>
> **Uygulama kökü:** `project/`
>
> **Dil:** Türkçe arayüz
>
> **Lisans:** Özel proje — tüm hakları saklıdır.

> **İlk 5 dakika:** 1) **Filmler → Ekle** ile bir yapım ekleyin. 2) İzlerken **başlatın**, bitirince **puanlayın** (0,5 adım). 3) **Ayarlar → Tam Yedekle / Geri Yükle** ile JSON yedeği indirin. 4) **Ayarlar → Geçmiş Arşivi** ile 365 günden eski kayıtları özetleyerek arşivleyin.

> **Son doğrulama (6.5):** `npm run verify` başarılı — sürüm ve doküman envanteri tutarlı · `npm run typecheck` 0 hata · 55 test dosyası / 741 testin tamamı geçti · `npm run build` başarılı.

> **5.8 yenilikleri:** Standart 5 kademeli puan bantları (`rating.ts`: Başyapıt / Çok İyi / İyi / Orta / Düşük + Puanlanmadı; renkler Geçmiş sekmesiyle aynı) · tek toplu puanlama kredi politikası (`bulkCreditPolicy.ts`) · arşiv son normal izleme ve epoch koruması (`archiveEpoch`, `mergeForks`) · yıl alanı daima metin (`normalizeYear`) · merkezi zamanlama sabitleri (`timingPolicy.ts`) · `UiOverlayContext` ile modal/overlay sayacı · Ana Sayfa “İzlemeye Devam Et” (en fazla 3 dizi, en son izlenen solda; eksik bölüm geri yükleme) · Rewatch önceki izleme özeti · arşiv yıl/topRated önizlemesi · seçici yedek geri yükleme · Filmler/Geçmiş isimli filtre ön ayarları (en fazla 5) · çakışma modalında insan okur fark cümlesi + geçmiş/coin/envanter sayıları · geri alınan DNF otopsisi (`lastRevivedAutopsy`).

---

## İçindekiler

1. [Genel Bakış](#genel-bakış)
2. [Öne Çıkan Özellikler](#öne-çıkan-özellikler)
3. [Teknoloji Yığını](#teknoloji-yığını)
4. [Kurulum ve Çalıştırma](#kurulum-ve-çalıştırma)
5. [Ortam Değişkenleri](#ortam-değişkenleri)
6. [Mimari](#mimari)
7. [Uygulama Sekmeleri](#uygulama-sekmeleri)
8. [Kütüphane ve İzleme Mekanikleri](#kütüphane-ve-i̇zleme-mekanikleri)
9. [Oyunlaştırma ve Ekonomi Sistemi](#oyunlaştırma-ve-ekonomi-sistemi)
10. [Keşif ve Karar Araçları](#keşif-ve-karar-araçları)
11. [İstatistikler](#i̇statistikler)
12. [Sinevia Ağı (Sosyal)](#sinevia-ağı-sosyal)
13. [Veri Mimarisi ve Senkronizasyon](#veri-mimarisi-ve-senkronizasyon)
14. [Bildirimler, Ayarlar ve Kısayollar](#bildirimler-ayarlar-ve-kısayollar)
15. [PWA ve Platform](#pwa-ve-platform)
16. [Yedekleme, Yapay Zekâ ve İçe Aktarma](#yedekleme-yapay-zekâ-ve-i̇çe-aktarma)
17. [Geliştirici Referansı](#geliştirici-referansı)
18. [Sorun Giderme ve Lisans](#sorun-giderme-ve-lisans)

---

## Genel Bakış

Sinevia üç katmanlı bir veri akışına sahiptir:

1. **Yerel katman:** Tam uygulama durumu (`AppStateV3`) IndexedDB'de tutulur; hızlı açılış için yalnızca küçük bir “boot snapshot” localStorage'da saklanır. Yazma işlemleri 600 ms debounce ile diske indirilir; sekme kapanırken/gizlenirken bekleyen yazma anında flush edilir.
2. **Bulut katmanı:** Supabase üzerindeki `app_saves` tablosu, cihazlar arasında revizyon numarası ve içerik hash'i ile senkronize edilir. Meta-first sorgu sayesinde değişiklik yoksa tam yük indirilmez.
3. **Sosyal katman:** `network_logs`, `friendships`, `messages`, `recommendations`, `chat_groups` gibi tablolar üzerinden arkadaş akışı, sohbet, öneri ve liderlik tablosu çalışır.

Kullanıcı deneyimi; XP, seviye, rütbe, başarımlar, SineCoin ekonomisi, pazar, günlük/haftalık görevler, akademi, düello kalibrasyonu ve yıllık özet (Wrapped) ile oyunlaştırılmıştır.

---

## Öne Çıkan Özellikler

- Film ve dizi kütüphanesi; TMDB arama, manuel ekleme, toplu ekleme ve düzenleme.
- Bölüm bazlı, sezon bazlı ve dizi geneli puanlama.
- **Sezon/dizi toplu puanlamaları da Sinevia Ağı akışına düşer** (past watch ve akıştan gizleme ayarlarına saygı gösterir).
- 10 üzerinden 0,5 adımlı puanlama; ağırlıklı kriter puanlaması; pozitif/negatif inceleme etiketleri.
- Yeniden izleme (rewatch) sistemi; 30 günlük cooldown, opsiyonel sayaç ve **önceki izleme puanı** rozeti.
- İzleme geçmişi; düzenleme, silme, filtreleme, “Tekrar izlemeler” filtresi ve detaylı görünümler.
- **365 günlük geçmiş arşivi:** daha eski kayıtlar yıllık özetlere dönüştürülür; istatistik, Wrapped ve başarım sayaçları korunur. Arşivleme kullanıcı onayıyla ve JSON yedeği indirildikten sonra yapılır.
- Filmler, Diziler ve Geçmiş listelerinde **50/100'lik sayfalama** (ilk/son sayfa kısayolları ve filtre değişince 1. sayfaya dönüş).
- 89 başarım tanımı ve 339 kademe; gizli başarımlar. Açılmamış başarımlar gri/solgun görünür, hedefe kalan miktar yazılır; son sekme/filtre hatırlanır.
- XP defteri (append-only ledger), seviye eğrisi, 10 rütbe ve 3 katmanlı SVG rütbe amblemleri.
- 47 pazar öğesi; kozmetik, koleksiyonluk, kalıcı avantaj ve 15 yardımcı etki.
- 67 pazar sözleşmesi (32 günlük + 35 haftalık), 14 metrik.
- 65 görev tanımı; kabul/red, cooldown, rozet ve ödül sistemi.
- 22 birimlik tutorial/akademi deneyimi (9 tutorial + 13 akademi dersi).
- Kör kalibrasyon düellosu; Elo benzeri puan düzeltme ve puan enflasyonu analizi.
- Sinematik Otopsi (DNF) ile yarım bırakma nedenleri ve ilerleme kaydı.
- Haftalık izleme planı; çakışma kontrolü ve otomatik temizlik.
- Detaylı istatistikler; ısı haritası, puan dağılımı, başyapıt bandı, en kötü 6 film, rewatch ve kalibrasyon panelleri.
- Arkadaş akışı, canlı izleme radarı, sohbet, grup sohbeti, öneriler, vitrin ve liderlik tablosu.
- Supabase tabanlı bulut senkronizasyonu; çakışma çözümü, tombstone birleştirme ve cihaz yönetimi.
- Web Push bildirimleri (VAPID), uygulama içi toast'lar ve bildirim tercihleri.
- 17 tema, ses efektleri, azaltılmış hareket ve hızlı kutlama modu.
- PWA kurulumu, çevrimdışı önbellek ve otomatik güncelleme.
- JSON tam yedek/geri yükleme, liste paylaşımı ve legacy içe aktarma sihirbazı.
- Gemini destekli AI asistanı, DNA sentezleyici, "Ne izlesem?" çarkı ve yıllık Wrapped özeti.

---

## Teknoloji Yığını

| Katman | Teknoloji / Sürüm |
|---|---|
| Arayüz | React `18.3.1` + TypeScript `5.5.3` |
| Build | Vite `5.4.8` |
| Stil | Tailwind CSS `3.4.1`, PostCSS `8.4.35`, Autoprefixer `10.4.18` |
| Durum | React Context + `useReducer` |
| Yerel depolama | IndexedDB (`sinevia-db`) + localStorage |
| Bulut | Supabase (`@supabase/supabase-js` `2.57.4`) — PostgreSQL, RPC, Storage |
| PWA | `vite-plugin-pwa` `1.3.0`, Workbox, `push-sw.js`, `update-sw.js` |
| İkonlar | `lucide-react` `0.446.0` |
| Test | Vitest `2.1.9` - 55 dosya / 741 test |
| Lint | ESLint `9.9.1`, `typescript-eslint` `8.3.0` |
| AI | Google Gemini API (`gemini-3.6-flash`) |
| Medya verisi | TMDB API |
| Bildirim | Web Push + VAPID |
| Ortam | Node.js, npm |

---

## Kurulum ve Çalıştırma

```bash
cd project
npm install

npm run dev          # Geliştirme sunucusu — http://localhost:5173
npm run build        # Üretim derlemesi (dist/)
npm run preview      # Üretim derlemesini önizleme
npm run typecheck    # TypeScript kontrolü (tsc --noEmit)
npm run lint         # ESLint
npm test             # Tüm testler (55 dosya / 741 test)
npm run test:watch   # Watch modunda testler
npm run sync:version # Sürümü appVersion.ts'den diğer dosyalara yazar
npm run watch:version # appVersion.ts değişince otomatik senkronize eder
npm run check:docs   # README modül/envanter doğrulaması
npm run verify       # Tüm doğrulamalar (tek sürüm etiketiyle)
npm run push:setup   # VAPID anahtarlarını üretir (scripts/push-setup.mjs)
```

### Build Notları

- `npm run dev`, `scripts/dev.mjs` ile sürümü başlangıçta senkronize eder, `appVersion.ts` değişikliklerini izler ve Vite'ı başlatır.
- `npm run build`, önce `npm run sync:version` ve `npm run check:version` (sürüm tutarlılığı) ardından Vite derlemesini çalıştırır. Tip kontrolü için ayrıca `npm run typecheck` çalıştırılmalıdır.
- Vite `manualChunks` ile `vendor-react`, `vendor-supabase`, `vendor-icons` ve `vendor` paketleri ayrılır.
- Build sırasında `src/lib/appVersion.ts` içindeki `APP_VERSION` okunarak `dist/version.json` üretilir. Uygulama güncelleme kontrolü bu dosyayı kullanır.

### Test Komutları

```bash
npm test                                    # Tüm testler (vitest run)
npm run test:watch                          # Watch modu (vitest)
npx vitest run src/test/syncEngine.test.ts  # Tek dosya
npx vitest run src/test/rewatch.test.ts     # Rewatch testleri
```

> Not: `package.json` içinde standart `test` (`vitest run`) ve `test:watch` (`vitest`) kısayolları tanımlıdır; CI ve yerel doğrulama için `npm run verify` kullanılabilir.

### Sürüm ve Doküman Kontrolü

- Tek sürüm kaynağı `src/lib/appVersion.ts` içindeki `APP_VERSION` değeridir. Sürümü yayın öncesinde yalnızca bu dosyadan elle değiştirip kaydetmek yeterlidir.
- `npm run dev` sırasında `scripts/dev.mjs`, `src/lib/appVersion.ts` dosyasını izler; dosya kaydedildiği anda README sürüm başlığı, doğrulama satırı, `APP_VERSION` örnekleri ve kapanış sürümü ile `package.json` / `package-lock.json` sürümlerini otomatik günceller.
- `npm run sync:version` aynı aktarımı tek seferlik yapar; `npm run watch:version` geliştirme sunucusu olmadan da değişiklikleri izleyip senkronize eder.
- `npm run check:version`, bu konumların tamamını tek sürüm kaynağıyla karşılaştırır; README başlığı, doğrulama satırı, `APP_VERSION` referansı, kapanış sürümü veya paket sürümlerinden biri farklıysa hata verir.
- `npm run check:docs`, `src/lib` modül sayısını ve modül tablosundaki dosya listesini gerçek dosyalarla; ayrıca README’deki sayfa, bileşen (TSX/CSS), hook ve test dosyası sayılarını doğrular.
- `npm run verify`, `check:version → check:docs → typecheck → test → build` adımlarını `[v5.7]` gibi tek sürüm etiketiyle çalıştırır; herhangi bir adım başarısız olursa çıkış kodu 1 döner.
- Doğrulama çıktıları aynı etiketi kullanır (`[v5.7] Sürüm tutarlı`, `[v5.7] Doküman envanteri tutarlı`, `[v5.7] Doğrulama tamamlandı`).

---

## Ortam Değişkenleri

`project/.env` dosyası:

```env
VITE_VAPID_PUBLIC_KEY=...
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

| Değişken | Zorunlu | Açıklama |
|---|---|---|
| `VITE_VAPID_PUBLIC_KEY` | Web Push için | `npm run push:setup` ile üretilir; service worker aboneliğinde kullanılır. |
| `VITE_SUPABASE_URL` | Önerilir | Boşsa `src/lib/supabase.ts` içindeki gömülü fallback URL kullanılır. |
| `VITE_SUPABASE_ANON_KEY` | Önerilir | Boşsa gömülü anon key kullanılır. |
| `SUPABASE_SERVICE_ROLE_KEY` | Hayır | Yalnızca sunucu tarafı/teşhis script'leri içindir; istemci koduna gömülmemelidir. |

> Güvenlik: `VITE_` önekiyle tanımlanan tüm değişkenler istemci bundle'ına girer. Service role key'i asla `VITE_` ile tanımlamayın.
>
> TMDB ve Gemini API anahtarları artık istemci değişkeni değildir; Supabase Edge Functions üzerinden sunucu tarafında saklanır. İstemci `VITE_TMDB_API_KEY` / `VITE_GEMINI_API_KEY` kullanmaz. Anahtarları Supabase Dashboard veya `npx supabase secrets set` ile tanımlayın.

### Edge Functions (`tmdb-proxy`, `gemini-proxy`, `send-push`)

| Fonksiyon | Görev | Rate limit |
|---|---|---|
| `tmdb-proxy` | İzinli TMDB yollarına GET proxy'si; `api_key` sunucuda eklenir | 60 istek / dk / IP |
| `gemini-proxy` | Yalnızca `gemini-3.6-flash` için POST; gövde ~100 KB, en fazla 40 içerik | 20 istek / dk / IP |
| `send-push` | Web Push gönderimi | — |

```bash
npx supabase link --project-ref <proje-ref>
npx supabase secrets set TMDB_API_KEY=... GEMINI_API_KEY=...
npx supabase functions deploy tmdb-proxy --no-verify-jwt
npx supabase functions deploy gemini-proxy --no-verify-jwt
```

- `config.toml` içinde üç fonksiyon için `verify_jwt = false` tanımlıdır; istemci `apikey` + `Authorization: Bearer <anon key>` gönderir.
- Tüm yanıtlarda CORS başlıkları (`Access-Control-Allow-Origin: *`) ve `OPTIONS` için `204` döner. Rate limit `bump_rate_limit` RPC'si yoksa bellek içi sayaçla çalışır.

---

## Mimari

### Sağlayıcı Zinciri

`src/App.tsx` içindeki sarmalama sırası:

```tsx
<AppProvider>
  <QuestProvider>
    <TutorialProvider>
      <NetworkAuthProvider>
        <AppContent />
      </NetworkAuthProvider>
    </TutorialProvider>
  </QuestProvider>
</AppProvider>
```

- **AppProvider:** Kütüphane, geçmiş, XP, coin, pazar, senkronizasyon ve tüm reducer aksiyonları.
- **QuestProvider:** Aktif görev, görev kabul/red, cooldown, sözleşme durumu.
- **TutorialProvider:** Tutorial/akademi ilerlemesi, sayfa ziyaretleri ve modal görünürlüğü.
- **NetworkAuthProvider:** Ağ oturumu, kullanıcı profili, cihaz token'ı ve oturum yenileme.

`useApp()`, `useQuests()`, `useTutorial()` ve `useNetworkAuth()` hook'ları sağlayıcı dışında çağrılırsa hata fırlatır.

### Sekme Yönlendirme

- `TabId` tipi 11 sekmeyi kapsar:
  `home | movies | series | network | plan | history | achievements | market | stats | ai | settings`.
- URL hash'i (`#home`, `#movies`, ...) birincil kaynaktır.
- `localStorage` anahtarı: `sinevia_active_tab`.
- Geçersiz hash → `ErrorScreen` (404).
- `hashchange`, `navigate-tab` custom event'i ve `sinevia-open-network-auth` event'i dinlenir.
- Sayfalar eager import edilir; ağır modallar (`DnaSynthesizerModal`, `WrappedModal` vb.) `React.lazy` ile yüklenir.

### Hata ve Performans

- `AppErrorBoundary` hem uygulama dışında hem de her sekme için ayrı `key` ile sarılır; bir sekme çökerse diğerleri çalışmaya devam eder.
- `document.hidden` iken animasyonlar `anim-paused` sınıfıyla durdurulur.
- `reducedMotion` ve `fastCelebrations` ayarları `<body>` üzerine sınıf olarak yansıtılır.
- `renderProbe.ts` geliştirme ortamında render sayılarını `window` üzerinden izler.
- Posterler `optimizePosterUrl` ve `handlePosterError` ile boyutlandırılır/hata durumunda fallback gösterilir.

### Ses ve Kutlama Katmanı

- Global `pointerdown` dinleyicisi yalnızca `data-snd="primary|secondary|nav|rating"` olan öğelerde tıklama sesi çalar; 40 ms throttle vardır. `data-snd="close"` sessizdir.
- Kutlama katmanı `z-[400]` seviyesindedir ve şu bileşenleri barındırır:
  `CloudConflictModal`, `ContractCelebrationOverlay`, `XpGainOverlay`, `CoinGainOverlay`, `Toasts`, `AchievementToasts`, `NetworkAuthModal`, `LevelUpModal`, `SeasonCompleteModal`.
- XP overlay süresi ~3600 ms, coin overlay süresi ~2600 ms'dir.
- `sound.ts`; coin, başarım, seviye, ders, görev, pazar sözleşmesi, çark, düello, DNA ve puanlama seslerini yönetir.

---

## Uygulama Sekmeleri

Alt navigasyon/sidebar üzerinden erişilen 11 sekme:

| Sekme | Ana İçerik |
|---|---|
| **Ana Sayfa** | Hero, Sinevia kimlik kartı, hızlı aksiyonlar, canlı sayaç, mini ağ akışı, katalog, son izlenenler, özet panelleri |
| **Filmler** | Film listesi (50/100 sayfalama), ekleme/toplu ekleme, filtre, sıralama, puanlama, öneri gönderme |
| **Diziler** | Dizi listesi (50/100 sayfalama), sezon/bölüm yönetimi, bölüm ve toplu puanlama, eksik bölüm kurtarma |
| **Sinevia Ağı** | Akış, canlı radar, arkadaşlar, listeler, sıralama, sohbet, öneriler, vitrin |
| **Haftalık Plan** | Tarih/saatli izleme planı, çakışma kontrolü |
| **Geçmiş** | İzleme kayıtları (50/100 sayfalama), filtreler, “Tekrar izlemeler”, önceki izleme puanı, düzenleme, tekrar izleme |
| **Başarımlar** | Başarım galerisi (gri/solgun kilitli kartlar, hedefe kalan), görev panosu, XP defteri, rütbe galerisi |
| **Pazar** | Market, sözleşmeler, item'lar, kozmetik, koleksiyon, envanter, cüzdan |
| **İstatistik** | İzleme/puan/zaman istatistikleri, kalibrasyon, rewatch, enflasyon |
| **AI Asistan** | Gemini sohbeti, TMDB komutlarıyla film/dizi ekleme |
| **Ayarlar** | Tema, ses, bildirim, ağ hesabı, cihazlar, yedek, **Geçmiş Arşivi**, kriterler, etiketler, türler, koleksiyonlar |

### Sayfalama ve Uzun Listeler

- Filmler, Diziler ve Geçmiş listeleri varsayılan **50** öğelik sayfalarla gösterilir; çubuktan **50 / 100** seçilebilir (`sinevia_page_size`).
- Arama, filtre, sıralama veya görünüm değiştiğinde 1. sayfaya dönülür; sayfa değişince liste başına yumuşak kaydırılır.
- Gezinme: ilk sayfa, önceki, sayfa numaraları, sonraki, son sayfa. Toplam tek sayfaya sığıyorsa çubuk gizlenir.
- Geçmiş'te aynı dizinin bölümleri sayfalanmadan önce tekilleştirilir; bir dizi sayfalar arasında bölünmez. “Tümünü seç” sayfa sınırından bağımsız olarak tüm filtrelenmiş listeyi kapsar.
- Sayfalama yalnızca ekrandaki DOM öğesi sayısını azaltır; veri bellekte kalır, ağ isteği oluşturmaz.

### Layout ve Global Arama

- Masaüstünde sabit sidebar, mobilde kompakt üst bar (3rem), alt navigasyon ve tam menü birlikte kullanılır.
- Mobil alt barda 5 sekme bulunur: Ana Sayfa, Filmler, Diziler, Pazar ve Menü. Diğer sekmeler (Sinevia Ağı, Haftalık Plan, Geçmiş, Başarımlar, İstatistik, AI Asistan, Ayarlar) tam menüden açılır.
- Mobil kompakt görünüm: alt bar 52px yüksekliğinde ve 16px ikon / 9px etiket kullanır; üst bar kontrolleri 32px, menü öğeleri 12px yazı ve 16px ikonla gösterilir. `index.css` içindeki `max-width: 639px` kuralları sekmeleri (36px), butonları (36px; küçük 30px, büyük 38px), girişleri (38px), başlıkları, kart boşluklarını ve dokunma hedeflerini (36px) kompaktlaştırır; `sm:` / `md:` masaüstü ölçüleri korunur. Ana sayfa hero, ayarlar tutorial kartı, pazar tanıtım modalı, ağ profil avatarı ve sohbet başlığı da mobilde küçültülmüştür.
- `Layout.tsx`, ekranı kaplayan bir modal açıldığında alt barı `MutationObserver` ile algılayıp gizler.
- Global arama (`/` kısayolu veya arama butonu) şu gruplarda sonuç üretir:
  - **Sayfa İçi:** `SEARCH_ACTIONS` ile tanımlı hızlı aksiyonlar.
  - **Filmler / Diziler:** Başlık, yıl, tür, oyuncu, yönetmen/yaratıcı, not, etiket ve koleksiyon adı üzerinden; en fazla 6 sonuç.
  - **Koleksiyonlar:** Ad ve açıklama; en fazla 4 sonuç.
  - **Geçmiş:** İzleme kayıtları.
  - **Kişiler:** Oyuncu/yönetmen/yaratıcı adları.
  - **Başarımlar:** Başarım adı ve açıklaması.
- Bir film/dizi sonucu seçilince ilgili sekmeye gidilir ve `MediaDetailModal` açılır; aksiyon sonucu seçilince `sessionStorage` (`sinevia_search_action`) + `sinevia-search-action` event'i ile hedef sayfada çalıştırılır.
- Senkronizasyon durumu (`syncing / synced / error`) ikonlu göstergeyle yansıtılır.
- Tutorial merkezi `F1` kısayolu ile açılır.

---

## Film Yönetimi

### Ekleme ve Düzenleme

- **TMDB ile arama:** Başlık, yıl ve dil (`tr-TR`) üzerinden arama; detay, poster, özet, tür, süre, yönetmen, oyuncu, stüdyo, anahtar kelime, IMDb/TMDB ID ve izleme sağlayıcıları çekilir.
- **Manuel ekleme:** TMDB olmadan başlık, yıl, tür ve poster URL'si ile ekleme.
- **Toplu ekleme (`BulkAddModal`):** TMDB üzerinden çoklu seçim, oyuncu/kişi kredileri üzerinden keşif, sepete ekleme ve toplu kaydetme. Mevcut filmler “zaten var / izlendi / geçmiş izleme” olarak işaretlenir.
- **Düzenleme (`EditMovieModal`):** Tüm meta alanları düzenlenebilir.
- **Silme:** `ConfirmDialog` ile onay alınır.

### İzleme Akışı

- `watched` ve `watchedAt` alanları izlenme durumunu tutar.
- **Geçmiş izleme (past watch):** `isPastWatch: true` ve `importedAt` ile arşive eklenir; normal izleme sayılarından ayrı değerlendirilir.
- **Sayaç:** `startedAt` ile başlar; `actualRuntime` gerçek izleme süresini tutar.
- **Hızlı izleme:** Orijinal süreden kısa bitirme `actualRuntime < runtime` olarak kaydedilir.
- **Duraklatma/iptal:** `startedAt` temizlenir; süre kaydı oluşmaz.
- **Yeniden izleme:** `rewatchStartedAt`, `rewatchCount` ve geçmiş kayıtları ile yönetilir.
- **DNF:** `abandoned`, `abandonedAt`, `abandonedProgress`, `autopsyReasons`, `autopsyNote`. Geri alınınca (`reviveMedia`) aktif alanlar temizlenir, otopsi bilgisi `lastRevivedAutopsy` alanına taşınır; Geçmiş/Detay'da “İptal edilen DNF” etiketi ve notu gösterilir.
- **Ana Sayfa “İzlemeye Devam Et”:** En fazla 3 dizi gösterir; en son izlenen en solda olacak şekilde yeniden eskiye sıralanır. Kartlarda sıradaki bölüm, ilerleme yüzdesi ve `deletedEpisodes` için “X eksik bölüm · Eksikleri Bul” (`restoreEpisodes`) bulunur; uygun dizi yoksa bölüm gizlenir.
- **Kalibrasyon:** `calibratedScore`, `duelCount`, `duelWins`, `duelLosses`, `duelOpponents`, `calibrationChanges`.

### Filtreleme ve Sıralama

- Başlık araması normalize edilmiş metin üzerinden yapılır (`normalize`).
- Tür, koleksiyon ve izlenme durumu filtreleri.
- İzlenme durumu modları: tümü, izlenenler, izlenmeyenler, geçmiş izlemeler.
- Sıralama modları: eklenme, başlık, yıl, puan, süre, izlenme tarihi.
- **İsimli filtre ön ayarları (5.8):** Filmler ve Geçmiş sayfalarında mevcut filtre kombinasyonu adlandırılarak `localStorage`'a kaydedilir (kapsam başına en fazla 5), uygulanır ve silinir (`filterPresets.ts`).
- “En İyi 6” ve “En Kötü 6” listeleri istatistik sayfasında ayrıca hesaplanır.

### Önemli Alanlar

```ts
interface Movie {
  id: string;
  title: string;
  year: string; // YearValue; sayısal eski yıllar migrasyonda normalizeYear ile metne çevrilir
  genres: string[];
  collectionId?: string;
  runtime?: number;
  watched: boolean;
  rating: number | null;
  note: string;
  watchedAt: string | null;
  addedAt: string;
  isPastWatch?: boolean;
  startedAt?: string | null;
  actualRuntime?: number;
  rewatchStartedAt?: string | null;
  rewatchCount?: number;
  calibratedScore?: number;
  duelCount?: number;
  duelWins?: number;
  duelLosses?: number;
  duelOpponents?: string[];
  calibrationChanges?: number;
  abandoned?: boolean;
  abandonedAt?: string;
  abandonedProgress?: { unit: 'minute' | 'episode'; value: number; season?: number };
  autopsyReasons?: string[];
  autopsyNote?: string;
}
```

---

## Dizi Yönetimi

### Dizi ve Bölüm Yapısı

- Dizi, `episodes: Episode[]` dizisiyle sezon/bölümleri tutar.
- Her bölüm: `id`, `season`, `episode`, `runtime`, `watched`, `rating`, `detailedRating`, `reviewTags`, `note`, `watchedAt`.
- TMDB'den sezon/bölüm süreleri çekilir; `episodeRuntime` dizi seviyesinde varsayılan süre olarak kullanılır.
- Silinen bölümler `deletedEpisodes` içinde 30 gün tutulur; `DELETE_EPISODE` sırasında süresi geçenler prune edilir.

### Bölüm Kilidi ve Açılma

- İlk izlenmemiş bölüm doğrudan puanlanabilir.
- Bir bölüm tamamlanınca sonraki bölüm açılır (`getNextUnwatchedEpisode`).
- Sezon tamamlanınca `SeasonCompleteModal` gösterilir.
- Dizi tamamlandığında “izlenecek” listesinden çıkar.

### Puanlama Türleri

1. **Tek bölüm puanlama:** Bölüm hücresinden `RatingModal` açılır.
2. **Sezonu toplu puanlama:** “Sezonu Puanla” ile sezonun tüm bölümleri tek puanla işaretlenir.
3. **Diziyi genel puanlama:** “Diziyi Genel Puanla” ile `overallRating`, `overallNote`, `overallRatedAt` alanları doldurulur.
4. **Sezon puanı:** `seasonRatings[season]` içinde `{ rating, originalRating, note, ratedAt, detailedRating, reviewTags }` saklanır.

### Toplu Puanlama Kuralları

- Toplu puanlama bölümleri **izlenmiş** olarak işaretler; hücreler dolar ve sonraki sezonun ilk bölümü açılır.
- Toplu puanlama **tek bir değerlendirme** sayılır (`totalWatch` satırı = 1); `bulkCreditPolicy.ts` tek kaynaktır.
- Kapsam kredisi: sezon = `1`, dizi = `min(sezon sayısı, 5)` (`getBulkScopeCredit`).
- Pazar sözleşmelerinde toplu puanlama **0 kredi** sayılır.
- Bölüm ve resmi süre metriklerine katkı **0**'dır (`getBulkEpisodeCredit`, `getBulkOfficialMinutesCredit`).
- Tahmini süre katalog süresinin `%25`'i (`estimateBulkRuntimeMinutes`) yalnızca bilgi amaçlıdır; istatistikte “tahmini” etiketiyle gösterilir, resmi süreye dahil değildir.
- Puanlama tabanlı başarımlarda (10 puan, 9+ puan vb.) her toplu puanlama **1 kez** sayılır.
- Geçmiş kaydı `ratingScope: 'season' | 'series'`, `bulkRating: true` ve `bulkRuntimeMinutes` ile işaretlenir.

### Toplu Puanlamanın Akışa Yansıması

`rateSeriesBulk` yalnızca reducer'a toplu dizi puanlama aksiyonu göndermekle kalmaz; aynı zamanda `network_logs` tablosuna bir izleme kaydı yazar. Böylece sezon veya dizi toplu puanlaması arkadaş akışında görünür. (Aksiyon davranışı: `AppContext` reducer'daki ilgili case'in JSDoc'u.)

Davranış kuralları:

- `isPastWatch` ise kayıt akışa yazılmaz.
- `shareWatchedInFeed === false` ise kayıt akışa yazılmaz.
- Sezon puanlamasında başlık `Dizi Adı (S2 Sezon)` biçimindedir.
- Not içinde `[spoiler]` veya `#spoiler` geçiyorsa `is_spoiler: true` olur.
- Kayıt: `action_type: 'watched'`, `item_type: 'series'`, `rating`, `note`, `genres`, `review_tags`, `created_at`.
- Supabase yazımı başarısız olursa kayıt `enqueueLogOp` ile yerel kuyruğa alınır ve bağlantı dönünce tekrar gönderilir.
- `NetworkPage` başlık temizleme regex'i hem `(S1 B2)` hem de `(S2 Sezon)` ekini kaldırır; böylece “Kütüphaneye Ekle” ve “Detayı Aç” doğru diziyi bulur.

### Diğer Dizi Özellikleri

- **Eksikleri Bul:** Yanlışlıkla silinen bölümler puan/not korunarak geri getirilir (`restoreEpisodes`).
- **Geçmiş izleme:** `isPastWatch`, `pastCompleted`, `importedAt`.
- **DNF:** Dizi seviyesinde otopsi kaydı.
- **Kalibrasyon:** Dizi genel puanı üzerinden düello (`effectiveSeriesRating`).
- **Filtreleme:** Başlık, tür, izlenme durumu; sezon/bölüm sayısı ve puan sıralaması.

---

## Puanlama Sistemi

### Temel Puanlama

- Ölçek: **0,5 – 10**, 0,5 adımlarla. (Uygulama: `src/lib/rating.ts`'teki `roundHalfRating` JSDoc'u.)
- **Standart puan bantları (5.8, tek kaynak `RATING_BANDS`):** `10` → **Başyapıt** (mavi) · `8.0–9.9` → **Çok İyi** (yeşil) · `5.5–7.9` → **İyi** (sarı) · `3.5–5.4` → **Orta** (turuncu) · `1.0–3.4` → **Düşük** (kırmızı) · `<1` / tanımsız → **Puanlanmadı** (ink). Renkler Geçmiş sekmesindeki `ratingBgClass` paletiyle birebirdir; `utils.ratingBgClass` / `ratingBorderClass` ve istatistik/Ağ etiketleri (`8+ Yüksek Puanlılar`) bu tablodan üretilir.

### Detaylı Kriter Puanlama

- Kullanıcı `RatingCriterion` tanımlar: `id`, `name`, `weight`, `appliesTo` (`movie` / `series` / `both`), `genres`.
- Kriterler ağırlıklı ortalama ile genel puanı besler.
- Film/dizi detayında `detailedRating` olarak saklanır.

### İnceleme ve Etiketler

- `note`: serbest metin inceleme.
- `reviewTags`: pozitif/negatif etiketler.
- `tagSentiments`: etiketin olumlu/olumsuz olduğunu belirler.
- Puan düzenleme geçmişi: `previousRating`, `ratingChangedAt`, `noteChangedAt`, `editedAt`.

### Puan Enflasyonu ve Kalibrasyon

- `needsUpdate = |calibratedScore − rating| ≥ 0.5`.
- `suggestion = roundHalfRating(calibratedScore)` (JSDoc: `src/lib/rating.ts`).
- `gap = suggestion − rating`.
- `deviation = calibratedScore − rating`.
- `inflated`: puan kalibre puandan yüksek → düşürülmesi önerilir.
- `deflated`: puan kalibre puandan düşük → yükseltilmesi önerilir.
- `pendingCount`: farkı ≥ 0,5 olan yapım sayısı.
- `APPLY_CALIBRATION_SUGGESTION` yalnızca farklı bir puana geçildiğinde `calibrationChanges` alanını artırır; aynı puan tekrar uygulanırsa artmaz.

### Puan Renkleri

`ratingBgClass` eşikleri:

| Puan | Renk |
|---|---|
| ≥ 10 | Mavi |
| ≥ 8 | Yeşil |
| ≥ 5.5 | Sarı |
| ≥ 3.5 | Turuncu |
| ≥ 1 | Kırmızı |

---

## Yeniden İzleme (Rewatch)

### Cooldown

- Sabit: `REWATCH_COOLDOWN_MS = 30 gün`.
- `getRewatchCooldown(history, movieId, now, archivedStats)` yalnızca **normal** izleme kayıtlarına bakar; `isRewatch` ve `isPastWatch` kayıtları cooldown başlatmaz.
- Son normal izlemenin `watchedAt` tarihinden itibaren 30 gün beklenir. Arşivlenmiş son normal izleme (`ArchivedStats.lastNormalWatchAt` / `lastNormalWatchByMovie`) da hesaba katılır; sonuç `fromArchive: true` döner.
- Arayüzde bekleme nedeni ve “Son izleme X gün önce (arşiv kaydı)” bilgisi gösterilir.
- Film yalnızca past watch olarak kaydedilmişse (normal izleme yoksa) beklemeden tekrar izlenebilir.

### Kayıt Modeli

`WatchHistoryItem` üzerinde:

- `isRewatch: true`
- `rewatchOfId`: ilk izleme kaydının ID'si
- `watchNumber`: kaçıncı izleme (1 = ilk, 2 = ilk tekrar…)
- `rewatchedFromPast`: past watch'tan mı gelindi
- `previousWatchRating` / `previousWatchAt`: bir önceki izlemenin puanı ve tarihi (puan düzenlemesindeki `previousRating`'den ayrıdır)

`Movie` üzerinde:

- `rewatchStartedAt`: sayaç başlangıcı
- `rewatchCount`: kaç kez tekrar izlendi
- `firstHistoryId`: ilk izleme kaydının ID'si; orijinal kayıt arşivlense bile sonraki tekrar izlemeler buna bağlanır

### Sayaç Davranışı

- `startRewatchingMovie(id)` opsiyonel sayacı başlatır.
- `rewatchMovie()` sayaç olmadan da çalışır; bu durumda `actualRuntime = maxMins`.
- Sayaç varsa geçen süre kullanılır.
- **Çakışma koruması:** Bir filmde aktif normal sayaç (`startedAt`) veya rewatch sayacı (`rewatchStartedAt`) varsa başka sayaç başlatılamaz.
- `WATCH_MOVIE` reducer'ı her durumda `startedAt: null, rewatchStartedAt: null` yazar; eski sayaçlar temizlenir.

### Arayüz

- `MediaDetailModal` rewatch modunda “Sayaç Başlat (Opsiyonel)” gösterir.
- Sayaç yokken de “Bitir & Puanla” aktiftir.
- “İlk izleme” şeridi en eski kaydın tarihini, puanını ve notunu gösterir.
- `HistoryPage` içindeki “Tekrar İzle” yalnızca modalı rewatch modunda açar; sayaç otomatik başlamaz.
- **Önceki izleme puanı:** Rewatch kartında yeni puanın altında soluk, kesikli çerçeveli `⟲ Önceki izleme · ★ X` rozeti ve tarih ipucu görünür. Puan düzenlemenin `eski → yeni` oku ve “Puan değişti” etiketi burada **kullanılmaz**; iki durum görsel olarak ayrıdır.
- Rewatch kartındaki `N. izleme` düğmesine tıklanınca canlı izleme geçmişi (tarih + puan) açılır; orijinal arşivdeyse özet satırı eklenir.
- `HistoryPage` filtre panelinde `Tekrar izlemeler · N` çipi yalnızca rewatch kayıtlarını gösterir.
- `MediaDetailModal` rewatch bağlamında önceki puanı yeni puanın altında gösterir; orijinal kayıt arşivde olsa bile bulur.
- Çözümleme sırası (`resolvePreviousWatch`): `previousWatchRating` → `rewatchOfId` bağlı kayıt → aynı filmin önceki canlı kaydı → arşiv `topRated` → `movie.originalRating`. Sonuç puan, tarih, not ve `reviewTags` taşır.
- Rewatch bağlamında “Önceki İzleme Özeti” kartı puan/tarih/not/etiketleri gösterir; arşiv kaydında ayrıntı yoksa “Arşivde ayrıntı yok” yazılır.

### Başarım

- `rewatch_master` — “Tekrar İzleme Ustası”
- Kademeler: 1 / 3 / 5 / 10 / 25 / 50
- XP: 15 / 40 / 90 / 180 / 400 / 800
- Kategori: “İzleme”, ikon: `RotateCcw`

---

## İzleme Geçmişi

### Kayıt Oluşturma

- Film izlendiğinde, bölüm puanlandığında veya toplu puanlama yapıldığında `WatchHistoryItem` oluşur.
- Rewatch kayıtları ayrı satır olarak tutulur.

### İşlemler

- **Düzenleme:** Puan, not ve etiketler `UPDATE_HISTORY_RATING` ile güncellenir.
- **Silme:** Tek kayıt silinebilir.
- **Filtreleme:** Tarih aralığı, tür, puan aralığı, film/dizi, “Tekrar izlemeler”.
- **Sıralama:** Tarih, puan, başlık.
- **Görünüm:** Liste/kart modları, zaman çizelgesi, 50/100 sayfalama.
- **Tekrar izleme:** Modal rewatch modunda açılır.
- **Detay:** `MediaDetailModal` üzerinden ilgili filme/diziye gidilir.

### WatchHistoryItem Alanları

```ts
interface WatchHistoryItem {
  id: string;
  itemId?: string;
  seriesId?: string;
  kind: 'movie' | 'series';
  type?: string;
  title: string;
  rating: number | null;
  detailedRating?: Record<string, number>;
  reviewTags?: string[];
  note: string;
  watchedAt: string;
  isPastWatch?: boolean;
  importedAt?: string;
  startedAt?: string;
  actualRuntime?: number;
  originalRuntime?: number;
  genres: string[];
  year?: string;
  season?: number;
  episode?: number;
  abandoned?: boolean;
  previousRating?: number;
  originalRating?: number;
  ratingChangedAt?: string;
  noteChangedAt?: string;
  editedAt?: string;
  ratingScope?: 'episode' | 'season' | 'series';
  bulkRating?: boolean;
  bulkRuntimeMinutes?: number;
  isRewatch?: boolean;
  rewatchOfId?: string;
  watchNumber?: number;
  rewatchedFromPast?: boolean;
  previousWatchRating?: number;
  previousWatchAt?: string;
  updatedAt?: string;
}
```

`Movie` alanları (geçmiş/arşivle ilgili): `year: string`, `originalRating?: number`, `rewatchStartedAt?: string`, `rewatchCount?: number`, `firstHistoryId?: string`.

### Geçmiş Arşivi (365 Gün)

- Sabit: `HISTORY_ARCHIVE_AFTER_DAYS = 365` (`getHistoryArchiveCutoff`). Geçmiş'in ana listesinde son 365 gün tutulur.
- **Tetikleme:** Yalnızca kullanıcı onayıyla. Uygulama açılışında yıllık hatırlatma penceresi çıkar; koşullar: bayrak açık, hatırlatma cihazda kapatılmamış, son arşivden 365 gün geçmiş (veya hiç arşivlenmemiş) ve arşivlenecek eski kayıt var.
- **“Şimdi değil”:** Pencere kapatılır ve `localStorage` (`sinevia_history_archive_prompt_disabled`) ile cihazda otomatik hatırlatma kapatılır. Ayarlar → Geçmiş Arşivi'ndeki “Hatırlatmayı Aç” ile geri açılabilir.
- **Yedek zorunluluğu:** Modal, arşivlemeden önce “Tam yedeği indir (JSON)” ile `exportData()` çalıştırılmasını şart koşar; yedek indirilmeden arşivle düğmesi etkin değildir.
- **Ne tutulur:** Yıl bazında `current` / `past` toplamları (kayıt sayıları, puan histogramı/ortalamaları, türler, gün/saat dağılımı, not/etiket/kriter özetleri), yılın en yüksek puanlı en fazla 6 kaydı (`topRated`) ve başarım sayaçları (`ArchivedActivity`). `ArchivedStats` içinde `archivedIds` tekrar saymayı önler.
- **Ne kaybolur:** Arşivlenen ham kayıtlar (tek tek not metni, ayrıntılı kriter puanları, tam zaman damgası, tekrar izleme satırları) Geçmiş listesinden çıkar. Film/dizi kütüphanesindeki güncel puan, not, etiket ve detaylar korunur. Ham kayıtların geri dönüşü için tek yol arşiv öncesi JSON yedeğidir.
- **Korunan kenar durumlar:** Geçersiz tarihli ve 2010 öncesi kayıtlar korunur. Kalan bir kaydın `rewatchOfId` ile bağlı olduğu eski kayıt arşivlenmez. `buildHistoryArchive` aynı `cutoff` ve `archivedIds` ile ikinci kez çalıştırıldığında toplamları çift saymaz.
- **Bulut birleştirme:** Arşivli hesaplarda `mergeForks`, geçmişi cutoff öncesi elemeden birleştirir; cihaza özgü eski kayıtlar ve rewatch zincirleri kaybolmaz. `archiveEpoch` daha eski olan cihazdan gelen cutoff öncesi kayıtlar kabul edilmez; tombstone'lar korunur.
- **Önizleme:** Arşiv modalı yıl bazlı kayıt sayıları (`years`) ve en yüksek puanlı `topRated` kayıtları gösterir.
- **DNF otopsisi:** Geri alınan DNF bilgisi (`lastRevivedAutopsy`) film/dizi üzerinde korunur; Geçmiş ve Detay'da “İptal edilen DNF” etiketi/notu görünür.
- **Başarımlar:** `applyAchievements`, arşiv `activity` sayaçlarını canlı geçmişe ekler; böylece eski kayıtlar silindiğinde kazanılmış kademeler geri alınmaz. Arşivlenmiş kayıtlar `archivedStats` + `historyArchiveCutoff` + `lastHistoryArchiveAt` alanlarıyla senkronize edilir.

---

## Koleksiyonlar, Türler ve Etiketler

### Koleksiyonlar

- Kullanıcı tanımlı film koleksiyonları (`Collection`).
- Filmler `collectionId` ile bir koleksiyona atanır.
- Koleksiyon tamamlandığında ilgili başarım açılır.
- Ekleme, silme, yeniden adlandırma ve film atama işlemleri desteklenir.

### Türler

- Varsayılan türler `DEFAULT_GENRES_V3` ile gelir.
- Kullanıcı tür ekleyebilir, silebilir, yeniden adlandırabilir.
- Her tür için ayrı film/dizi başarımı vardır.
- Türler istatistiklerde dağılım grafiği olarak kullanılır.

### İnceleme Etiketleri

- Etiket ekleme/silme/yeniden adlandırma.
- `tagSentiments` ile olumlu/olumsuz sınıflandırma.
- Puanlama modalında hızlı seçim.
- Etiketler akış kayıtlarında `review_tags` olarak saklanır.

---

## Başarımlar

### Genel Yapı

- **89 başarım tanımı** (`ACHIEVEMENT_DEFS`).
- Toplam **339 kademe**.
- 13 kategori:
  Filmler, Diziler, Alışkanlık, Tür (Film), Tür (Dizi), Puanlama, Genel, Koleksiyon, Nostalji, Özel, Gizli, Pazar, İzleme.
- Kademeler: `bronze`, `silver`, `gold`, `platinum`, `emerald`, `diamond`.
- Her kademenin XP ödülü ve ikon/illüstrasyonu vardır.
- Gizli başarımlar kilit ikonu ile gösterilir; koşul ve açıklama gizlenir.
- **Kilitli görünüm:** Açılmamış başarımların kartı ve detay modalı gri/solgun (grayscale) gösterilir; soldaki kademe şeridi, amblem, kademe etiketi, XP/coin rozetleri ve ilerleme çubuğu renkli kademe tonlarını kullanmaz. Üzerine gelince renk geri gelmez; yalnızca hafif zemin/çerçeve vurgusu oluşur. Açılmış başarımlar renkli kalır.
- Kilitli kartlarda ve modalda ilerleme `mevcut / hedef` ve `hedefe X kaldı` biçiminde gösterilir; yüzde de nötr renktedir.
- **Hatırlanan görünüm:** Seçili sekme, kademe, sıralama ve filtre `localStorage` anahtarlarıyla (`sinevia_achievements_tab`, `_tier`, `_sort`, `_filter`) saklanır; sayfaya dönünce korunur.

### İlerleme Modeli

```ts
interface AchievementProgress {
  achievementId: string;
  current: number;
  unlockedTiers: string[];
  lastNotifiedTier: number;
  unlockedAt?: string;
  tierDates?: Record<string, string>;
}
```

- İlerleme `SET_ACHIEVEMENT_PROGRESS` ve `SYNC_ACHIEVEMENTS` ile güncellenir.
- Yeni kademe açıldığında `AchievementToasts` gösterilir ve ses çalınır.
- Başarım XP'si `xpEvents` defterine `source: 'achievement'`, `sourceId: 'ach:<id>:<tier>'` ile yazılır.

### Öne Çıkan Başarımlar

| Başarım | Kategori | Not |
|---|---|---|
| `rewatch_master` | İzleme | 1/3/5/10/25/50 tekrar izleme |
| `calibration_master` | Puanlama | 1/3/5/10/25/50 kalibrasyon; `RATING_SCOPED_ACHIEVEMENTS` içinde değildir |
| `scale_master` | Puanlama | Düello/terazi ustası |
| `secret_giant_slayer` | Gizli | Taht deviren |
| `tutorial_explorer` | Özel | Tutorial kaşifi |
| Koleksiyon başarımları | Koleksiyon | Evren tamamlayıcı/fatihi |
| Tür başarımları | Tür (Film/Dizi) | Her tür için ayrı ilerleme |

### Özel Kural: Kalibrasyon ve Puan Başarımları

- `calibration_master`, `RATING_SCOPED_ACHIEVEMENTS` listesinde **değildir**.
- Kalibrasyon panelinden puan değiştirildiğinde yalnızca `calibration_master` açılır; diğer puan-bağımlı başarımlar tetiklenmez.
- `APPLY_CALIBRATION_SUGGESTION` geçmiş kaydına yazmadığı için puan-bağımlı görevler ve pazar görevleri de tetiklenmez.

---

## XP, Seviye ve Rütbe Sistemi

### XP Defteri (Ledger)

- XP yalnızca `xpEvents` dizisinden türetilir; `totalXp`, `level` gibi alanlar kalıcı olarak saklanmaz.
- Her olay: `id`, `source`, `sourceId`, `label`, `base`, `multiplier`, `amount`, `createdAt`, `meta`.
- `amount = Math.round(base * multiplier)`.
- Idempotency anahtarı: `(source, sourceId)`.
- Kaynaklar: `achievement`, `quest`, `contract`, `market`, `system`, `legacy`, `legacy-cloud`, `adjustment`.
- Örnek `sourceId`'ler:
  - `ach:<achievementId>:<tier>`
  - `quest:<questId>`
  - `contract:<instanceId>`
  - `migration-v3`
- 90 günden eski olaylar tek bir `xp-checkpoint` kaydına katlanır.

### Seviye Eğrisi

`levelFromXp(totalXp)`:

- Seviye 1, 0 XP'den başlar.
- Seviye `n` (`n ≥ 2`) için gereken XP farkı: `250 + (n - 2) * 25`.
- Dönüş: `{ level, currentLevelXp, nextLevelXp, progress }`.

### Seviye Ödülleri

- `levelRewards.ts` içindeki `MILESTONE_LEVELS` seviyelerinde kozmetik/item ödülü verilir.
- `LevelUpModal` ile kutlama gösterilir.
- Seviye atlama XP'si `xpGainData` / `pendingXpGain` kuyruğu ile sırayla gösterilir.

### Rütbeler

`RANK_TIERS` — 10 rütbe:

| Seviye | Rütbe |
|---|---|
| 1–4 | Çaylak İzleyici |
| 5–9 | Film Meraklısı |
| 10–14 | Düzenli Seyirci |
| 15–19 | Tutkulu Sinefil |
| 20–29 | Sinema Otoritesi |
| 30–39 | Eleştirmenler Birliği |
| 40–49 | Sinevia Efsanesi |
| 50–59 | Evren Fatihi |
| 60–74 | Kozmik Yönetmen |
| 75–999 | Sinema Tanrısı |

Her rütbenin 3 katmanlı SVG amblemi (`RankEmblem`) vardır.

### Düello XP'si

- Düello sonucu doğrudan XP vermez.
- Ödül yalnızca “Terazi Ustası” başarımlarından gelir.

---

## SineCoin ve Pazar

### SineCoin

- Uygulama içi para birimi.
- Kazanım: hoş geldin bonusu, XP dönüşümü, başarım kademeleri, görevler, pazar sözleşmeleri, günlük seri, haftalık aktivite.
- `WELCOME_BONUS = 150`.
- `coinLedger` tüm hareketleri tutar; `hasCoinTx` ile idempotency sağlanır.
- Para birimi biçimlendirme: `formatCoins`.

### Pazar Sekmeleri

| Sekme | İçerik |
|---|---|
| Pazar | Öne çıkan ürünler, sezonluk ürünler |
| Görev | Günlük/haftalık sözleşmeler, görev panosu |
| İtem | Yardımcı öğeler |
| Kozmetik | Çerçeve, unvan, rozet, arka plan, isim efekti |
| Koleksiyon | Koleksiyonluk kartlar |
| Envanter | Satın alınanlar, kuşanma, kullanım |
| Cüzdan | Coin geçmişi ve özet |

### Ürün Tipleri

Toplam **47 ürün** (44 standart + 3 sezonluk):

| Tür | Adet | Örnek |
|---|---|---|
| `frame` | 6 | Profil çerçevesi |
| `title` | 5 | Kullanıcı unvanı |
| `badge` | 3 | Rozet (2 yuva) |
| `background` | 4 | Profil arka planı |
| `nameEffect` | 2 | İsim animasyonu |
| `collectible` | 5 | Koleksiyonluk |
| `perk` | 4 | Vitrin yuvası, rozet yuvası, ek görev |
| `utility` | 15 | Geçici yardımcı etkiler |

Sezonluk ürünler:

- `seasonal_frame_gilded_reel`
- `seasonal_bg_eternal_cinema`
- `seasonal_title_sinevia_architect`

### Yardımcı Etkiler (15)

`streak_shield`, `contract_reroll`, `double_reward`, `market_coupon`, `contract_extension`, `penalty_waiver`, `single_reroll`, `selective_reroll`, `contract_pin`, `xp_boost`, `contract_insurance`, `streak_freeze`, `collectible_unlock`, `discovery_ticket`, `daily_ink`.

### Envanter ve Kuşanma

- `InventoryEntry { itemId, quantity, acquiredAt }`.
- `EquippedItems`: `frameId`, `titleId`, `badgeId`, `badgeId2`, `backgroundId`, `nameEffectId`.
- `ActiveEffect { itemId, charges?, expiresAt? }`.
- Kozmetikler kuşanılabilir; yardımcılar `activateItem` ile tüketilir.
- Vitrin yuvası ve rozet yuvası `perk` ile artırılabilir.
- Pazar istatistikleri: satın alma, harcanan coin, tamamlanan/başarısız/iptal sözleşme.

---

## Pazar Görevleri (Sözleşmeler)

### Yapı

- **67 sözleşme:** 32 günlük + 35 haftalık.
- Süre: günlük 24 saat, haftalık 168 saat.
- Nadirlik: `common`, `rare`, `epic`, `legendary`, `mythic`.
- Ödül: XP + SineCoin; bazılarında item.
- Coin ödülü: `max(5, round(xp * COIN_RATE_BY_RARITY))`.

### 14 Metrik

`movies`, `episodes`, `items`, `minutes`, `genres`, `ratings`, `notes`, `adds`, `weekend_movies`, `weekend_episodes`, `distinct_series`, `watch_days`, `max_day_items`, `streak`.

### Kurallar

- Günlük ilk görev ücretsizdir (`freeSource: 'daily'`).
- Haftalık sabitlenmiş görev ücretsiz olabilir (`freeSource: 'pin'`).
- Görev iptal edilebilir; iptal `marketStats.contractsCancelled` sayacını artırır.
- Süre biterse ceza uygulanır (`CONTRACT_FAILURE_PENALTY`).
- Ceza affı (`penalty_waiver`) ve görev sigortası (`contract_insurance`) cezayı engeller.
- Görev yenileme, süre uzatma, sabitleme ve seçici yenileme yardımcıları vardır.
- Toplu puanlama sözleşme ilerlemesine **0 kredi** olarak yansır.
- Puan değişimi kalibrasyon yoluyla yapıldıysa sözleşme tetiklenmez.

### İlerleme Hesabı

`evaluateContractProgress(data, contract)` ilgili metrik değerini hesaplar; `isContractExpired` ve `remainingLabel` ile süre yönetilir. Sonuç `ContractCelebrationOverlay` ile kutlanır.

---

## Görevler (Quests)

### Yapı

- **65 görev tanımı** (`QUEST_DEFS`).
- Nadirlik dağılımı: 24 common, 19 rare, 11 epic, 7 legendary, 4 mythic.
- Her görevde `xpReward`, opsiyonel `coinReward` ve `itemReward`.
- Nadirlik stilleri `RARITY_STYLES` ile tanımlıdır.

### Akış

- Kullanıcı görevi kabul veya reddeder.
- Reddedilen görev `questCooldownUntil` ile soğumaya girer.
- Aktif görev `activeQuestId` ve `questAcceptedAt` ile takip edilir.
- Koşullar sağlandığında `evaluateQuestCompletion` otomatik tamamlar.
- Tamamlananlar `completedQuests` içine yazılır.
- Görev rozeti `activeBadgeId` ile kuşanılır.
- Günlük/sabitlenmiş ücretsiz görev sayaçları `freeDailyUsage` ve `freePinnedUsage` içinde tutulur.
- `QuestBoard` görev panosunu, `TitleGallery` unvan galerisini gösterir.

### Ödül ve XP

- Görev XP'si `xpEvents` defterine `source: 'quest'` ile yazılır.
- Coin ödülü `coinLedger`'a işlenir.
- Görev tamamlanınca ses ve toast kutlaması yapılır.

---

## Akademi ve Eğitim Sistemi

### Birimler

Toplam **22 birim**:

- **9 tutorial:**
  - `welcome` — 8 adımlı karşılama.
  - 7 sayfa tutorial'ı: `page_movies`, `page_plan`, `page_network`, `page_achievements`, `page_stats`, `page_history`, `page_market`.
  - 1 modal tutorial'ı: `modal_rating`.
- **13 akademi dersi** (`ACADEMY_QUESTS`).

### İlerleme Modeli

```ts
interface TutorialProgressV3 {
  welcomeDone: boolean;
  welcomeStep: number;
  completed: string[];
  pageVisited: string[];
  modalSeen: string[];
  academyStarted: boolean;
  academyStep: number;
  academyDone: string[];
  events: string[];
  eventCounts: Record<string, number>;
}
```

### Tetikleyiciler

Akademi ilerlemesi şu olaylarla tetiklenir:

`movie_added`, `movie_rated`, `quest_accepted`, `plan_added`, `stats_mode_changed`, `dna_used`, `showcase_updated`, `series_added`, `history_rating_edited`, `badge_equipped`, `ai_message_sent`, `backup_created`, `market_item_bought`.

### Arayüz

- `TutorialLayer` her sekme değişiminde `notifyPageVisit(activeTab)` çağırır.
- `TutorialOverlay` adım balonlarını gösterir.
- `AcademyCompanion` rehber karakterdir.
- `TutorialPermissionModal` ilk kullanımda izin ister.
- `TutorialCenter` (F1) eğitim merkezini açar.
- Akademi tamamlanınca 1400 ms gecikmeli bildirim gösterilir.
- Tüm dersler tamamlanınca ilgili başarımlar açılır.

---

## Kör Kalibrasyon (Düello)

### Amaç

İki yapımı yan yana karşılaştırarak kullanıcı puanlarını tutarlı hale getirmek. Orijinal puan gizlenir; kullanıcı hangisini daha iyi bulduğunu seçer.

### Eşleşme

- Adaylar yalnızca aynı puanlı veya ±0,5 farklı yapımlardan seçilir (`pickDuelPair`).
- `haveDueled(a, b)` ile daha önce eşleşen çiftler elenir.
- `duelOpponents` en fazla 200 rakip tutar (JSDoc: `src/types.ts`'teki `duelOpponents` alanı).
- Dizi adayları `effectiveSeriesRating` üzerinden puanlanır.

### Elo Benzeri Güncelleme

- `ELO_K = 0.16`
- `RATING_MIN = 1`, `RATING_MAX = 10`
- Kazanan: `+0.1`, kaybeden: `−0.1` (clamp [1, 10]).
- Beraberlik: puan > 5 ise `+0.1`, < 5 ise `−0.1`, = 5 ise `0`.
- `expectedWinProbability` ile beklenen kazanma olasılığı hesaplanır.

### Anomali Tespiti

- `ANOMALY_DELTA = 0.45`
- `ANOMALY_MIN_DUELS`
- `detectRatingAnomalies` puanı kalibre puandan sapan yapımları `inflated` / `deflated` olarak döndürür.

### İstatistik ve Başarımlar

- `duelCount`, `duelWins`, `duelLosses`, `duelOpponents`, `calibratedScore`.
- `totalDuelsCompleted`, `duelSeenPairs`, `duelRounds` (10/15/20/30/50).
- `resolveDuel`, `resolveDuelTie`, `skipDuel`.
- Başarımlar: `scale_master` (Terazi Ustası), `secret_giant_slayer` (gizli).
- Düello XP vermez.

---

## Sinematik Otopsi (DNF)

- Film veya dizi yarım bırakılırsa `abandoned: true` ve `abandonedAt` kaydedilir.
- `abandonedProgress`: `{ unit: 'minute' | 'episode', value, season? }`.
- `autopsyReasons`: kullanıcı seçimli neden listesi.
- `autopsyNote`: serbest metin.
- `abandonMedia` / `reviveMedia` ile geri alınabilir.
- `AbandonModal` arayüzü yönetir.
- “Sinematik Otopsi” başarımı bu kayıtlarla ilerler.
- Akışta yarım bırakılan yapımlar gizlenir.

---

## Haftalık Plan

- `WeeklyPlanItem`: `id`, `movieId`, `title`, `year`, `posterUrl`, `genres`, `runtime`, `date` (`YYYY-MM-DD`), `time` (`HH:mm`), `createdAt`.
- Film/dizi plana eklenebilir; tarih ve saat seçilir.
- `plannerLogic`:
  - `formatDuration`
  - `checkOverlap` — aynı gün/saat aralığında çakışma kontrolü.
  - `computeEndTime`
- `planPrune`:
  - `planItemExpiryDate`
  - `isPlanItemExpired`
  - `pruneExpiredPlanItems`
  - `hasExpiredPlanItems`
- Eski plan öğeleri otomatik temizlenir.
- `WeeklyPlanPage` üzerinden ekleme, silme ve düzenleme yapılır.

---

## İstatistikler

### Kapsam Modları

- **Güncel:** Normal izlemeler.
- **Önceden:** Past watch kayıtları.
- **Tümü:** İkisi birlikte.

### Paneller

- Toplam film/dizi/bölüm sayıları.
- Toplam izleme süresi ve ortalama süre.
- Tür dağılımı.
- Aylık ısı haritası / takvim.
- Puan dağılımı ve ortalama puan.
- **Başyapıt Bandı:** Yalnızca tam 10 puan (`num ≥ 10`, aralık `'10'`); “Güçlü Yapımlar” `7.0 – 9.9`.
- **En Kötü 6 Film:** Şeref Kürsüsü'nün altında, afişli 6'lı grid; sıralama `rating asc`, eşitse `duelLosses desc`.
- **Tekrar İzlemeler:** Toplam tekrar, benzersiz film, toplam süre, puanı değişen film sayısı, top-5 liste (sıra, küçük poster, başlık, `×{count}` rozeti), yatay kaydırma.
- **Kalibrasyon:** Düello turu seçimi, kalibre puanlar, ortalama mutlak sapma, `inflated` / `deflated` listeleri, öneri uygulama.
- Yıllık/aylık grafikler ve top listeler.
- Başarım, SineCoin ve sözleşme özetleri.

### Hesaplama

- `statsLogic.calculateStats(data, statsMode)` tüm türetilmiş değerleri üretir.
- `selectorHooks.useComputedStats` React tarafında memoize eder.
- `buildYearMonthMap` yıl/ay gruplaması yapar.
- Arşivlenmiş eski kayıtlar `selectArchivedScope(archivedStats, mode)` ile kapsam toplamlarına (puan histogramı, türler, ortalama film puanı, seri puanları) eklenir; güncel kütüphane puanları korunur. Aylık grafik yalnızca son 6 ayın canlı kayıtlarından gelir.

---

## Sinevia Ağı (Sosyal)

### Hesap ve Oturum

- Kullanıcı adı + şifre ile ağ hesabı oluşturulur.
- Giriş/çıkış `NetworkAuthContext` üzerinden yönetilir.
- Profil: takma ad, avatar, bio, XP/seviye, film/dizi sayıları.
- `current_agent_id()` RPC'si ile istek sahibi doğrulanır.

### Ana Sekmeler

| Sekme | İçerik |
|---|---|
| **Akış** | Arkadaş aktiviteleri, canlı radar, akıllı filtreler |
| **Arkadaşlar** | Gelen/giden istekler, arkadaş listesi, mesajlar |
| **Listeler** | Arkadaşlara özel koleksiyon gönderme, gelen liste önerileri |
| **Sıralama** | XP, seviye, film, geçmiş film, bölüm, başarım, görev kategorileri |

### Akış (Feed)

- `network_logs` tablosundan kabul edilmiş arkadaşların kayıtları çekilir.
- `action_type === 'watched_hidden'` kayıtları istemci tarafında elenir.
- Yarım bırakılan yapımlar ve gizlenen başlıklar filtrelenir.
- Akıllı filtreler:
  - Tümü
  - ★ 8+ Başyapıtlar
  - Eleştirmen Notlular
  - Sadece Filmler
  - Sadece Diziler
- Akış yalnızca sekme açıkken çekilir; gereksiz trafik üretilmez.
- Sekme görünürken 10 dakikada bir sessiz yenileme yapılır (`600000 ms`).
- “Yenile” butonu manuel yeniler.
- Kayıt kartından yapım detayına gidilebilir veya kütüphaneye eklenebilir.
- Başlık temizleme hem bölüm (`(S1 B2)`) hem sezon (`(S2 Sezon)`) ekini kaldırır.

### Canlı Radar

- Arkadaşların aktif film sayaçları (`startedAt`) gösterilir.
- 15 saniyelik yerel tik ile süre güncellenir.
- Şu an izleyen yoksa bilgilendirme metni gösterilir.

### Arkadaşlar

- Arkadaş kodu ile istek gönderme.
- Gelen istekleri kabul/reddetme.
- Arkadaştan çıkarma.
- Toplam okunmamış mesaj/istek sayısı sekmede rozet olarak gösterilir.

### Mesajlaşma

- 1-1 sohbet (`ChatHubModal`).
- Grup sohbeti (`chat_groups`, `chat_group_members`, `messages`).
- Okunmamış sayacı ve otomatik aşağı kaydırma.
- Mesaj gönderimi `verify_message_sender` ve RLS ile korunur.

### Öneriler ve Listeler

- Film/dizi önerisi gönderme (`SendRecommendationModal`).
- Gelen önerileri kabul/reddetme (`RecommendationModals`).
- JSON liste paylaşımı (`exportShareList` / `importShareList`).
- Arkadaşlara özel koleksiyon gönderme.

### Vitrin

- Profilde film/dizi sergileme (`showcase`).
- `ShowcaseEditorModal` ile düzenleme.
- Vitrin yuvası sayısı `showcaseLimit(perks)` ile belirlenir.
- Kozmetik çerçeve, unvan, rozet, arka plan ve isim efekti profilde gösterilir.

### Liderlik Tablosu

Kategoriler: `xp`, `level`, `movies`, `past_movies`, `episodes`, `achievements`, `quests`.

- “Sadece Arkadaşlarım” filtresi.
- Profil kartına tıklayarak detay açılır.
- Profil modalında `stats` ve `chat` sekmeleri vardır.

### Bildirim Yoklaması

- `notify_poll` RPC'si tek çağrıda friendships + recommendations + unread_messages toplar.
- `fetchData` açılışta, 10 dakikalık sessiz yenilemede ve manuel “Yenile”de çalışır.
- Profil sohbeti açıkken 120 saniyede bir yoklama yapılır.
- Sekme gizliyken yoklama durur; sekmeye dönünce hemen bir kez çalışır.

### Veri Güvenliği

- `network_logs`: select herkese açık, insert/update/delete yalnızca sahibine.
- Profil, arkadaşlık, mesaj ve öneri tablolarında RLS politikaları vardır.
- `x-network-session` ve `x-agent-token` header'ları ile kimlik doğrulama yapılır.

---

## Bulut Senkronizasyonu

### Tetikleyiciler

- İçerik hash'i değiştiğinde **90 saniyelik debounce** sonrası otomatik yükleme.
- Açılışta bir kez.
- Manuel “Şimdi Eşitle”.
- Giriş/hesap değişimi.
- Çakışma çözümü sonrası.
- Periyodik timer yoktur.

### Yerel Yazma

- `saveStateV3` 600 ms debounce ile yazar.
- Tam yedek 10 saniye debounce ile alınır.
- Sekme gizlenince/kapanınca bekleyen yazma anında flush edilir.
- Boot snapshot en fazla 32 KB'dir; hızlı açılış için kullanılır.

### Meta-First Sync

1. `sync_get_meta` ile küçük meta bilgisi alınır (revizyon, hash, cihaz).
2. Hash aynıysa tam yük indirilmez.
3. Hash farklıysa `sync_get_state` ile payload çekilir.
4. Yerel değişiklik varsa `sync_commit` ile atomik yazılır.

### `sync_commit`

- Genişletilmiş imza: agent, base revision, device, payload, gzip alanı, save hash, özet.
- Production'da gzip base64 devre dışıdır (`p_payload_gz` her zaman `null`).
- Legacy 5 parametreli çağrıya geri düşme desteklenir.
- Sunucu tarafında revizyon uyuşmazlığı atomik olarak reddedilir.

### Çakışma Çözümü

- Otomatik birleştirme denenir; modal yalnızca gerçek veri farkında açılır.
- Çakışma hash'i yalnızca gerçek kullanıcı verisini karşılaştırır:
  filmler, diziler, XP, görevler, envanter, geçmiş, ayarların veri kısmı.
- Saat, cihaz kimliği, tema, eğitim durumu, market sayaçları çakışma nedeni değildir.
- `CloudConflictModal` seçenekleri: `cloud`, `local`, `merge`, `later`.
- Aynı cihazdan gelen çakışmalarda daha yeni taraf otomatik kazanır.
- Çakışma modalı üstte insan okur fark cümlesi gösterir; özet modeli film, dizi, geçmiş, SineCoin, envanter, XP, seviye, başarım ve görev sayılarını içerir (`SyncSnapshotSummary` / `buildSyncSummary`). Birleştirme seçeneği kayıtların silinmediğini açıklar.
- `UiOverlayContext` açık modal/overlay sayısını tutar; `useDialogA11y` otomatik kayıt yapar, kısayollar ve alt bar bu sayacı kullanır (DOM `MutationObserver` yok).

### Birleştirme Kuralları

- XP defteri `(source, sourceId)` ile tekilleştirilir.
- Aynı anahtarda farklı `amount` varsa fark `adjustment` olarak kaydedilir:
  `sourceId: merge-adjust:<source>:<sourceId>`.
- Silme işlemleri tombstone olarak taşınır.
- `MAX_TOMBSTONES = 500`; süresi geçenler prune edilir.
- Arşiv bilinci: `archivedStats` / `historyArchiveCutoff` çakışma içerik anahtarlarıdır. Yeni arşivlerde (`archivedIds`) `mergeForks` geçmişi cutoff öncesi elemeden birleştirir; cihaza özgü eski kayıtlar ve `rewatchOfId` zincirleri korunur, `buildHistoryArchive` çift sayım yapmaz.
- `syncMergeV2` deneysel özellik bayrağı varsayılan olarak kapalıdır.

### Önbellek

- `READ_CACHE_TTL_MS = 60 saniye`.
- Maksimum 80 kayıt.
- Aynı anda gelen aynı sorgular tek isteğe düşer (inflight dedupe).
- Her yazma önbelleği temizler.

### Retention (Veri Saklama)

- `network_logs`: 12 ay + agent başına son 1000 kayıt.
- Süresi geçmiş `network_sessions`.
- `login_attempts`: 30 gün.
- `push_subscriptions`: 90 gün.
- `deletedEpisodes`: 30 gün.
- `app_saves.last_seen`: en fazla saatte bir güncellenir.
- `payload_gz` kolonu ileride sıkıştırma için ayrılmıştır; şu an kullanılmaz.

---

## Cihaz Yönetimi ve Ağ Kimlik Doğrulaması

### Cihaz Listesi

- Ayarlar → **Hesap ve Cihaz Yönetimi** → “Bu Hesabın Cihazları”.
- Her cihaz için etiket (tarayıcı + işletim sistemi) ve son görülme zamanı.
- Mevcut cihaz “Bu cihaz” rozetiyle işaretlenir.
- Herhangi bir cihazdan uzaktan çıkış yapılabilir.
- Mevcut cihazdan çıkınca sayfa yenilenir.

### Kimlik Çözümleme

`current_agent_id()` üç yolu dener:

1. `x-network-session` → `network_sessions`
2. `x-agent-token` → `profiles.secret_token`
3. Tek cihaz durumunda `network_devices.device_secret`

### Token'lar

- `x-agent-token`: `sec_...` biçiminde yerel gizli token (`localStorage: sinevia_secret_token`).
- `x-network-session`: ağ oturumu token'ı.
- Cihaz kaydı `network_claim_device` / `network_touch_device` RPC'leri ile yapılır.
- `describeCurrentDevice` tarayıcı/işletim sistemi etiketini üretir.
- `hasNetworkSession` oturum varlığını kontrol eder.

### Hesap İşlemleri

- Ağdan çıkış.
- Cihaz sıfırlama.
- Hesap silme (iki aşamalı onay).
- `sinevia_delete_account` / `network_delete_account` RPC'leri ilgili verileri temizler.

---

## Bildirimler

### Web Push

- VAPID anahtarı `VITE_VAPID_PUBLIC_KEY` ile sağlanır.
- `push-sw.js` service worker'ı push olaylarını dinler.
- Abonelik `push_subscriptions` tablosunda saklanır.
- `notifications.ts`:
  - `getPushSupportStatus`
  - `getNotificationPermission`
  - `requestNotificationPermission`
  - `showAppNotification`
  - `ServiceWorkerUnavailableError`
- iOS ve standalone PWA tespiti yapılır.

### Uygulama İçi Bildirimler

- `Toasts` genel bilgi/başarı/hata mesajları.
- `AchievementToasts` başarım kademesi bildirimleri.
- `LevelUpModal` seviye atlama.
- `ContractCelebrationOverlay` sözleşme tamamlama.
- `SeasonCompleteModal` sezon tamamlama.
- `XpGainOverlay` / `CoinGainOverlay` animasyonlu kazanım.

### Tercihler

- `notificationsEnabled`
- `notifyMessages`
- `notifyFriendRequests`
- `notifyLists`
- Sunucu kopyası `network_notification_prefs` tablosunda tutulur.
- Görünür sekmede 5 dakikada bir (`NOTIFICATIONS_POLL_MS = 300000`; `src/lib/timingPolicy.ts`) mesaj/arkadaşlık/öneri yoklaması yapılır (`Notification.permission === 'granted'` şartıyla).
- Uygulama kapalı/arka plandayken Web Push devreye girer.

---

## Ayarlar

### Bölümler

1. **Sinevia Ağı Hesabı** — giriş, kayıt, profil.
2. **Uygulamayı Yükle** — PWA kurulum kartı.
3. **Akış Görünürlüğü** — izlemeleri ve geçmiş izlemeleri akışta paylaşma.
4. **Alternatif İzleme Kaynağı** — özel URL şablonu.
5. **Hızlı Aksiyon Köprüsü & Şablonlar** — çoklu dış aksiyon şablonu.
6. **Dış Kaynak Aktarımı** — platform linkleri.
7. **Liste Paylaş (JSON)** — dışa/içe aktarma.
8. **Bulut Eşitleme** — manuel yükleme/indirme, durum.
9. **Geçmiş Arşivi** — arşivlenecek eski kayıt sayısı/en eski tarih, son arşiv zamanı, otomatik hatırlatma durumu, “Geçmişi Arşivle” ve “Hatırlatmayı Aç” düğmeleri.
10. **Tam Yedekle / Geri Yükle** — JSON yedek.
11. **Uygulama Sürümü ve Güncelleme** — sürüm kontrolü.
12. **Hesap ve Cihaz Yönetimi** — cihaz listesi, uzaktan çıkış, hesap silme.
13. **Görsel Atmosfer & Tema** — 17 tema.
14. **Animasyon ve Kutlama Temposu** — azaltılmış hareket, hızlı kutlama.
15. **Akıllı Cihaz Bildirimleri** — push ve tercihler.
16. **Ses Efektleri** — aç/kapat.
17. **Düello Sayısı** — 10/15/20/30/50.
18. **Puanlama Kriterleri** — kriter CRUD.
19. **Değerlendirme Başlıkları** — etiket CRUD ve sentiment.
20. **Tür Yönetimi** — tür CRUD.
21. **Koleksiyon Yönetimi** — koleksiyon CRUD.
22. **Geliştirici/Test Ayarları** — teşhis ve sıfırlama.

### Temalar

`premium-dark`, `default`, `light`, `cyberpunk`, `blood`, `matrix`, `ocean`, `dracula`, `nord`, `solarized-dark`, `monokai`, `paper-light`, `retro-amber`, `plain-dark`, `solo-crimson`, `duo-sunset`, `quad-festival`.

### Onay Dialogları

Kriter silme, bu tarayıcıdan çıkış, etiket silme, ağdan çıkış, cihaz sıfırlama, hesap silme (iki aşamalı) `ConfirmDialog` ile yapılır.

### Görünürlük

- `showLockedNames`: kilitli başarımların adlarını göster.
- `showBadgeDetails`: rozet detaylarını göster.
- `reducedMotion`: animasyonları azalt.
- `fastCelebrations`: kutlamaları kısalt.

---

## Klavye Kısayolları

### Varsayılanlar

| Tuş | Aksiyon |
|---|---|
| `Escape` | Açık modalı kapat |
| `/` | Arama alanına odaklan |
| `F1` | Tutorial merkezi |
| `H` | Ana Sayfa |
| `F` | Filmler |
| `D` | Diziler |
| `N` | Sinevia Ağı |
| `T` | Haftalık Plan |
| `G` | Geçmiş |
| `B` | Başarımlar |
| `I` | İstatistik |
| `Y` | AI Asistan |
| `S` | Ayarlar |

### Özelleştirme

- Ayarlar → **Kısayollar** (`ShortcutsPanel`).
- `shortcuts.ts`:
  - `normalizeKeyName`
  - `comboFromEvent`
  - `describeCombo`
  - `findActionForCombo`
  - `findConflictingAction`
  - `findConflicts`
  - `mergeStoredBindings`
  - `loadBindings` / `saveBindings` / `resetBindings`
  - `isTypingTarget` (input/textarea içinde kısayol çalışmaz)
  - `focusPageSearch`
- Çakışan kısayollar kaydetmeden önce uyarılır.

---

## PWA (Kurulabilir Uygulama)

### Manifest

- `name`: “Sinevia - Sinema Takip”
- `short_name`: “Sinevia”
- `description`: “Film ve dizi günlüğün; izleme geçmişin, puanların, görevlerin ve koleksiyonların tek yerde.”
- `lang`: `tr`
- `theme_color` / `background_color`: `#090a0f`
- `display`: `standalone`
- `orientation`: `any`
- `start_url` / `scope` / `id`: `/`
- İkonlar: `sini.svg` (any + maskable), `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`.

### Service Worker

- `registerType: 'autoUpdate'`
- `injectRegister: false` — kayıt `pwaUpdate.ts` içinde yapılır.
- `skipWaiting: true`, `clientsClaim: true`.
- `importScripts`: `push-sw.js`, `update-sw.js`.
- Önbellek: js, css, html, ico, png, svg, woff2; maksimum dosya 3 MB.
- TMDB posterleri `CacheFirst` ile `tmdb-poster-cache` içinde 500 kayıt / 30 gün saklanır.

### Güncelleme

- `version.json` üzerinden çalışan sürüm ile sunucu sürümü karşılaştırılır; istek zaman damgalı ve `no-store` ile önbelleği atlar.
- Yeni sürüm algılanınca service worker/önbellek temizlenir ve sayfa otomatik yenilenir.
- Ayarlar → “Güncellemeyi Denetle” manuel kontrolü oturum içi tekrar korumasını atlar (`checkForUpdate({ force: true })`) ve farklı sürümü hemen uygular.
- `initPwaUpdates` ve `getRunningVersion` bu akışı yönetir.

### Kurulum

- `InstallAppCard` ve `useInstallSignal` ile `beforeinstallprompt` yakalanır.
- iOS için manuel “Ana Ekrana Ekle” yönlendirmesi gösterilir.
- `installPrompt.ts` platform/tarayıcı tespiti yapar.

---

## Yedekleme, Geri Yükleme ve İçe Aktarma

### Tam Yedek

- Tüm durum JSON olarak dışa aktarılır (`exportData`).
- `BACKUP_VERSION = 3`, `BACKUP_SCHEMA_VERSION = 3`.
- Yedek şu ekleri de taşır:
  `tutorial`, `academyUi`, `sound`, `shortcuts`.
- Yedek `history` (son 365 gün) ile birlikte `archivedStats`, `historyArchiveCutoff`, `lastHistoryArchiveAt` alanlarını da taşır; arşiv öncesi alınan yedek ham eski kayıtları geri getirebilir.
- `buildBackupPayload` / `parseBackupPayload` doğrulama yapar.
- Geri yükleme `importData` ile yapılır; geçersiz şema reddedilir.
- **Seçici geri yükleme (5.8):** Dosya seçildiğinde `previewBackupSections` ile Filmler / Diziler / Geçmiş / Ayarlar bölüm sayıları önizlenir; kullanıcı bölüm seçer ve `mergeSelectiveBackupCore` mevcut kayıtları silmeden yalnızca eksik kimlikleri ekler (aynı kimlikte yerel kopya korunur, ayarlar seçildiyse bilinen ayar alanları uygulanır).

### Otomatik Yedek

- Günlük yerel yedek (`DAILY_BACKUP_INTERVAL_MS = 24 saat`).
- `BACKUP_STORAGE_KEY = 'sinevia-v1-backup'`.
- Bulut senkronizasyonu ayrıca uzak kopya tutar.

### Liste Paylaşımı

- `exportShareList` ile JSON liste dışa aktarılır.
- `importShareList` ile içe aktarılır.
- `MERGE_SHARED_LIST` reducer aksiyonu çakışmadan birleştirir.

### Legacy İçe Aktarma

- `MigrationWizardModal` eski sürüm verilerini taşır.
- `parseCsvText` ve `parsers.ts` CSV/JSON dosyalarını işler.
- `buildLegacyImportPayload` ve `applyLegacyImport` dönüşümü yapar.
- `migrateLegacyToV3` eski `AppData`'yı `AppStateV3`'e çevirir.
- `fromLegacyCore` / `toLegacyCoreView` uyumluluk katmanıdır.
- Eski Storage arşivi varsa otomatik içe aktarma denenir.

### Sıfırlama

- `resetData` tüm yerel veriyi temizler.
- `ZERO_RESET_KEY` ve `PREV_ACCOUNT_KEY` hesap değişimi/sıfırlama takibi için kullanılır.

---

## Yapay Zekâ, DNA, Seçici ve Wrapped

### AI Asistan

- Gemini `gemini-3.6-flash` modeli ile sohbet; istemci doğrudan Gemini'ye bağlanmaz, `gemini-proxy` Edge Function'ını çağırır.
- Sunucu tarafında `GEMINI_API_KEY` secret'ı gerekir; eksikse proxy hata döner ve arayüz uyarı gösterir. İstemcide `VITE_GEMINI_API_KEY` kullanılmaz.
- Sohbet geçmişi `aiChatHistory` içinde tutulur (`updateAIHistory`).
- AI, TMDB araması yaparak film/dizi ekleme komutlarını yorumlayabilir.
- Mesaj gönderimi akademi tetikleyicisi `ai_message_sent` ile ilerleme kaydeder.

### DNA Sentezleyici

`DnaSynthesizerModal` iki yapımın özelliklerini karıştırarak yeni öneri üretir.

Ağırlıklı özellikler (`calculateDnaSynthesis`):

| Özellik | Ağırlık |
|---|---|
| Yönetmen | 30'a kadar |
| Oyuncu | 30'a kadar |
| Tür | 25'e kadar |
| Anahtar kelime | 20'ye kadar |
| Özet kökleri | 12'ye kadar |
| Koleksiyon | 15 |
| Stüdyo | 5–8 |
| On yıl | 5 |
| Süre (±15 dk) | 5 |
| Hibrit bonus | 5 |

- `mutationRate` ile 2 mutasyon; kaos bonusu 3–10.
- `matchScore` en az 100.
- Ebeveyn A/B payı ve `sortRank` ile sıralama yapılır.
- Sonuç `SynthVariant` olarak döner.

### “Ne İzlesem?” Seçici

`PickModal`:

- Mod: tümü / film / dizi.
- Süre: farketmez / kısa (<100 dk) / orta (100–140 dk) / uzun (>140 dk).
- Ruh hali türü seçimi.
- Çark animasyonu ve sonuç kartı.
- `inPastQueue` olan yapımlar aday havuzuna girmez.
- `pickerLogic.filterPickerCandidates` filtreleri uygular.

### Wrapped

`WrappedModal`, istatistiklerle aynı veri kaynağından (`src/lib/wrappedLogic.ts`) beslenen, üç kapsamlı sinema özeti sunar:

- **Güncel | Önceden | Tümü** sekmeleri:
  - **Güncel:** yalnızca önceden izlenmemiş kayıtlar; **Bu Yıl** (varsayılan), **Son 30 Gün** ve **Tüm Zamanlar** dönemleri.
  - **Tümü:** tüm zamanların güncel kayıtları; önceden izlenenler **asla** dahil edilmez, dönem filtresi uygulanmaz (`Tüm zamanlar • Önceden izlenenler hariç`).
  - **Önceden:** yalnızca daha önce izlenen kayıtlar toplu ve **tarih bağımsız** olarak sunulur; yumuşak lila vurgu rengi ve kendi sayfaları vardır.
- Güncel/Tümü akışı: Kapak → Zaman → Sinema DNA → Şeref Kürsüsü → Jüri → Tekrar İzlemeler (varsa) → Karakter & Rozetler (DNF ve düello özeti kompakt olarak) → Paylaşım Kartı. Pazar/ekonomi içermez.
- Önceden akışı: Kapak → Nostalji Sayıları → Nostalji DNA'sı → En İyi Puanlananlar → Puan & Damga → Paylaşım Kartı. Arşiv yılları, DNF, düello ve ekonomi gösterilmez.
- Arşivlenmiş yılların kapsam toplamları ve `topRated` kayıtları (yıl başına en fazla 6) `calculateStats` / `selectArchivedScope` ile istatistik sayfasına uygun biçimde birleştirilir; çift sayım yapılmaz. Kayıt şeması değişmez.
- Sade, kadraj odaklı tasarım: tüm bilgiler kaydırma çubuğu olmadan ekrana sığar; büyük afiş kartları ve küçük tipografi kullanılır; şampanya altını / yumuşak lila tek vurgu rengiyle üst üste binme içermez. Animasyonlu sayaçlar ve çubuklar, tıklanabilir bölüm çubuğu, duraklatma, klavye (←/→/Esc/Boşluk) ve dokunma kaydırması, boş kapsam için kapsam/dönem değiştirme butonları sunar.
- 1080×1920 PNG story kartı aktif kapsam ve dönemin verilerini yansıtır.
- `StatsPage` içindeki kapsam seçimi `initialScope` ile aktarılır; `WrappedModal` lazy yüklenir.

---

## Veri Modeli

### `src/types.ts`

Temel tipler:

- `WatchProvider`
- `RatingCriterion`
- `AbandonedProgress`
- `ExternalActionTemplate`
- `Movie`
- `Episode`
- `Series`
- `Collection`
- `WatchHistoryItem`
- `AchievementProgress`
- `WeeklyPlanItem`
- `CoinTx`
- `InventoryEntry`
- `EquippedItems`
- `ActiveEffect`
- `ActiveContract`
- `ContractHistoryEntry`
- `MarketStats`
- `AppData`

### `src/types/appState.ts`

Senkronizasyonun kanonik modeli:

```ts
interface AppStateV3 {
  schemaVersion: 3;
  ownerAgentId: string | null;
  revision: number;
  updatedAt: string;
  deviceId: string;
  xpEvents: XpEvent[];
  movies: Movie[];
  series: Series[];
  collections: Collection[];
  history: WatchHistoryItem[];
  archivedStats?: ArchivedStats;
  historyArchiveCutoff?: string;
  lastHistoryArchiveAt?: string;
  genres: string[];
  removedSeriesTitles: string[];
  deletedItems?: DeletedItem[];
  criteria: RatingCriterion[];
  showcase: ShowcaseEntry[];
  achievements: AchievementProgress[];
  quests: QuestStateV3;
  coins: number;
  coinLedger: CoinTx[];
  inventory: InventoryEntry[];
  equipped: EquippedItems;
  activeEffects: ActiveEffect[];
  perks: string[];
  marketStats?: MarketStats;
  pinnedContract?: { week: string; contractId: string } | null;
  marketIntroSeen?: boolean;
  marketRerollNonce?: number;
  marketDailyNonce?: number;
  marketWeeklyNonce?: number;
  dailyStreak: number;
  dailyStreakDate: string | null;
  lastWatchDate: string | null;
  totalDuelsCompleted?: number;
  giantSlayerWins?: number;
  duelSeenPairs?: string[];
  weeklyPlan: WeeklyPlanItem[];
  externalActions: ExternalActionTemplate[];
  tutorial: TutorialProgressV3;
  academy: AcademyProgressV3;
  settings: AppSettingsV3;
  lastCloudSync?: number;
  aiChatHistory?: { id: string; sender: 'user' | 'ai'; text: string; timestamp: number; actionItems?: unknown[] }[];
  legacy?: Record<string, unknown>;
}
```

> `totalXp` ve `level` kalıcı alan değildir; `xpEvents` üzerinden türetilir.
>
> `archivedStats` (`ArchivedStats`): `version`, `cutoff`, `years` (yıllık `current` / `past` / `topRated`), `activity` (`ArchivedActivity`), `lastArchivedAt`, opsiyonel `archivedIds`. `historyArchiveCutoff` arşiv kesim tarihi, `lastHistoryArchiveAt` yıllık hatırlatma zamanıdır.

### `XpEvent`

```ts
interface XpEvent {
  id: string;
  source: XpEventSource;
  sourceId: string;
  label: string;
  base: number;
  multiplier: number;
  amount: number;
  createdAt: string;
  meta?: Record<string, unknown>;
}
```

### `AppSettingsV3`

`theme`, `nickname`, `notificationsEnabled`, `shareWatchedInFeed`, `sharePastWatchedInFeed`, `notifyMessages`, `notifyFriendRequests`, `notifyLists`, `showLockedNames`, `showBadgeDetails`, `reducedMotion`, `fastCelebrations`, `altWatchTemplate`, `externalActions`, `reviewTags`, `tagSentiments`, `duelRounds`.

---

## Durum Yönetimi ve Reducer

### AppContext

`src/context/AppContext.tsx` uygulamanın merkezidir (~228 KB). Şunları yönetir:

- `useReducer` ile tüm kütüphane/ekonomi/ayar işlemleri.
- Yerel kayıt ve boot snapshot.
- Supabase senkronizasyonu ve çakışma.
- XP/coin kuyrukları ve kutlamalar.
- Ağ kimliği kurtarma.
- Pazar ve görev yan etkileri.

### Önemli Reducer Aksiyonları

**Film:** `ADD_MOVIE`, `DELETE_MOVIE`, `EDIT_MOVIE`, `START_WATCHING_MOVIE`, `CANCEL_WATCHING_MOVIE`, `START_REWATCH_MOVIE`, `CANCEL_REWATCH_MOVIE`, `WATCH_MOVIE`, `UNWATCH_MOVIE`, `UPDATE_HISTORY_RATING`, `SET_MOVIE_COLLECTION`, `SET_MOVIE_PAST_QUEUE`.

**Dizi:** `ADD_SERIES`, `DELETE_SERIES`, `EDIT_SERIES`, `COMPLETE_SERIES`, `ADD_EPISODES`, `RESTORE_EPISODES`, `WATCH_EPISODE`, `UNWATCH_EPISODE`, `DELETE_EPISODE`, `SET_SERIES_PAST_QUEUE`, `RATE_SERIES_BULK` (JSDoc: `AppContext` reducer case), `CLEAR_SERIES_RATINGS`, `CLEAR_SERIES_EPISODE_RATINGS`.

**Katalog:** tür/etiket/koleksiyon CRUD, `IMPORT_DATA`, `IMPORT_LEGACY_DATA`, `MERGE_SHARED_LIST`, `HYDRATE_FROM_IDB`.

**Geçmiş arşivi:** `APPLY_HISTORY_ARCHIVE` (geçmişi kısar, `archivedStats` / `historyArchiveCutoff` / `lastHistoryArchiveAt` yazar), `MARK_HISTORY_ARCHIVE_PROMPT` (arşivlenecek kayıt yokken tekrar hatırlatmayı önler).

**Oyunlaştırma:** `SET_ACHIEVEMENT_PROGRESS`, `SYNC_ACHIEVEMENTS`, `GRANT_XP`, `RESOLVE_DUEL`, `SET_DUEL_ROUNDS`, `UPDATE_AI_HISTORY`.

**Ayarlar:** `SET_THEME`, `SET_NICKNAME`, `TOGGLE_NOTIFICATIONS`, `TOGGLE_SHARE_WATCHED`, `TOGGLE_SHARE_PAST_WATCHED`, `TOGGLE_SPECIFIC_NOTIFICATION`, `UPDATE_ALT_TEMPLATE`, `SET_SHOWCASE`, `RECOVER_IDENTITY`.

**Plan:** `ADD_PLAN_ITEM`, `UPDATE_PLAN_ITEM`, `DELETE_PLAN_ITEM`.

### Önemli Context API'leri

```ts
// Kütüphane
addMovie, editMovie, deleteMovie
addSeries, editSeries, deleteSeries
addEpisodes, restoreEpisodes, deleteEpisode
addGenre, deleteGenre, renameGenre
addReviewTag, deleteReviewTag, renameReviewTag, setTagSentiment
addCollection, deleteCollection, renameCollection

// İzleme
startWatchingMovie, togglePauseWatchingMovie, cancelWatchingMovie
startRewatchingMovie, togglePauseRewatchingMovie, cancelRewatchingMovie
watchMovie, rewatchMovie, unwatchMovie, updateHistoryRating
watchEpisode, canWatchEpisode, unwatchEpisode
rateSeriesBulk, clearSeriesRatings, clearSeriesEpisodeRatings

// Ekonomi
grantXp, grantCoins, grantContractReward
purchaseItem, equipItem, activateItem, consumeEffect
pinContract, rerollMarket, grantItem, recordMarketOutcome

// Sosyal
toggleShareWatched, toggleSharePastWatched
recoverIdentity, adoptNetworkIdentity, updateShowcase

// Senkron
forceCloudUpload, forceCloudDownload, resolveCloudConflict

// Geçmiş arşivi
archiveHistory, isHistoryArchiveOpen, openHistoryArchive, closeHistoryArchive
```

`openHistoryArchive()` / `closeHistoryArchive('snooze' | 'done')` tek modal örneğini yönetir; `HistoryArchiveModal` ve Ayarlar'daki “Geçmişi Arşivle” aynı aksiyonu kullanır. `closeHistoryArchive('snooze')` cihazda otomatik hatırlatmayı kapatır.

### Yerel Durum

- `storageService.ts` yazma kuyruğunu yönetir.
- `localStateV3.ts` varsayılanları ve migrasyonu sağlar.
- `pickStoredStateV3` geçerli durumu seçer.
- Bozuk veri `StorageErrorKind` ile raporlanır.
- `setStorageErrorHandler` ile kullanıcıya gösterilir.

---

## Modül Referansı

`src/lib` altındaki 56 modül (sayı ve tablo `npm run check:docs` ile doğrulanır):

| Modül | Sorumluluk |
|---|---|
| `achievements.ts` | 89 başarım, 339 kademe, kategori/ikon/illüstrasyon |
| `actionBridge.ts` | Dış aksiyon URL şablonları, placeholder çözümleme |
| `appBackup.ts` | Tam yedek oluşturma/okuma, ek veriler, seçici geri yükleme önizleme/birleştirme |
| `appVersion.ts` | `APP_VERSION = '6.5'` |
| `bulkCreditPolicy.ts` | Toplu puanlama kredi politikası: kapsam kredisi, 0 bölüm/süre katkısı, %25 tahmini süre |
| `calibrationEngine.ts` | Düello eşleşme, Elo, anomali tespiti |
| `catalogLogic.ts` | Arama, filtreleme, sıralama |
| `clipboard.ts` | Pano kopyalama (`copyTextToClipboard`) ve fallback |
| `coins.ts` | SineCoin defteri, ödüller, envanter yardımcıları |
| `contractLogic.ts` | Pazar sözleşmesi ilerleme/süre hesabı |
| `contracts.ts` | 67 sözleşme tanımı, metrikler, nadirlik |
| `dnaLogic.ts` | DNA sentezleme algoritması |
| `edgeApi.ts` | `tmdbGet` / `geminiGenerate`; Edge Function proxy çağrıları |
| `featureFlags.ts` | `syncMergeV2`, `historyArchive` gibi özellik bayrakları |
| `filterPresets.ts` | Filmler/Geçmiş isimli filtre ön ayarları (`localStorage`, en fazla 5) |
| `historyArchive.ts` | 365 günlük arşiv oluşturma, yıllık özet, kapsam seçimi, kesim filtresi, epoch ve son normal izleme |
| `historyArchivePrompt.ts` | Arşiv hatırlatmasının cihazda kapatılması/açılması (`localStorage`) |
| `historyMonthlySummary.ts` | Geçmiş zaman çizelgesi için aylık film/bölüm sayıları ve ortalama puan özeti |
| `installPrompt.ts` | PWA kurulum sinyali |
| `levelRewards.ts` | Seviye kilometre taşı ödülleri |
| `libraryLookup.ts` | Kütüphane eşleştirme: mevcut film/dizi durumu ve hızlı ekleme |
| `localStateV3.ts` | V3 varsayılanları, migrasyon, birleştirme |
| `marketItems.ts` | 47 pazar öğesi, yardımcılar |
| `networkAuth.ts` | Ağ oturumu, cihaz, token yardımcıları |
| `notifications.ts` | Web Push ve bildirim izinleri |
| `parsers.ts` | CSV/JSON içe aktarma ayrıştırma |
| `pickerLogic.ts` | “Ne izlesem?” aday filtreleme |
| `plannerLogic.ts` | Plan süre/çakışma hesapları |
| `planPrune.ts` | Eski plan öğelerini temizleme |
| `platformLinks.ts` | Platform linki tanıma/açma |
| `pwaUpdate.ts` | Sürüm kontrolü ve güncelleme |
| `questLogic.ts` | Görev tamamlama değerlendirmesi |
| `quests.ts` | 65 görev tanımı |
| `rankTiers.ts` | 10 rütbe ve SVG amblem |
| `rating.ts` | 0,5 adımlı yuvarlama, standart 5 bant + puanlanmadı (`RATING_BANDS`, `getRatingBand`, renk/isim Geçmiş paletiyle aynı) |
| `reducerActions.ts` | Legacy içe aktarma reducer yardımcıları |
| `renderProbe.ts` | Render sayacı (geliştirme) |
| `rewatch.ts` | 30 gün cooldown (arşiv son normal izleme dahil), önceki izleme puan/not/etiket çözümleme (`resolvePreviousWatch`) |
| `selectorHooks.ts` | Memoize edilmiş seçiciler |
| `selectors.ts` | Film/dizi/geçmiş filtre ve sıralama |
| `shortcuts.ts` | Kısayol tanımı, çakışma, kayıt |
| `sound.ts` | Ses efektleri |
| `statsLogic.ts` | İstatistik hesaplama |
| `storageService.ts` | IndexedDB/localStorage, yazma kuyruğu |
| `supabase.ts` | Supabase istemcisi, önbellek, header'lar |
| `syncContract.ts` | Hash, envelope, revizyon |
| `syncEngine.ts` | Meta-first senkron motoru |
| `syncMerge.ts` | Tombstone ve birleştirme |
| `themeColor.ts` | Aktif temaya göre PWA `theme-color` seçimi (`getThemeColor`) |
| `timingPolicy.ts` | Merkezi zamanlama sabitleri (yerel yazma, bulut senkron, bildirim/ağ yoklaması, önbellek) ve görünürlük yardımcıları |
| `tmdb.ts` | TMDB arama/detay çağrıları (`edgeApi` → `tmdb-proxy`) |
| `utils.ts` | `uid`, normalize, tarih, rating renkleri, log kuyruğu |
| `wrappedLogic.ts` | Wrapped kapsam/dönem anlık görüntüsü (Güncel / Önceden / Tümü), istatistik motoruyla tutarlı toplamlar |
| `xp.ts` | Seviye eğrisi |
| `xpLedger.ts` | XP defteri, idempotency, migrasyon |
| `year.ts` | Yıl normalizasyonu (`normalizeYear`, `normalizeYearFields`; 1800–2200 tam sayı, geçersiz → `''`) |

---

## Sayfa, Bileşen, Hook ve Tutorial Envanteri

### Sayfalar (12)

`HomePage`, `MoviesPage`, `SeriesPage`, `NetworkPage`, `WeeklyPlanPage`, `HistoryPage`, `AchievementsPage`, `MarketPage`, `StatsPage`, `SettingsPage`, `AIPage`, `AcademyPage`.

### Bileşenler (46 TSX + 3 CSS)

**Modallar:** `AbandonModal`, `AddMovieModal`, `AddSeriesModal`, `AgentProfileModal`, `BulkAddModal`, `CalibrationDuelModal`, `ChatHubModal`, `CloudConflictModal`, `ConfirmDialog`, `DnaSynthesizerModal`, `EditMovieModal`, `EditSeriesModal`, `HistoryArchiveModal`, `MediaDetailModal`, `MigrationWizardModal`, `NetworkAuthModal`, `PickModal`, `RatingModal`, `RecommendationModals`, `SeasonCompleteModal`, `SelectiveRestoreModal`, `SendRecommendationModal`, `ShareImportModal`, `ShowcaseEditorModal`, `WrappedModal`.

**Paneller ve diğerleri:** `AchievementToasts`, `AppErrorBoundary`, `CoinGainOverlay`, `CoinPill`, `ConnectionStatusStrip`, `ContractCelebrationOverlay`, `EmptyState`, `ErrorScreen`, `InstallAppCard`, `Layout`, `LevelUpModal`, `MarketArtwork`, `PageHeader`, `PaginationBar`, `QuestBoard`, `ShortcutsPanel`, `TabBar`, `TitleGallery`, `Toasts`, `XpGainOverlay`, `XpLedgerTab`.

**CSS:** `ai-premium.css`, `movies-premium.css`, `network-premium.css`.

### Hook'lar (7)

| Hook | Görev |
|---|---|
| `useVisibleNow` | Sekme görünürlüğü ve canlı tik |
| `useShortcuts` | Global klavye kısayolları |
| `useLazyImageActivator` | Görünür olunca poster yükleme |
| `useInstallSignal` | PWA kurulum sinyali |
| `usePagination` | 50/100 sayfa boyutu, sayfa sınırlama, filtre değişince 1. sayfaya dönüş |
| `useDialogA11y` | Modal erişilebilirliği: Esc ile kapatma, odak tuzağı ve odak geri yükleme |
| `useOnlineStatus` | Tarayıcının çevrimiçi/çevrimdışı durumunu izler |

### Tutorial Bileşenleri

`TutorialCenter`, `TutorialOverlay`, `TutorialPermissionModal`, `Sini` (maskot), `AcademyCompanion`, `texts.ts`.

---

## Supabase Şeması, Fonksiyonları ve SQL Dosyaları

### Tablolar (16)

`profiles`, `app_saves`, `friendships`, `network_logs`, `chat_groups`, `chat_group_members`, `messages`, `recommendations`, `network_accounts`, `network_sessions`, `login_attempts`, `network_devices`, `push_subscriptions`, `network_notification_prefs`, `push_webhook_config`, `push_config`.

### `network_logs`

| Kolon | Tip | Not |
|---|---|---|
| `id` | text | PK |
| `agent_id` | text | FK → `profiles.agent_id`, cascade |
| `action_type` | text | default `'watched'`; `'watched_hidden'` akıştan gizler |
| `item_id` | text | Film/dizi ID |
| `item_type` | text | `movie` / `series` |
| `item_title` | text | Akış başlığı |
| `item_poster` | text | Poster URL |
| `rating` | numeric | Puan |
| `note` | text | İnceleme |
| `genres` | jsonb | Türler |
| `review_tags` | jsonb | Etiketler |
| `is_spoiler` | boolean | default `false` |
| `created_at` | timestamptz | default `now()` |

RLS: select herkese açık; insert/update/delete yalnızca sahibine.

### Fonksiyonlar

`get_request_token`, `get_request_session`, `current_agent_id`, `is_network_device`, `can_write_profile`, `is_group_member`, `is_group_creator`, `protect_profile_trigger`, `verify_message_sender`, `verify_group_deletion`, `generate_recovery_code`, `network_register`, `network_login`, `network_logout`, `network_get_me`, `network_change_password`, `network_claim_device`, `network_touch_device`, `sinevia_delete_account`, `network_delete_account`, `push_dispatch_webhook`, `push_pipeline_status`, `push_self_test`, `sync_get_state`, `sync_get_meta`, `sync_commit`, `notify_poll`.

### RLS

`03_security.sql` içinde **48 politika** tanımlıdır. Temel yaklaşım:

- Profil: herkese açık alanlar okunabilir; yazma yalnızca sahibine.
- Arkadaşlık: taraflar görebilir; istek sahibi/alanı yazabilir.
- Mesaj: grup üyeleri okuyabilir; gönderen doğrulanır.
- Öneri: alıcı ve gönderen erişebilir.
- `app_saves`: yalnızca ilgili agent.
- Push abonelikleri: yalnızca sahibi.

### SQL Dosyaları

**`project/supabase/`**

- `schema.sql` — `schema/` parçalarından üretilen kanonik şema (`npm run schema:build`).
- `config.toml` — proje bağlantısı ve fonksiyonlar için `verify_jwt = false`.
- `schema/01_core.sql` — tablolar.
- `schema/02_functions.sql` — RPC'ler.
- `schema/03_security.sql` — RLS politikaları.
- `schema/04_edge_rate_limit.sql` — `bump_rate_limit` RPC'si ve rate limit tablosu.
- `functions/_shared/cors.ts`, `functions/_shared/rateLimit.ts` — paylaşılan CORS ve hız sınırı yardımcıları.
- `functions/tmdb-proxy/index.ts`, `functions/gemini-proxy/index.ts`, `functions/send-push/index.ts` — Edge Functions.
- `archive/` — eski düzeltme/teşhis script'leri (`duzelt_004.sql`, `fix_ag_hatasi.sql`, `manuel_baglama.sql`, `notify_poll_fix.sql`, `sync_commit_fix.sql`, `sync_get_meta_fix.sql`, `teshis_004.sql`).
- `diagnostics/` — ortam ön kontrolü ve doğrulama (`preflight.sql`, `verify.sql`, `verify_ozet.sql`).
- `ops/` — bakım/temizlik (`cleanup_legacy_archives.sql`, `delete_agent_cleanup.sql`).
- `README.md` — Supabase rehberi.

**`project/sql/`**

- `tarama_boyut.sql` — boyut taraması.
- `onar_xp_senkyon.sql` — XP senkron onarımı.
- `temizlik_teknik_kayit.sql` — teknik kayıt temizliği.

---

## Senkronizasyon Sözleşmesi

Detaylı belge: `project/docs/sync-contract.md`.

### Envelope

```ts
{
  schemaVersion: 3,
  ownerAgentId: 'SNV-xxxx-xxxx' | null,
  revision: number,
  updatedAt: string,
  deviceId: string,
  xpEvents: XpEvent[],
  // ...diğer AppStateV3 alanları
}
```

- `lastCloudSync` ve `aiChatHistory` yereldir; hash'e ve buluta dahil edilmez.
- `lastSyncedHash` cihaz başına tutulur, payload'a girmez.
- `revision` yalnızca sunucunun bildiği değerdir.
- `ownerAgentId` biçimi: `SNV-xxxx-xxxx`.

### Karar Matrisi

| Durum | Karar |
|---|---|
| Bulutta kayıt yok | `baseRevision = 0` ile yerel yükleme |
| Hash aynı | Güncel, işlem yok |
| Yerel temiz + fast-forward mümkün | Buluttan indir |
| Bulut temiz + yerel kirli | Yerelden yükle |
| İkisi de kirli, farklı/unknown cihaz | Çakışma (`both-changed`) |
| İkisi de kirli, aynı cihaz | Daha yeni kazanır |
| Sahip uyuşmazlığı | Çakışma |
| Commit revizyon uyuşmazlığı | Aynı cihazsa tekrar dene, değilse indir/çakışma |
| Ağ hatası | Yeniden denenebilir |

### Hash

- `stableStringify` ile deterministik JSON.
- `fnv1aHash` tabanlı `makeSaveHash`, `makeConflictHash`, `makeContentHash` (JSDoc: `src/lib/syncContract.ts`).
- `sameSaveHash` karşılaştırması.
- `canFastForward` yalnızca kesin büyük revizyonda `true`.
- `nextRevision` atomik artış.

### Birleştirme

- XP defteri `(source, sourceId)` ile tekilleştirilir.
- Farklı tutarlar `adjustment` olarak kaydedilir.
- Tombstone'lar silmeleri taşır; `MAX_TOMBSTONES = 500`.
- `mergeForks` iki dalı birleştirir.

---

## Testler

### Özet

- **55 test dosyası**
- **741 test**
- Tümü geçiyor.

### Kapsam Alanları

| Alan | Örnek Dosyalar |
|---|---|
| Görev mantığı | `quests.test.ts` |
| Senkronizasyon | `syncEngine.test.ts`, `syncMerge.test.ts` |
| Yerel durum | `localStateV3.test.ts`, `appStateContract.test.ts` |
| Reducer | `reducerActions.test.ts` |
| Entegrasyon | `integrationV3.test.ts` |
| Legacy | `legacyArchive.test.ts` |
| Kalibrasyon | `calibrationEngine.test.ts` |
| Rewatch | `rewatch.test.ts` |
| Başarımlar | `achievements.test.ts`, `achievementsCatalog.test.ts` |
| Puanlama & geçmiş arşivi | `historyArchive.test.ts`, `stats.test.ts`, `statsEdge.test.ts` |
| Wrapped | `wrappedLogic.test.ts` |
| Sayfalama | `pagination.test.tsx` |
| DNA | `dna.test.ts` |
| Kısayollar | `shortcuts.test.ts` |
| XP | `xp*.test.ts` |
| Sözleşmeler | `coinsMarket.test.ts` |
| Çakışma modalı | `cloudConflictModal.test.tsx` |
| 5.8 politikaları | `v58Features.test.ts` (puan bantları, yıl, zamanlama, toplu kredi, overlay, filtre ön ayarı, seçici yedek, arşiv epoch/cooldown, DNF otopsisi, çakışma özeti) |

### Not

Test dosyası sayısı ve diğer statik envanterler `npm run check:docs` ile otomatik doğrulanır; toplam test sayısı `npm test` çıktısına göre doğrulanmıştır (`55 dosya / 741 test`). Test eklenip çıkarıldığında bu bölüm ve üstteki “Son doğrulama” satırı birlikte güncellenmelidir. `npm test` standart test komutudur.

---

## Klasör Yapısı

```
project/
├── src/
│   ├── App.tsx                 # Sağlayıcılar, sekmeler, hash routing, kutlama katmanı
│   ├── main.tsx                # React giriş noktası
│   ├── types.ts                # Temel veri tipleri
│   ├── types/
│   │   ├── appState.ts         # AppStateV3, XP, quest, tutorial, settings
│   │   └── sync.ts             # Senkronizasyon tipleri
│   ├── context/
│   │   ├── AppContext.tsx      # Merkezi reducer/state/sync
│   │   ├── QuestContext.tsx
│   │   ├── TutorialContext.tsx
│   │   ├── NetworkAuthContext.tsx
│   │   └── slices.ts
│   ├── pages/                  # 12 sayfa
│   ├── components/             # 46 TSX + 3 CSS
│   ├── lib/                    # 56 modül
│   ├── hooks/                  # 7 hook
│   ├── tutorial/               # Tutorial/Akademi bileşenleri
│   ├── styles/                 # animations.css
│   └── test/                   # 55 test dosyası
├── public/
│   ├── images/
│   ├── sini.svg
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── icon-512-maskable.png
│   ├── apple-touch-icon.png
│   ├── og-image.png
│   ├── push-sw.js
│   └── update-sw.js
├── supabase/
│   ├── schema.sql
│   ├── config.toml
│   ├── schema/
│   │   ├── 01_core.sql
│   │   ├── 02_functions.sql
│   │   ├── 03_security.sql
│   │   └── 04_edge_rate_limit.sql
│   ├── archive/                # eski düzeltme/teşhis SQL'leri (7 dosya)
│   ├── diagnostics/            # preflight, verify, verify_ozet
│   ├── ops/                    # cleanup_legacy_archives, delete_agent_cleanup
│   ├── functions/
│   │   ├── _shared/            # cors.ts, rateLimit.ts
│   │   ├── tmdb-proxy/
│   │   ├── gemini-proxy/
│   │   └── send-push/
│   └── README.md
├── sql/
│   ├── tarama_boyut.sql
│   ├── onar_xp_senkyon.sql
│   └── temizlik_teknik_kayit.sql
├── docs/
│   └── sync-contract.md
├── scripts/
│   ├── build-schema.mjs        # schema/ → schema.sql
│   ├── check-version.mjs       # sürüm tutarlılığı
│   ├── check-docs.mjs          # README envanteri doğrulaması
│   ├── cleanup-supabase-storage.mjs
│   ├── delete-legacy-archives.js
│   ├── dev.mjs                 # sürüm izleme + Vite geliştirme sunucusu
│   ├── push-setup.mjs
│   ├── sync-version.mjs        # sürümü dosyalara senkronize eder (--watch destekli)
│   └── verify.mjs              # tüm doğrulamaları sürüm etiketiyle çalıştırır
├── index.html
├── vite.config.ts
├── tailwind.config.js
├── postcss.config.js
├── eslint.config.js
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── package.json
└── README.md
```

---

## Sorun Giderme ve Notlar

### Akışta Aktivite Görünmüyor

- **Ayarlar → Akış Görünürlüğü** altında “İzlemeleri akışta paylaş” açık mı?
- Geçmiş izleme kayıtları (`isPastWatch`) normal akışa düşmez.
- `network_logs.action_type = 'watched_hidden'` olan kayıtlar gizlenir.
- Supabase bağlantısı yoksa kayıt yerel kuyruğa alınır; bağlantı dönünce gönderilir.
- Sezon/dizi toplu puanlamaları da artık akışa düşer; başlık `(S2 Sezon)` ekli görünebilir.

### Toplu Puanlama Sonrası Bölümler Açılmıyor

- Toplu puanlama yalnızca ilgili sezonun bölümlerini işaretler.
- Sonraki sezonun ilk bölümü, sezon tamamlandığında açılır.
- “Eksikleri Bul” ile silinen bölümler geri getirilebilir.

### Senkronizasyon Çakışması

- `CloudConflictModal` seçeneklerinden biri seçilmelidir.
- Aynı cihazdan gelen çakışmalarda daha yeni taraf otomatik kazanır.
- “Birleştir” XP defterini tekilleştirir; farkları `adjustment` olarak kaydeder.

### AI Çalışmıyor

- `gemini-proxy` Edge Function'ı deploy edildi mi? (`npx supabase functions deploy gemini-proxy --no-verify-jwt`)
- Supabase secret'ı `GEMINI_API_KEY` tanımlı mı? (`npx supabase secrets set ...`)
- TMDB komutları için `tmdb-proxy` deploy edilmeli ve `TMDB_API_KEY` secret'ı tanımlı olmalıdır. İstemcide `VITE_GEMINI_API_KEY` / `VITE_TMDB_API_KEY` aranmaz.
- Kota/anahtar hatası Edge Function yanıtında ve konsolda görünür.

### Geçmiş Arşivi ve Eski Kayıtlar

- Geçmiş listesinde yalnızca son 365 günün ham kayıtları görünür; daha eski kayıtlar yıllık özetlere dönüşür. İstatistik, Wrapped ve başarım sayaçları korunur; film/dizi kütüphanesindeki güncel puan ve notlar silinmez.
- Ham eski kaydın notu/detayı gerekiyorsa arşiv öncesi indirilen JSON yedeği geri yüklenmelidir; arşiv işlemi geri alınamaz.
- Arşivlenmiş bir filmin eski kaydı olmasa bile kütüphanedeki güncel puan korunur ve yeni bir tekrar izleme `firstHistoryId` / `originalRating` üzerinden eski puanı gösterebilir.
- Eski sürümdeki bir cihaz arşivlenmiş kayıtları geri gönderebileceği için tüm cihazlar güncel sürümde olmalıdır.

### Arşiv Penceresi Tekrar Açılıyor

- “Şimdi değil” seçildiğinde otomatik hatırlatma cihazda kapatılır (`sinevia_history_archive_prompt_disabled`); sayfa yenilense de açılmaz.
- Yeniden açmak için **Ayarlar → Geçmiş Arşivi → Hatırlatmayı Aç** kullanılabilir; pencere oradan “Geçmişi Arşivle” ile de açılır.
- Arşivlenecek eski kayıt yoksa pencere açılmaz ve son hatırlatma zamanı güncellenir.

### Bildirim Gelmiyor

- Tarayıcı izni `granted` mi?
- PWA standalone modda mı çalışıyor (özellikle iOS)?
- `VITE_VAPID_PUBLIC_KEY` doğru mu?
- `push_subscriptions` kaydı mevcut mu?

### PWA Güncellenmiyor

- `version.json` erişilebilir mi?
- Service worker `skipWaiting` + `clientsClaim` ile güncellenir.
- Tarayıcıda hard refresh veya uygulamayı kapatıp açmak gerekebilir.

### Testler Başarısız

- `npm install` sonrası `npm test` çalıştırın; tüm doğrulama akışı için `npm run verify` kullanın.
- Sürüm veya README envanteri tutarsızsa `npm run check:version` ve `npm run check:docs` çıktısındaki dosya/satır bilgisini kontrol edin.
- Node.js sürümünün Vite 5 ile uyumlu olduğundan emin olun.
- Ortam değişkenleri testlerde mock'lanır; gerçek anahtar gerekmez.

### Veri Sıfırlama

- Ayarlar → Geliştirici/Test Ayarları → sıfırlama.
- `resetData` tüm yerel durumu temizler; bulut kopyası ayrıca silinmelidir.
- Hesap silme iki aşamalı onay ister.

---

## Lisans

Özel proje. Tüm hakları saklıdır.

Bu README, Sinevia 6.5 kaynak koduna göre hazırlanmıştır. Kod değiştiğinde ilgili bölümlerin güncellenmesi önerilir.
