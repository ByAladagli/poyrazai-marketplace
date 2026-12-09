'use client';

import { useEffect, useState } from 'react';
import {
  Briefcase,
  Crown,
  ImagePlus,
  MapPin,
  MessageCircle,
  PauseCircle,
  Pencil,
  PlusCircle,
  Send,
  Trash2,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { LocationPicker } from '@/components/LocationPicker';
import { SponsorControls } from '@/components/SponsorProfiles';
import { apiFetch, getToken, uploadFile } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface WalletInfo {
  payoutEnabled?: boolean;
  pendingBalance: number;
  availableBalance: number;
  totalEarnings: number;
}

interface OrderItem {
  id: string;
  orderNumber: string;
  title: string;
  netProviderAmount: string;
  status: string;
  selectedExtras?: { key: string; title: string; price: string }[];
}

interface ServiceExtraItem {
  key: string;
  title: string;
  price: string;
}

interface ServicePackageItem {
  id?: string;
  tier: 'BASIC' | 'STANDARD' | 'PREMIUM';
  title: string;
  description: string;
  price: string;
  deliveryDays: number;
  revisionLimit: number;
}

interface MyServiceItem {
  id: string;
  title: string;
  slug: string;
  description?: string;
  coverImageUrl?: string | null;
  status: string;
  viewCount: number;
  orderCount: number;
  extras?: ServiceExtraItem[];
  packages?: ServicePackageItem[];
}

interface MatchedRequestRow {
  match: { id: string; matchScore: number; quotedPrice: string | null; status: string };
  request: { id: string; title: string; description: string; city: string; district: string | null };
}

interface Category {
  id: string;
  name: string;
}

interface SubscriptionInfo {
  isPremium: boolean;
  plan: { code: string; name: string };
  subscription?: { remainingCredits?: number; status?: string };
}

interface PayoutItem {
  id: string;
  amount: string;
  iban: string;
  status: string;
  createdAt: string;
}

export default function FreelancerDashboardPage() {
  const { t, formatPrice } = useI18n();
  const [wallet, setWallet] = useState<WalletInfo | null>(null);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [myServices, setMyServices] = useState<MyServiceItem[]>([]);
  const [matches, setMatches] = useState<MatchedRequestRow[]>([]);
  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [showPayoutForm, setShowPayoutForm] = useState(false);
  const [payoutForm, setPayoutForm] = useState({ amount: '', iban: '', accountHolder: '' });
  const [categories, setCategories] = useState<Category[]>([]);
  const [sub, setSub] = useState<SubscriptionInfo | null>(null);
  const [showNewService, setShowNewService] = useState(false);
  const [feedback, setFeedback] = useState('');

  const [quoteReqId, setQuoteReqId] = useState<string | null>(null);
  const [quotePrice, setQuotePrice] = useState('2000');
  const [quoteDays, setQuoteDays] = useState(1);
  const [quoteMsg, setQuoteMsg] = useState('');

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    headline: '',
    city: 'İstanbul',
    workMode: 'REMOTE' as 'REMOTE' | 'ONSITE' | 'HYBRID',
    skillsText: '',
    whatsappNumber: '',
    avatarUrl: '',
  });

  const [srvForm, setSrvForm] = useState({
    categoryId: '',
    title: '',
    description: '',
    price: '2500',
    deliveryDays: 3,
    coverImageUrl: '',
    extras: [] as ServiceExtraItem[],
  });
  const [newExtraTitle, setNewExtraTitle] = useState('');
  const [newExtraPrice, setNewExtraPrice] = useState('500');

  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    price: '2500',
    deliveryDays: 3,
    coverImageUrl: '',
    extras: [] as ServiceExtraItem[],
  });
  const [editExtraTitle, setEditExtraTitle] = useState('');
  const [editExtraPrice, setEditExtraPrice] = useState('500');
  const [reviews, setReviews] = useState<
    { id: string; overallRating: number; comment: string | null; response: string | null; createdAt: string }[]
  >([]);
  const [replyReviewId, setReplyReviewId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const load = async () => {
    if (!getToken()) {
      window.location.href = '/giris';
      return;
    }
    try {
      await apiFetch('/users/me/roles', {
        method: 'POST',
        body: JSON.stringify({ role: 'FREELANCER' }),
      }).catch(() => {});

      const [me, w, ords, srvs, mtchs, cats, subRes, payoutRes] = await Promise.all([
        apiFetch<{
          user?: { id: string };
          profile?: {
            displayName?: string;
            headline?: string;
            city?: string;
            workMode?: 'REMOTE' | 'ONSITE' | 'HYBRID';
            skills?: string[];
            whatsappNumber?: string;
            avatarUrl?: string;
          };
        }>('/auth/me'),
        apiFetch<WalletInfo>('/finance/wallet/me'),
        apiFetch<OrderItem[]>('/orders/me'),
        apiFetch<MyServiceItem[]>('/services/me'),
        apiFetch<MatchedRequestRow[]>('/requests/matches/me').catch(() => []),
        apiFetch<Category[]>('/categories'),
        apiFetch<SubscriptionInfo>('/subscriptions/me'),
        apiFetch<PayoutItem[]>('/finance/payouts/me').catch(() => []),
      ]);

      if (me.profile) {
        setProfileForm({
          displayName: me.profile.displayName || '',
          headline: me.profile.headline || '',
          city: me.profile.city || 'İstanbul',
          workMode: me.profile.workMode || 'REMOTE',
          skillsText: (me.profile.skills || []).join(', '),
          whatsappNumber: me.profile.whatsappNumber || '',
          avatarUrl: me.profile.avatarUrl || '',
        });
      }
      setWallet(w);
      setOrders(ords);
      setMyServices(srvs);
      setMatches(mtchs);
      setCategories(cats);
      setSub(subRes);
      setPayouts(payoutRes);
      if (me.user?.id) {
        apiFetch<
          { id: string; overallRating: number; comment: string | null; response: string | null; createdAt: string }[]
        >(`/reviews/user/${me.user.id}`)
          .then(setReviews)
          .catch(() => {});
      }
      if (cats.length > 0) setSrvForm((f) => ({ ...f, categoryId: f.categoryId || cats[0].id }));
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Veriler yüklenemedi.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadFile(file);
      setProfileForm((f) => ({ ...f, avatarUrl: uploaded.url }));
      setFeedback('Profil fotoğrafı yüklendi! Kaydet butonuna basarak profilinize işleyin.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Fotoğraf yüklenemedi.');
    }
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await uploadFile(file);
      setSrvForm((f) => ({ ...f, coverImageUrl: uploaded.url }));
      setFeedback('Hizmet kapak görseli yüklendi.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Görsel yüklenemedi.');
    }
  };

  const handleSaveProfileCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    try {
      const skills = profileForm.skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await apiFetch('/profiles/me', {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: profileForm.displayName,
          headline: profileForm.headline,
          city: profileForm.city,
          workMode: profileForm.workMode,
          skills,
          avatarUrl: profileForm.avatarUrl || undefined,
          whatsappNumber: profileForm.whatsappNumber || undefined,
        }),
      });
      setFeedback('Profil kartınız güncellendi ve ana sayfada/kategorilerde yayınlandı!');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Profil güncellenemedi.');
    }
  };

  const handleUpgradePlan = async (planCode: 'PRO' | 'AGENCY') => {
    setFeedback('');
    try {
      await apiFetch('/subscriptions/subscribe', {
        method: 'POST',
        body: JSON.stringify({ planCode }),
      });
      setFeedback(`${planCode} aboneliği aktifleştirildi! Artık WhatsApp direkt iletişim linkiniz açık.`);
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Abonelik başarısız.');
    }
  };

  const [deliverOrderId, setDeliverOrderId] = useState<string | null>(null);
  const [deliverMessage, setDeliverMessage] = useState('İş tamamlandı ve teslim edildi.');
  const [deliverFileUrls, setDeliverFileUrls] = useState<string[]>([]);

  const handleDeliver = async (orderId: string) => {
    try {
      await apiFetch(`/orders/${orderId}/deliver`, {
        method: 'POST',
        body: JSON.stringify({
          message: deliverMessage.trim() || 'İş tamamlandı ve teslim edildi.',
          fileUrls: deliverFileUrls,
          isFinal: true,
        }),
      });
      setFeedback('Teslimat müşteriye gönderildi.');
      setDeliverOrderId(null);
      setDeliverMessage('İş tamamlandı ve teslim edildi.');
      setDeliverFileUrls([]);
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Teslimat başarısız.');
    }
  };

  const handlePauseService = async (serviceId: string) => {
    try {
      await apiFetch(`/services/${serviceId}/pause`, { method: 'PATCH' });
      setFeedback('Hizmet ilanı duraklatıldı.');
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'İşlem başarısız.');
    }
  };

  const handleResumeService = async (serviceId: string) => {
    try {
      await apiFetch(`/services/${serviceId}/resume`, { method: 'PATCH' });
      setFeedback('Hizmet ilanı tekrar yayına alındı!');
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'İlan yayına alınamadı.');
    }
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/finance/payouts', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(payoutForm.amount).toFixed(2),
          iban: payoutForm.iban,
          accountHolder: payoutForm.accountHolder,
        }),
      });
      setFeedback('Para çekme talebiniz oluşturuldu!');
      setShowPayoutForm(false);
      setPayoutForm({ amount: '', iban: '', accountHolder: '' });
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Para çekme talebi oluşturulamadı.');
    }
  };

  const handleSendQuote = async (requestId: string) => {
    try {
      await apiFetch(`/requests/${requestId}/quote`, {
        method: 'POST',
        body: JSON.stringify({
          quotedPrice: Number(quotePrice).toFixed(2),
          estimatedDays: Number(quoteDays),
          message: quoteMsg || 'Uygun fiyat ve hızlı teslimat ile yapabilirim.',
        }),
      });
      setFeedback('Talebe fiyat teklifiniz gönderildi!');
      setQuoteReqId(null);
      setQuoteMsg('');
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Teklif gönderilemedi.');
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/services', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: srvForm.categoryId,
          title: srvForm.title,
          description: srvForm.description,
          coverImageUrl: srvForm.coverImageUrl || undefined,
          extras: srvForm.extras.map((ex) => ({
            key: ex.key,
            title: ex.title,
            price: Number(ex.price).toFixed(2),
          })),
          packages: [
            {
              tier: 'BASIC',
              title: 'Başlangıç Paketi',
              description: srvForm.description.slice(0, 100),
              price: Number(srvForm.price).toFixed(2),
              deliveryDays: Number(srvForm.deliveryDays),
              revisionLimit: 2,
            },
          ],
        }),
      });
      setFeedback('Hizmet ilanınız oluşturuldu ve moderasyon onayına gönderildi!');
      setShowNewService(false);
      setSrvForm({ ...srvForm, title: '', description: '', coverImageUrl: '', extras: [] });
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'İlan oluşturulamadı.');
    }
  };

  const handleStartEdit = (srv: MyServiceItem) => {
    const basicPkg = srv.packages?.find((p) => p.tier === 'BASIC') || srv.packages?.[0];
    setEditingServiceId(srv.id);
    setEditForm({
      title: srv.title,
      description: srv.description || '',
      price: basicPkg ? String(Number(basicPkg.price)) : '2500',
      deliveryDays: basicPkg ? basicPkg.deliveryDays : 3,
      coverImageUrl: srv.coverImageUrl || '',
      extras: Array.isArray(srv.extras) ? srv.extras : [],
    });
  };

  const handleUpdateService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingServiceId) return;
    const existing = myServices.find((s) => s.id === editingServiceId);
    const existingPkgs = existing?.packages || [];
    const updatedPackages =
      existingPkgs.length > 0
        ? existingPkgs.map((pkg, idx) =>
            idx === 0
              ? {
                  tier: pkg.tier,
                  title: pkg.title,
                  description: editForm.description.slice(0, 100) || pkg.description,
                  price: Number(editForm.price).toFixed(2),
                  deliveryDays: Number(editForm.deliveryDays),
                  revisionLimit: pkg.revisionLimit ?? 2,
                }
              : {
                  tier: pkg.tier,
                  title: pkg.title,
                  description: pkg.description,
                  price: Number(pkg.price).toFixed(2),
                  deliveryDays: pkg.deliveryDays,
                  revisionLimit: pkg.revisionLimit ?? 2,
                },
          )
        : [
            {
              tier: 'BASIC' as const,
              title: 'Başlangıç Paketi',
              description: editForm.description.slice(0, 100),
              price: Number(editForm.price).toFixed(2),
              deliveryDays: Number(editForm.deliveryDays),
              revisionLimit: 2,
            },
          ];

    try {
      await apiFetch(`/services/${editingServiceId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: editForm.title,
          description: editForm.description,
          coverImageUrl: editForm.coverImageUrl || undefined,
          extras: editForm.extras.map((ex) => ({
            key: ex.key,
            title: ex.title,
            price: Number(ex.price).toFixed(2),
          })),
          packages: updatedPackages,
        }),
      });
      setFeedback('Hizmet ilanı ve ek seçenekler güncellendi!');
      setEditingServiceId(null);
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'İlan güncellenemedi.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="w-full flex-1 px-4 py-10 sm:px-6 lg:px-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {t.navProviderPanel}
            </h1>
            <p className="text-sm text-[#475569]">
              Profil kartınızı, hakedişlerinizi, eşleşen talepleri ve hizmet ilanlarınızı yönetin.
            </p>
          </div>
          <button
            onClick={() => setShowNewService(!showNewService)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#047857]"
          >
            <PlusCircle className="h-4 w-4" />
            Yeni Hizmet İlanı Aç
          </button>
        </div>

        {feedback && (
          <div className="rounded-xl border border-[#059669]/30 bg-white px-4 py-3 text-sm font-medium text-[#059669]">
            {feedback}
          </div>
        )}

        {/* CÜZDAN & ÜYELİK */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#64748B]">
              <Wallet className="h-4 w-4 text-[#059669]" />
              {wallet?.payoutEnabled === true ? t.dashWalletAvail : 'Kayıtlı bakiye · para çekme kapalı'}
            </div>
            <div className="mt-2 text-2xl font-extrabold tabular-nums">
              {formatPrice(wallet?.availableBalance || 0)}
            </div>
            {wallet?.payoutEnabled === true && (wallet?.availableBalance || 0) >= 50 && (
              <button
                type="button"
                onClick={() => setShowPayoutForm(!showPayoutForm)}
                className="mt-2 rounded-lg bg-[#059669] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#047857]"
              >
                Para Çekme Talebi
              </button>
            )}
          </div>
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
            <div className="text-xs font-bold uppercase text-[#64748B]">{t.dashWalletPending}</div>
            <div className="mt-2 text-2xl font-extrabold tabular-nums text-[#4F46E5]">
              {formatPrice(wallet?.pendingBalance || 0)}
            </div>
          </div>
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6">
            <div className="text-xs font-bold uppercase text-[#64748B]">{t.dashWalletTotal}</div>
            <div className="mt-2 text-2xl font-extrabold tabular-nums text-[#059669]">
              {formatPrice(wallet?.totalEarnings || 0)}
            </div>
          </div>
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#0F172A] text-white p-6">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#34D399]">
              <Crown className="h-4 w-4" />
              Üyelik Planı
            </div>
            <div className="mt-2 text-xl font-extrabold">{sub?.plan?.name || 'Ücretsiz'}</div>
            <div className="mt-1 text-xs text-white/70">
              Kalan Teklif Kredisi:{' '}
              <span className="font-bold text-[#34D399]">
                {sub?.subscription?.remainingCredits ?? 0}
              </span>
            </div>
            {!sub?.isPremium && wallet?.payoutEnabled !== true && <p className="mt-2 text-xs text-white/70">Ücretli üyelik henüz açık değil.</p>}
            {!sub?.isPremium && wallet?.payoutEnabled === true && (
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => handleUpgradePlan('PRO')}
                  className="rounded-lg bg-[#34D399] px-2.5 py-1 text-[11px] font-bold text-[#0F172A]"
                >
                  PRO (₺299)
                </button>
                <button
                  onClick={() => handleUpgradePlan('AGENCY')}
                  className="rounded-lg border border-white/20 px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  AJANS (₺799)
                </button>
              </div>
            )}
          </div>
        </div>

        {((wallet?.payoutEnabled === true && showPayoutForm) || payouts.length > 0) && (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
            {wallet?.payoutEnabled === true && showPayoutForm && (
              <form onSubmit={handleRequestPayout} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <input
                  type="number"
                  required
                  min={50}
                  max={wallet?.availableBalance || undefined}
                  placeholder="Tutar (Min 50 TL)"
                  value={payoutForm.amount}
                  onChange={(e) => setPayoutForm({ ...payoutForm, amount: e.target.value })}
                  className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="TR IBAN"
                  value={payoutForm.iban}
                  onChange={(e) => setPayoutForm({ ...payoutForm, iban: e.target.value })}
                  className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  placeholder="Hesap Sahibi Ad Soyad"
                  value={payoutForm.accountHolder}
                  onChange={(e) => setPayoutForm({ ...payoutForm, accountHolder: e.target.value })}
                  className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-[#059669] py-2 text-xs font-bold text-white"
                >
                  Çekim Talebi Gönder
                </button>
              </form>
            )}
            {payouts.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[#64748B] uppercase">Son Para Çekme Taleplerim</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {payouts.slice(0, 6).map((p) => (
                    <div key={p.id} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs">
                      <span>₺{Number(p.amount).toLocaleString('tr-TR')}</span>
                      <span className="font-bold text-[#059669]">{p.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* PROFİL KARTI VE WHATSAPP */}
        <form
          onSubmit={handleSaveProfileCard}
          className="rounded-2xl border border-[#E2E8F0] bg-white p-6 sm:p-8 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-[#059669]" />
              Herkese Açık Profil Kartım
            </h2>
            <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-xl border border-[#E2E8F0] px-3 py-1.5 text-xs font-bold hover:border-[#059669]">
              <ImagePlus className="h-4 w-4 text-[#059669]" />
              Fotoğraf Yükle
              <input type="file" accept="image/*" onChange={handleUploadAvatar} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              placeholder="Görünen Ad / Firma Adı"
              value={profileForm.displayName}
              onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
              className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Unvan / Kısa Başlık"
              value={profileForm.headline}
              onChange={(e) => setProfileForm({ ...profileForm, headline: e.target.value })}
              className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <LocationPicker
              city={profileForm.city}
              onCityChange={(c) => setProfileForm((f) => ({ ...f, city: c }))}
            />
            <select
              value={profileForm.workMode}
              onChange={(e) =>
                setProfileForm({
                  ...profileForm,
                  workMode: e.target.value as 'REMOTE' | 'ONSITE' | 'HYBRID',
                })
              }
              className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              <option value="REMOTE">Uzaktan</option>
              <option value="ONSITE">Yerinde</option>
              <option value="HYBRID">Her İkisi</option>
            </select>
            <input
              type="text"
              placeholder="Uzmanlık Etiketleri (Virgülle)"
              value={profileForm.skillsText}
              onChange={(e) => setProfileForm({ ...profileForm, skillsText: e.target.value })}
              className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2">
              <MessageCircle className="h-4 w-4 text-[#25D366] shrink-0" />
              <input
                type="text"
                disabled={!sub?.isPremium}
                value={profileForm.whatsappNumber}
                onChange={(e) => setProfileForm({ ...profileForm, whatsappNumber: e.target.value })}
                placeholder={sub?.isPremium ? 'WhatsApp (+90532...)' : 'WhatsApp (PRO/AJANS Pakete Özel)'}
                className="w-full text-sm focus:outline-none disabled:bg-transparent"
              />
            </div>
          </div>

          <button
            type="submit"
            className="rounded-xl bg-[#0F172A] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#059669]"
          >
            Profil Kartını Kaydet
          </button>
        </form>

        {showNewService && (
          <form
            onSubmit={handleCreateService}
            className="max-w-2xl rounded-2xl border border-[#E2E8F0] bg-white p-8 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Yeni Hizmet İlanı Oluştur</h2>
              <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-xl border border-[#E2E8F0] px-3 py-1.5 text-xs font-bold hover:border-[#059669]">
                <ImagePlus className="h-4 w-4 text-[#059669]" />
                {srvForm.coverImageUrl ? 'Görsel Yüklendi ✓' : 'Kapak Görseli Yükle'}
                <input type="file" accept="image/*" onChange={handleUploadCover} className="hidden" />
              </label>
            </div>
            <select
              value={srvForm.categoryId}
              onChange={(e) => setSrvForm({ ...srvForm, categoryId: e.target.value })}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Hizmet Başlığı"
              value={srvForm.title}
              onChange={(e) => setSrvForm({ ...srvForm, title: e.target.value })}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            />
            <textarea
              required
              rows={3}
              placeholder="Açıklama"
              value={srvForm.description}
              onChange={(e) => setSrvForm({ ...srvForm, description: e.target.value })}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                required
                placeholder="Fiyat (TL)"
                value={srvForm.price}
                onChange={(e) => setSrvForm({ ...srvForm, price: e.target.value })}
                className="rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
              />
              <input
                type="number"
                required
                min={1}
                placeholder="Teslimat (Gün)"
                value={srvForm.deliveryDays}
                onChange={(e) => setSrvForm({ ...srvForm, deliveryDays: Number(e.target.value) })}
                className="rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
              />
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F7] p-4 space-y-2.5">
              <div className="text-xs font-bold text-[#0F172A]">Ek Hizmet Seçenekleri (Opsiyonel)</div>
              {srvForm.extras.map((ex) => (
                <div key={ex.key} className="flex items-center justify-between rounded-lg bg-white px-3 py-2 text-xs border border-[#E2E8F0]">
                  <span>{ex.title}</span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#059669]">+₺{Number(ex.price).toLocaleString('tr-TR')}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSrvForm({
                          ...srvForm,
                          extras: srvForm.extras.filter((item) => item.key !== ex.key),
                        })
                      }
                      className="text-red-500 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  placeholder="Örn: Ek Hızlı Teslimat (24 Saat)"
                  value={newExtraTitle}
                  onChange={(e) => setNewExtraTitle(e.target.value)}
                  className="flex-1 min-w-[180px] rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  placeholder="Ek Ücret (TL)"
                  value={newExtraPrice}
                  onChange={(e) => setNewExtraPrice(e.target.value)}
                  className="w-28 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newExtraTitle.trim() || Number(newExtraPrice) <= 0) return;
                    const key = `extra_${Date.now()}`;
                    setSrvForm({
                      ...srvForm,
                      extras: [
                        ...srvForm.extras,
                        { key, title: newExtraTitle.trim(), price: Number(newExtraPrice).toFixed(2) },
                      ],
                    });
                    setNewExtraTitle('');
                    setNewExtraPrice('500');
                  }}
                  className="rounded-xl border border-[#059669] px-3 py-2 text-xs font-bold text-[#059669] hover:bg-[#059669] hover:text-white"
                >
                  + Ek Hizmet Ekle
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="rounded-xl bg-[#059669] px-6 py-3 text-sm font-bold text-white"
            >
              Onaya Gönder
            </button>
          </form>
        )}

        {/* BANA GELEN YEREL TALEPLER (ARMUT MODELİ) */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <MapPin className="h-5 w-5 text-[#4F46E5]" />
            Bana Gelen Yerel Hizmet Talepleri ({matches.length})
          </h2>
          {matches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-6 text-xs text-[#64748B]">
              Bölgenizde henüz eşleşen yeni bir talep yok.
            </div>
          ) : (
            matches.map((m) => (
              <div key={m.match.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-[#4F46E5]">
                      {m.request.city} {m.request.district || ''} • Eşleşme Skoru: {m.match.matchScore}
                    </div>
                    <div className="font-bold text-base">{m.request.title}</div>
                    <p className="text-xs text-[#475569] mt-1">{m.request.description}</p>
                  </div>
                  {m.match.quotedPrice ? (
                    <span className="rounded-lg bg-[#059669]/10 px-3 py-1.5 text-xs font-bold text-[#059669]">
                      Teklifiniz: ₺{Number(m.match.quotedPrice).toLocaleString('tr-TR')}
                    </span>
                  ) : (
                    <button
                      onClick={() => setQuoteReqId(quoteReqId === m.request.id ? null : m.request.id)}
                      className="rounded-xl bg-[#4F46E5] px-4 py-2 text-xs font-bold text-white"
                    >
                      Fiyat Teklifi Ver
                    </button>
                  )}
                </div>

                {quoteReqId === m.request.id && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 border-t border-[#E2E8F0] pt-3">
                    <input
                      type="number"
                      placeholder="Fiyat (TL)"
                      value={quotePrice}
                      onChange={(e) => setQuotePrice(e.target.value)}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                    <input
                      type="number"
                      min={1}
                      placeholder="Gün"
                      value={quoteDays}
                      onChange={(e) => setQuoteDays(Number(e.target.value))}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Kısa mesaj..."
                      value={quoteMsg}
                      onChange={(e) => setQuoteMsg(e.target.value)}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                    <button
                      onClick={() => handleSendQuote(m.request.id)}
                      className="rounded-xl bg-[#059669] py-2 text-xs font-bold text-white"
                    >
                      Teklifi Gönder
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>

        {/* HİZMET İLANLARIM */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Briefcase className="h-5 w-5 text-[#059669]" />
            {t.dashMyServices} ({myServices.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {myServices.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase text-[#059669]">{s.status}</span>
                    <div className="font-bold text-sm mt-0.5">{s.title}</div>
                    <div className="text-xs text-[#64748B] mt-1">
                      {s.viewCount} görüntülenme • {s.orderCount} sipariş
                      {s.extras && s.extras.length > 0 ? ` • ${s.extras.length} ek hizmet` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() =>
                        editingServiceId === s.id ? setEditingServiceId(null) : handleStartEdit(s)
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] px-3 py-1.5 text-xs font-bold hover:border-[#059669] hover:text-[#059669]"
                    >
                      {editingServiceId === s.id ? (
                        <>
                          <X className="h-3.5 w-3.5" />
                          Kapat
                        </>
                      ) : (
                        <>
                          <Pencil className="h-3.5 w-3.5" />
                          Düzenle
                        </>
                      )}
                    </button>
                    {s.status === 'ACTIVE' && (
                      <button
                        onClick={() => handlePauseService(s.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] px-3 py-1.5 text-xs font-bold hover:border-amber-500"
                      >
                        <PauseCircle className="h-3.5 w-3.5" />
                        Duraklat
                      </button>
                    )}
                    {s.status === 'PAUSED' && (
                      <button
                        onClick={() => handleResumeService(s.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#059669] px-3 py-1.5 text-xs font-bold text-[#059669] hover:bg-[#059669] hover:text-white"
                      >
                        Yayına Al
                      </button>
                    )}
                    <button
                      onClick={async () => {
                        try {
                          await apiFetch(`/services/${s.id}`, { method: 'DELETE' });
                          setFeedback('Hizmet ilanı arşivlendi.');
                          load();
                        } catch (err) {
                          setFeedback(err instanceof Error ? err.message : 'İlan silinemedi.');
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50"
                      title="İlanı Arşivle / Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {editingServiceId === s.id && (
                  <form onSubmit={handleUpdateService} className="border-t border-[#E2E8F0] pt-3 space-y-3">
                    <input
                      type="text"
                      required
                      value={editForm.title}
                      onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                      placeholder="Hizmet Başlığı"
                      className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                    <textarea
                      required
                      rows={3}
                      value={editForm.description}
                      onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                      placeholder="Açıklama"
                      className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-xl border border-[#E2E8F0] px-3 py-1.5 text-xs font-bold hover:border-[#059669]">
                        <ImagePlus className="h-3.5 w-3.5 text-[#059669]" />
                        {editForm.coverImageUrl ? 'Kapak Görseli Yüklendi ✓' : 'Kapak Görselini Değiştir'}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              const up = await uploadFile(f);
                              setEditForm((prev) => ({ ...prev, coverImageUrl: up.url }));
                            } catch {
                              setFeedback('Kapak görseli yüklenemedi.');
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        required
                        min={10}
                        value={editForm.price}
                        onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                        placeholder="Başlangıç Fiyatı (TL)"
                        className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        required
                        min={1}
                        value={editForm.deliveryDays}
                        onChange={(e) => setEditForm({ ...editForm, deliveryDays: Number(e.target.value) })}
                        placeholder="Teslimat (Gün)"
                        className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="rounded-xl border border-[#E2E8F0] bg-[#FAF9F7] p-3 space-y-2">
                      <div className="text-[11px] font-bold text-[#0F172A]">Ek Hizmet Seçenekleri</div>
                      {editForm.extras.map((ex) => (
                        <div key={ex.key} className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 text-xs border border-[#E2E8F0]">
                          <span>{ex.title}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#059669]">+₺{Number(ex.price).toLocaleString('tr-TR')}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setEditForm({
                                  ...editForm,
                                  extras: editForm.extras.filter((item) => item.key !== ex.key),
                                })
                              }
                              className="text-red-500 hover:text-red-700"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          placeholder="Ek hizmet başlığı (Örn: Ek Hızlı Teslimat)"
                          value={editExtraTitle}
                          onChange={(e) => setEditExtraTitle(e.target.value)}
                          className="flex-1 min-w-[150px] rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          placeholder="TL"
                          value={editExtraPrice}
                          onChange={(e) => setEditExtraPrice(e.target.value)}
                          className="w-20 rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!editExtraTitle.trim() || Number(editExtraPrice) <= 0) return;
                            const key = `extra_${Date.now()}`;
                            setEditForm({
                              ...editForm,
                              extras: [
                                ...editForm.extras,
                                { key, title: editExtraTitle.trim(), price: Number(editExtraPrice).toFixed(2) },
                              ],
                            });
                            setEditExtraTitle('');
                            setEditExtraPrice('500');
                          }}
                          className="rounded-xl border border-[#059669] px-2.5 py-1.5 text-xs font-bold text-[#059669] hover:bg-[#059669] hover:text-white"
                        >
                          + Ekle
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white"
                    >
                      Değişiklikleri Kaydet
                    </button>
                  </form>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* SİPARİŞLERİM */}
        <section>
          <h2 className="text-lg font-bold mb-4">{t.dashOrders}</h2>
          <div className="space-y-3">
            {orders.map((ord) => (
              <div
                key={ord.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-mono text-[#64748B]">
                      {ord.orderNumber} • <span className="font-bold text-[#059669]">{ord.status}</span>
                    </div>
                    <div className="font-bold text-[#0F172A] mt-0.5">{ord.title}</div>
                    {ord.selectedExtras && ord.selectedExtras.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {ord.selectedExtras.map((ex) => (
                          <span
                            key={ex.key}
                            className="rounded-md bg-[#059669]/10 px-2 py-0.5 text-[10px] font-semibold text-[#059669]"
                          >
                            + {ex.title}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-extrabold tabular-nums">
                      Net {formatPrice(ord.netProviderAmount)}
                    </span>
                    {(ord.status === 'IN_PROGRESS' || ord.status === 'REVISION_REQUESTED') && (
                      <button
                        onClick={() =>
                          setDeliverOrderId(deliverOrderId === ord.id ? null : ord.id)
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white hover:bg-[#059669]"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Teslim Et
                      </button>
                    )}
                  </div>
                </div>

                {deliverOrderId === ord.id && (
                  <div className="border-t border-[#E2E8F0] pt-3 space-y-2.5">
                    <textarea
                      rows={2}
                      value={deliverMessage}
                      onChange={(e) => setDeliverMessage(e.target.value)}
                      placeholder="Teslimat notunuzu yazın..."
                      className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer rounded-xl border border-[#E2E8F0] px-3 py-1.5 text-xs font-bold hover:border-[#059669]">
                        <ImagePlus className="h-3.5 w-3.5 text-[#059669]" />
                        {deliverFileUrls.length > 0
                          ? `${deliverFileUrls.length} Dosya Eklendi ✓`
                          : 'Teslimat Dosyası Ekle (Opsiyonel)'}
                        <input
                          type="file"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              const up = await uploadFile(f);
                              setDeliverFileUrls((prev) => [...prev, up.url]);
                            } catch {
                              setFeedback('Dosya yüklenemedi.');
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                      <button
                        onClick={() => handleDeliver(ord.id)}
                        className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white"
                      >
                        Teslimatı Gönder
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* MÜŞTERİ DEĞERLENDİRMELERİ */}
        {reviews.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-lg font-bold">Müşteri Değerlendirmeleri ({reviews.length})</h2>
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#D97706]">★ {rev.overallRating}/5</span>
                    <span className="text-[#64748B]">{new Date(rev.createdAt).toLocaleDateString('tr-TR')}</span>
                  </div>
                  {rev.comment && <p className="text-sm text-[#0F172A]">{rev.comment}</p>}
                  {rev.response ? (
                    <div className="rounded-xl border-l-2 border-[#059669] bg-[#FAF9F7] px-3 py-2 text-xs">
                      <span className="font-bold text-[#059669]">Yanıtınız: </span>
                      {rev.response}
                    </div>
                  ) : (
                    <div>
                      {replyReviewId === rev.id ? (
                        <div className="flex gap-2 pt-1">
                          <input
                            type="text"
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder="Müşteri yorumuna yanıt yazın..."
                            className="flex-1 rounded-xl border border-[#E2E8F0] px-3 py-1.5 text-xs"
                          />
                          <button
                            onClick={async () => {
                              if (!replyText.trim()) return;
                              await apiFetch(`/reviews/${rev.id}/respond`, {
                                method: 'PATCH',
                                body: JSON.stringify({ response: replyText }),
                              });
                              setReplyReviewId(null);
                              setReplyText('');
                              setFeedback('Değerlendirmeye yanıtınız eklendi!');
                              load();
                            }}
                            className="rounded-xl bg-[#059669] px-3.5 py-1.5 text-xs font-bold text-white"
                          >
                            Yanıtla
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setReplyReviewId(rev.id)}
                          className="text-xs font-bold text-[#059669] hover:underline"
                        >
                          Yoruma Yanıt Ver
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
      <div className="w-full px-4 sm:px-6 lg:px-10"><SponsorControls /></div>
      <Footer />
    </div>
  );
}
