import { cache } from 'react';

export const SITE_PUBLIC_ORIGIN = (process.env.SITE_PUBLIC_ORIGIN || 'https://poyrazai.com').replace(/\/$/, '');

export function getInternalApiBase(): string {
  return (
    process.env.SITE_CONTENT_INTERNAL_API_URL ||
    `http://127.0.0.1:${process.env.NODE_ENV === 'production' ? '4100' : '4000'}/api/v1`
  ).replace(/\/$/, '');
}

export function cleanText(value: string | null | undefined): string {
  return typeof value === 'string'
    ? value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
}

export function truncateMeta(value: string, maxLen = 158): string {
  const cleaned = cleanText(value);
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

export function absoluteUrl(path: string): string {
  return new URL(path.startsWith('/') ? path : `/${path}`, SITE_PUBLIC_ORIGIN).href;
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

async function fetchPublicJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${getInternalApiBase()}${path}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const envelope = await res.json();
    if (envelope?.success !== true) return null;
    return envelope.data as T;
  } catch {
    return null;
  }
}

export interface SeoServiceSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  workMode: string;
  city: string | null;
  averageRating: string;
  orderCount: number;
  updatedAt?: string;
  createdAt?: string;
  provider: {
    username: string;
    displayName: string;
    averageRating?: string;
    level?: string;
    isPremium?: boolean;
    whatsappUrl?: string | null;
  };
  category: { name: string; slug?: string };
  packages: {
    id: string;
    tier?: string;
    title?: string;
    description?: string;
    price: string;
    deliveryDays: number;
    revisionLimit?: number;
    features?: string[];
  }[];
  extras?: { key: string; title: string; price: string }[];
}

export interface SeoBlogPost {
  id: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SeoProfileSummary {
  id?: string;
  userId?: string;
  username: string;
  displayName: string;
  headline: string | null;
  bio?: string | null;
  city: string | null;
  workMode: string;
  freelancerLevel: string;
  completedJobsCount: number;
  averageRating: string;
  reviewCount?: number;
  skills: string[];
  isPremium?: boolean;
  whatsappUrl?: string | null;
  user?: { username: string; isIdentityVerified: boolean };
  services?: {
    id: string;
    slug: string;
    title: string;
    coverImageUrl?: string | null;
    averageRating: string;
    orderCount: number;
    minPrice: number;
  }[];
  reviews?: {
    id: string;
    overallRating: number;
    comment: string | null;
    response?: string | null;
    createdAt: string;
    reviewerName: string;
  }[];
}

export const getPublicServices = cache(async (): Promise<SeoServiceSummary[]> => {
  const data = await fetchPublicJson<SeoServiceSummary[]>('/services');
  return Array.isArray(data) ? data : [];
});

export const getPublicServiceBySlug = cache(async (slug: string): Promise<SeoServiceSummary | null> => {
  if (!slug) return null;
  return fetchPublicJson<SeoServiceSummary>(`/services/${encodeURIComponent(slug)}`);
});

export const getPublicBlogs = cache(async (): Promise<SeoBlogPost[]> => {
  const data = await fetchPublicJson<SeoBlogPost[]>('/blog');
  return Array.isArray(data) ? data : [];
});

export const getPublicBlogBySlug = cache(async (slug: string): Promise<SeoBlogPost | null> => {
  if (!slug) return null;
  return fetchPublicJson<SeoBlogPost>(`/blog/${encodeURIComponent(slug)}`);
});

export const getPublicProfiles = cache(async (): Promise<SeoProfileSummary[]> => {
  const data = await fetchPublicJson<SeoProfileSummary[]>('/profiles');
  return Array.isArray(data) ? data : [];
});

export const getPublicProfileByUsername = cache(async (username: string): Promise<SeoProfileSummary | null> => {
  if (!username) return null;
  return fetchPublicJson<SeoProfileSummary>(`/profiles/${encodeURIComponent(username)}`);
});
