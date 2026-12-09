import type { MetadataRoute } from 'next';
import { SITE_PUBLIC_ORIGIN } from '@/lib/seo-server';

const PRIVATE_PATHS = [
  '/musteri',
  '/freelancer',
  '/firma',
  '/mesajlar',
  '/giris',
  '/kayit',
  '/sifremi-unuttum',
  '/api/',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: [
          'Googlebot',
          'bingbot',
          'GPTBot',
          'OAI-SearchBot',
          'ChatGPT-User',
          'PerplexityBot',
          'ClaudeBot',
          'anthropic-ai',
          'Google-Extended',
          'Applebot-Extended',
          'CCBot',
          '*',
        ],
        allow: '/',
        disallow: PRIVATE_PATHS,
      },
    ],
    sitemap: `${SITE_PUBLIC_ORIGIN}/sitemap.xml`,
    host: SITE_PUBLIC_ORIGIN,
  };
}
