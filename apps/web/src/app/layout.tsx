import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, Instrument_Serif, JetBrains_Mono } from 'next/font/google';
import { I18nProvider } from '@/lib/i18n';
import { SiteContentProvider } from '@/lib/site-content';
import { fetchSiteContent } from '@/lib/site-content-server';
import { absoluteUrl, cleanText, safeJsonLd, SITE_PUBLIC_ORIGIN } from '@/lib/seo-server';
import './globals.css';

const sans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  weight: ['400', '500', '600', '700', '800'],
});

const serif = Instrument_Serif({
  subsets: ['latin'],
  variable: '--font-serif',
  weight: ['400'],
  style: ['normal', 'italic'],
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  weight: ['400', '500', '600'],
});

export async function generateMetadata(): Promise<Metadata> {
  const { content } = await fetchSiteContent();
  const brand = cleanText(content.brandName) || 'PoyrazAI';
  const defaultTitle = `${brand} — Dijital Hizmet, Proje İhalesi ve Yerel Usta Pazaryeri`;
  const description =
    cleanText(content.brandDescription) ||
    'Hazır dijital hizmet paketleri, proje teklif ihaleleri ve 81 ilde konum bazlı yerel usta talepleri tek bir platformda.';

  return {
    metadataBase: new URL(SITE_PUBLIC_ORIGIN),
    title: {
      default: defaultTitle,
      template: `%s | ${brand}`,
    },
    description,
    keywords: [
      brand,
      'freelance pazaryeri',
      'hazır hizmet paketleri',
      'proje teklifi',
      'yerel usta',
      'yapay zeka hizmetleri',
      'web geliştirme',
      'grafik tasarım',
    ],
    alternates: {
      canonical: '/',
    },
    openGraph: {
      type: 'website',
      locale: 'tr_TR',
      url: SITE_PUBLIC_ORIGIN,
      siteName: brand,
      title: defaultTitle,
      description,
    },
    twitter: {
      card: 'summary_large_image',
      title: defaultTitle,
      description,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-snippet': -1,
        'max-image-preview': 'large',
        'max-video-preview': -1,
      },
    },
    icons: content.logoData ? { icon: content.logoData } : undefined,
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const siteContent = await fetchSiteContent();
  const brand = cleanText(siteContent.content.brandName) || 'PoyrazAI';
  const description =
    cleanText(siteContent.content.brandDescription) ||
    'Hazır dijital hizmet paketleri, proje teklif ihaleleri ve 81 ilde konum bazlı yerel usta pazaryeri.';

  const orgSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_PUBLIC_ORIGIN}/#organization`,
        name: brand,
        url: SITE_PUBLIC_ORIGIN,
        description,
        areaServed: 'TR',
        ...(siteContent.content.company?.email
          ? {
              contactPoint: {
                '@type': 'ContactPoint',
                email: siteContent.content.company.email,
                ...(siteContent.content.company.phone
                  ? { telephone: siteContent.content.company.phone }
                  : {}),
                contactType: 'customer service',
                availableLanguage: ['Turkish', 'English'],
              },
            }
          : {}),
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_PUBLIC_ORIGIN}/#website`,
        url: SITE_PUBLIC_ORIGIN,
        name: brand,
        inLanguage: 'tr-TR',
        publisher: { '@id': `${SITE_PUBLIC_ORIGIN}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: `${absoluteUrl('/hizmetler')}?q={search_term_string}`,
          'query-input': 'required name=search_term_string',
        },
      },
    ],
  };

  return (
    <html lang="tr" className={`${sans.variable} ${serif.variable} ${mono.variable}`}>
      <body className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A] selection:bg-[#059669] selection:text-white">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(orgSchema) }}
        />
        <SiteContentProvider initial={siteContent}><I18nProvider>{children}</I18nProvider></SiteContentProvider>
      </body>
    </html>
  );
}
