'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CategoryServiceItem, PublicCategory } from '@/lib/category-seo';
import { ArrowLeft, MapPin, MessageCircle, Star } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface ProviderCard {
  id: string;
  displayName: string;
  headline: string | null;
  city: string | null;
  averageRating: string;
  username: string;
  isPremium?: boolean;
  whatsappUrl?: string | null;
}

export default function CategoryClient({ cat, subCats, services, faqs = [] }: {
  cat: PublicCategory;
  subCats: Pick<PublicCategory, 'id' | 'name' | 'slug'>[];
  services: CategoryServiceItem[];
  faqs?: { q: string; a: string }[];
}) {
  const { formatPrice } = useI18n();
  const [providers, setProviders] = useState<ProviderCard[]>([]);

  useEffect(() => {
    apiFetch<ProviderCard[]>('/profiles')
      .then((p) => setProviders(p.slice(0, 6)))
      .catch(() => {});
  }, []);
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="w-full flex-1 px-4 py-10 sm:px-6 lg:px-10 space-y-8">
        <Link
          href="/hizmetler"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#059669] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Tüm Hizmetlere Dön
        </Link>

        {cat && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#059669]">
                {cat.categoryType === 'DIGITAL' ? 'Dijital Kategori' : 'Yerel / Fiziksel Kategori'}
              </span>
              <span className="text-xs text-[#64748B]">Platform Komisyonu: %{cat.commissionRate}</span>
            </div>
            <h1 className="text-3xl font-extrabold">{cat.name}</h1>
            {cat.description && <p className="text-sm text-[#475569]">{cat.description}</p>}

            {subCats.length > 0 && (
              <div className="pt-2">
                <div className="text-xs font-bold uppercase text-[#64748B] mb-2">Alt Kategoriler</div>
                <div className="flex flex-wrap gap-2">
                  {subCats.map((sc) => (
                    <Link
                      key={sc.id}
                      href={`/kategoriler/${encodeURIComponent(sc.slug)}`}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-1.5 text-xs font-semibold hover:border-[#059669]"
                    >
                      {sc.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {!!cat.attributes?.length && (
              <div className="pt-3 border-t border-[#E2E8F0]">
                <div className="text-xs font-bold uppercase text-[#64748B] mb-2">
                  Bu Kategoriye Özel Sipariş / Talep Bilgileri
                </div>
                <div className="flex flex-wrap gap-2">
                  {cat.attributes.map((a) => (
                    <span
                      key={a.id}
                      className="rounded-lg bg-[#059669]/10 px-3 py-1 text-xs font-semibold text-[#059669]"
                    >
                      {a.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((srv) => (
            <Link
              key={srv.id}
              href={`/hizmetler/${srv.slug}`}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-6 hover:border-[#059669] transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#059669]">{srv.provider.displayName}</span>
                  <span className="inline-flex items-center gap-1 tabular-nums font-semibold">
                    <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                    {srv.averageRating}
                  </span>
                </div>
                <h2 className="mt-3 text-base font-bold">{srv.title}</h2>
                <p className="mt-1.5 text-xs text-[#475569] line-clamp-2">{srv.description}</p>
              </div>
              {srv.packages?.[0] && (
                <div className="mt-4 pt-3 border-t border-[#E2E8F0] text-right font-extrabold tabular-nums">
                  {formatPrice(srv.packages[0].price)}
                </div>
              )}
            </Link>
          ))}
        </div>

        {providers.length > 0 && (
          <section className="pt-6 border-t border-[#E2E8F0] space-y-4">
            <h2 className="text-xl font-extrabold">Öne Çıkan Uzman ve İşveren Kartları</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-col justify-between"
                >
                  <div>
                    <Link
                      href={`/uzmanlar/${p.username}`}
                      className="text-base font-bold hover:text-[#059669]"
                    >
                      {p.displayName}
                    </Link>
                    <p className="mt-1 text-xs text-[#475569] line-clamp-2">
                      {p.headline || 'PoyrazAI Uzmanı'}
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between">
                    <span className="text-xs text-[#64748B] flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {p.city || 'Türkiye'}
                    </span>
                    <div className="flex items-center gap-2">
                      {p.isPremium && p.whatsappUrl && (
                        <a
                          href={p.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-[#25D366] px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          <MessageCircle className="h-3 w-3" />
                          WhatsApp
                        </a>
                      )}
                      <Link
                        href={`/uzmanlar/${p.username}`}
                        className="text-xs font-bold text-[#059669] hover:underline"
                      >
                        Profil →
                      </Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {faqs.length > 0 && (
          <section className="pt-6 border-t border-[#E2E8F0] space-y-4">
            <h2 className="text-xl font-extrabold text-[#0F172A]">
              {cat.name} Hakkında Sıkça Sorulan Sorular
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {faqs.map((item) => (
                <div key={item.q} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2">
                  <h3 className="text-sm font-bold text-[#0F172A]">{item.q}</h3>
                  <p className="text-xs text-[#475569] leading-relaxed">{item.a}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
