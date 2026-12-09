import type { Metadata } from 'next';
import {
  absoluteUrl,
  cleanText,
  getPublicBlogBySlug,
  safeJsonLd,
  SITE_PUBLIC_ORIGIN,
  truncateMeta,
} from '@/lib/seo-server';
import { fetchSiteContent } from '@/lib/site-content-server';
import BlogDetailClient from './BlogDetailClient';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [post, { content }] = await Promise.all([
    getPublicBlogBySlug(slug),
    fetchSiteContent(),
  ]);
  const brand = cleanText(content.brandName) || 'PoyrazAI';
  const canonical = absoluteUrl(`/blog/${encodeURIComponent(slug)}`);

  if (!post) {
    return {
      title: 'Blog Yazısı',
      alternates: { canonical },
    };
  }

  const title = cleanText(post.title);
  const description = truncateMeta(cleanText(post.summary) || cleanText(post.content));

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: 'article',
      locale: 'tr_TR',
      siteName: brand,
      title,
      description,
      url: canonical,
      publishedTime: post.createdAt,
      ...(post.updatedAt ? { modifiedTime: post.updatedAt } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
    },
  };
}

export default async function BlogDetailPage({ params }: Props) {
  const { slug } = await params;
  const [post, { content }] = await Promise.all([
    getPublicBlogBySlug(slug),
    fetchSiteContent(),
  ]);
  const brand = cleanText(content.brandName) || 'PoyrazAI';

  let schema: Record<string, unknown> | null = null;
  if (post) {
    const canonical = absoluteUrl(`/blog/${encodeURIComponent(slug)}`);
    schema = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'BlogPosting',
          '@id': `${canonical}#article`,
          headline: cleanText(post.title),
          description: truncateMeta(cleanText(post.summary) || cleanText(post.content), 240),
          articleBody: cleanText(post.content),
          datePublished: post.createdAt,
          dateModified: post.updatedAt || post.createdAt,
          inLanguage: 'tr-TR',
          mainEntityOfPage: canonical,
          author: {
            '@type': 'Organization',
            name: brand,
            url: SITE_PUBLIC_ORIGIN,
          },
          publisher: {
            '@type': 'Organization',
            '@id': `${SITE_PUBLIC_ORIGIN}/#organization`,
            name: brand,
          },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'Ana Sayfa', item: SITE_PUBLIC_ORIGIN },
            { '@type': 'ListItem', position: 2, name: 'Blog', item: absoluteUrl('/blog') },
            { '@type': 'ListItem', position: 3, name: cleanText(post.title), item: canonical },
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
      <BlogDetailClient initialPost={post} />
    </>
  );
}
