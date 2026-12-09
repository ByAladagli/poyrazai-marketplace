# PoyrazAI müşteri devri ve iyzico hazırlığı

## Site sahibinin adımları
1. Yönetim panelinde marka ve logo, ticari unvan, merkez adresi, telefon, e-posta, KEP ve işletme türüne göre MERSİS/vergi bilgilerini girin. Gerekiyorsa tescilli marka, oda ve lisans bilgilerini ekleyin. Gerçek olmayan bilgiler veya örnek şirket bilgileri yayımlanmaz.
2. Hakkımızda, İletişim, Gizlilik, KVKK Aydınlatması, Çerez Politikası, Kullanım Koşulları, Ön Bilgilendirme, Mesafeli Satış, Teslimat ve İade/Cayma metinlerini kendi iş modelinize uygun hazırlatın. Yönetim panelinden önizleyip yayımlayın. Yazılım sağlayıcısının kendi kimliği veya IBAN'ı kullanılmaz.
3. Gerçek hizmetleri, TRY fiyatlarını, teslim sürelerini ve iade koşullarını gösterin. İletişim ve yasal sayfalar ana sayfadan erişilebilir, ödeme başlangıcı HTTPS olmalıdır. Ödeme markalarına yalnızca resmi varlıklar ve kullanma yetkisiyle yer verin.
4. Başvuruyu sitenin gerçek işletmecisi kendi adına yapar; iyzico'nun istediği şirket ve banka belgelerini kendisi iletir. Başvuru/sözleşme/IBAN doğrulaması yazılımcının adına yapılmaz. API secret sohbet, e-posta, web paneli veya mobil uygulamaya kopyalanmaz; sunucunun gizli ayar alanına girilir.

## Hangi iyzico ürünü?
- İşletmecinin **kendi** hizmetleri için Sanal POS.
- PoyrazAI üzerinden bağımsız freelancer/firma hizmetine ödeme ve hakediş dağıtılacaksa **iyzico Pazaryeri**. Her satıcı için iyzico alt üye kaydı, sepet kalemi için alt üye anahtarı ve dağıtılan tutar, ardından teslim sonrası sağlayıcı onayı gerekir. Sıradan POS açarak satıcı hakedişi dağıtmayın.
- Ücretli, yenilenen abonelik için iyzico Abonelik ayrı ürün ve kapsam. Pazaryeri POS açılması abonelik açıldığı anlamına gelmez.
- İzinli canlı kurulum gerçek sağlayıcı ve müşteri onayından sonra yapılır. Önce sandbox, ayrı anahtarlar ve sabit sağlayıcı adresi. Kart bilgisi sitede toplanmaz. Ödeme yalnızca sağlayıcıdan sonuç sorgulandıktan; imza, doğru sepet/tutar/para birimi, risk ve tekrar kontrolleri geçtikten sonra işlenir.
- Onaylı ve sürümlü ön bilgilendirme ve sözleşme metnini ödeme öncesinde kullanıcıya gösterin, kabul kaydını siparişle ilişkilendirin. Doğrulanmamış eski simülasyon kayıtlarının gerçek ödemeyle karışmaması gerekir.

## Kaynaklar
- [iyzico Sanal POS ve başvuru](https://www.iyzico.com/isim-icin/sanal-pos)
- [iyzico Pazaryeri](https://docs.iyzico.com/urunler/pazaryeri/pazaryeri-entegrasyonu)
- [iyzico Sandbox ve canlı](https://docs.iyzico.com/on-hazirliklar/live-vs-sandbox)
- [iyzico Abonelik](https://docs.iyzico.com/urunler/abonelik/abonelik-entegrasyonu)
- [Ticaret Bakanlığı: Mesafeli Sözleşmeler](https://tuketici.ticaret.gov.tr/yayinlar/tuketici-bilgi-rehberi/mesafeli-sozlesmeler-hakkinda-bilgilendirme)
- [KVKK Aydınlatma Yükümlülüğü](https://www.kvkk.gov.tr/Icerik/2033/Aydinlatma-Yukumlulugu-)
