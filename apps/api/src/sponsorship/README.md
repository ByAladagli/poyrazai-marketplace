# Sponsorlu profil vitrini
Bu rota platformun kendi reklam satışına aittir. Sipariş, freelancer ödemesi, komisyon, cüzdan veya pazaryeri alt üye işyeri eklemez. Tutar ve süre site sahibinin belirlediği yapılandırmadan alınır. Tutar/tarih/callback parametreleri istemciden satın alma kanıtı olarak kabul edilmez.

- GET /api/v1/sponsorship/placements: yalnız yayındaki, satın alımı doğrulanmış ve süresi devam eden sağlayıcı profilleri.
- GET /api/v1/sponsorship/me (Bearer): uygunluk, kuruş cinsinden ücret, süre, durum ve zaman aralığı.
- POST /api/v1/sponsorship/checkout (Bearer): requestId UUID; canlıysa acceptedTermsRevision ile güncel yayın onayı ve fatura verileri yalnız sağlayıcıya iletilir, vitrin tablosuna yazılmaz.
- POST /api/v1/sponsorship/callback/:id: Checkout Form dönüşü, token hash ve iyzico Retrieve teyidi; site paneline 303.
- POST /api/v1/sponsorship/webhook: iyzico Checkout Form HPP bildirimleri için X-IYZ-SIGNATURE-V3 ve ayrıca imzalı Retrieve; tarayıcı geri dönmese de çalışır. Bu adres iyzico işyeri panelinde ayrıca tanımlanır.

Ayar yoksa yeni ödeme kapalıdır. Ayarlanacak çevre değişkenleri:
- SPONSORSHIP_MODE=iyzico-sandbox veya iyzico-live. Sandbox hiçbir şekilde NODE_ENV=production altında çalışmaz.
- SPONSORSHIP_PRICE_KURUS ve SPONSORSHIP_DURATION_DAYS: onaylanmış ücret ve süre.
- SPONSORSHIP_IYZICO_API_KEY ve SPONSORSHIP_IYZICO_SECRET_KEY: sunucuya gizli olarak verilecek uygun ortama ait anahtarlar.
- SPONSORSHIP_CALLBACK_BASE: HTTPS API adresi, /api/v1/sponsorship/callback/ ile bitecek.
- WEB_URL: HTTPS sitenin adresi.
- SPONSORSHIP_SANDBOX_BUYER_JSON: yalnız sandbox .test uzantılı e-posta ve fatura alanlarını içeren test verisi.
- SPONSORSHIP_LIVE_CONTRACT_APPROVED=1: yalnız üretimde ve sözleşme, tutar/süre, uygulanacak müşteri koşulları ve güvenli fatura akışı site sahibi tarafından onaylandıktan sonra.

SPONSORSHIP_APPROVED_LEGAL_REVISION, yeni canlı ücret almadan önce onaylanmış ve yayımlanmış CMS içeriğinin sürümü olmalıdır. Zorunlu yasal metinlerden biri veya şirket bilgileri eksikse yeni ödeme alınmaz; önceki işlemlerin sağlayıcı teyidi sürer.

Canlı CF sağlayıcısı bu değişiklik kapsamında açılmaz. Canlı ödeme formunu açmadan önce UI fatura akışının, sandbox hesaplı CF ve HPP bildirimlerinin, iade/ters ibraz ve finans operasyonunun doğrulanması gerekir. Testler gerçek POS işlemi yapmaz; gerçek HTTP rotaları, PGlite ve imzalı sahte sağlayıcı yanıtları kullanır.

iyzico dokümanları: https://docs.iyzico.com/en/payment-methods/checkoutform/cf-implementation/cf-initialize ; https://docs.iyzico.com/en/payment-methods/checkoutform/cf-implementation/cf-retrieve ; https://docs.iyzico.com/en/advanced/webhook
