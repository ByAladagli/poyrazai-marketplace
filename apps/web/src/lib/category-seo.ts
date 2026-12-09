import { cache } from 'react';

export interface PublicCategory {
  id: string;
  name: string;
  slug: string;
  categoryType: 'DIGITAL' | 'PHYSICAL';
  description: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  isActive: boolean;
  commissionRate: string;
  attributes?: { id: string; label: string; fieldType: string; options: string[] }[];
  children?: PublicCategory[];
}

export interface CategoryServiceItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  averageRating: string;
  provider: { displayName: string };
  packages: { price: string }[];
}

export function categoryUrl(path: string): string {
  return new URL(path, process.env.SITE_PUBLIC_ORIGIN || 'https://poyrazai.com').href;
}

export function isCategorySlug(value: unknown): value is string {
  return typeof value === 'string' && /^[\p{L}\p{N}]+(?:[-_][\p{L}\p{N}]+)*$/u.test(value);
}

export function categoryPath(slug: string): string {
  return '/kategoriler/' + encodeURIComponent(slug);
}

async function fetchPublicData(path: string): Promise<unknown> {
  const internalApi = process.env.SITE_CONTENT_INTERNAL_API_URL || 'http://127.0.0.1:' + (process.env.NODE_ENV === 'production' ? '4100' : '4000') + '/api/v1';
  const response = await fetch(internalApi.replace(/\/$/, '') + path, {
    cache: 'no-store', signal: AbortSignal.timeout(3000),
  });
  if (!response.ok) throw new Error('Public catalog API unavailable');
  const envelope = await response.json();
  if (envelope?.success !== true) throw new Error('Invalid public catalog API response');
  return envelope.data;
}

export function flattenCategories(nodes: unknown[]): PublicCategory[] {
  const categories: PublicCategory[] = [];
  const visited = new Set<string>();
  function visit(rows: unknown[]) {
    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') continue;
      const node = raw as PublicCategory;
      if (node.isActive !== true || typeof node.name !== 'string' || !node.name.trim() || !isCategorySlug(node.slug) || visited.has(node.slug)) continue;
      visited.add(node.slug);
      categories.push(node);
      if (Array.isArray(node.children)) visit(node.children);
    }
  }
  visit(nodes);
  return categories;
}

export const getPublicCategories = cache(async (): Promise<PublicCategory[]> => {
  const tree = await fetchPublicData('/categories');
  if (!Array.isArray(tree)) throw new Error('Invalid public category tree');
  return flattenCategories(tree);
});

export const getPublicCategory = cache(async (slug: string) => {
  if (!isCategorySlug(slug)) return null;
  const nodes = await getPublicCategories();
  const category = nodes.find((node) => node.slug === slug);
  if (!category) return null;
  const childSet = new Set(Array.isArray(category.children) ? category.children : []);
  const children = nodes.filter((node) => childSet.has(node)).map(({ id, slug, name }) => ({ id, slug, name }));
  const data = await fetchPublicData('/categories/' + encodeURIComponent(slug)).catch(() => null) as PublicCategory | null;
  const attributes = Array.isArray(data?.attributes) ? data.attributes : [];
  return { ...category, attributes, children };
});

export async function getCategoryServices(slug: string): Promise<CategoryServiceItem[]> {
  try {
    const data = await fetchPublicData('/services?categorySlug=' + encodeURIComponent(slug));
    return Array.isArray(data) ? data as CategoryServiceItem[] : [];
  } catch { return []; }
}
