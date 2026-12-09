export const SITE_PAGES = {
  'hakkimizda': 'Hakkımızda',
  'iletisim': 'İletişim',
  'gizlilik-politikasi': 'Gizlilik Politikası',
  'kvkk-aydinlatma-metni': 'KVKK Aydınlatma Metni',
  'cerez-politikasi': 'Çerez Politikası',
  'kullanim-kosullari': 'Kullanım Koşulları',
  'mesafeli-satis-sozlesmesi': 'Mesafeli Satış Sözleşmesi',
  'on-bilgilendirme-formu': 'Ön Bilgilendirme Formu',
  'teslimat-ve-iade': 'Teslimat, İptal ve İade Koşulları',
  'yardim': 'Yardım Merkezi ve SSS',
} as const;
export type SitePageKey = keyof typeof SITE_PAGES;
export const SITE_PAGE_KEYS = Object.keys(SITE_PAGES) as SitePageKey[];

export const COMPANY_FIELDS = {
  legalName: 'Ticari unvan',
  taxOffice: 'Vergi dairesi',
  taxNumber: 'Vergi kimlik numarası (VKN)',
  mersisNumber: 'MERSİS numarası',
  tradeRegistry: 'Ticaret sicili numarası',
  tradeChamber: 'Bağlı oda',
  businessLicense: 'Lisans / yetki / ilgili mevzuat bilgisi',
  address: 'Açık iş adresi',
  kep: 'KEP adresi',
  email: 'İletişim e-postası',
  phone: 'Telefon',
  supportHours: 'Destek saatleri',
  siteUrl: 'Web adresi',
} as const;
export type CompanyField = keyof typeof COMPANY_FIELDS;
export interface SitePageContent { title: string; label: string; body: string; }
export interface SiteContent {
  brandName: string;
  brandDescription: string;
  logoData: string;
  footerNote: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  heroSearchButton: string;
  company: Record<CompanyField, string>;
  pages: Record<SitePageKey, SitePageContent>;
}
export interface PublicSiteContent { revision: number; publishedAt: string | null; content: SiteContent; }
export interface SiteContentEditorState extends PublicSiteContent { publishedRevision: number | null; published: boolean; }

const page = (key: SitePageKey, label: string, body: string): SitePageContent => ({
  title: SITE_PAGES[key], label, body,
});
export const DEFAULT_SITE_CONTENT: SiteContent = {
  brandName: 'PoyrazAI',
  brandDescription: 'Hazır hizmet paketleri, proje teklifleri ve yerel hizmet taleplerini bir araya getiren hizmet pazaryeri.',
  logoData: '',
  footerNote: 'Tüm hakları saklıdır.',
  heroBadge: '', heroTitle: '', heroSubtitle: '', heroSearchButton: '',
  company: {
    legalName: '', taxOffice: '', taxNumber: '', mersisNumber: '', tradeRegistry: '',
    tradeChamber: '', businessLicense: '', address: '', kep: '', email: '',
    phone: '', supportHours: '', siteUrl: '',
  },
  pages: {
    hakkimizda: page('hakkimizda', 'Kurumsal', 'Hazır dijital hizmetleri, proje bazlı uzman tekliflerini ve bölgeye göre yerel hizmet taleplerini aynı platformda buluşturuyoruz.'),
    iletisim: page('iletisim', 'Kurumsal', ''),
    'gizlilik-politikasi': page('gizlilik-politikasi', 'Yasal', ''),
    'kvkk-aydinlatma-metni': page('kvkk-aydinlatma-metni', 'Yasal', ''),
    'cerez-politikasi': page('cerez-politikasi', 'Yasal', ''),
    'kullanim-kosullari': page('kullanim-kosullari', 'Yasal', ''),
    'mesafeli-satis-sozlesmesi': page('mesafeli-satis-sozlesmesi', 'Yasal', ''),
    'on-bilgilendirme-formu': page('on-bilgilendirme-formu', 'Yasal', ''),
    'teslimat-ve-iade': page('teslimat-ve-iade', 'Yasal', ''),
    yardim: page('yardim', 'Destek', '## Hem müşteri hem hizmet veren olmak için ikinci hesap açmalı mıyım?\nHayır. Aynı hesapla müşteri ve hizmet veren özelliklerini kullanabilirsiniz.\n\n## Yerel hizmetlerde eşleşme nasıl çalışır?\nŞehir ve ilçe bilgisine göre bölgenizdeki hizmet verenler değerlendirilir.'),
  },
};
