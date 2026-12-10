'use client';

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  FolderPlus,
  Heart,
  MapPin,
  MessageSquare,
  Package,
  RefreshCw,
  Star,
  UserCheck,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { LocationPicker } from '@/components/LocationPicker';
import { apiFetch, getToken } from '@/lib/api';
import { allowedLoginDestination, clearIntentDraft, PROJECT_CONTINUATION, readIntentDraft, REQUEST_CONTINUATION } from '@/lib/request-draft';
import { useI18n } from '@/lib/i18n';

interface OrderItem {
  id: string;
  orderNumber: string;
  providerId: string;
  title: string;
  grossAmount: string;
  status: string;
  revisionLimit: number;
  revisionsUsed: number;
  selectedExtras?: { key: string; title: string; price: string }[];
  deliveries?: { id: string; message: string; fileUrls: string[]; createdAt: string }[];
}

interface MyProject {
  id: string;
  title: string;
  status: string;
  budgetMin: string;
  budgetMax: string;
  proposals: {
    proposal: { id: string; price: string; deliveryDays: number; coverLetter: string; status: string };
    providerName: string;
    providerUsername: string;
    providerRating: string;
  }[];
}

interface MyRequest {
  id: string;
  title: string;
  city: string;
  district: string | null;
  status: string;
  matches: {
    match: { id: string; quotedPrice: string | null; estimatedDays: number | null; message: string | null; status: string };
    providerName: string;
    providerUsername: string;
    providerRating: string;
  }[];
}

interface Category {
  id: string;
  name: string;
  categoryType?: 'DIGITAL' | 'PHYSICAL';
  children?: Category[];
}

interface FavoriteRow {
  favoriteId: string;
  service: { id: string; title: string; slug: string; city: string | null; averageRating: string };
  providerName: string;
  providerUsername: string;
}

function flattenCategories(cats: Category[]): Category[] {
  return cats.flatMap((category) => [category, ...flattenCategories(category.children ?? [])]);
}

export default function CustomerDashboardPage() {
  const { t, formatPrice } = useI18n();
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [myProjects, setMyProjects] = useState<MyProject[]>([]);
  const [myRequests, setMyRequests] = useState<MyRequest[]>([]);
  const [favorites, setFavorites] = useState<FavoriteRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const localCategories = flattenCategories(categories).filter((c) => c.categoryType === 'PHYSICAL');
  const [tab, setTab] = useState<'ORDERS' | 'MY_PROJECTS' | 'MY_REQUESTS' | 'FAVORITES' | 'NEW_PROJECT' | 'NEW_REQUEST' | 'PROFILE'>('ORDERS');
  const requestSubmit = useRef(false);
  const requestKey = useRef<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [checkoutMode, setCheckoutMode] = useState('DISABLED');

  const [revOrderId, setRevOrderId] = useState<string | null>(null);
  const [revReason, setRevReason] = useState('');
  const [dispOrderId, setDispOrderId] = useState<string | null>(null);
  const [dispReason, setDispReason] = useState('');
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const [projForm, setProjForm] = useState({
    categoryId: '',
    title: '',
    description: '',
    budgetMin: '5000',
    budgetMax: '15000',
  });

  const [reqForm, setReqForm] = useState({
    categoryId: '',
    title: '',
    description: '',
    city: 'İstanbul',
    district: '',
  });

  const [profileForm, setProfileForm] = useState({
    displayName: '',
    headline: '',
    city: 'İstanbul',
  });

  const load = async () => {
    if (!getToken()) return;
    try {
      const [ords, projs, reqs, cats, me, favs, checkout] = await Promise.all([
        apiFetch<OrderItem[]>('/orders/me'),
        apiFetch<MyProject[]>('/projects/me'),
        apiFetch<MyRequest[]>('/requests/me'),
        apiFetch<Category[]>('/categories'),
        apiFetch<{ profile?: { displayName?: string; headline?: string; city?: string } }>('/auth/me'),
        apiFetch<FavoriteRow[]>('/services/favorites/me').catch(() => []),
        apiFetch<{ mode: string }>('/orders/checkout-mode').catch(() => ({ mode: 'DISABLED' })),
      ]);
      setCheckoutMode(checkout.mode);
      setFavorites(favs);
      setOrders(ords);
      setMyProjects(projs);
      setMyRequests(reqs);
      setCategories(cats);
      if (me.profile) {
        setProfileForm({
          displayName: me.profile.displayName || '',
          headline: me.profile.headline || '',
          city: me.profile.city || 'İstanbul',
        });
      }
      if (cats.length > 0) {
        setProjForm((f) => ({ ...f, categoryId: flattenCategories(cats).some((c) => c.id === f.categoryId) ? f.categoryId : cats[0].id }));
        const available = flattenCategories(cats).filter((c) => c.categoryType === 'PHYSICAL');
        setReqForm((f) => ({ ...f, categoryId: available.some((c) => c.id === f.categoryId) ? f.categoryId : '' }));
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Veriler yüklenemedi.');
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const kind = params.get('taslak');
    if (!getToken()) {
      const next = allowedLoginDestination(kind === 'talep' ? REQUEST_CONTINUATION : kind === 'proje' ? PROJECT_CONTINUATION : null);
      window.location.replace('/giris' + (next === '/musteri' ? '' : '?next=' + encodeURIComponent(next)));
      return;
    }
    const draft = readIntentDraft(kind);
    if (draft?.kind === 'talep') {
      setReqForm({ categoryId: draft.categoryId, title: draft.title, description: draft.description, city: draft.city, district: draft.district });
      requestKey.current = draft.key;
      setTab('NEW_REQUEST');
    } else if (draft?.kind === 'proje') {
      setProjForm((f) => ({ ...f, categoryId: draft.categoryId, title: draft.title, description: draft.description }));
      setTab('NEW_PROJECT');
    } else if (kind) setFeedback('Taslağın süresi doldu veya bu sekmede bulunamadı.');
    load();
    const id = params.get('odemeTest');
    if (id && /^[0-9a-f-]{36}$/i.test(id)) {
      apiFetch<{ phase: string }>(`/orders/${id}/checkout`)
        .then(({ phase }) => setFeedback(
          phase === 'TEST_VERIFIED' ? 'iyzico test sonucu doğrulandı. Para çekilmedi ve sipariş başlatılmadı.'
            : phase === 'TEST_NOT_APPROVED' ? 'iyzico test sonucu onaylanmadı.'
              : 'Test sonucu henüz doğrulanmadı. Para çekilmedi.'
        ))
        .catch(() => setFeedback('iyzico test sonucu okunamadı. Para çekilmedi.'));
    }
  }, []);

  const handleMessageProvider = async (providerId: string, orderId: string) => {
    try {
      await apiFetch('/messaging/conversations', {
        method: 'POST',
        body: JSON.stringify({ recipientId: providerId, orderId }),
      });
      window.location.href = '/mesajlar';
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Mesaj başlatılamadı.');
    }
  };

  const handleApproveOrder = async (orderId: string) => {
    try {
      await apiFetch(`/orders/${orderId}/approve`, { method: 'POST' });
      setFeedback('Sipariş onaylandı.');
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Onay başarısız.');
    }
  };

  const handleRequestRevision = async (orderId: string) => {
    if (!revReason.trim()) return;
    try {
      await apiFetch(`/orders/${orderId}/revision`, {
        method: 'POST',
        body: JSON.stringify({ reason: revReason }),
      });
      setFeedback('Revizyon talebiniz uzmana iletildi.');
      setRevOrderId(null);
      setRevReason('');
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Revizyon istenemedi.');
    }
  };

  const handleOpenDispute = async (orderId: string) => {
    if (!dispReason.trim()) return;
    try {
      await apiFetch('/disputes', {
        method: 'POST',
        body: JSON.stringify({ orderId, reason: dispReason }),
      });
      setFeedback('Uyuşmazlık kaydı açıldı. Moderatör ekibimiz inceleyecektir.');
      setDispOrderId(null);
      setDispReason('');
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Uyuşmazlık açılamadı.');
    }
  };

  const handleSubmitReview = async (orderId: string) => {
    try {
      await apiFetch('/reviews', {
        method: 'POST',
        body: JSON.stringify({
          orderId,
          overallRating: reviewRating,
          qualityRating: reviewRating,
          communicationRating: reviewRating,
          timelinessRating: reviewRating,
          comment: reviewComment,
        }),
      });
      setFeedback('Değerlendirmeniz yayınlandı!');
      setReviewOrderId(null);
      setReviewComment('');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Yorum gönderilemedi.');
    }
  };

  const handleAcceptProposal = async (projectId: string, proposalId: string) => {
    try {
      await apiFetch(`/projects/${projectId}/proposals/${proposalId}/accept`, { method: 'POST' });
      const ord = await apiFetch<{ id: string; orderNumber: string }>('/orders', {
        method: 'POST',
        body: JSON.stringify({ purchaseModel: 'PROJECT_PROPOSAL', sourceId: proposalId }),
      });
      setFeedback(`Teklif kabul edildi ve sipariş (${ord.orderNumber}) oluşturuldu; ödeme alınmadı.`);
      setTab('ORDERS');
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Teklif kabul edilemedi.');
    }
  };

  const handleSelectRequestMatch = async (requestId: string, matchId: string) => {
    try {
      await apiFetch(`/requests/${requestId}/matches/${matchId}/select`, { method: 'POST' });
      const ord = await apiFetch<{ id: string; orderNumber: string }>('/orders', {
        method: 'POST',
        body: JSON.stringify({ purchaseModel: 'SERVICE_REQUEST', sourceId: matchId }),
      });
      setFeedback(`Uzman seçildi ve sipariş (${ord.orderNumber}) oluşturuldu; ödeme alınmadı.`);
      setTab('ORDERS');
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Uzman seçilemedi.');
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/projects', { method: 'POST', body: JSON.stringify(projForm) });
      clearIntentDraft();
      if (window.location.search.includes('taslak=')) window.history.replaceState(null, '', '/musteri');
      setFeedback('Proje ilanı yayınlandı! Uzmanlar teklif gönderebilir.');
      setProjForm({ ...projForm, title: '', description: '' });
      setTab('MY_PROJECTS');
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Proje oluşturulamadı.');
    }
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requestSubmit.current) return;
    requestSubmit.current = true;
    setPublishing(true);
    requestKey.current ??= crypto.randomUUID();
    try {
      const res = await apiFetch<{ matchedCount: number }>('/requests', {
        method: 'POST',
        body: JSON.stringify({ ...reqForm, clientRequestId: requestKey.current }),
      });
      requestKey.current = null;
      clearIntentDraft();
      if (window.location.search.includes('taslak=')) window.history.replaceState(null, '', '/musteri');
      setFeedback(`Hizmet talebiniz yayınlandı! Bölgenizde ${res.matchedCount} uzman ile eşleştirildi.`);
      setReqForm({ ...reqForm, title: '', description: '' });
      setTab('MY_REQUESTS');
      load();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Talep oluşturulamadı.');
    } finally {
      requestSubmit.current = false;
      setPublishing(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/profiles/me', { method: 'PATCH', body: JSON.stringify(profileForm) });
      setFeedback('İşveren profil kartınız güncellendi!');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Profil güncellenemedi.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="w-full flex-1 px-4 py-10 sm:px-6 lg:px-10 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{t.navCustomerPanel}</h1>
            <p className="text-sm text-[#475569]">
              Siparişlerinizi, projelerinize gelen teklifleri ve hizmet taleplerinizi tek yerden yönetin.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setTab('ORDERS')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === 'ORDERS' ? 'bg-[#0F172A] text-white' : 'bg-white border border-[#E2E8F0]'
              }`}
            >
              <Package className="h-4 w-4" />
              {t.dashOrders} ({orders.length})
            </button>
            <button
              onClick={() => setTab('MY_PROJECTS')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === 'MY_PROJECTS' ? 'bg-[#0F172A] text-white' : 'bg-white border border-[#E2E8F0]'
              }`}
            >
              <ClipboardList className="h-4 w-4" />
              {t.dashMyProjects} ({myProjects.length})
            </button>
            <button
              onClick={() => setTab('MY_REQUESTS')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === 'MY_REQUESTS' ? 'bg-[#0F172A] text-white' : 'bg-white border border-[#E2E8F0]'
              }`}
            >
              <MapPin className="h-4 w-4" />
              {t.dashMyRequests} ({myRequests.length})
            </button>
            <button
              onClick={() => setTab('NEW_PROJECT')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === 'NEW_PROJECT' ? 'bg-[#059669] text-white' : 'bg-white border border-[#E2E8F0]'
              }`}
            >
              <FolderPlus className="h-4 w-4" />
              Proje Aç
            </button>
            <button
              onClick={() => setTab('NEW_REQUEST')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === 'NEW_REQUEST' ? 'bg-[#4F46E5] text-white' : 'bg-white border border-[#E2E8F0]'
              }`}
            >
              <MapPin className="h-4 w-4" />
              Talep Aç
            </button>
            <button
              onClick={() => setTab('FAVORITES')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === 'FAVORITES' ? 'bg-[#0F172A] text-white' : 'bg-white border border-[#E2E8F0]'
              }`}
            >
              <Heart className="h-4 w-4 text-red-500" />
              {t.dashFavorites} ({favorites.length})
            </button>
            <button
              onClick={() => setTab('PROFILE')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === 'PROFILE' ? 'bg-[#0F172A] text-white' : 'bg-white border border-[#E2E8F0]'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              {t.dashProfile}
            </button>
          </div>
        </div>

        {feedback && (
          <div className="rounded-xl border border-[#059669]/30 bg-white px-4 py-3 text-sm font-medium text-[#059669]">
            {feedback}
          </div>
        )}

        {tab === 'ORDERS' && (
          <div className="space-y-4">
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-10 text-center text-sm text-[#475569]">
                Henüz bir siparişiniz bulunmuyor.
              </div>
            ) : (
              orders.map((ord) => (
                <div key={ord.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-mono text-[#64748B]">
                        <span>{ord.orderNumber}</span>
                        <span>•</span>
                        <span className="font-sans font-bold text-[#059669]">{ord.status}</span>
                        <span>•</span>
                        <span>
                          Revizyon: {ord.revisionsUsed}/{ord.revisionLimit}
                        </span>
                      </div>
                      <h3 className="mt-1 text-base font-bold text-[#0F172A]">{ord.title}</h3>
                      {ord.selectedExtras && ord.selectedExtras.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {ord.selectedExtras.map((ex) => (
                            <span
                              key={ex.key}
                              className="rounded-md bg-[#059669]/10 px-2 py-0.5 text-[11px] font-semibold text-[#059669]"
                            >
                              + {ex.title} (₺{Number(ex.price).toLocaleString('tr-TR')})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-lg font-extrabold tabular-nums mr-2">
                        {formatPrice(ord.grossAmount)}
                      </span>
                      <button
                        onClick={() => handleMessageProvider(ord.providerId, ord.id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-bold hover:border-[#0F172A]"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Mesaj
                      </button>

                      {ord.status === 'CREATED' && (
                        <>
                          {checkoutMode === 'IYZICO_SANDBOX' ? (
                            <button
                              onClick={async () => {
                                try {
                                  const result = await apiFetch<{ mode: string; checkoutUrl: string }>(`/orders/${ord.id}/checkout`, { method: 'POST' });
                                  const url = new URL(result.checkoutUrl);
                                  if (result.mode !== 'IYZICO_SANDBOX' || url.origin !== 'https://sandbox-api.iyzipay.com' ||
                                      !url.pathname.startsWith('/checkoutform/') || url.username || url.password) {
                                    throw new Error('iyzico test bağlantısı doğrulanamadı.');
                                  }
                                  window.location.assign(url.href);
                                } catch (err) {
                                  setFeedback(err instanceof Error ? err.message : 'Test ödemesi başlatılamadı.');
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#059669] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#047857]"
                            >
                              iyzico test ödemesi
                            </button>
                          ) : (
                            <span className="text-xs text-[#475569]">Çevrim içi ödeme henüz açık değil.</span>
                          )}                          <button
                            onClick={async () => {
                              try {
                                await apiFetch(`/orders/${ord.id}/cancel`, { method: 'POST' });
                                setFeedback(`${ord.orderNumber} iptal edildi.`);
                                load();
                              } catch (err) {
                                setFeedback(err instanceof Error ? err.message : 'İptal edilemedi.');
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
                          >
                            İptal Et
                          </button>
                        </>
                      )}

                      {ord.status === 'DELIVERED' && (
                        <>
                          <button
                            onClick={() => handleApproveOrder(ord.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#059669] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#047857]"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Onayla
                          </button>
                          <button
                            onClick={() => setRevOrderId(revOrderId === ord.id ? null : ord.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#4F46E5] px-3.5 py-2 text-xs font-bold text-white"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Revizyon İste
                          </button>
                        </>
                      )}

                      {ord.status !== 'COMPLETED' &&
                        ord.status !== 'REFUNDED' &&
                        ord.status !== 'DISPUTED' &&
                        ord.status !== 'CANCELLED' &&
                        ord.status !== 'CREATED' && (
                        <button
                          onClick={() => setDispOrderId(dispOrderId === ord.id ? null : ord.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50"
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Sorun Bildir
                        </button>
                      )}

                      {ord.status === 'COMPLETED' && (
                        <button
                          onClick={() => setReviewOrderId(reviewOrderId === ord.id ? null : ord.id)}
                          className="inline-flex items-center gap-1 rounded-xl bg-[#0F172A] px-3.5 py-2 text-xs font-bold text-white"
                        >
                          <Star className="h-3.5 w-3.5 text-[#F59E0B]" />
                          Değerlendir
                        </button>
                      )}
                    </div>
                  </div>

                  {ord.deliveries && ord.deliveries.length > 0 && (
                    <div className="rounded-xl border border-[#059669]/20 bg-[#FAF9F7] p-3.5 space-y-2">
                      <div className="text-[11px] font-bold uppercase text-[#059669]">
                        Uzman Teslimatı ({ord.deliveries.length})
                      </div>
                      {ord.deliveries.map((del) => (
                        <div key={del.id} className="text-xs text-[#0F172A] space-y-1">
                          <p>{del.message}</p>
                          {del.fileUrls && del.fileUrls.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {del.fileUrls.map((url, i) => (
                                <a
                                  key={i}
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#059669]/30 bg-white px-2.5 py-1 text-[11px] font-bold text-[#059669] hover:bg-[#059669] hover:text-white"
                                >
                                  Teslimat Dosyası #{i + 1}
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {revOrderId === ord.id && (
                    <div className="flex gap-2 border-t border-[#E2E8F0] pt-3">
                      <input
                        type="text"
                        placeholder="Revizyon nedeninizi yazın..."
                        value={revReason}
                        onChange={(e) => setRevReason(e.target.value)}
                        className="flex-1 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                      />
                      <button
                        onClick={() => handleRequestRevision(ord.id)}
                        className="rounded-xl bg-[#4F46E5] px-4 py-2 text-xs font-bold text-white"
                      >
                        Gönder
                      </button>
                    </div>
                  )}

                  {dispOrderId === ord.id && (
                    <div className="flex gap-2 border-t border-[#E2E8F0] pt-3">
                      <input
                        type="text"
                        placeholder="Uyuşmazlık / iade talebi gerekçenizi yazın..."
                        value={dispReason}
                        onChange={(e) => setDispReason(e.target.value)}
                        className="flex-1 rounded-xl border border-red-200 px-3 py-2 text-xs"
                      />
                      <button
                        onClick={() => handleOpenDispute(ord.id)}
                        className="rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white"
                      >
                        Uyuşmazlık Aç
                      </button>
                    </div>
                  )}

                  {reviewOrderId === ord.id && (
                    <div className="flex flex-col sm:flex-row gap-2 border-t border-[#E2E8F0] pt-3">
                      <select
                        value={reviewRating}
                        onChange={(e) => setReviewRating(Number(e.target.value))}
                        className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs font-bold"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} Yıldız
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Deneyiminizi paylaşın..."
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        className="flex-1 rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                      />
                      <button
                        onClick={() => handleSubmitReview(ord.id)}
                        className="rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white"
                      >
                        Yorumu Gönder
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'MY_PROJECTS' && (
          <div className="space-y-4">
            {myProjects.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-10 text-center text-sm text-[#475569]">
                Henüz açtığınız bir proje yok.
              </div>
            ) : (
              myProjects.map((p) => (
                <div key={p.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-[#059669]">{p.status}</span>
                      <h3 className="text-lg font-bold">{p.title}</h3>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold tabular-nums">
                        ₺{Number(p.budgetMin).toLocaleString('tr-TR')}–₺{Number(p.budgetMax).toLocaleString('tr-TR')}
                      </span>
                      {p.status === 'OPEN' && (
                        <button
                          onClick={async () => {
                            try {
                              await apiFetch(`/projects/${p.id}/close`, { method: 'PATCH' });
                              setFeedback('Proje ilanı kapatıldı.');
                              load();
                            } catch (err) {
                              setFeedback(err instanceof Error ? err.message : 'Proje kapatılamadı.');
                            }
                          }}
                          className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50"
                        >
                          İlanı Kapat
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-[#E2E8F0] pt-3 space-y-2">
                    <div className="text-xs font-bold uppercase text-[#64748B]">
                      Gelen Teklifler ({p.proposals.length})
                    </div>
                    {p.proposals.map((pr) => (
                      <div
                        key={pr.proposal.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#F8FAFC] p-4"
                      >
                        <div>
                          <div className="font-bold text-sm">
                            {pr.providerName}{' '}
                            <span className="text-xs text-[#64748B]">(★ {pr.providerRating})</span>
                          </div>
                          <p className="text-xs text-[#475569] mt-1">{pr.proposal.coverLetter}</p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <div className="font-extrabold tabular-nums">
                              ₺{Number(pr.proposal.price).toLocaleString('tr-TR')}
                            </div>
                            <div className="text-[11px] text-[#64748B]">
                              {pr.proposal.deliveryDays} gün
                            </div>
                          </div>
                          {p.status === 'OPEN' && pr.proposal.status === 'PENDING' && (
                            <button
                              onClick={() => handleAcceptProposal(p.id, pr.proposal.id)}
                              className="rounded-xl bg-[#059669] px-3.5 py-2 text-xs font-bold text-white"
                            >
                              Kabul Et & Başlat
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'MY_REQUESTS' && (
          <div className="space-y-4">
            {myRequests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-10 text-center text-sm text-[#475569]">
                Henüz hizmet talebiniz bulunmuyor.
              </div>
            ) : (
              myRequests.map((r) => (
                <div key={r.id} className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-[#4F46E5]">
                        {r.status} • {r.city} {r.district || ''}
                      </span>
                      <h3 className="text-lg font-bold">{r.title}</h3>
                    </div>
                    {r.status !== 'ASSIGNED' && r.status !== 'CANCELLED' && (
                      <button
                        onClick={async () => {
                          try {
                            await apiFetch(`/requests/${r.id}/close`, { method: 'PATCH' });
                            setFeedback('Hizmet talebi kapatıldı.');
                            load();
                          } catch (err) {
                            setFeedback(err instanceof Error ? err.message : 'Talep kapatılamadı.');
                          }
                        }}
                        className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50"
                      >
                        Talebi Kapat
                      </button>
                    )}
                  </div>
                  <div className="border-t border-[#E2E8F0] pt-3 space-y-2">
                    <div className="text-xs font-bold uppercase text-[#64748B]">
                      Eşleşen Uzmanlar & Teklifler ({r.matches.length})
                    </div>
                    {[...r.matches].sort((a,b) => Number(a.match.quotedPrice ?? Infinity) - Number(b.match.quotedPrice ?? Infinity)).map((m) => (
                      <div
                        key={m.match.id}
                        className="flex items-center justify-between rounded-xl bg-[#F8FAFC] p-4"
                      >
                        <div>
                          <div className="font-bold text-sm">
                            {m.providerName} (★ {m.providerRating})
                          </div>
                          <div className="text-xs text-[#475569]">
                            {m.match.message || 'Uzman henüz fiyat teklifi göndermedi.'}{m.match.estimatedDays != null && <> · {m.match.estimatedDays} gün</>}
                          </div>
                        </div>
                        {m.match.quotedPrice && r.status !== 'ASSIGNED' && (
                          <div className="flex items-center gap-3">
                            <span className="font-extrabold tabular-nums">
                              ₺{Number(m.match.quotedPrice).toLocaleString('tr-TR')}
                            </span>
                            <button
                              onClick={() => handleSelectRequestMatch(r.id, m.match.id)}
                              className="rounded-xl bg-[#4F46E5] px-3.5 py-2 text-xs font-bold text-white"
                            >
                              Seç & Başlat
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'NEW_PROJECT' && (
          <form
            onSubmit={handleCreateProject}
            className="max-w-2xl rounded-2xl border border-[#E2E8F0] bg-white p-8 space-y-4"
          >
            <h2 className="text-lg font-bold">Yeni Proje İlanı (Upwork Modeli)</h2>
            <select
              value={projForm.categoryId}
              onChange={(e) => setProjForm({ ...projForm, categoryId: e.target.value })}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            >
              {flattenCategories(categories).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={projForm.title}
              onChange={(e) => setProjForm({ ...projForm, title: e.target.value })}
              placeholder="Proje Başlığı"
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            />
            <textarea
              required
              rows={4}
              value={projForm.description}
              onChange={(e) => setProjForm({ ...projForm, description: e.target.value })}
              placeholder="Proje kapsamı..."
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                required
                value={projForm.budgetMin}
                onChange={(e) => setProjForm({ ...projForm, budgetMin: e.target.value })}
                className="rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
              />
              <input
                type="number"
                required
                value={projForm.budgetMax}
                onChange={(e) => setProjForm({ ...projForm, budgetMax: e.target.value })}
                className="rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#059669] px-6 py-3 text-sm font-bold text-white"
            >
              Projeyi Yayınla
            </button>
          </form>
        )}

        {tab === 'NEW_REQUEST' && (
          <form
            onSubmit={handleCreateRequest}
            className="max-w-2xl rounded-2xl border border-[#E2E8F0] bg-white p-8 space-y-4"
          >
            <h2 className="text-lg font-bold">Yerel Hizmet Talebi (Armut Modeli)</h2>
            <select
              aria-label="Hizmet kategorisi"
              value={reqForm.categoryId}
              onChange={(e) => setReqForm({ ...reqForm, categoryId: e.target.value })}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            >
              <option value="">Kategori seçin</option>
              {localCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={reqForm.title}
              onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })}
              placeholder="İhtiyaç Başlığı"
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            />
            <LocationPicker
              city={reqForm.city}
              onCityChange={(c) => setReqForm((f) => ({ ...f, city: c, district: '' }))}
              district={reqForm.district}
              onDistrictChange={(d) => setReqForm((f) => ({ ...f, district: d }))}
            />
            <textarea
              required
              rows={3}
              value={reqForm.description}
              onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })}
              placeholder="Detaylar..."
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={publishing || !reqForm.categoryId || !reqForm.city}
              className="rounded-xl bg-[#4F46E5] px-6 py-3 text-sm font-bold text-white disabled:opacity-60"
            >
              {publishing ? 'Yayınlanıyor…' : 'Uzmanlarla Eşleştir'}
            </button>
          </form>
        )}

        {tab === 'FAVORITES' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {favorites.length === 0 ? (
              <div className="sm:col-span-2 rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-10 text-center text-sm text-[#475569]">
                Henüz favorilere eklediğiniz bir hizmet bulunmuyor.
              </div>
            ) : (
              favorites.map((fav) => (
                <div
                  key={fav.favoriteId}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex items-center justify-between gap-4"
                >
                  <div>
                    <a
                      href={`/hizmetler/${fav.service.slug}`}
                      className="font-bold text-sm text-[#0F172A] hover:text-[#059669]"
                    >
                      {fav.service.title}
                    </a>
                    <div className="text-xs text-[#64748B] mt-1">
                      {fav.providerName} • ★ {fav.service.averageRating}
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      await apiFetch(`/services/${fav.service.id}/favorite`, { method: 'POST' });
                      setFeedback('Favorilerden çıkarıldı.');
                      load();
                    }}
                    className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50"
                  >
                    Kaldır
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'PROFILE' && (
          <form
            onSubmit={handleSaveProfile}
            className="max-w-xl rounded-2xl border border-[#E2E8F0] bg-white p-8 space-y-4"
          >
            <h2 className="text-lg font-bold">İşveren / Müşteri Profil Kartım</h2>
            <input
              type="text"
              required
              placeholder="Ad Soyad veya Şirket Adı"
              value={profileForm.displayName}
              onChange={(e) => setProfileForm({ ...profileForm, displayName: e.target.value })}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              placeholder="Tanıtım Başlığı (Örn: E-Ticaret Girişimcisi)"
              value={profileForm.headline}
              onChange={(e) => setProfileForm({ ...profileForm, headline: e.target.value })}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              placeholder="Şehir"
              value={profileForm.city}
              onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#0F172A] px-6 py-3 text-sm font-bold text-white"
            >
              Profil Kartını Kaydet
            </button>
          </form>
        )}
      </main>
      <Footer />
    </div>
  );
}
