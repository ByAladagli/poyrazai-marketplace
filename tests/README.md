# Yerel talep tarayıcı regresyonu

`local-request-browser.py`, 390 px müşteri ekranı ve 1440 px uzman ekranını test eder. Yalnız localhost (web 3000, API 4000) kabul eder. Boş, ayrı PGlite test veritabanı ve sentetik seed hesaplarıyla çalıştır; canlı veriyi kullanma.

```sh
pnpm install --frozen-lockfile
pnpm --filter @marketplace/shared build
pnpm --filter @marketplace/api build
export PGLITE_DATA_DIR="$(mktemp -d)/data"
unset DATABASE_URL
node apps/api/dist/database/seed.js
# Aynı PGLITE_DATA_DIR ile API'yi ve başka bir terminalde web'i başlat.
pnpm --filter @marketplace/api start
pnpm --filter @marketplace/web dev
```

Python ortamında Playwright ve Chromium kurulu olmalı. İsteğe bağlı `CHROME_BIN`. Şu environment değişkenlerine yalnız seed hesaplarını ver: `TEST_CUSTOMER`, `TEST_CUSTOMER_PASSWORD`, `TEST_PROVIDER`, `TEST_PROVIDER_PASSWORD`, `TEST_SECOND_PROVIDER`, `TEST_SECOND_PROVIDER_PASSWORD`. Ardından `python tests/local-request-browser.py`. Test ödeme veya e-posta göndermez.

Regresyon: anonim taslak → giriş → kategori/ilçe → tek talep → iki fiyat ve teslim süresi → dış adrese yönlendirme reddi.
