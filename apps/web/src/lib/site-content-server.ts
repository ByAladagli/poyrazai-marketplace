import { cache } from 'react';
import { DEFAULT_SITE_CONTENT, type PublicSiteContent } from '@marketplace/shared';

export const fetchSiteContent = cache(async (): Promise<PublicSiteContent> => {
  const fallback = { revision: 0, publishedAt: null, content: DEFAULT_SITE_CONTENT };
  // Fixed same-server upstream; do not derive the URL from a request header or a company setting.
  const internalApi = process.env.SITE_CONTENT_INTERNAL_API_URL || 'http://127.0.0.1:' + (process.env.NODE_ENV === 'production' ? '4100' : '4000') + '/api/v1';
  try {
    const response = await fetch(internalApi.replace(/\/$/, '') + '/site-content', {
      cache: 'no-store', signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return fallback;
    const envelope = await response.json();
    return envelope.success === true && envelope.data?.content?.pages ? envelope.data : fallback;
  } catch { return fallback; }
});

