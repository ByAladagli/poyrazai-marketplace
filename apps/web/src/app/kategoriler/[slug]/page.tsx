import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { categoryPath, categoryUrl, getCategoryServices, getPublicCategory } from '@/lib/category-seo';
import { absoluteUrl, cleanText, safeJsonLd, SITE_PUBLIC_ORIGIN } from '@/lib/seo-server';
import { fetchSiteContent } from '@/lib/site-content-server';
import CategoryClient from './CategoryClient';

type Props = { params: Promise<{ slug: string }> };

function buildCategoryFaqs(topic: string, isPhysical: boolean, brand: string) {
  return [
    {
      q: `${topic} hizmeti ${brand} üzerinde nasıl alınır?`,
      a: isPhysical
        ? `${topic} kategorisindeki onaylı yerel uzmanların hazır paketlerini inceleyebilir veya bulunduğunuz il/ilçeyi seçerek ücretsiz talep açıp fiyat tekliflerini karşılaştırabilirsiniz.`
        : `${topic} kategorisindeki sabit fiyatlı hazır paketlerden anında sipariş oluşturabilir veya proje ihalesi açarak uzmanlardan özel teklif toplayabilirsiniz.`,
    },
    {
      q: `${topic} fiyatları neye göre belirlenir?`,
      a: `Fiyatlar işin kapsamına, teslim süresine, revizyon sayısına ve seçilen paket seviyesine göre hizmet veren uzmanlar tarafından şeffaf biçimde belirlenir.`,
    },
    {
      q: `${topic} kategorisinde uzmanlarla nasıl iletişime geçebilirim?`,
      a: `Hizmet detay sayfasından veya uzman profilinden platform içi mesajlaşma başlatabilir, uygun profillerde doğrudan teklif ve detay paylaşabilirsiniz.`,
    },
  ];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const category = await getPublicCategory(slug);
  if (!category) notFound();
  const { content } = await fetchSiteContent();
  const brand = cleanText(content.brandName) || 'PoyrazAI';
  const topic = cleanText(category.name);
  const title = cleanText(category.seoTitle) || `${topic} Hizmetleri ve Uzmanları`;
  const description =
    cleanText(category.seoDescription) ||
    cleanText(category.description) ||
    (category.categoryType === 'PHYSICAL'
      ? `${topic} için bulunduğunuz bölgede yerel hizmet talebi oluşturun, onaylı ustaların tekliflerini karşılaştırın.`
      : `${topic} alanındaki hazır hizmet paketlerini keşfedin veya projenizi yayınlayarak uzmanlardan teklif alın.`);
  const canonical = categoryUrl(categoryPath(category.slug));

  return {
    title,
    description,
    keywords: [topic, `${topic} hizmeti`, `${topic} uzmanı`, `${topic} fiyatları`, brand],
    alternates: { canonical },
    openGraph: { type: 'website', locale: 'tr_TR', siteName: brand, title, description, url: canonical },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  const category = await getPublicCategory(slug);
  if (!category) notFound();
  const [services, { content }] = await Promise.all([
    getCategoryServices(category.slug),
    fetchSiteContent(),
  ]);
  const brand = cleanText(content.brandName) || 'PoyrazAI';
  const topic = cleanText(category.name);
  const canonical = categoryUrl(categoryPath(category.slug));
  const faqs = buildCategoryFaqs(topic, category.categoryType === 'PHYSICAL', brand);

  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        '@id': `${canonical}#webpage`,
        url: canonical,
        name: `${topic} | ${brand}`,
        description:
          cleanText(category.seoDescription) ||
          cleanText(category.description) ||
          `${topic} kategorisindeki onaylı uzmanlar ve hizmet paketleri.`,
        inLanguage: 'tr-TR',
        isPartOf: { '@id': `${SITE_PUBLIC_ORIGIN}/#website` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Ana Sayfa', item: SITE_PUBLIC_ORIGIN },
          { '@type': 'ListItem', position: 2, name: 'Hizmetler', item: absoluteUrl('/hizmetler') },
          { '@type': 'ListItem', position: 3, name: topic, item: canonical },
        ],
      },
      ...(services.length > 0
        ? [
            {
              '@type': 'ItemList',
              name: `${topic} Hizmet Paketleri`,
              numberOfItems: services.length,
              itemListElement: services.slice(0, 20).map((srv, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                name: cleanText(srv.title),
                url: absoluteUrl(`/hizmetler/${encodeURIComponent(srv.slug)}`),
              })),
            },
          ]
        : []),
      {
        '@type': 'FAQPage',
        mainEntity: faqs.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: { '@type': 'Answer', text: item.a },
        })),
      },
    ],
  };

  const { children, ...cat } = category;
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(schema) }}
      />
      <CategoryClient cat={cat} subCats={children} services={services} faqs={faqs} />
    </>
  );
}
