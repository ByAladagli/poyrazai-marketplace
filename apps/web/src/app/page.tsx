'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Bot,
  Briefcase,
  Camera,
  CheckCircle2,
  Code2,
  GraduationCap,
  Home,
  MapPin,
  Megaphone,
  MessageCircle,
  Music,
  Palette,
  PenTool,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Video,
  Wand2,
  Wrench,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { SponsoredProfiles } from '@/components/SponsorProfiles';
import { ServiceCard } from '@/components/ServiceCard';
import { LocationPicker } from '@/components/LocationPicker';
import { PROJECT_CONTINUATION, REQUEST_CONTINUATION, saveIntentDraft } from '@/lib/request-draft';
import { apiFetch } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSiteContent } from '@/lib/site-content';

interface Category {
  id: string;
  name: string;
  slug: string;
  categoryType: 'DIGITAL' | 'PHYSICAL';
  commissionRate: string;
  children?: { id: string; name: string; slug: string }[];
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
  provider: { username: string; displayName: string; averageRating: string };
  category: { name: string; slug: string };
  packages: { id: string; tier: string; title: string; price: string; deliveryDays: number }[];
}

interface ProjectRow {
  project: {
    id: string;
    title: string;
    description: string;
    budgetMin: string;
    budgetMax: string;
  };
  customerName: string;
  categoryName: string;
}

interface ProviderCard {
  id: string;
  displayName: string;
  headline: string | null;
  city: string | null;
  workMode: string;
  freelancerLevel: string;
  averageRating: string;
  completedJobsCount: number;
  skills: string[];
  username: string;
  isIdentityVerified: boolean;
  isPremium?: boolean;
  whatsappUrl?: string | null;
}

interface AiIntentResult {
  recommendedModel: 'SERVICE_REQUEST' | 'PROJECT_PROPOSAL';
  categoryName: string;
  categoryId: string | null;
  detectedCity: string | null;
  suggestedBudgetMin: string;
  suggestedBudgetMax: string;
}

const LEVEL_LABELS: Record<string, string> = {
  ELITE: 'Üst Düzey Uzman',
  EXPERT_PLUS: 'Uzman+',
  EXPERT: 'Onaylı Uzman',
  PROFESSIONAL: 'Profesyonel',
  RISING_TALENT: 'Yükselen Yetenek',
  NEW_MEMBER: 'Yeni Üye',
};

function getCategoryIcon(cat: Category) {
  const key = `${cat.slug} ${cat.name}`.toLocaleLowerCase('tr-TR');
  if (key.includes('yapay') || key.includes('ai') || key.includes('otomasyon')) return <Bot className="h-5 w-5" />;
  if (key.includes('yazılım') || key.includes('teknoloji') || key.includes('web') || key.includes('mobil')) return <Code2 className="h-5 w-5" />;
  if (key.includes('tasarım') || key.includes('grafik') || key.includes('ui')) return <Palette className="h-5 w-5" />;
  if (key.includes('pazarlama') || key.includes('seo') || key.includes('reklam')) return <Megaphone className="h-5 w-5" />;
  if (key.includes('müzik') || key.includes('ses')) return <Music className="h-5 w-5" />;
  if (key.includes('video') || key.includes('animasyon')) return <Video className="h-5 w-5" />;
  if (key.includes('eğitim') || key.includes('ders')) return <GraduationCap className="h-5 w-5" />;
  if (key.includes('metin') || key.includes('makale') || key.includes('çeviri') || key.includes('içerik')) return <PenTool className="h-5 w-5" />;
  if (key.includes('veri') || key.includes('analiz') || key.includes('finans')) return <BarChart3 className="h-5 w-5" />;
  if (key.includes('foto') || key.includes('çekim')) return <Camera className="h-5 w-5" />;
  if (key.includes('ev') || key.includes('tadilat') || key.includes('temizlik') || key.includes('nakliyat')) return <Home className="h-5 w-5" />;
  if (key.includes('danışman') || key.includes('hukuk') || key.includes('iş')) return <Briefcase className="h-5 w-5" />;
  if (cat.categoryType === 'PHYSICAL') return <Wrench className="h-5 w-5" />;
  return <Code2 className="h-5 w-5" />;
}

export default function HomePage() {
  const { t, formatPrice } = useI18n();
  const { content: siteContent } = useSiteContent();
  const [categories, setCategories] = useState<Category[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [providers, setProviders] = useState<ProviderCard[]>([]);
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'ALL' | 'DIGITAL' | 'PHYSICAL'>('ALL');
  const [showAllCats, setShowAllCats] = useState(false);
  const [activeMode, setActiveMode] = useState<'SERVICE' | 'PROJECT' | 'REQUEST'>('SERVICE');
  const [aiResult, setAiResult] = useState<AiIntentResult | null>(null);
  const [draftCity, setDraftCity] = useState('');
  const [draftDistrict, setDraftDistrict] = useState('');
  const [analyzedQuery, setAnalyzedQuery] = useState('');
  const [draftError, setDraftError] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadData = async (search = '') => {
    setLoading(true);
    try {
      const [cats, srvs, projs, profs] = await Promise.all([
        apiFetch<Category[]>('/categories'),
        apiFetch<ServiceItem[]>(`/services${search ? `?q=${encodeURIComponent(search)}` : ''}`),
        apiFetch<ProjectRow[]>('/projects'),
        apiFetch<ProviderCard[]>('/profiles'),
      ]);
      setCategories(cats);
      setServices(srvs);
      setProjects(projs.slice(0, 4));
      setProviders(profs.slice(0, 6));
    } catch {
      // API erisilemezse bos durum goster
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeMode === 'SERVICE') {
      loadData(query);
      return;
    }
    if (!query.trim()) return;
    const prompt = query.trim().slice(0, 2000);
    setDraftError('');
    setAiResult(null);
    setAiLoading(true);
    try {
      const parsed = await apiFetch<AiIntentResult>('/ai/parse-intent', {
        method: 'POST',
        body: JSON.stringify({ prompt }),
      });
      setAiResult(parsed);
      setAnalyzedQuery(prompt);
      setDraftCity(parsed.detectedCity || '');
      setDraftDistrict('');
    } catch {
      setAiResult(null);
    } finally {
      setAiLoading(false);
    }
  };

  const visibleCategories = categories.filter((c) =>
    catFilter === 'ALL' ? true : c.categoryType === catFilter,
  );

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      {/* HERO */}
      <section className="relative border-b border-[#1E293B] bg-[#0F172A] text-[#F8FAFC] overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'radial-gradient(circle at 82% 16%, rgba(16, 185, 129, 0.35) 0%, transparent 48%)',
          }}
        />
        <div className="relative w-full px-4 py-8 sm:px-6 sm:py-10 lg:px-10 lg:py-11">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
            {/* SOL KOLON */}
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-[#E2E8F0]">
                <Sparkles className="h-3.5 w-3.5 text-[#34D399]" />
                <span>{siteContent.heroBadge || t.heroBadge.replace('PoyrazAI', siteContent.brandName)}</span>
              </div>

              <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-5xl lg:text-[3.5rem] leading-[1.08]">
                {siteContent.heroTitle || <>{t.heroTitlePrefix}{' '}
                <span className="font-serif-display italic font-normal text-[#34D399] text-[1.12em]">
                  {t.heroTitleHighlight}
                </span>{' '}
                {t.heroTitleSuffix}</>}
              </h1>

              <p className="mt-4 text-sm sm:text-lg text-[#B8BEC6] max-w-2xl leading-relaxed">
                {siteContent.heroSubtitle || t.heroSubtitle}
              </p>

              {/* 3 MODEL SEÇİCİ */}
              <div className="mt-7 grid grid-cols-3 sm:inline-flex gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveMode('SERVICE');
                    setAiResult(null);
                  }}
                  className={`rounded-lg px-2.5 sm:px-4 py-2 text-[11px] sm:text-sm font-semibold transition-all text-center ${
                    activeMode === 'SERVICE'
                      ? 'bg-[#059669] text-white shadow-sm'
                      : 'text-[#B8BEC6] hover:text-white'
                  }`}
                >
                  {t.modeService}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('PROJECT')}
                  className={`rounded-lg px-2.5 sm:px-4 py-2 text-[11px] sm:text-sm font-semibold transition-all text-center ${
                    activeMode === 'PROJECT'
                      ? 'bg-[#059669] text-white shadow-sm'
                      : 'text-[#B8BEC6] hover:text-white'
                  }`}
                >
                  {t.modeProject}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('REQUEST')}
                  className={`rounded-lg px-2.5 sm:px-4 py-2 text-[11px] sm:text-sm font-semibold transition-all text-center ${
                    activeMode === 'REQUEST'
                      ? 'bg-[#4F46E5] text-white shadow-sm'
                      : 'text-[#B8BEC6] hover:text-white'
                  }`}
                >
                  {t.modeRequest}
                </button>
              </div>

              {/* ARAMA & AI ASİSTAN */}
              <form
                onSubmit={handleSearch}
                className="mt-4 flex flex-col sm:flex-row sm:items-center gap-2 max-w-2xl rounded-2xl border border-white/15 bg-white p-1.5 shadow-xl"
              >
                <div className="relative flex-1">
                  {activeMode === 'SERVICE' ? (
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]" />
                  ) : (
                    <Wand2 className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#059669]" />
                  )}
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      activeMode === 'SERVICE'
                        ? 'Örn: Logo tasarımı, AI asistan, klima montajı...'
                        : activeMode === 'PROJECT'
                          ? 'Tek cümlede projenizi anlatın (Örn: E-ticaret sitesi)...'
                          : 'Tek cümlede ihtiyacınızı yazın (Örn: İstanbul klima montajı)...'
                    }
                    className="w-full rounded-xl bg-transparent pl-10 pr-3 py-2.5 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={aiLoading}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition-colors shrink-0 ${
                    activeMode === 'REQUEST'
                      ? 'bg-[#4F46E5] hover:bg-[#4338CA]'
                      : 'bg-[#059669] hover:bg-[#047857]'
                  }`}
                >
                  {activeMode === 'SERVICE'
                    ? (siteContent.heroSearchButton || 'Hizmet Ara')
                    : aiLoading
                      ? 'Analiz Ediliyor...'
                      : 'AI ile Çözümle'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              {/* POPÜLER ARAMA ETİKETLERİ */}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#94A3B8] font-medium">Popüler:</span>
                {['Logo Tasarımı', 'Klima Montajı', 'AI Otomasyon', 'Web Geliştirme'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setActiveMode('SERVICE');
                      setQuery(tag);
                      loadData(tag);
                    }}
                    className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-[#E2E8F0] hover:border-[#34D399]/60 hover:bg-[#059669]/25 hover:text-white transition-colors"
                  >
                    {tag}
                  </button>
                ))}
              </div>

              {aiResult && analyzedQuery === query.trim() && activeMode !== 'SERVICE' && (
                <div className="mt-4 max-w-2xl rounded-xl border border-[#34D399]/30 bg-white/[0.06] p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-bold text-[#34D399]">
                      AI Önerisi: {aiResult.categoryName}{' '}
                      {aiResult.detectedCity ? `• ${aiResult.detectedCity}` : ''}
                    </div>
                    <div className="text-[#D1D5DB] tabular-nums">
                      Tahmini Bütçe: ₺{Number(aiResult.suggestedBudgetMin).toLocaleString('tr-TR')} –
                      ₺{Number(aiResult.suggestedBudgetMax).toLocaleString('tr-TR')}
                    </div>
                  </div>
                  <div className="space-y-2">
                    {(activeMode === 'REQUEST' || aiResult.recommendedModel === 'SERVICE_REQUEST') &&
                      <LocationPicker city={draftCity} onCityChange={(city) => { setDraftCity(city); setDraftDistrict(''); }}
                        district={draftDistrict} onDistrictChange={setDraftDistrict} allowGps={false} compact />}
                    {draftError && <p role="alert" className="text-red-200">{draftError}</p>}
                    <button type="button"
                      onClick={() => {
                        const kind = activeMode === 'REQUEST' || aiResult.recommendedModel === 'SERVICE_REQUEST' ? 'talep' : 'proje';
                        if (kind === 'talep' && !draftCity) { setDraftError('İl seçin.'); return; }
                        const ok = saveIntentDraft({
                          kind, key: crypto.randomUUID(), categoryId: aiResult.categoryId || '',
                          title: analyzedQuery.slice(0, 100), description: analyzedQuery,
                          city: draftCity, district: draftDistrict.trim().slice(0, 100), createdAt: Date.now(),
                        });
                        if (!ok) { setDraftError('Tarayıcı taslağı saklayamadı. Bu sekmede depolamaya izin verin.'); return; }
                        window.location.assign(kind === 'talep' ? REQUEST_CONTINUATION : PROJECT_CONTINUATION);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#34D399] px-3.5 py-2 font-bold text-[#090E1A]">
                      Panelde Yayınla <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* SAĞ KOLON: CANLI VİTRİN & GÜVEN ÖZETİ */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-[#1E293B]/75 p-5 shadow-xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#E2E8F0]">
                    <span className="h-2 w-2 rounded-full bg-[#34D399]" />
                    Öne Çıkan Canlı Hizmetler
                  </div>
                  <Link
                    href="/hizmetler"
                    className="text-[11px] font-semibold text-[#34D399] hover:underline"
                  >
                    Tümünü Keşfet →
                  </Link>
                </div>

                <div className="mt-3.5 space-y-2.5">
                  {(services.length > 0 ? services.slice(0, 2) : [
                    {
                      id: 'preview-1',
                      slug: '',
                      title: 'Kurumsal Logo ve Marka Kimliği Tasarımı',
                      category: { name: 'Grafik & Tasarım', slug: '' },
                      provider: { displayName: 'Onaylı Tasarım Uzmanı', username: '', averageRating: '4.9' },
                      averageRating: '4.9',
                      orderCount: 42,
                      packages: [{ id: 'p1', tier: 'BASIC', title: 'Temel', price: '2000', deliveryDays: 3 }],
                    },
                    {
                      id: 'preview-2',
                      slug: '',
                      title: 'Garantili Split Klima Montajı ve Bakımı',
                      category: { name: 'Klima ve Tesisat', slug: '' },
                      provider: { displayName: 'Yetkili Teknik Servis', username: '', averageRating: '4.88' },
                      averageRating: '4.88',
                      orderCount: 52,
                      packages: [{ id: 'p2', tier: 'BASIC', title: 'Temel', price: '2200', deliveryDays: 1 }],
                    },
                  ]).map((item) => {
                    const price = item.packages?.[0]?.price;
                    const cardBody = (
                      <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3 hover:border-[#34D399]/50 hover:bg-white/[0.07] transition-colors">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="rounded bg-[#059669]/25 px-2 py-0.5 font-semibold text-[#34D399]">
                              {item.category.name}
                            </span>
                            <span className="inline-flex items-center gap-1 font-bold text-[#FBBF24] tabular-nums">
                              <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                              {item.averageRating} ({item.orderCount})
                            </span>
                          </div>
                          <div className="mt-1.5 text-sm font-bold text-white truncate">
                            {item.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#94A3B8] truncate">
                            {item.provider.displayName}
                          </div>
                        </div>
                        {price && (
                          <div className="shrink-0 rounded-lg bg-[#059669]/20 border border-[#34D399]/30 px-2.5 py-1.5 text-xs font-extrabold text-[#34D399] tabular-nums">
                            {formatPrice(price)}
                          </div>
                        )}
                      </div>
                    );
                    return item.slug ? (
                      <Link key={item.id} href={`/hizmetler/${item.slug}`} className="block">
                        {cardBody}
                      </Link>
                    ) : (
                      <div key={item.id}>{cardBody}</div>
                    );
                  })}
                </div>

                <div className="mt-4 pt-3.5 border-t border-white/10 grid grid-cols-3 gap-2 text-[11px] text-[#CBD5E1]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#34D399] shrink-0" />
                    Sipariş Takibi
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399] shrink-0" />
                    Onaylı Uzmanlar
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#34D399] shrink-0" />
                    81 İl Yerel Ağ
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* KATEGORİLER */}
      <section id="kategoriler" className="w-full px-4 py-12 sm:px-6 lg:px-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#059669]">
              Öne Çıkan Kategoriler
            </span>
            <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
              Popüler Hizmet Alanları
            </h2>
          </div>

          <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-white p-1 self-start sm:self-auto">
            {(
              [
                ['ALL', 'Tümü'],
                ['DIGITAL', 'Dijital'],
                ['PHYSICAL', 'Yerel / Fiziksel'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setCatFilter(key)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  catFilter === key
                    ? 'bg-[#0F172A] text-white'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {(showAllCats ? visibleCategories : visibleCategories.slice(0, 8)).map((cat, idx) => {
            const accents = [
              'bg-emerald-50 text-emerald-700',
              'bg-rose-50 text-rose-600',
              'bg-amber-50 text-amber-700',
              'bg-sky-50 text-sky-700',
              'bg-violet-50 text-violet-700',
              'bg-teal-50 text-teal-700',
            ];
            const accent = accents[idx % accents.length];
            return (
              <Link
                key={cat.id}
                href={`/kategoriler/${cat.slug}`}
                className="group flex flex-col items-center justify-center rounded-2xl border border-[#E2E8F0] bg-white p-4 text-center hover:border-[#059669] hover:shadow-sm hover:-translate-y-0.5 transition-all"
              >
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${accent} group-hover:bg-[#059669] group-hover:text-white transition-colors`}
                >
                  {getCategoryIcon(cat)}
                </span>
                <div className="mt-3 text-xs font-bold text-[#0F172A] leading-snug line-clamp-2 min-h-[2rem] flex items-center justify-center">{cat.name}</div>
                <div className="mt-0.5 text-[10px] font-medium text-[#64748B]">
                  {cat.children?.length || 0} alt başlık
                </div>
              </Link>
            );
          })}
        </div>
        {visibleCategories.length > 8 && (
          <div className="mt-5 text-center">
            <button
              type="button"
              onClick={() => setShowAllCats(!showAllCats)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#0F172A] hover:border-[#059669] hover:text-[#059669]"
            >
              {showAllCats ? 'Daha Az Göster' : `Tüm Kategorileri Göster (${visibleCategories.length})`}
            </button>
          </div>
        )}
      </section>

      {/* ÖNE ÇIKAN HİZMETLER */}
      <SponsoredProfiles />
      <section id="hizmetler" className="border-y border-[#E2E8F0] bg-white">
        <div className="w-full px-4 py-12 sm:px-6 lg:px-10">
          <div className="flex items-end justify-between mb-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#059669]">
                Doğrulanmış İlanlar
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
                Hazır Hizmet Paketleri
              </h2>
            </div>
            <div className="flex items-center gap-4">
              {query && (
                <button
                  onClick={() => {
                    setQuery('');
                    loadData('');
                  }}
                  className="text-xs font-bold text-[#059669] hover:underline"
                >
                  Aramayı Temizle
                </button>
              )}
              <Link href="/hizmetler" className="text-xs font-bold text-[#059669] hover:underline whitespace-nowrap">
                Tüm Hizmetleri Gör →
              </Link>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-64 animate-pulse rounded-2xl bg-[#F1F5F9]" />
              ))}
            </div>
          ) : services.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D1D5DB] p-10 text-center text-sm text-[#475569]">
              Bu aramaya uygun hizmet ilanı bulunamadı.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {services.slice(0, services.length >= 8 ? 8 : Math.min(services.length, 4)).map((srv) => (
                <ServiceCard key={srv.id} service={srv} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* UZMAN & İŞVEREN PROFİL KARTLARI */}
      {providers.length > 0 && (
        <section className="w-full px-4 py-12 sm:px-6 lg:px-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#059669]">
                Vitrin Kartları
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
                Doğrulanmış Uzman ve İşveren Kartları
              </h2>
            </div>
            <Link href="/freelancer" className="text-xs font-bold text-[#059669] hover:underline shrink-0">
              Kendi Profil Kartını Oluştur →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {(() => {
              const completeProviders = providers.filter(
                (p) => p.completedJobsCount > 0 || (p.skills && p.skills.length > 0) || Number(p.averageRating) > 0,
              );
              const base = completeProviders.length >= 4 ? completeProviders : providers;
              return base.slice(0, base.length >= 8 ? 8 : Math.min(base.length, 4));
            })().map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-6 hover:border-[#059669] transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="rounded-md bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-0.5 font-bold text-[#059669] whitespace-nowrap">
                      {LEVEL_LABELS[p.freelancerLevel] || p.freelancerLevel}
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold tabular-nums">
                      <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                      {p.averageRating} ({p.completedJobsCount} iş)
                    </span>
                  </div>

                  <Link
                    href={`/uzmanlar/${p.username}`}
                    className="mt-3 block text-lg font-bold text-[#0F172A] hover:text-[#059669]"
                  >
                    {p.displayName}
                  </Link>
                  <p className="mt-1 text-xs text-[#475569] line-clamp-2">
                    {p.headline || (siteContent.brandName + ' Üyesi')}
                  </p>

                  {p.skills?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {p.skills.slice(0, 4).map((s) => (
                        <span
                          key={s}
                          className="rounded bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#374151]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 pt-4 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                  <span className="text-xs text-[#64748B] flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {p.city || 'Türkiye'}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {p.isPremium && p.whatsappUrl && (
                      <a
                        href={p.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#25D366] px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#1EBE5D] whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    )}
                    <Link
                      href={`/uzmanlar/${p.username}`}
                      className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-[11px] font-bold hover:border-[#0F172A] whitespace-nowrap shrink-0"
                    >
                      Profili Gör
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* AÇIK PROJELER & İHALELER */}
      {projects.length > 0 && (
        <section className="w-full px-4 py-12 sm:px-6 lg:px-10">
          <div className="flex items-end justify-between mb-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#4F46E5]">
                Proje Pazarı
              </span>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
                Teklif Bekleyen Açık Projeler
              </h2>
            </div>
            <Link
              href="/projeler"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#059669] hover:underline"
            >
              Tüm Projeler
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {projects.map((p) => (
              <Link
                key={p.project.id}
                href="/projeler"
                className="flex items-start justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 hover:border-[#059669] transition-colors"
              >
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#059669]">
                    {p.categoryName}
                  </span>
                  <h3 className="mt-1 text-base font-bold text-[#0F172A]">{p.project.title}</h3>
                  <p className="mt-1 text-xs text-[#475569] line-clamp-2">
                    {p.project.description}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] text-[#64748B]">Bütçe</div>
                  <div className="text-sm font-extrabold tabular-nums text-[#0F172A]">
                    ₺{Number(p.project.budgetMin).toLocaleString('tr-TR')}–
                    {Number(p.project.budgetMax).toLocaleString('tr-TR')}
                  </div>
                  <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#059669]">
                    <Briefcase className="h-3 w-3" />
                    Teklif Ver
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ÇİFT YÖNLÜ HIZLI BAŞLANGIÇ */}
      <section id="nasil-calisir" className="border-t border-[#E2E8F0] bg-white">
        <div className="w-full px-4 py-12 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-7 flex flex-col justify-between gap-5">
              <div>
                <h3 className="text-xl font-extrabold text-[#0F172A]">Hizmet veya Usta Arıyorsanız</h3>
                <p className="mt-2 text-sm text-[#475569] leading-relaxed">
                  Hazır hizmet paketlerinden anında seçim yapın veya projeniz için teklif toplayıp konumunuza en uygun uzmanla doğrudan iletişime geçin.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/hizmetler"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#047857] transition-colors"
                >
                  Hizmetleri Keşfet
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/musteri"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-bold text-[#0F172A] hover:border-[#0F172A] transition-colors"
                >
                  Ücretsiz Proje Aç
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-[#1E293B] bg-[#0F172A] p-7 text-white flex flex-col justify-between gap-5">
              <div>
                <h3 className="text-xl font-extrabold">Uzman veya Ajans Olarak Katılın</h3>
                <p className="mt-2 text-sm text-[#CBD5E1] leading-relaxed">
                  Tek hesapla hem hazır hizmet paketi yayınlayın hem de açık projelere teklif verin; ajans hesabıyla ekibinize görev atayın.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/freelancer"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#047857] transition-colors"
                >
                  Hizmet İlanı Oluştur
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/firma"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/10 transition-colors"
                >
                  Ajans Paneli
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
