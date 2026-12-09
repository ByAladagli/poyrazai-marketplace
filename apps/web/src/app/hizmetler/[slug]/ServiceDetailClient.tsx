'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Check, Clock, Heart, Lock, MessageCircle, RefreshCw, ShieldCheck, Star } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch, getToken } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface PackageItem {
  id: string;
  tier: string;
  title: string;
  description: string;
  price: string;
  deliveryDays: number;
  revisionLimit: number;
  features: string[];
}

interface ServiceExtra {
  key: string;
  title: string;
  price: string;
}

interface ServiceDetail {
  id: string;
  title: string;
  description: string;
  workMode: string;
  city: string | null;
  averageRating: string;
  orderCount: number;
  extras?: ServiceExtra[];
  provider: {
    username: string;
    displayName: string;
    averageRating: string;
    level: string;
    isPremium?: boolean;
    whatsappUrl?: string | null;
  };
  category: { name: string };
  packages: PackageItem[];
}

export default function ServiceDetailClient({
  initialService = null,
}: {
  initialService?: ServiceDetail | null;
}) {
  const { formatPrice } = useI18n();
  const params = useParams<{ slug: string }>();
  const [service, setService] = useState<ServiceDetail | null>(initialService);
  const [selectedPkg, setSelectedPkg] = useState<PackageItem | null>(
    initialService?.packages?.[0] ?? null,
  );
  const [selectedExtraKeys, setSelectedExtraKeys] = useState<string[]>([]);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountPercent: number } | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [buying, setBuying] = useState(false);
  const [isFavorited, setIsFavorited] = useState(false);

  const handleToggleFavorite = async () => {
    if (!service) return;
    if (!getToken()) {
      window.location.href = '/giris';
      return;
    }
    try {
      const res = await apiFetch<{ favorited: boolean }>(`/services/${service.id}/favorite`, {
        method: 'POST',
      });
      setIsFavorited(res.favorited);
      setStatusMsg(res.favorited ? 'İlan favorilerinize eklendi!' : 'İlan favorilerden çıkarıldı.');
    } catch {
      setStatusMsg('Favori güncellenemedi.');
    }
  };

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    if (!getToken()) {
      window.location.href = '/giris';
      return;
    }
    setStatusMsg('');
    try {
      const res = await apiFetch<{ code: string; discountPercent: number }>('/subscriptions/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code: couponInput.trim() }),
      });
      setAppliedCoupon({ code: res.code, discountPercent: res.discountPercent });
      setStatusMsg(`${res.code} kuponu uygulandı (%${res.discountPercent} indirim)!`);
    } catch (err) {
      setAppliedCoupon(null);
      setStatusMsg(err instanceof Error ? err.message : 'Kupon geçersiz.');
    }
  };

  const toggleExtra = (key: string) => {
    setSelectedExtraKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  useEffect(() => {
    if (initialService) {
      if (getToken()) {
        apiFetch<{ service: { id: string } }[]>('/services/favorites/me')
          .then((favs) => {
            setIsFavorited(favs.some((f) => f.service.id === initialService.id));
          })
          .catch(() => {});
      }
      return;
    }
    if (!params.slug) return;
    apiFetch<ServiceDetail>(`/services/${params.slug}`)
      .then((data) => {
        setService(data);
        if (data.packages?.length) setSelectedPkg(data.packages[0]);
        if (getToken()) {
          apiFetch<{ service: { id: string } }[]>('/services/favorites/me')
            .then((favs) => {
              setIsFavorited(favs.some((f) => f.service.id === data.id));
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }, [initialService, params.slug]);

  const handleOrder = async () => {
    if (!selectedPkg) return;
    if (!getToken()) {
      window.location.href = '/giris';
      return;
    }
    setBuying(true);
    setStatusMsg('');
    try {
      const order = await apiFetch<{ id: string; orderNumber: string }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          purchaseModel: 'SERVICE_PACKAGE',
          sourceId: selectedPkg.id,
          selectedExtraKeys,
          couponCode: appliedCoupon?.code,
        }),
      });
      setStatusMsg(`Sipariş oluşturuldu (${order.orderNumber}). Henüz ödeme alınmadı.`);
      setTimeout(() => {
        window.location.href = '/musteri';
      }, 1200);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Sipariş oluşturulamadı.');
    } finally {
      setBuying(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="w-full flex-1 px-4 py-10 sm:px-6 lg:px-10">
        {!service ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#475569]">
            Hizmet yükleniyor...
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-6">
              <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 text-xs font-semibold text-[#059669]">
                    <span className="rounded-md bg-[#FFFFFF] border border-[#E2E8F0] px-2.5 py-1">
                      {service.category.name}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#0F172A] tabular-nums">
                      <Star className="h-3.5 w-3.5 fill-[#D97706] text-[#D97706]" />
                      {service.averageRating} ({service.orderCount} sipariş)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleFavorite}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                      isFavorited
                        ? 'border-red-300 bg-red-50 text-red-600'
                        : 'border-[#E2E8F0] text-[#475569] hover:border-red-300 hover:text-red-600'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${isFavorited ? 'fill-red-500 text-red-500' : ''}`} />
                    {isFavorited ? 'Favoride' : 'Favoriye Ekle'}
                  </button>
                </div>

                <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-tight">
                  {service.title}
                </h1>

                <div className="mt-4 flex items-center gap-3 text-sm text-[#475569]">
                  <Link
                    href={`/uzmanlar/${service.provider.username}`}
                    className="font-bold text-[#0F172A] hover:text-[#059669] underline-offset-4 hover:underline"
                  >
                    {service.provider.displayName}
                  </Link>
                  <span>• @{service.provider.username}</span>
                  <span className="rounded bg-[#F1F5F9] px-2 py-0.5 text-xs font-semibold">
                    {service.provider.level}
                  </span>
                </div>

                <div className="mt-6 border-t border-[#E2E8F0] pt-6 text-sm text-[#374151] leading-relaxed whitespace-pre-line">
                  {service.description}
                </div>
              </div>
            </div>

            <div>
              <div className="sticky top-24 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm">
                <div className="flex gap-1.5 rounded-xl bg-[#FFFFFF] p-1 border border-[#E2E8F0]">
                  {service.packages.map((pkg) => (
                    <button
                      key={pkg.id}
                      onClick={() => setSelectedPkg(pkg)}
                      className={`flex-1 rounded-lg py-2 text-xs font-bold transition-colors ${
                        selectedPkg?.id === pkg.id
                          ? 'bg-[#0F172A] text-white'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {pkg.tier}
                    </button>
                  ))}
                </div>

                {selectedPkg && (
                  <div className="mt-5 space-y-4">
                    <div className="flex items-baseline justify-between">
                      <h3 className="font-bold text-[#0F172A]">{selectedPkg.title}</h3>
                      <span className="text-2xl font-extrabold tabular-nums text-[#0F172A]">
                        {(() => {
                          const base =
                            Number(selectedPkg.price) +
                            (service.extras || [])
                              .filter((ex) => selectedExtraKeys.includes(ex.key))
                              .reduce((sum, ex) => sum + Number(ex.price), 0);
                          const finalTotal = appliedCoupon
                            ? (base * (100 - appliedCoupon.discountPercent)) / 100
                            : base;
                          return formatPrice(finalTotal);
                        })()}
                      </span>
                    </div>

                    <p className="text-sm text-[#475569]">{selectedPkg.description}</p>

                    <div className="flex items-center gap-4 text-xs font-semibold text-[#374151]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-4 w-4 text-[#059669]" />
                        {selectedPkg.deliveryDays} gün teslim
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <RefreshCw className="h-4 w-4 text-[#059669]" />
                        {selectedPkg.revisionLimit} revizyon
                      </span>
                    </div>

                    {selectedPkg.features?.length > 0 && (
                      <ul className="space-y-1.5 border-t border-[#E2E8F0] pt-3">
                        {selectedPkg.features.map((f, idx) => (
                          <li key={idx} className="flex items-center gap-2 text-xs text-[#374151]">
                            <Check className="h-3.5 w-3.5 text-[#059669]" />
                            {f}
                          </li>
                        ))}
                      </ul>
                    )}

                    {service.extras && service.extras.length > 0 && (
                      <div className="space-y-2 border-t border-[#E2E8F0] pt-3">
                        <div className="text-xs font-bold text-[#0F172A]">Ek Hizmetler</div>
                        {service.extras.map((ex) => {
                          const checked = selectedExtraKeys.includes(ex.key);
                          return (
                            <label
                              key={ex.key}
                              className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs cursor-pointer transition-colors ${
                                checked
                                  ? 'border-[#059669] bg-[#059669]/5 text-[#0F172A]'
                                  : 'border-[#E2E8F0] text-[#374151] hover:border-[#059669]/40'
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleExtra(ex.key)}
                                  className="accent-[#059669]"
                                />
                                {ex.title}
                              </span>
                              <span className="font-bold text-[#059669]">
                                +₺{Number(ex.price).toLocaleString('tr-TR')}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {statusMsg && (
                      <div className="rounded-xl bg-[#FFFFFF] border border-[#059669]/30 p-3 text-xs font-medium text-[#059669]">
                        {statusMsg}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Kupon kodu (varsa)"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        className="flex-1 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs uppercase"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="rounded-xl border border-[#0F172A] px-3.5 py-2 text-xs font-bold text-[#0F172A] hover:bg-[#0F172A] hover:text-white"
                      >
                        Uygula
                      </button>
                    </div>

                    <button
                      onClick={handleOrder}
                      disabled={buying}
                      className="w-full rounded-xl bg-[#059669] py-3.5 text-sm font-bold text-white hover:bg-[#059669] disabled:opacity-50 transition-colors"
                    >
                      {buying ? 'İşleniyor...' : 'Sipariş Oluştur'}
                    </button>

                    {service.provider.isPremium && service.provider.whatsappUrl ? (
                      <a
                        href={service.provider.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] py-3 text-sm font-bold text-white hover:bg-[#1EBE5D] transition-colors"
                      >
                        <MessageCircle className="h-4 w-4" />
                        WhatsApp ile Direkt İletişim
                      </a>
                    ) : (
                      <div className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 text-xs font-medium text-[#64748B]">
                        <Lock className="h-3.5 w-3.5" />
                        WhatsApp Direkt Link (Premium Uzmanlara Özel)
                      </div>
                    )}

                    <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#64748B]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" />
                      Ödeme alınmadan sipariş beklemede kalır.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
