# PoyrazAI — Çok Kategorili Freelance & Hizmet Pazaryeri Platformu

Modern **freelance, proje bazlı ve yerel/dijital hizmet pazaryeri** monorepo altyapısı (Fiverr + Upwork + Bionluk + Armut modellerini tek platformda birleştiren tam yığın mimari).

Canlı Demo: **[poyrazai.com](https://poyrazai.com)**

---

## Mimari Genel Bakış

Proje `pnpm` workspace monorepo yapısında geliştirilmiştir:

- **`apps/api` (Backend API — NestJS, Port `4000`, Prefix `/api/v1`)**
  - JWT + Refresh Token kimlik doğrulama, çoklu rol ve profil yönetimi (`CUSTOMER`, `FREELANCER`, `ADMIN`)
  - 3 iş modeli tek çekirdekte: Hazır Hizmet İlanları & Paketler (`BASIC`/`STANDARD`/`PREMIUM`), Proje & Teklif Sistemi, Hizmet Talebi & Bölge Eşleştirme
  - Ortak Sipariş State Machine, Uyuşmazlık/İade (Dispute) Çözümü, Mesajlaşma
  - Değiştirilemez Çift Taraflı Muhasebe Defteri (`ledger_accounts`, `ledger_entries`), Cüzdan & Komisyon
  - Firma/Ajans ekip yönetimi, Üyelik paketleri & kuponlar, CMS/Blog ve AI İş Asistanı (`/ai/parse-intent`)
  - PostgreSQL (`pg` / sıfır-kurulum `PGlite`) + Redis önbellek
- **`apps/web` (Ana Web Sitesi & Kullanıcı Panelleri — Next.js, Port `3000`)**
  - Ana sayfa, hizmet vitrinleri, uzman profilleri, açık projeler, mesajlaşma, Müşteri Paneli, Uzman Paneli, Ajans/Firma Paneli
- **`apps/admin` (Bağımsız Yönetim Paneli — Next.js, Port `3001`)**
  - KPI dashboard, dinamik kategori ağacı, ilan moderasyonu, uyuşmazlık/iade çözümü ve kullanıcı yönetimi
- **`packages/shared`**
  - Paylaşılan TypeScript tipleri, enum'lar ve API sözleşmeleri

Detaylı modül ve uç nokta haritası için [PROJECT_MAP.md](./PROJECT_MAP.md) dosyasına göz atabilirsiniz.

---

## Kurulum ve Yerel Çalıştırma

### Gereksinimler
- Node.js `>= 20.0.0`
- `pnpm >= 9.0.0`
- Docker (PostgreSQL 16 + Redis 7 için opsiyonel)

### Adımlar

```bash
# 1. Bağımlılıkları yükleyin
pnpm install

# 2. Ortam değişkenlerini hazırlayın
cp .env.example .env

# 3. Altyapıyı başlatın (PostgreSQL + Redis)
docker compose up -d

# 4. Veritabanı şemasını ve örnek veriyi yükleyin
pnpm db:migrate
pnpm db:seed

# 5. Geliştirme sunucularını başlatın
pnpm dev:api
pnpm dev:web
pnpm dev:admin
```

---

## Geliştirici & Özel Yazılım Hizmetleri

Bu proje **[Mehmet Hilmi Özkan](https://mehmethilmiozkan.com/tr)** tarafından geliştirilmiştir.

Benzer ölçeklenebilir **pazaryeri (marketplace), SaaS, özel web yazılımı, mobil uygulama, otomasyon veya iGaming** projeleri için mimari danışmanlık ve anahtar teslim geliştirme hizmeti almak isterseniz:

- Web Sitesi: **[https://mehmethilmiozkan.com/tr](https://mehmethilmiozkan.com/tr)**
- Hizmetler: **[https://mehmethilmiozkan.com/tr/hizmetler](https://mehmethilmiozkan.com/tr/hizmetler)**
- Proje Teklifi Al: **[https://mehmethilmiozkan.com/tr/proje-teklifi](https://mehmethilmiozkan.com/tr/proje-teklifi)**
- Ücretsiz Web Güvenlik & SEO Araçları: **[https://mehmethilmiozkan.com/tr/araclar](https://mehmethilmiozkan.com/tr/araclar)**

---

## Hizmet pazaryeri sitesi yaptırmak isteyenler için

Müşterinin iş talebi açtığı, ustanın veya freelancer’ın teklif verdiği bir hizmet pazaryeri sitesi için PoyrazAI bir proje örneği. Ürün satışı yapılan bir mağaza değil; iş ilanı, hizmet teklifi ve müşteriyle hizmet sağlayıcısını buluşturma üzerine kurulu. [Özel yazılım projesi için teklif](https://mehmethilmiozkan.com/tr/proje-teklifi) sayfasına bakabilirsiniz.
