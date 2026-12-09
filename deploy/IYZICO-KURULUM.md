# PoyrazAI · iyzico ödeme kurulum kapısı

## Canlıya çıkmadan önce

- Bu uygulama bağımsız satıcılara ödeme dağıtan **pazaryeridir**. Sitenin sahibi kendi tüzel kişi/şahıs işletmesi adına iyzico **Pazaryeri** hesabı açar ve onay alır. Tek satıcılı Sanal POS bu iş modelinde satıcı hakedişinin yerine kullanılamaz.
- Ödeme varsayılan olarak kapalıdır. Sipariş oluşturmak para çekmez. Sağlayıcı bağlı değilken gerçek tahsilat, cüzdan çekimi, ücretli abonelik, simüle iade/hakediş çalışmaz. Eski test bakiyeleri ödenecek bakiye değildir; canlıdan önce muhasebe incelemesi gerekir.
- Kart bilgileri bu projeye girilmez, yalnızca iyzico'nun barındırdığı Checkout Form'a gider. Site sahibi canlı API anahtarını ve şifreyi e-posta, sohbet veya admin metin editörüne yazmaz; yetkili işletim ortamının gizli değişkenleri kullanılır.
- Satıcıların iyzico'da tipine uygun alt üye kaydı/KYC/onayı tamamlanır. Eşleştirme satıcı hesabı bazındadır; satıcısız veya eşleşmemiş ödeme başlatılmaz. Her sepet kalemi için doğru alt üye anahtarı ve net satıcı tutarı gönderilir.
- Test ve canlı verileri ayrı altyapılarda tutulur. Site sahibinin gerçek unvanı, iletişim bilgileri ve onaylı metinleri yayımlanır. İyzico sözleşmesi/başvuru koşullarıyla birlikte ödeme, iade ve iptal süreçleri insan tarafından onaylanır.
- Canlıya geçiş kilitlidir; satıcı onboarding yönetim ekranı, sağlayıcı kalem onayı/hakediş ve iade, webhook/yeniden sorgulama, mutabakat, mevcut simüle kayıtların tasnifi ve ödeme öncesi sözleşme sürüm kaydı canlı tahsilattan önce tamamlanmalıdır. Bunlar tamamlanmış ya da gerçek sağlayıcı hesabıyla doğrulanmış değildir.

## Tek ortam dosyasıyla ayrı sandbox

1. Bu projeyi **yalnızca izole staging** kopyasında, sentetik kullanıcılar ve ayrı veritabanı ile kurun. Canlı proje veya müşteri verisiyle test etmeyin.
2. iyzico sandbox panelindeki **Pazaryeri** API anahtarlarını staging API'nin .env dosyasına girin. Ayar şablonu kök .env.example dosyasındadır. Bu dosyayı kaynak yedeklerine dahil etmeyin.
3. Ayarlanacak değerler: `NODE_ENV=development`, `PAYMENT_MODE=iyzico-sandbox`, `WEB_URL` (staging HTTPS), `IYZICO_SANDBOX_API_KEY`, `IYZICO_SANDBOX_SECRET_KEY`, `IYZICO_SANDBOX_CALLBACK_BASE` (HTTPS, sonu `/api/v1/orders/payment-callback/`), `IYZICO_SANDBOX_BUYER_ID` (staging UUID), `IYZICO_SANDBOX_BUYER_JSON` (iyzico test kişisi, `.test` e-posta), `IYZICO_SANDBOX_SUBMERCHANTS_JSON` (staging satıcı UUID → sağlayıcı sandbox alt üye anahtarı).
4. API'yi yeniden başlatın. Test alıcısı sipariş oluşturur. Müşteri paneli, uygun hesabın bekleyen siparişinde yalnızca **iyzico test ödemesi** düğmesini gösterir. Barındırılan formda yalnızca iyzico test kartını kullanın. Dönüşte tarayıcı sonuç bilgisine güvenilmez: token eşleştirilir; API, iyzico'dan sonucu tekrar sorgular; yanıt imzası, tutar, sepet, para birimi ve fraud kontrolü doğrulanır. Sandbox sonucu gerçek siparişi ilerletmez, deftere veya cüzdana yazılmaz.
5. `pnpm --filter @marketplace/api test` yalnızca kendi test ortamında `test-simulation` kullanır; bu mod üretimde çalışmaz ve iyzico çağrısı yapmaz.

## Resmî kaynaklar

- [Pazaryeri ödeme ve alt üye payı](https://docs.iyzico.com/en/products/marketplace/marketplace-implementation/online-payment)
- [Checkout Form başlatma](https://docs.iyzico.com/en/payment-methods/checkoutform/cf-implementation/cf-initialize)
- [Checkout Form sonuç sorgusu](https://docs.iyzico.com/en/payment-methods/checkoutform/cf-implementation/cf-retrieve)
- [Yanıt imza doğrulaması](https://docs.iyzico.com/ek-servisler/imza-yanitinin-dogrulanmasi)
- [Satıcı kalem onayı](https://docs.iyzico.com/en/products/marketplace/marketplace-implementation/approval)
