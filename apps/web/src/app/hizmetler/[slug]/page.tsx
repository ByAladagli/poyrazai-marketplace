import type { Metadata } from 'next';
import {
  absoluteUrl,
  cleanText,
  getPublicServiceBySlug,
  safeJsonLd,
  SITE_PUBLIC_ORIGIN,
  truncateMeta,
} from '@/lib/seo-server';
import { fetchSiteContent } from '@/lib/site-content-server';
import ServiceDetailClient from './ServiceDetailClient';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [service, { content }] = await Promise.all([
    getPublicServiceBySlug(slug),
    fetchSiteContent(),
  ]);
  const brand = cleanText(content.brandName) || 'PoyrazAI';
  const canonical = absoluteUrl(`/hizmetler/${encodeURIComponent(slug)}`);

  if (!service) {
    return {
      title: 'Hizmet Detayı',
      alternates: { canonical },
    };
  }

  const title = cleanText(service.title);
  const cityLabel = service.city ? `${service.city} • ` : '';
  const minPrice = service.packages?.[0]?.price
    ? ` • ₺${Number(service.packages[0].price).toLocaleString('tr-TR')} başlangıç`
    : '';
  const description = truncateMeta(
    `${cityLabel}${cleanText(service.category?.name)}${minPrice} — ${cleanText(service.description)}`,
  );

  return {
    title,
    description,
    keywords: [
      title,
      cleanText(service.category?.name),
      service.city || 'Uzaktan',
      cleanText(service.provider?.displayName),
      brand,
    ].filter(Boolean),
    alternates: { canonical },
    openGraph: {
      type: 'website',
      locale: 'tr_TR',
      siteName: brand,
      title,
      description,
      url: canonical,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function ServiceDetailPage({ params }: Props) {
  const { slug } = await params;
  const service = await getPublicServiceBySlug(slug);

  let schema: Record<string, unknown> | null = null;
  if (service) {
    const canonical = absoluteUrl(`/hizmetler/${encodeURIComponent(slug)}`);
    const prices = (service.packages || [])
      .map((p) => Number(p.price))
      .filter((n) => Number.isFinite(n) && n > 0);
    const lowPrice = prices.length ? Math.min(...prices) : undefined;
    const highPrice = prices.length ? Math.max(...prices) : undefined;
    const ratingVal = Number(service.averageRating);

    schema = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Product',
          '@id': `${canonical}#service`,
          name: cleanText(service.title),
          description: cleanText(service.description),
          image: absoluteUrl('/opengraph-image'),
          url: canonical,
          category: cleanText(service.category?.name),
          brand: {
            '@type': 'Organization',
            name: cleanText(service.provider?.displayName) || 'PoyrazAI',
            url: absoluteUrl(`/uzmanlar/${encodeURIComponent(service.provider?.username || '')}`),
          },
          ...(lowPrice !== undefined
            ? {
                offers:
                  prices.length > 1
                    ? {
                        '@type': 'AggregateOffer',
                        priceCurrency: 'TRY',
                        lowPrice: String(lowPrice),
                        highPrice: String(highPrice),
                        offerCount: prices.length,
                      }
                    : {
                        '@type': 'Offer',
                        priceCurrency: 'TRY',
                        price: String(lowPrice),
                        availability: 'https://schema.org/InStock',
                      },
              }
            : {}),
          ...(service.orderCount > 0 && Number.isFinite(ratingVal) && ratingVal > 0
            ? {
                aggregateRating: {
                  '@type': 'AggregateRating',
                  ratingValue: ratingVal.toFixed(2),
                  ratingCount: service.orderCount,
                  bestRating: '5',
                  worstRating: '1',
                },
              }
            : {}),
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Ana Sayfa', item: SITE_PUBLIC_ORIGIN },
            { '@type': 'ListItem', position: 2, name: 'Hizmetler', item: absoluteUrl('/hizmetler') },
            { '@type': 'ListItem', position: 3, name: cleanText(service.title), item: canonical },
          ],
        },
      ],
    };
  }

  return (
    <>
      {schema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }}
        />
      )}
      <ServiceDetailClient initialService={service as never} />
    </>
  );
}
