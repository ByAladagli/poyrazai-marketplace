'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Search, SlidersHorizontal } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { LocationPicker } from '@/components/LocationPicker';
import { ServiceCard } from '@/components/ServiceCard';
import { apiFetch } from '@/lib/api';

interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  categoryType: 'DIGITAL' | 'PHYSICAL';
  children: CategoryNode[];
}

interface ServiceItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  workMode: string;
  city: string | null;
  averageRating: string;
  orderCount: number;
  provider: { username: string; displayName: string };
  category: { name: string; slug: string };
  packages: { id: string; price: string; deliveryDays: number }[];
}

function ServicesExploreContent() {
  const searchParams = useSearchParams();
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [categorySlug, setCategorySlug] = useState(searchParams.get('categorySlug') || '');
  const [workMode, setWorkMode] = useState(searchParams.get('workMode') || '');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [maxDays, setMaxDays] = useState('');
  const [minRating, setMinRating] = useState('');
  const [sort, setSort] = useState('popular');

  useEffect(() => {
    apiFetch<CategoryNode[]>('/categories')
      .then(setCategories)
      .catch(() => {});
  }, []);

  useEffect(() => {
    const qParam = searchParams.get('q') || '';
    const catParam = searchParams.get('categorySlug') || '';
    const cityParam = searchParams.get('city') || '';
    const wmParam = searchParams.get('workMode') || '';
    setQ(qParam);
    setCategorySlug(catParam);
    setCity(cityParam);
    setWorkMode(wmParam);
    fetchServices({ q: qParam, categorySlug: catParam, city: cityParam, workMode: wmParam });
  }, [searchParams]);

  const fetchServices = async (overrides?: {
    q?: string;
    categorySlug?: string;
    workMode?: string;
    city?: string;
  }) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      const qVal = overrides?.q !== undefined ? overrides.q : q;
      const catVal = overrides?.categorySlug !== undefined ? overrides.categorySlug : categorySlug;
      const wmVal = overrides?.workMode !== undefined ? overrides.workMode : workMode;
      const cityVal = overrides?.city !== undefined ? overrides.city : city;
      if (qVal.trim()) params.set('q', qVal.trim());
      if (catVal) params.set('categorySlug', catVal);
      if (wmVal) params.set('workMode', wmVal);
      if (cityVal.trim()) params.set('city', cityVal.trim());
      if (minPrice) params.set('minPrice', minPrice);
      if (maxPrice) params.set('maxPrice', maxPrice);
      if (maxDays) params.set('maxDays', maxDays);
      if (minRating) params.set('minRating', minRating);
      if (sort) params.set('sort', sort);

      const data = await apiFetch<ServiceItem[]>(`/services?${params.toString()}`);
      setServices(data);
    } catch {
      setServices([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchServices();
  }, [categorySlug, workMode, city, maxDays, minRating, sort]);

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchServices();
  };

  const resetFilters = () => {
    setQ('');
    setCategorySlug('');
    setWorkMode('');
    setCity('');
    setMinPrice('');
    setMaxPrice('');
    setMaxDays('');
    setMinRating('');
    setSort('popular');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="w-full flex-1 px-4 py-10 sm:px-6 lg:px-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#059669]">
              Keşfet & Filtrele
            </span>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Tüm Hizmet İlanları</h1>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-[#64748B] tabular-nums">
              {services.length} sonuç
            </span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#0F172A]"
            >
              <option value="popular">En Popüler</option>
              <option value="rating">En Yüksek Puan</option>
              <option value="price_asc">En Düşük Fiyat</option>
              <option value="price_desc">En Yüksek Fiyat</option>
              <option value="fastest">En Hızlı Teslimat</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* SOL FİLTRE PANELİ */}
          <aside className="lg:col-span-3">
            <form
              onSubmit={handleFilterSubmit}
              className="sticky top-24 rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
                <span className="flex items-center gap-2 text-sm font-bold">
                  <SlidersHorizontal className="h-4 w-4 text-[#059669]" />
                  Detaylı Filtreler
                </span>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-semibold text-[#059669] hover:underline"
                >
                  Sıfırla
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1.5">
                  Arama
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF]" />
                  <input
                    type="text"
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Kelime ara..."
                    className="w-full rounded-xl border border-[#E2E8F0] pl-9 pr-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1.5">
                  Kategori & Alt Kategori
                </label>
                <select
                  value={categorySlug}
                  onChange={(e) => setCategorySlug(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                >
                  <option value="">Tüm Kategoriler</option>
                  {categories.map((cat) => (
                    <optgroup key={cat.id} label={cat.name}>
                      <option value={cat.slug}>{cat.name} (Tümü)</option>
                      {cat.children?.map((sub) => (
                        <option key={sub.id} value={sub.slug}>
                          — {sub.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1.5">
                  Çalışma Şekli
                </label>
                <select
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                >
                  <option value="">Tümü</option>
                  <option value="REMOTE">Uzaktan (Dijital)</option>
                  <option value="ONSITE">Yerinde (Fiziksel)</option>
                  <option value="HYBRID">Hibrit</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1.5">
                  Konum (Elle Seç / GPS)
                </label>
                <LocationPicker
                  city={city}
                  onCityChange={(val) => setCity(val)}
                  allowAll
                  compact
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1.5">
                  Fiyat Aralığı (TL)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    placeholder="Min"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    className="rounded-xl border border-[#E2E8F0] px-2.5 py-2 text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Max"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    className="rounded-xl border border-[#E2E8F0] px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1.5">
                    Teslimat
                  </label>
                  <select
                    value={maxDays}
                    onChange={(e) => setMaxDays(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-2 py-2 text-xs"
                  >
                    <option value="">Farketmez</option>
                    <option value="1">24 Saat</option>
                    <option value="3">3 Gün</option>
                    <option value="7">7 Gün</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-[#64748B] mb-1.5">
                    Min Puan
                  </label>
                  <select
                    value={minRating}
                    onChange={(e) => setMinRating(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-2 py-2 text-xs"
                  >
                    <option value="">Tümü</option>
                    <option value="4">4.0+</option>
                    <option value="4.5">4.5+</option>
                    <option value="4.8">4.8+</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-[#059669] py-2.5 text-xs font-bold text-white hover:bg-[#047857]"
              >
                Filtreleri Uygula
              </button>
            </form>
          </aside>

          {/* SAĞ SONUÇLAR */}
          <div className="lg:col-span-9">
            {loading ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-56 animate-pulse rounded-2xl bg-[#F1F5F9]" />
                ))}
              </div>
            ) : services.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-12 text-center text-sm text-[#475569]">
                Seçtiğiniz filtrelere uygun ilan bulunamadı. Filtreleri gevşeterek tekrar deneyin.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {services.map((srv) => (
                  <ServiceCard key={srv.id} service={srv} />
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export default function ServicesExplorePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8FAFC]" />}>
      <ServicesExploreContent />
    </Suspense>
  );
}
