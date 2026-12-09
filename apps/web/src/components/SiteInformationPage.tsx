'use client';
import { COMPANY_FIELDS, type SitePageKey, type CompanyField } from '@marketplace/shared';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { useSiteContent } from '@/lib/site-content';

export function SiteInformationPage({ page }: { page: SitePageKey }) {
  const { content, publishedAt } = useSiteContent();
  const current = content.pages[page];
  const rows = current.body.split(/\r?\n/).map(v => v.trim()).filter(Boolean);
  const companyFields = (Object.keys(COMPANY_FIELDS) as CompanyField[]).filter(key => content.company[key]);
  return <div className="min-h-screen flex flex-col">
    <Navbar />
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8 space-y-6">
      {current.label && <span className="text-xs font-bold uppercase tracking-wider text-[#059669]">{current.label}</span>}
      <h1 className="text-3xl font-extrabold tracking-tight">{current.title}</h1>
      {(rows.length > 0 || (page !== 'iletisim' && page !== 'hakkimizda')) && <article className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 space-y-4 text-sm text-[#374151] leading-relaxed break-words">
        {!rows.length && <p>Bu sayfanın metni henüz yayımlanmadı.</p>}
        {rows.map((line,i) => line.startsWith('## ') ? <h2 key={i} className="text-base font-bold text-[#0F172A] pt-2">{line.slice(3)}</h2>
          : <p key={i} className={line.startsWith('- ') ? 'pl-4' : ''}>{line.startsWith('- ') ? '• ' + line.slice(2) : line}</p>)}
      </article>}
      {(page === 'iletisim' || page === 'hakkimizda') && <article className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 break-words">
        {!companyFields.length ? <p>Şirket ve iletişim bilgileri henüz yayımlanmadı.</p>
          : <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">{companyFields.map(key => <div key={key}>
            <dt className="font-bold">{COMPANY_FIELDS[key]}</dt>
            <dd className="whitespace-pre-wrap">{key === 'email' ? <a className="underline" href={'mailto:'+content.company[key]}>{content.company[key]}</a> : content.company[key]}</dd>
          </div>)}</dl>}
      </article>}
      {publishedAt && <p className="text-xs text-[#475569]"><time dateTime={publishedAt}>{new Intl.DateTimeFormat('tr-TR',{dateStyle:'long',timeZone:'Europe/Istanbul'}).format(new Date(publishedAt))}</time></p>}
    </main>
    <Footer />
  </div>;
}

