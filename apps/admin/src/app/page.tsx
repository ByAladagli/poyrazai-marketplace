'use client';

import { useEffect, useState } from 'react';
import { SiteContentEditor } from './SiteContentEditor';
import {
  Activity,
  CheckCircle,
  FileText,
  FolderTree,
  LogOut,
  Scale,
  ShieldAlert,
  TrendingUp,
  Users,
  XCircle,
} from 'lucide-react';

function getApiBase() {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost') {
    return `${window.location.origin}/api/v1`;
  }
  return 'http://localhost:4000/api/v1';
}

interface DashboardStats {
  totalUsers: number;
  totalCategories: number;
  activeServices: number;
  pendingServices: number;
  openProjects: number;
  totalRequests: number;
  totalOrders: number;
  totalVolume: number;
  escrowBalance: number;
  totalCommissionRevenue: number;
}

interface PendingService {
  id: string;
  title: string;
  status: string;
  provider: { displayName: string; username: string };
  category: { name: string };
}

interface DisputeItem {
  id: string;
  orderId: string;
  reason: string;
  status: string;
  createdAt: string;
}

interface UserItem {
  id: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  isIdentityVerified: boolean;
  isSuspended: boolean;
}

interface CategoryNode {
  id: string;
  name: string;
  slug: string;
  categoryType: 'DIGITAL' | 'PHYSICAL';
  commissionRate: string;
  children?: CategoryNode[];
}

interface BlogItem {
  id: string;
  title: string;
  slug: string;
  summary: string;
  createdAt: string;
}

interface CouponItem {
  id: string;
  code: string;
  discountPercent: number;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
}

interface AuditLogItem {
  id: string;
  action: string;
  targetType: string;
  createdAt: string;
  details: Record<string, unknown>;
}

interface PayoutRequestItem {
  id: string;
  providerId: string;
  amount: string;
  currency: string;
  iban: string;
  accountHolder: string;
  status: 'PENDING' | 'PAID' | 'REJECTED';
  note?: string | null;
  createdAt: string;
}

function toSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function AdminDashboardPage() {
  const [token, setToken] = useState<string | null>(null);
  const [tab, setTab] = useState<'OVERVIEW' | 'MODERATION' | 'DISPUTES' | 'PAYOUTS' | 'USERS' | 'BLOG' | 'COUPONS' | 'AUDIT' | 'SITE'>('OVERVIEW');
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [pendingServices, setPendingServices] = useState<PendingService[]>([]);
  const [disputes, setDisputes] = useState<DisputeItem[]>([]);
  const [payoutRequests, setPayoutRequests] = useState<PayoutRequestItem[]>([]);
  const [usersList, setUsersList] = useState<UserItem[]>([]);
  const [blogs, setBlogs] = useState<BlogItem[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  const [email, setEmail] = useState('admin@poyrazai.com');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const [catName, setCatName] = useState('');
  const [catSlug, setCatSlug] = useState('');
  const [catParentId, setCatParentId] = useState('');
  const [catType, setCatType] = useState<'DIGITAL' | 'PHYSICAL'>('DIGITAL');
  const [catRate, setCatRate] = useState('15.00');
  const [catMsg, setCatMsg] = useState('');

  const [blogTitle, setBlogTitle] = useState('');
  const [blogSummary, setBlogSummary] = useState('');
  const [blogContent, setBlogContent] = useState('');
  const [blogMsg, setBlogMsg] = useState('');

  const [attrCatId, setAttrCatId] = useState('');
  const [attrLabel, setAttrLabel] = useState('');
  const [attrType, setAttrType] = useState<'TEXT' | 'SELECT' | 'BOOLEAN'>('TEXT');
  const [attrOptions, setAttrOptions] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponPercent, setCouponPercent] = useState(15);
  const [couponMaxUses, setCouponMaxUses] = useState(100);

  const apiAdmin = async <T,>(path: string, t: string, options: RequestInit = {}): Promise<T> => {
    const res = await fetch(`${getApiBase()}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${t}`,
        ...(options.headers as Record<string, string>),
      },
    });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.message || 'Yetkisiz veya hatalı işlem');
    }
    return json.data as T;
  };

  const loadAll = async (t: string) => {
    const [d, cats, p, disp, payReqs, usrs, blgs, cpns, logs] = await Promise.all([
      apiAdmin<DashboardStats>('/admin/dashboard', t),
      apiAdmin<CategoryNode[]>('/categories', t),
      apiAdmin<PendingService[]>('/services?status=PENDING_REVIEW', t),
      apiAdmin<DisputeItem[]>('/disputes', t),
      apiAdmin<PayoutRequestItem[]>('/finance/payouts', t).catch(() => []),
      apiAdmin<UserItem[]>('/users', t),
      apiAdmin<BlogItem[]>('/blog', t),
      apiAdmin<CouponItem[]>('/subscriptions/coupons', t),
      apiAdmin<AuditLogItem[]>('/admin/audit-logs', t),
    ]);
    setStats(d);
    setCategories(cats);
    if (cats.length > 0) setAttrCatId((prev) => prev || cats[0].id);
    setPendingServices(p);
    setDisputes(disp);
    setPayoutRequests(payReqs);
    setUsersList(usrs);
    setBlogs(blgs);
    setCoupons(cpns);
    setAuditLogs(logs);
  };

  useEffect(() => {
    const saved = localStorage.getItem('mp_admin_token');
    if (saved) {
      setToken(saved);
      loadAll(saved).catch(() => {
        localStorage.removeItem('mp_admin_token');
        setToken(null);
      });
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await fetch(`${getApiBase()}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: email, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || 'Giriş başarısız');
      const t = json.data.accessToken;
      await loadAll(t);
      localStorage.setItem('mp_admin_token', t);
      setToken(t);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hata');
    }
  };

  const handleModerateService = async (id: string, status: 'ACTIVE' | 'REJECTED') => {
    if (!token) return;
    await apiAdmin(`/services/${id}/moderate`, token, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadAll(token);
  };

  const handleResolveDispute = async (id: string, decision: 'RESOLVED_REFUND' | 'RESOLVED_RELEASE') => {
    if (!token) return;
    await apiAdmin(`/disputes/${id}/resolve`, token, {
      method: 'POST',
      body: JSON.stringify({ decision, resolutionNote: `Admin kararı: ${decision}` }),
    });
    loadAll(token);
  };

  const handleToggleUser = async (u: UserItem, field: 'isIdentityVerified' | 'isSuspended') => {
    if (!token) return;
    await apiAdmin(`/users/${u.id}/status`, token, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: !u[field] }),
    });
    loadAll(token);
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setCatMsg('');
    try {
      const created = await apiAdmin<{ name: string }>('/categories', token, {
        method: 'POST',
        body: JSON.stringify({
          parentId: catParentId || undefined,
          name: catName,
          slug: catSlug,
          categoryType: catType,
          commissionRate: catRate,
        }),
      });
      setCatMsg(`Kategori eklendi: ${created.name}`);
      setCatName('');
      setCatSlug('');
      loadAll(token);
    } catch (err) {
      setCatMsg(err instanceof Error ? err.message : 'Hata');
    }
  };

  const handleCreateBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setBlogMsg('');
    try {
      const created = await apiAdmin<{ title: string }>('/blog', token, {
        method: 'POST',
        body: JSON.stringify({
          title: blogTitle,
          summary: blogSummary,
          content: blogContent,
        }),
      });
      setBlogMsg(`Blog yayınlandı: ${created.title}`);
      setBlogTitle('');
      setBlogSummary('');
      setBlogContent('');
      loadAll(token);
    } catch (err) {
      setBlogMsg(err instanceof Error ? err.message : 'Hata');
    }
  };

  const handleAddAttribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !attrCatId) return;
    setCatMsg('');
    try {
      await apiAdmin(`/categories/${attrCatId}/attributes`, token, {
        method: 'POST',
        body: JSON.stringify({
          fieldKey: toSlug(attrLabel).replace(/-/g, '_'),
          label: attrLabel,
          fieldType: attrType,
          options: attrOptions
            .split(',')
            .map((o) => o.trim())
            .filter(Boolean),
          isRequired: true,
        }),
      });
      setCatMsg(`Dinamik soru eklendi: ${attrLabel}`);
      setAttrLabel('');
      setAttrOptions('');
    } catch (err) {
      setCatMsg(err instanceof Error ? err.message : 'Soru eklenemedi');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    await apiAdmin('/subscriptions/coupons', token, {
      method: 'POST',
      body: JSON.stringify({
        code: couponCode,
        discountPercent: Number(couponPercent),
        maxUses: Number(couponMaxUses),
      }),
    });
    setCouponCode('');
    loadAll(token);
  };

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-md rounded-2xl border border-[#262A33] bg-[#161920] p-8 space-y-4"
        >
          <div className="flex items-center gap-2 text-[#10B981] text-xs font-bold uppercase tracking-wider">
            <ShieldAlert className="h-4 w-4" />
            PoyrazAI Yönetim Kontrol Merkezi
          </div>
          <h1 className="text-2xl font-extrabold">Admin Girişi</h1>
          {error && (
            <div className="rounded-lg bg-red-950/60 border border-red-800 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs text-gray-400 mb-1">Admin E-posta</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-400 mb-1">Parola</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-[#10B981] py-3 text-sm font-bold text-[#0F1115] hover:bg-[#059669]"
          >
            Kontrol Paneline Gir
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6 sm:p-10 max-w-7xl mx-auto space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#262A33] pb-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#10B981]">
            PoyrazAI Bağımsız Admin Uygulaması
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-1">Platform Kontrol Merkezi</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['OVERVIEW', 'MODERATION', 'DISPUTES', 'PAYOUTS', 'USERS', 'BLOG', 'COUPONS', 'AUDIT', 'SITE'] as const).map((tKey) => (
            <button
              key={tKey}
              onClick={() => setTab(tKey)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                tab === tKey
                  ? 'bg-[#10B981] text-[#0F1115]'
                  : 'border border-[#2A2F3A] bg-[#161920] text-gray-300'
              }`}
            >
              {tKey === 'OVERVIEW' && `Kategoriler (${stats?.totalCategories || 0})`}
              {tKey === 'MODERATION' && `İlan Onayı (${pendingServices.length})`}
              {tKey === 'DISPUTES' && `Uyuşmazlık (${disputes.length})`}
              {tKey === 'PAYOUTS' && `Ödemeler (${payoutRequests.filter((p) => p.status === 'PENDING').length})`}
              {tKey === 'USERS' && `Kullanıcılar (${usersList.length})`}
              {tKey === 'BLOG' && `Blog (${blogs.length})`}
              {tKey === 'COUPONS' && `Kuponlar (${coupons.length})`}
              {tKey === 'SITE' && 'Site içeriği ve yasal metinler'}
              {tKey === 'AUDIT' && `Denetim (${auditLogs.length})`}
            </button>
          ))}
          <button
            onClick={() => {
              localStorage.removeItem('mp_admin_token');
              setToken(null);
              setStats(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2A2F3A] bg-[#161920] px-3.5 py-2 text-xs font-bold hover:border-red-500"
          >
            <LogOut className="h-4 w-4" />
            Çıkış
          </button>
        </div>
      </header>
      {tab === 'SITE' && <SiteContentEditor token={token} api={apiAdmin} />}

      {stats && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-5">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <Users className="h-4 w-4 text-[#10B981]" />
              Toplam Kullanıcı
            </div>
            <div className="mt-2 text-3xl font-extrabold tabular-nums">{stats.totalUsers}</div>
          </div>
          <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-5">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <Activity className="h-4 w-4 text-[#10B981]" />
              Aktif / Bekleyen İlan
            </div>
            <div className="mt-2 text-3xl font-extrabold tabular-nums">
              {stats.activeServices} / <span className="text-amber-400">{stats.pendingServices}</span>
            </div>
          </div>
          <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-5">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <TrendingUp className="h-4 w-4 text-[#10B981]" />
              Toplam İşlem Hacmi
            </div>
            <div className="mt-2 text-3xl font-extrabold tabular-nums">
              ₺{stats.totalVolume.toLocaleString('tr-TR')}
            </div>
          </div>
          <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-5">
            <div className="flex items-center gap-2 text-xs text-gray-400">
              <FolderTree className="h-4 w-4 text-[#10B981]" />
              Komisyon Geliri
            </div>
            <div className="mt-2 text-3xl font-extrabold tabular-nums text-[#10B981]">
              ₺{stats.totalCommissionRevenue.toLocaleString('tr-TR')}
            </div>
          </div>
        </div>
      )}

      {tab === 'OVERVIEW' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-6 space-y-4">
            <h2 className="text-lg font-bold">Ana veya Alt Kategori Oluştur</h2>
            {catMsg && <div className="text-xs text-[#10B981] font-semibold">{catMsg}</div>}
            <form onSubmit={handleCreateCategory} className="space-y-3">
              <div>
                <label className="block text-xs text-gray-400 mb-1">
                  Üst Kategori (Ana kategori için boş bırakın)
                </label>
                <select
                  value={catParentId}
                  onChange={(e) => setCatParentId(e.target.value)}
                  className="w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
                >
                  <option value="">— Ana Kategori Oluştur —</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                required
                placeholder="Kategori Adı (Örn: Yapay Zekâ Ajanları)"
                value={catName}
                onChange={(e) => {
                  setCatName(e.target.value);
                  setCatSlug(toSlug(e.target.value));
                }}
                className="w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Slug"
                value={catSlug}
                onChange={(e) => setCatSlug(e.target.value)}
                className="w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={catType}
                  onChange={(e) => setCatType(e.target.value as 'DIGITAL' | 'PHYSICAL')}
                  className="rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3 py-2.5 text-sm"
                >
                  <option value="DIGITAL">Dijital</option>
                  <option value="PHYSICAL">Fiziksel / Yerel</option>
                </select>
                <input
                  type="text"
                  value={catRate}
                  onChange={(e) => setCatRate(e.target.value)}
                  placeholder="Komisyon %"
                  className="rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#10B981] px-5 py-2.5 text-xs font-bold text-[#0F1115]"
              >
                Kategori Oluştur
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-6 space-y-3 max-h-[520px] overflow-y-auto">
            <h2 className="text-lg font-bold">Mevcut Kategori Ağacı ({categories.length} Ana)</h2>
            <div className="space-y-3">
              {categories.map((c) => (
                <div key={c.id} className="rounded-xl border border-[#2A2F3A] bg-[#0F1115] p-3">
                  <div className="flex items-center justify-between text-sm font-bold">
                    <span>{c.name}</span>
                    <span className="text-[11px] text-[#10B981]">
                      %{c.commissionRate} • {c.children?.length || 0} alt
                    </span>
                  </div>
                  {c.children && c.children.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {c.children.map((sub) => (
                        <span
                          key={sub.id}
                          className="rounded bg-[#161920] border border-[#262A33] px-2 py-0.5 text-[11px] text-gray-300"
                        >
                          {sub.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {tab === 'MODERATION' && (
        <section className="space-y-3">
          {pendingServices.length === 0 ? (
            <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-8 text-center text-sm text-gray-400">
              Onay bekleyen ilan yok.
            </div>
          ) : (
            pendingServices.map((srv) => (
              <div
                key={srv.id}
                className="flex items-center justify-between rounded-2xl border border-[#262A33] bg-[#161920] p-5"
              >
                <div>
                  <div className="text-xs text-[#10B981]">{srv.category.name}</div>
                  <div className="font-bold">{srv.title}</div>
                  <div className="text-xs text-gray-400">@{srv.provider.username}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleModerateService(srv.id, 'ACTIVE')}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-bold text-[#0F1115]"
                  >
                    <CheckCircle className="h-4 w-4" />
                    Onayla
                  </button>
                  <button
                    onClick={() => handleModerateService(srv.id, 'REJECTED')}
                    className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <XCircle className="h-4 w-4" />
                    Reddet
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {tab === 'DISPUTES' && (
        <section className="space-y-3">
          {disputes.length === 0 ? (
            <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-8 text-center text-sm text-gray-400">
              Açık uyuşmazlık bulunmuyor.
            </div>
          ) : (
            disputes.map((d) => (
              <div
                key={d.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#262A33] bg-[#161920] p-5"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-400">
                    <Scale className="h-4 w-4" />
                    {d.status}
                  </div>
                  <div className="mt-1 text-sm">{d.reason}</div>
                </div>
                {d.status === 'OPEN' && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleResolveDispute(d.id, 'RESOLVED_REFUND')}
                      className="rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-[#0F1115]"
                    >
                      Müşteriye İade Et
                    </button>
                    <button
                      onClick={() => handleResolveDispute(d.id, 'RESOLVED_RELEASE')}
                      className="rounded-xl bg-[#10B981] px-3.5 py-2 text-xs font-bold text-[#0F1115]"
                    >
                      Uzmana Öde
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {tab === 'USERS' && (
        <section className="space-y-3">
          {usersList.map((u) => (
            <div
              key={u.id}
              className="flex items-center justify-between rounded-2xl border border-[#262A33] bg-[#161920] p-4"
            >
              <div>
                <div className="font-bold text-sm">
                  {u.firstName} {u.lastName} <span className="text-gray-400">@{u.username}</span>
                </div>
                <div className="text-xs text-gray-400">{u.email}</div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => handleToggleUser(u, 'isIdentityVerified')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                    u.isIdentityVerified
                      ? 'bg-[#10B981]/20 text-[#10B981]'
                      : 'border border-[#2A2F3A] text-gray-300'
                  }`}
                >
                  {u.isIdentityVerified ? 'Kimlik Onaylı' : 'Kimlik Onayla'}
                </button>
                <button
                  onClick={() => handleToggleUser(u, 'isSuspended')}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                    u.isSuspended
                      ? 'bg-red-600 text-white'
                      : 'border border-[#2A2F3A] text-gray-300'
                  }`}
                >
                  {u.isSuspended ? 'Askıda (Aç)' : 'Askıya Al'}
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {tab === 'BLOG' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-6 space-y-4">
            <h2 className="text-lg font-bold flex items-center gap-2">
              <FileText className="h-5 w-5 text-[#10B981]" />
              Yeni Blog Yazısı Yayınla
            </h2>
            {blogMsg && <div className="text-xs text-[#10B981] font-semibold">{blogMsg}</div>}
            <form onSubmit={handleCreateBlog} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Yazı Başlığı"
                value={blogTitle}
                onChange={(e) => setBlogTitle(e.target.value)}
                className="w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Kısa Özet"
                value={blogSummary}
                onChange={(e) => setBlogSummary(e.target.value)}
                className="w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
              />
              <textarea
                required
                rows={5}
                placeholder="Makale İçeriği"
                value={blogContent}
                onChange={(e) => setBlogContent(e.target.value)}
                className="w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#10B981] px-5 py-2.5 text-xs font-bold text-[#0F1115]"
              >
                Yayınla
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-6 space-y-3">
            <h2 className="text-lg font-bold">Yayındaki Yazılar ({blogs.length})</h2>
            {blogs.map((b) => (
              <div key={b.id} className="rounded-xl border border-[#2A2F3A] bg-[#0F1115] p-4">
                <div className="font-bold text-sm">{b.title}</div>
                <div className="text-xs text-gray-400 mt-1">{b.summary}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'OVERVIEW' && (
        <section className="max-w-xl rounded-2xl border border-[#262A33] bg-[#161920] p-6 space-y-3">
          <h2 className="text-lg font-bold">Kategoriye Özel Dinamik Soru Ekle</h2>
          <form onSubmit={handleAddAttribute} className="space-y-3">
            <select
              value={attrCatId}
              onChange={(e) => setAttrCatId(e.target.value)}
              className="w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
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
              placeholder="Soru Etiketi (Örn: Klima Kapasitesi)"
              value={attrLabel}
              onChange={(e) => setAttrLabel(e.target.value)}
              className="w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={attrType}
                onChange={(e) => setAttrType(e.target.value as 'TEXT' | 'SELECT' | 'BOOLEAN')}
                className="rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
              >
                <option value="TEXT">Metin</option>
                <option value="SELECT">Seçim Listesi</option>
                <option value="BOOLEAN">Evet / Hayır</option>
              </select>
              <input
                type="text"
                placeholder="Seçenekler (virgülle)"
                value={attrOptions}
                onChange={(e) => setAttrOptions(e.target.value)}
                className="rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
              />
            </div>
            <button type="submit" className="rounded-xl bg-[#10B981] px-5 py-2 text-xs font-bold text-[#0F1115]">
              Soruyu Kategoriye Ekle
            </button>
          </form>
        </section>
      )}

      {tab === 'COUPONS' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateCoupon} className="rounded-2xl border border-[#262A33] bg-[#161920] p-6 space-y-3">
            <h2 className="text-lg font-bold">Yeni İndirim Kuponu</h2>
            <input
              type="text"
              required
              placeholder="Kupon Kodu (Örn: POYRAZ20)"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              className="w-full rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                max={90}
                value={couponPercent}
                onChange={(e) => setCouponPercent(Number(e.target.value))}
                className="rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
              />
              <input
                type="number"
                min={1}
                value={couponMaxUses}
                onChange={(e) => setCouponMaxUses(Number(e.target.value))}
                className="rounded-xl border border-[#2A2F3A] bg-[#0F1115] px-3.5 py-2.5 text-sm"
              />
            </div>
            <button type="submit" className="rounded-xl bg-[#10B981] px-5 py-2 text-xs font-bold text-[#0F1115]">
              Kupon Oluştur
            </button>
          </form>

          <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-6 space-y-2">
            <h2 className="text-lg font-bold">Kuponlar</h2>
            {coupons.map((cp) => (
              <div key={cp.id} className="flex items-center justify-between rounded-xl border border-[#2A2F3A] bg-[#0F1115] p-3 text-xs">
                <span className="font-mono font-bold text-[#10B981]">{cp.code}</span>
                <span>%{cp.discountPercent} • {cp.usedCount}/{cp.maxUses}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'PAYOUTS' && (
        <section className="space-y-3">
          {payoutRequests.length === 0 ? (
            <div className="rounded-2xl border border-[#262A33] bg-[#161920] p-8 text-center text-sm text-gray-400">
              Henüz para çekme talebi bulunmuyor.
            </div>
          ) : (
            payoutRequests.map((pr) => (
              <div
                key={pr.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#262A33] bg-[#161920] p-5"
              >
                <div>
                  <div className="text-xs font-mono text-[#10B981]">
                    {pr.status} • {new Date(pr.createdAt).toLocaleString('tr-TR')}
                  </div>
                  <div className="font-bold text-base mt-0.5">
                    ₺{Number(pr.amount).toLocaleString('tr-TR')} — {pr.accountHolder}
                  </div>
                  <div className="text-xs text-gray-400 font-mono mt-0.5">{pr.iban}</div>
                </div>
                {pr.status === 'PENDING' && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={async () => {
                        if (!token) return;
                        await apiAdmin(`/finance/payouts/${pr.id}`, token, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'PAID', note: 'Banka transferi tamamlandi' }),
                        });
                        loadAll(token);
                      }}
                      className="rounded-xl bg-[#10B981] px-4 py-2 text-xs font-bold text-[#0F1115]"
                    >
                      Ödendi İşaretle
                    </button>
                    <button
                      onClick={async () => {
                        if (!token) return;
                        await apiAdmin(`/finance/payouts/${pr.id}`, token, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'REJECTED', note: 'IBAN / hesap bilgisi hatali' }),
                        });
                        loadAll(token);
                      }}
                      className="rounded-xl border border-red-500/40 px-4 py-2 text-xs font-bold text-red-400"
                    >
                      Reddet (İade Et)
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>
      )}

      {tab === 'AUDIT' && (
        <section className="space-y-2">
          {auditLogs.map((log) => (
            <div key={log.id} className="flex items-center justify-between rounded-xl border border-[#262A33] bg-[#161920] p-4 text-xs">
              <div>
                <span className="font-mono font-bold text-[#10B981]">{log.action}</span>
                <span className="text-gray-400 ml-2">{log.targetType}</span>
              </div>
              <span className="text-gray-400">{new Date(log.createdAt).toLocaleString('tr-TR')}</span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
