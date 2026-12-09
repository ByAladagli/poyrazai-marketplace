'use client';
import { createContext, useContext, type ReactNode } from 'react';
import { DEFAULT_SITE_CONTENT, type PublicSiteContent } from '@marketplace/shared';

const fallback: PublicSiteContent = { revision: 0, publishedAt: null, content: DEFAULT_SITE_CONTENT };
const SiteContentContext = createContext(fallback);
export function SiteContentProvider({ initial, children }: { initial: PublicSiteContent; children: ReactNode }) {
  return <SiteContentContext.Provider value={initial}>{children}</SiteContentContext.Provider>;
}
export function useSiteContent() { return useContext(SiteContentContext); }

