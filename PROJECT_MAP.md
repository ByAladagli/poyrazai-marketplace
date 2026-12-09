# Proje Haritası (PROJECT_MAP.md)

Bu dosya, **Freelance ve Hizmet Pazaryeri** projesindeki tüm klasörlerin, modüllerin, veritabanı tablolarının, API uçlarının ve frontend ekranlarının canlı haritasıdır.

## Kök Dizin
- `package.json` — Monorepo scriptleri (`dev:api`, `dev:web`, `dev:admin`, `test:api`, `db:migrate`, `db:seed`, `lint`)
- `pnpm-workspace.yaml` — Workspace tanımları (`apps/*`, `packages/*`)
- `docker-compose.yml` — PostgreSQL 16 + Redis 7 altyapısı
- `.env.example` — Ortam değişkenleri şablonu

## Paylaşılan Paketler (`packages/shared/`)
- `src/index.ts` — `UserRole`, `PurchaseModel`, `OrderStatus`, `WorkMode`, `FreelancerLevel`, `Currency`, `ApiResponse`, `PaginatedResponse`

## Backend API (`apps/api/`, Port 4000, Prefix `/api/v1`)
- **Çekirdek & Altyapı**
  - `src/main.ts` & `src/app.module.ts` — Helmet, CORS, Global ValidationPipe, ExceptionFilter, ResponseInterceptor, RolesGuard
  - `src/database/database.service.ts` — PostgreSQL (`pg`) ve sıfır-kurulum PostgreSQL (`PGlite`) sürücüsü + idempotent şema kurulumu
  - `src/database/seed.ts` — Başlangıç verisi (Admin, Örnek Freelancer, Dijital/Fiziksel Kategoriler, Örnek Hizmet İlanı)
  - `src/cache/cache.module.ts` — Redis / In-memory önbellek
  - `src/health/health.module.ts` — `GET /health`
- **Modüller & Veritabanı Şemaları**
  - `src/auth/` — `POST /auth/register`, `login`, `refresh`, `logout`, `GET /auth/me`
  - `src/users/` — `POST /users/me/roles`, `POST/DELETE /users/:id/block`, `DELETE /users/me`, Admin `GET /users`, `PATCH /users/:id/status`
  - `src/profiles/` — `GET /profiles`, `GET /profiles/:username`, `PATCH /profiles/me`
  - `src/categories/` — `GET /categories` (sınırsız ağaç), `GET /categories/:slug`, Admin `POST/PATCH/DELETE`, `POST /categories/:id/attributes`
  - `src/services/` — Hazır hizmet ilanları ve paketleri (`BASIC`/`STANDARD`/`PREMIUM`): `GET /services`, `GET /services/:slug`, `POST /services`, `PATCH /services/:id/moderate`
  - `src/projects/` — Upwork modeli proje & teklif: `GET/POST /projects`, `POST/GET /projects/:id/proposals`, `POST /projects/:id/proposals/:proposalId/accept`
  - `src/requests/` — Armut modeli talep & bölge eşleştirme: `POST /requests`, `GET /requests/matches/me`, `POST /requests/:id/quote`, `POST /requests/:id/matches/:matchId/select`
  - `src/orders/` — 3 modelin birleştiği ortak sipariş state machine: `POST /orders`, `GET /orders/me`, `GET /orders/:id`, `POST /orders/:id/pay`, `deliver`, `revision`, `approve`
  - `src/messaging/` — `POST/GET /messaging/conversations`, `GET/POST /messaging/conversations/:id/messages`
  - `src/finance/` — Değiştirilemez çift taraflı muhasebe defteri (`ledger_accounts`, `ledger_entries`, `payments`): `GET /finance/wallet/me`, Admin `GET /finance/summary`
  - `src/reviews/` — Karşılıklı puanlama ve otomatik profil ortalaması: `POST /reviews`, `GET /reviews/user/:userId`
  - `src/admin/` — `GET /admin/dashboard`
  - `src/disputes/` — Uyuşmazlık açma ve admin iade/hakediş çözümü: `POST /disputes`, `GET /disputes`, `POST /disputes/:id/resolve`
  - `src/companies/` — Firma/Ajans & ekip yönetimi: `POST /companies`, `GET /companies/me`, `POST /companies/:id/members`, `POST/GET /companies/:id/tasks`
  - `src/subscriptions/` — Üyelik paketleri & kuponlar: `GET /subscriptions/plans`, `POST /subscriptions/subscribe`, `POST /subscriptions/coupons`, `validate`
  - `src/cms/` — Blog, bildirimler & AI İş Asistanı: `GET/POST /blog`, `GET /notifications/me`, `POST /ai/parse-intent`
- **Testler (`apps/api/test/`)**
  - `health.spec.ts`, `auth-users-profiles.spec.ts`, `categories.spec.ts`, `marketplace-flows.spec.ts`, `orders-finance-reviews.spec.ts`, `extended-features.spec.ts`

## Ana Web Sitesi & Kullanıcı Panelleri (`apps/web/`, Port 3000)
- `src/lib/api.ts` — API istemcisi ve JWT token yönetimi
- `src/components/Navbar.tsx` & `Footer.tsx`
- `src/app/page.tsx` — Ana sayfa (Arama, 3 model seçici, dinamik kategoriler, öne çıkan hizmetler)
- `src/app/giris/page.tsx` & `src/app/kayit/page.tsx` — Giriş ve çift rollü kayıt
- `src/app/hizmetler/[slug]/page.tsx` — Paket karşılaştırma & Escrow ödemeli sipariş
- `src/app/projeler/page.tsx` — Açık projeler ve teklif verme
- `src/app/mesajlar/page.tsx` — Mesajlaşma ve Platform Dışı Ödeme Kalkanı uyarısı
- `src/app/uzmanlar/[username]/page.tsx` — Uzman vitrini
- `src/app/firma/page.tsx` — Firma/Ajans ekip yönetimi paneli
- `src/app/musteri/page.tsx` — Müşteri Paneli (Siparişlerim, Proje Aç, Hizmet Talebi Oluştur)
- `src/app/freelancer/page.tsx` — Uzman Paneli (Cüzdan/Hakediş, Hizmet İlanı Aç, Sipariş Teslim Et)

## Bağımsız Admin Paneli (`apps/admin/`, Port 3001)
- `src/app/page.tsx` — Admin girişi, KPI dashboard, kategori oluşturma, ilan moderasyonu, uyuşmazlık/iade çözümü ve kullanıcı yönetimi

## Tamamlanan Aşamalar
- [x] Aşama 1: Monorepo, veritabanı, cache, hata yönetimi ve test altyapısı
- [x] Aşama 2: Kullanıcı, kimlik (JWT + Refresh), çoklu rol ve profil sistemi
- [x] Aşama 3: Dinamik kategori ve alt kategori sistemi
- [x] Aşama 4-6: Hizmet ilanı, proje/teklif ve hizmet talep/eşleştirme sistemleri
- [x] Aşama 7-8: Ortak sipariş state machine ve mesajlaşma
- [x] Aşama 9-10: Çift taraflı finans defteri (ledger), cüzdan, komisyon ve değerlendirme
- [x] Aşama 11-15 (Çekirdek): Ana web sitesi, Müşteri & Freelancer panelleri, Bağımsız Admin paneli
