import type { Metadata } from 'next';
import {
  absoluteUrl,
  cleanText,
  getPublicProfileByUsername,
  safeJsonLd,
  SITE_PUBLIC_ORIGIN,
  truncateMeta,
} from '@/lib/seo-server';
import { fetchSiteContent } from '@/lib/site-content-server';
import ProviderProfileClient from './ProviderProfileClient';

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const [profile, { content }] = await Promise.all([
    getPublicProfileByUsername(username),
    fetchSiteContent(),
  ]);
  const brand = cleanText(content.brandName) || 'PoyrazAI';
  const canonical = absoluteUrl(`/uzmanlar/${encodeURIComponent(username)}`);

  if (!profile) {
    return {
      title: 'Uzman Profili',
      alternates: { canonical },
    };
  }

  const name = cleanText(profile.displayName);
  const headline = cleanText(profile.headline) || 'Hizmet Veren Uzman';
  const title = `${name} — ${headline}`;
  const description = truncateMeta(
    `${name} (${profile.city || 'Türkiye'}) • ${headline}${profile.skills?.length ? ` • Uzmanlıklar: ${profile.skills.slice(0, 5).join(', ')}` : ''}`,
  );

  return {
    title,
    description,
    keywords: [name, headline, profile.city || 'Türkiye', ...(profile.skills || []), brand],
    alternates: { canonical },
    openGraph: {
      type: 'profile',
      locale: 'tr_TR',
      siteName: brand,
      title,
      description,
      url: canonical,
    },
    twitter: {
      card: 'summary',
      title,
      description,
    },
  };
}

export default async function ProviderShowcasePage({ params }: Props) {
  const { username } = await params;
  const profile = await getPublicProfileByUsername(username);

  let schema: Record<string, unknown> | null = null;
  if (profile) {
    const canonical = absoluteUrl(`/uzmanlar/${encodeURIComponent(username)}`);

    schema = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'ProfilePage',
          '@id': `${canonical}#profile`,
          url: canonical,
          mainEntity: {
            '@type': 'Person',
            name: cleanText(profile.displayName),
            alternateName: `@${username}`,
            ...(profile.headline ? { jobTitle: cleanText(profile.headline) } : {}),
            ...(profile.bio ? { description: cleanText(profile.bio) } : {}),
            ...(profile.skills?.length ? { knowsAbout: profile.skills } : {}),
            address: {
              '@type': 'PostalAddress',
              addressLocality: profile.city || 'Türkiye',
              addressCountry: 'TR',
            },
            ...(profile.services?.length
              ? {
                  makesOffer: profile.services.slice(0, 10).map((srv) => ({
                    '@type': 'Offer',
                    itemOffered: {
                      '@type': 'Service',
                      name: cleanText(srv.title),
                      url: absoluteUrl(`/hizmetler/${encodeURIComponent(srv.slug)}`),
                    },
                    priceCurrency: 'TRY',
                    price: String(srv.minPrice),
                  })),
                }
              : {}),
          },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Ana Sayfa', item: SITE_PUBLIC_ORIGIN },
            { '@type': 'ListItem', position: 2, name: 'Uzmanlar', item: absoluteUrl('/hizmetler') },
            { '@type': 'ListItem', position: 3, name: cleanText(profile.displayName), item: canonical },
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
      <ProviderProfileClient initialProfile={profile as never} />
    </>
  );
}
