import { NextResponse } from 'next/server';
import { getPublicCategories } from '@/lib/category-seo';
import {
  absoluteUrl,
  cleanText,
  getPublicBlogs,
  getPublicProfiles,
  getPublicServices,
  SITE_PUBLIC_ORIGIN,
} from '@/lib/seo-server';
import { fetchSiteContent } from '@/lib/site-content-server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [{ content }, catsRes, srvsRes, blogsRes, profsRes] = await Promise.all([
    fetchSiteContent(),
    getPublicCategories().catch(() => []),
    getPublicServices(),
    getPublicBlogs(),
    getPublicProfiles(),
  ]);

  const brand = cleanText(content.brandName) || 'PoyrazAI';
  const desc =
    cleanText(content.brandDescription) ||
    "Türkiye'nin hazır hizmet paketleri, proje teklif ihaleleri ve 81 il yerel usta ağı pazaryeri.";

  const lines: string[] = [
    `# ${brand}`,
    '',
    `> ${desc.slice(0, 195)}`,
    '',
    `- Ana Sayfa: ${SITE_PUBLIC_ORIGIN}/`,
    `- Hizmet Pazarı: ${absoluteUrl('/hizmetler')}`,
    `- Açık Projeler & İhaleler: ${absoluteUrl('/projeler')}`,
    `- Blog & Rehberler: ${absoluteUrl('/blog')}`,
    `- Site Haritası: ${absoluteUrl('/sitemap.xml')}`,
    '',
    '## Hizmet Kategorileri',
    '',
  ];

  for (const cat of catsRes) {
    const typeLabel = cat.categoryType === 'PHYSICAL' ? 'Yerel / Fiziksel' : 'Dijital';
    const catDesc = cleanText(cat.seoDescription || cat.description) || `${cat.name} kategorisindeki uzman hizmetleri ve ilanları.`;
    lines.push(`- [${cat.name}](${absoluteUrl('/kategoriler/' + encodeURIComponent(cat.slug))}) (${typeLabel}): ${catDesc}`);
  }

  lines.push('', '## Öne Çıkan Hizmet Paketleri', '');
  for (const srv of srvsRes.slice(0, 50)) {
    const startPrice = srv.packages?.[0]?.price ? `Başlangıç ₺${Number(srv.packages[0].price).toLocaleString('tr-TR')}` : '';
    const loc = srv.city || 'Uzaktan';
    lines.push(
      `- [${cleanText(srv.title)}](${absoluteUrl('/hizmetler/' + encodeURIComponent(srv.slug))}): ${loc}${startPrice ? ', ' + startPrice : ''}, ${cleanText(srv.category?.name)}. ${cleanText(srv.description).slice(0, 140)}`,
    );
  }

  lines.push('', '## Blog ve Rehber İçerikleri', '');
  for (const post of blogsRes.slice(0, 50)) {
    lines.push(
      `- [${cleanText(post.title)}](${absoluteUrl('/blog/' + encodeURIComponent(post.slug))}): ${cleanText(post.summary).slice(0, 160)}`,
    );
  }

  lines.push('', '## Doğrulanmış Uzman Profilleri', '');
  for (const prof of profsRes.slice(0, 50)) {
    const uname = prof.username || prof.user?.username;
    if (!uname) continue;
    lines.push(
      `- [${cleanText(prof.displayName)}](${absoluteUrl('/uzmanlar/' + encodeURIComponent(uname))}): ${cleanText(prof.headline || 'Uzman')} (${prof.city || 'Türkiye'})`,
    );
  }

  return new NextResponse(lines.join('\n'), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=300',
    },
  });
}
