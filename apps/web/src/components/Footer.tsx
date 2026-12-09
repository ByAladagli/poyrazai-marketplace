'use client';
import Link from 'next/link';
import { SITE_PAGE_KEYS } from '@marketplace/shared';
import { useSiteContent } from '@/lib/site-content';

export function Footer() {
  const { content } = useSiteContent();
  return (
    <footer className="mt-auto border-t border-[#E2E8F0] bg-[#0F172A] text-[#CBD5E1]">
      <div className="w-full px-4 py-12 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
          <div className="space-y-3 min-w-0 break-words">
            <Link href="/" className="flex items-center gap-2 text-xl font-extrabold text-white">
              {content.logoData && <img src={content.logoData} alt="" className="h-8 max-w-[7rem] object-contain" />}
              {content.brandName}
            </Link>
            {content.brandDescription && <p className="text-sm text-[#9CA3AF]">{content.brandDescription}</p>}
            {content.company.legalName && <p className="text-sm">{content.company.legalName}</p>}
            {content.company.email && <a className="block text-sm hover:text-white" href={'mailto:'+content.company.email}>{content.company.email}</a>}
            {content.company.phone && <p className="text-sm">{content.company.phone}</p>}
          </div>
          <div>
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">Platform</h2>
            <ul className="space-y-2 text-sm">
              <li><Link href="/hizmetler" className="hover:text-white">Hizmetler</Link></li>
              <li><Link href="/projeler" className="hover:text-white">Projeler</Link></li>
              <li><Link href="/musteri" className="hover:text-white">Müşteri Paneli</Link></li>
              <li><Link href="/freelancer" className="hover:text-white">Uzman Paneli</Link></li>
              <li><Link href="/firma" className="hover:text-white">Firma Paneli</Link></li>
              <li><Link href="/blog" className="hover:text-white">Blog</Link></li>
            </ul>
          </div>
          <div>
            <h2 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">Kurumsal ve yasal belgeler</h2>
            <ul className="space-y-2 text-sm">
              {SITE_PAGE_KEYS.map(key => <li key={key}><Link href={'/'+key} className="hover:text-white">{content.pages[key].title}</Link></li>)}
            </ul>
          </div>
        </div>
        {content.footerNote && <p className="mt-10 border-t border-[#1E293B] pt-6 text-xs text-[#94A3B8]">{content.footerNote}</p>}
      </div>
    </footer>
  );
}

