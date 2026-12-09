import type { MetadataRoute } from 'next';
import { SITE_PAGE_KEYS } from '@marketplace/shared';
import { categoryPath, categoryUrl, getPublicCategories } from '@/lib/category-seo';
import {
  getPublicBlogs,
  getPublicProfiles,
  getPublicServices,
} from '@/lib/seo-server';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries = new Map<string, MetadataRoute.Sitemap[number]>();
  const now = new Date();

  const addEntry = (
    path: string,
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'],
    priority: number,
    lastModified?: string | Date,
  ) => {
    const url = categoryUrl(path);
    if (entries.has(url)) return;
    entries.set(url, {
      url,
      lastModified: lastModified ? new Date(lastModified) : now,
      changeFrequency,
      priority,
    });
  };

  addEntry('/', 'daily', 1.0);
  addEntry('/hizmetler', 'daily', 0.9);
  addEntry('/projeler', 'daily', 0.85);
  addEntry('/blog', 'daily', 0.85);

  for (const key of SITE_PAGE_KEYS) {
    addEntry(`/${key}`, 'monthly', 0.5);
  }

  const [catsRes, srvsRes, blogsRes, profsRes] = await Promise.allSettled([
    getPublicCategories(),
    getPublicServices(),
    getPublicBlogs(),
    getPublicProfiles(),
  ]);

  if (catsRes.status === 'fulfilled') {
    for (const cat of catsRes.value) {
      addEntry(categoryPath(cat.slug), 'weekly', 0.8);
    }
  }

  if (srvsRes.status === 'fulfilled') {
    for (const srv of srvsRes.value) {
      if (!srv.slug) continue;
      addEntry(
        `/hizmetler/${encodeURIComponent(srv.slug)}`,
        'weekly',
        0.85,
        srv.updatedAt || srv.createdAt,
      );
    }
  }

  if (blogsRes.status === 'fulfilled') {
    for (const post of blogsRes.value) {
      if (!post.slug) continue;
      addEntry(
        `/blog/${encodeURIComponent(post.slug)}`,
        'weekly',
        0.75,
        post.updatedAt || post.createdAt,
      );
    }
  }

  if (profsRes.status === 'fulfilled') {
    for (const prof of profsRes.value) {
      const uname = prof.username || prof.user?.username;
      if (!uname) continue;
      addEntry(`/uzmanlar/${encodeURIComponent(uname)}`, 'weekly', 0.7);
    }
  }

  return [...entries.values()];
}
