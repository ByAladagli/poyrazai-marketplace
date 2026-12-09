'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch, getToken } from './api';

export type LocaleCode = 'tr' | 'en' | 'de' | 'ar';
export type CurrencyCode = 'TRY' | 'USD' | 'EUR';

const LOCALE_MAP: Record<LocaleCode, string> = {
  tr: 'tr-TR',
  en: 'en-US',
  de: 'de-DE',
  ar: 'ar-SA',
};

const DICT: Record<
  LocaleCode,
  {
    navExplore: string;
    navProjects: string;
    navBlog: string;
    navMessages: string;
    navCompany: string;
    navLogin: string;
    navRegister: string;
    navSell: string;
    navCustomerPanel: string;
    navProviderPanel: string;
    heroBadge: string;
    heroTitlePrefix: string;
    heroTitleHighlight: string;
    heroTitleSuffix: string;
    heroSubtitle: string;
    modeService: string;
    modeProject: string;
    modeRequest: string;
    searchBtn: string;
    aiBtn: string;
    catsTitle: string;
    servicesTitle: string;
    providersTitle: string;
    projectsTitle: string;
    startingAt: string;
    viewProfile: string;
    buySecure: string;
    dashOrders: string;
    dashMyProjects: string;
    dashMyRequests: string;
    dashFavorites: string;
    dashProfile: string;
    dashWalletAvail: string;
    dashWalletPending: string;
    dashWalletTotal: string;
    dashMyServices: string;
    dashConversations: string;
    dashSend: string;
    dashCompanyTitle: string;
    authLoginTitle: string;
    authRegisterTitle: string;
    authForgotLink: string;
    btnSave: string;
    btnApprove: string;
    btnDeliver: string;
  }
> = {
  tr: {
    navExplore: 'Kategoriler & Hizmetler',
    navProjects: 'Projeler',
    navBlog: 'Blog',
    navMessages: 'Mesajlar',
    navCompany: 'Firma',
    navLogin: 'Giriş Yap',
    navRegister: 'Kayıt Ol',
    navSell: 'Hizmet Sat',
    navCustomerPanel: 'Müşteri Paneli',
    navProviderPanel: 'Uzman Paneli',
    heroBadge: 'PoyrazAI • Hazır Hizmet + İhale + Yerel Usta Ağı',
    heroTitlePrefix: 'Doğru uzmanı bulun,',
    heroTitleHighlight: 'güvenle',
    heroTitleSuffix: 'işinizi teslim alın.',
    heroSubtitle:
      'Sabit fiyatlı hazır hizmet paketleri, proje teklif ihaleleri ve konum bazlı yerel usta talepleri tek bir sipariş altyapısında.',
    modeService: 'Hazır Hizmet Al',
    modeProject: 'Proje Aç & Teklif Topla',
    modeRequest: 'Yerel Usta Çağır',
    searchBtn: 'Hizmet Ara',
    aiBtn: 'AI ile Çözümle',
    catsTitle: 'Dijital ve Yerel Hizmet Kategorileri',
    servicesTitle: 'Hazır Hizmet Paketleri',
    providersTitle: 'Doğrulanmış Uzman ve İşveren Kartları',
    projectsTitle: 'Teklif Bekleyen Açık Projeler',
    startingAt: 'Başlangıç',
    viewProfile: 'Profili Gör',
    buySecure: 'Sipariş Oluştur',
    dashOrders: 'Siparişler',
    dashMyProjects: 'Projelerim',
    dashMyRequests: 'Taleplerim',
    dashFavorites: 'Favoriler',
    dashProfile: 'Profil Kartım',
    dashWalletAvail: 'Kullanılabilir Bakiye',
    dashWalletPending: 'Bekleyen Hakediş',
    dashWalletTotal: 'Toplam Net Kazanç',
    dashMyServices: 'Hizmet İlanlarım',
    dashConversations: 'Konuşmalar',
    dashSend: 'Gönder',
    dashCompanyTitle: 'Firma ve Ajans Paneli',
    authLoginTitle: 'Hesabınıza Giriş Yapın',
    authRegisterTitle: 'Yeni Hesap Oluşturun',
    authForgotLink: 'Şifremi Unuttum',
    btnSave: 'Kaydet',
    btnApprove: 'Onayla',
    btnDeliver: 'Teslim Et',
  },
  en: {
    navExplore: 'Categories & Services',
    navProjects: 'Projects',
    navBlog: 'Blog',
    navMessages: 'Messages',
    navCompany: 'Agency',
    navLogin: 'Sign In',
    navRegister: 'Sign Up',
    navSell: 'Sell Services',
    navCustomerPanel: 'Client Panel',
    navProviderPanel: 'Provider Panel',
    heroBadge: 'PoyrazAI • Services + Bidding + Local Pros',
    heroTitlePrefix: 'Find the right expert,',
    heroTitleHighlight: 'safely',
    heroTitleSuffix: 'get your work delivered.',
    heroSubtitle:
      'Fixed-price service packages, project bidding, and location-based local service requests in one order system.',
    modeService: 'Buy Service',
    modeProject: 'Post a Project',
    modeRequest: 'Request Local Pro',
    searchBtn: 'Search Services',
    aiBtn: 'Analyze with AI',
    catsTitle: 'Digital & Local Service Categories',
    servicesTitle: 'Ready Service Packages',
    providersTitle: 'Verified Expert & Client Cards',
    projectsTitle: 'Open Projects Seeking Proposals',
    startingAt: 'Starting at',
    viewProfile: 'View Profile',
    buySecure: 'Create an Order',
    dashOrders: 'Orders',
    dashMyProjects: 'My Projects',
    dashMyRequests: 'My Requests',
    dashFavorites: 'Favorites',
    dashProfile: 'Profile Card',
    dashWalletAvail: 'Available Balance',
    dashWalletPending: 'Pending Earnings',
    dashWalletTotal: 'Total Net Earnings',
    dashMyServices: 'My Services',
    dashConversations: 'Conversations',
    dashSend: 'Send',
    dashCompanyTitle: 'Company & Agency Panel',
    authLoginTitle: 'Sign In to Your Account',
    authRegisterTitle: 'Create Your Account',
    authForgotLink: 'Forgot Password',
    btnSave: 'Save',
    btnApprove: 'Approve',
    btnDeliver: 'Deliver',
  },
  de: {
    navExplore: 'Kategorien & Services',
    navProjects: 'Projekte',
    navBlog: 'Blog',
    navMessages: 'Nachrichten',
    navCompany: 'Agentur',
    navLogin: 'Anmelden',
    navRegister: 'Registrieren',
    navSell: 'Anbieten',
    navCustomerPanel: 'Kundenbereich',
    navProviderPanel: 'Expertenbereich',
    heroBadge: 'PoyrazAI • Pakete + Ausschreibungen + Lokale Profis',
    heroTitlePrefix: 'Finden Sie den Experten,',
    heroTitleHighlight: 'sicher',
    heroTitleSuffix: 'und termingerecht.',
    heroSubtitle:
      'Festpreis-Dienstleistungspakete, Projektausschreibungen und lokale Serviceanfragen auf einer sicheren Treuhand-Plattform.',
    modeService: 'Service kaufen',
    modeProject: 'Projekt starten',
    modeRequest: 'Profi anfragen',
    searchBtn: 'Suchen',
    aiBtn: 'Mit KI analysieren',
    catsTitle: 'Digitale & Lokale Kategorien',
    servicesTitle: 'Fertige Servicepakete',
    providersTitle: 'Verifizierte Experten- & Firmenkarten',
    projectsTitle: 'Offene Projekte',
    startingAt: 'Ab',
    viewProfile: 'Profil ansehen',
    buySecure: 'Sicher mit Treuhand kaufen',
    dashOrders: 'Bestellungen',
    dashMyProjects: 'Meine Projekte',
    dashMyRequests: 'Meine Anfragen',
    dashFavorites: 'Favoriten',
    dashProfile: 'Profilkarte',
    dashWalletAvail: 'Verfügbares Guthaben',
    dashWalletPending: 'Ausstehend',
    dashWalletTotal: 'Gesamtverdienst',
    dashMyServices: 'Meine Services',
    dashConversations: 'Unterhaltungen',
    dashSend: 'Senden',
    dashCompanyTitle: 'Firmen- & Agenturbereich',
    authLoginTitle: 'Bei Ihrem Konto anmelden',
    authRegisterTitle: 'Neues Konto erstellen',
    authForgotLink: 'Passwort vergessen',
    btnSave: 'Speichern',
    btnApprove: 'Genehmigen',
    btnDeliver: 'Liefern',
  },
  ar: {
    navExplore: 'الفئات والخدمات',
    navProjects: 'المشاريع',
    navBlog: 'المدونة',
    navMessages: 'الرسائل',
    navCompany: 'الشركات',
    navLogin: 'تسجيل الدخول',
    navRegister: 'إنشاء حساب',
    navSell: 'قدّم خدمة',
    navCustomerPanel: 'لوحة العميل',
    navProviderPanel: 'لوحة الخبير',
    heroBadge: 'PoyrazAI • خدمات جاهزة + مناقصات + خبراء محليون',
    heroTitlePrefix: 'اعثر على الخبير المناسب،',
    heroTitleHighlight: 'بأمان',
    heroTitleSuffix: 'واستلم عملك.',
    heroSubtitle:
      'باقات خدمات بسعر ثابت، مشاريع وعروض أسعار، وطلبات خبراء محليين ضمن بنية دفع آمنة وضمان مالي.',
    modeService: 'شراء خدمة',
    modeProject: 'طرح مشروع',
    modeRequest: 'طلب خبير محلي',
    searchBtn: 'ابحث عن خدمة',
    aiBtn: 'تحليل بالذكاء الاصطناعي',
    catsTitle: 'الفئات الرقمية والمحلية',
    servicesTitle: 'باقات الخدمات الجاهزة',
    providersTitle: 'بطاقات الخبراء والشركات الموثقة',
    projectsTitle: 'مشاريع مفتوحة للعروض',
    startingAt: 'يبدأ من',
    viewProfile: 'عرض الملف',
    buySecure: 'شراء مع حماية الضمان',
    dashOrders: 'الطلبات',
    dashMyProjects: 'مشاريعي',
    dashMyRequests: 'طلباتي',
    dashFavorites: 'المفضلة',
    dashProfile: 'بطاقة الملف',
    dashWalletAvail: 'الرصيد المتاح',
    dashWalletPending: 'أرباح معلقة',
    dashWalletTotal: 'إجمالي الأرباح',
    dashMyServices: 'خدماتي',
    dashConversations: 'المحادثات',
    dashSend: 'إرسال',
    dashCompanyTitle: 'لوحة الشركة والوكالة',
    authLoginTitle: 'تسجيل الدخول إلى حسابك',
    authRegisterTitle: 'إنشاء حساب جديد',
    authForgotLink: 'نسيت كلمة المرور',
    btnSave: 'حفظ',
    btnApprove: 'اعتماد',
    btnDeliver: 'تسليم',
  },
};

interface I18nContextValue {
  locale: LocaleCode;
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  t: (typeof DICT)['tr'];
  setLocale: (l: LocaleCode) => void;
  setCurrency: (c: CurrencyCode) => void;
  formatPrice: (tryAmount: number | string) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>('tr');
  const [currency, setCurrencyState] = useState<CurrencyCode>('TRY');
  const [rates, setRates] = useState<Record<CurrencyCode, number>>({
    TRY: 1,
    USD: 0.028,
    EUR: 0.026,
  });

  useEffect(() => {
    const savedLoc = (localStorage.getItem('mp_locale') as LocaleCode) || 'tr';
    const savedCur = (localStorage.getItem('mp_currency') as CurrencyCode) || 'TRY';
    if (DICT[savedLoc]) setLocaleState(savedLoc);
    if (['TRY', 'USD', 'EUR'].includes(savedCur)) setCurrencyState(savedCur);

    apiFetch<{ rates: Record<CurrencyCode, number> }>('/finance/rates')
      .then((res) => {
        if (res?.rates) setRates(res.rates);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);

  const setLocale = (l: LocaleCode) => {
    setLocaleState(l);
    localStorage.setItem('mp_locale', l);
    if (getToken()) {
      apiFetch('/users/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ preferredLocale: LOCALE_MAP[l] }),
      }).catch(() => {});
    }
  };

  const setCurrency = (c: CurrencyCode) => {
    setCurrencyState(c);
    localStorage.setItem('mp_currency', c);
    if (getToken()) {
      apiFetch('/users/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ preferredCurrency: c }),
      }).catch(() => {});
    }
  };

  const formatPrice = (tryAmount: number | string) => {
    const base = Number(tryAmount || 0);
    const converted = base * (rates[currency] || 1);
    return new Intl.NumberFormat(LOCALE_MAP[locale], {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'TRY' ? 0 : 2,
    }).format(converted);
  };

  return (
    <I18nContext.Provider
      value={{
        locale,
        currency,
        rates,
        t: DICT[locale],
        setLocale,
        setCurrency,
        formatPrice,
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
