'use client';

import { useEffect, useState } from 'react';
import { Building2, UserPlus } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch, getToken } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface CompanyMemberItem {
  id: string;
  userId: string;
  username: string;
  displayName?: string | null;
  memberRole: string;
}

interface CompanyTaskItem {
  id: string;
  orderId: string;
  assignedToUserId: string;
  title: string;
  status: string;
}

interface CompanyRow {
  company: { id: string; name: string; city: string | null; slug: string };
  memberRole: string;
  members?: CompanyMemberItem[];
  tasks?: CompanyTaskItem[];
}

interface OrderSummary {
  id: string;
  orderNumber: string;
  title: string;
}

export default function CompanyPage() {
  const { t } = useI18n();
  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [name, setName] = useState('');
  const [city, setCity] = useState('İstanbul');
  const [memberUsername, setMemberUsername] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskOrderId, setTaskOrderId] = useState('');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    if (!getToken()) {
      window.location.href = '/giris';
      return;
    }
    const [rows, ords] = await Promise.all([
      apiFetch<CompanyRow[]>('/companies/me').catch(() => []),
      apiFetch<OrderSummary[]>('/orders/me').catch(() => []),
    ]);
    setCompanies(rows);
    setOrders(ords);
    if (ords.length > 0) setTaskOrderId((prev) => prev || ords[0].id);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    try {
      await apiFetch('/companies', {
        method: 'POST',
        body: JSON.stringify({ name, city }),
      });
      setMsg('Firma / Ajans oluşturuldu!');
      setName('');
      load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Hata');
    }
  };

  const handleAddMember = async (companyId: string) => {
    if (!memberUsername.trim()) return;
    setMsg('');
    try {
      await apiFetch(`/companies/${companyId}/members`, {
        method: 'POST',
        body: JSON.stringify({ username: memberUsername }),
      });
      setMsg(`@${memberUsername} ekibe eklendi!`);
      setMemberUsername('');
      load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Üye eklenemedi.');
    }
  };

  const handleAssignTask = async (companyId: string) => {
    if (!taskTitle.trim() || !taskOrderId || !taskAssigneeId) return;
    setMsg('');
    try {
      await apiFetch(`/companies/${companyId}/tasks`, {
        method: 'POST',
        body: JSON.stringify({
          orderId: taskOrderId,
          assignedToUserId: taskAssigneeId,
          title: taskTitle.trim(),
        }),
      });
      setMsg('Görev ekip üyesine atandı!');
      setTaskTitle('');
      load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Görev atanamadı.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="w-full flex-1 px-4 py-10 sm:px-6 lg:px-10 space-y-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight flex items-center gap-2">
            <Building2 className="h-7 w-7 text-[#059669]" />
            {t.dashCompanyTitle}
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Kurumsal profil oluşturun, ekibinizi davet edin ve siparişleri çalışanlarınıza atayın.
          </p>
        </div>

        {msg && (
          <div className="rounded-xl border border-[#059669]/30 bg-white px-4 py-3 text-sm font-medium text-[#059669]">
            {msg}
          </div>
        )}

        <form
          onSubmit={handleCreate}
          className="max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4"
        >
          <h2 className="text-base font-bold">Yeni Firma / Ajans Oluştur</h2>
          <input
            type="text"
            required
            placeholder="Firma Adı"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
          />
          <input
            type="text"
            placeholder="Şehir"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#059669] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#059669]"
          >
            Firmayı Kur
          </button>
        </form>

        <div className="space-y-4">
          {companies.map((c) => (
            <div
              key={c.company.id}
              className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold uppercase text-[#059669]">{c.memberRole}</span>
                  <h3 className="text-lg font-bold">{c.company.name}</h3>
                  <p className="text-xs text-[#64748B]">{c.company.city || 'Türkiye'}</p>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Kullanıcı adı (@)"
                    value={memberUsername}
                    onChange={(e) => setMemberUsername(e.target.value)}
                    className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                  />
                  <button
                    onClick={() => handleAddMember(c.company.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-xs font-bold text-white hover:bg-[#059669]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Üye Ekle
                  </button>
                </div>
              </div>

              {c.members && c.members.length > 0 && (
                <div className="border-t border-[#E2E8F0] pt-4 space-y-2">
                  <div className="text-xs font-bold uppercase text-[#64748B]">
                    Ekip Üyeleri ({c.members.length})
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {c.members.map((m) => (
                      <span
                        key={m.id}
                        className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold"
                      >
                        {m.displayName || m.username} (@{m.username}) •{' '}
                        <span className="text-[#059669]">{m.memberRole}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {c.memberRole === 'OWNER' && orders.length > 0 && c.members && c.members.length > 0 && (
                <div className="border-t border-[#E2E8F0] pt-4 space-y-2.5">
                  <div className="text-xs font-bold uppercase text-[#64748B]">Sipariş Görevi Ata</div>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <select
                      value={taskOrderId}
                      onChange={(e) => setTaskOrderId(e.target.value)}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    >
                      {orders.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.orderNumber} — {o.title}
                        </option>
                      ))}
                    </select>
                    <select
                      value={taskAssigneeId}
                      onChange={(e) => setTaskAssigneeId(e.target.value)}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    >
                      <option value="">Üye seçin</option>
                      {c.members.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.displayName || m.username} (@{m.username})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Görev başlığı..."
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleAssignTask(c.company.id)}
                      className="rounded-xl bg-[#059669] py-2 text-xs font-bold text-white"
                    >
                      Görev Ata
                    </button>
                  </div>
                </div>
              )}

              {c.tasks && c.tasks.length > 0 && (
                <div className="border-t border-[#E2E8F0] pt-4 space-y-2">
                  <div className="text-xs font-bold uppercase text-[#64748B]">
                    Atanan Görevler ({c.tasks.length})
                  </div>
                  <div className="space-y-1.5">
                    {c.tasks.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between rounded-xl bg-[#FFFFFF] px-3 py-2 text-xs"
                      >
                        <span className="font-semibold">{t.title}</span>
                        <span className="font-bold text-[#059669]">{t.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
