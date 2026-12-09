'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Briefcase, Clock, Send } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch, getToken } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface ProjectRow {
  project: {
    id: string;
    title: string;
    description: string;
    budgetMin: string;
    budgetMax: string;
    budgetType: string;
    workMode: string;
    createdAt: string;
  };
  customerUsername: string;
  customerName: string;
  categoryName: string;
}

export default function ProjectsPage() {
  const { formatPrice } = useI18n();
  const [projects, setProjects] = useState<ProjectRow[]>([]);
  const [activeProjId, setActiveProjId] = useState<string | null>(null);
  const [price, setPrice] = useState('10000');
  const [deliveryDays, setDeliveryDays] = useState(7);
  const [coverLetter, setCoverLetter] = useState('');
  const [msg, setMsg] = useState('');
  const [remainingCredits, setRemainingCredits] = useState<number | null>(null);

  useEffect(() => {
    apiFetch<ProjectRow[]>('/projects')
      .then(setProjects)
      .catch(() => {});
    if (getToken()) {
      apiFetch<{ subscription?: { remainingCredits?: number } }>('/subscriptions/me')
        .then((res) => setRemainingCredits(res.subscription?.remainingCredits ?? null))
        .catch(() => {});
    }
  }, []);

  const handleSubmitProposal = async (e: React.FormEvent, projectId: string) => {
    e.preventDefault();
    if (!getToken()) {
      window.location.href = '/giris';
      return;
    }
    setMsg('');
    try {
      await apiFetch(`/projects/${projectId}/proposals`, {
        method: 'POST',
        body: JSON.stringify({
          price: Number(price).toFixed(2),
          deliveryDays: Number(deliveryDays),
          coverLetter,
        }),
      });
      setMsg('Teklifiniz başarıyla gönderildi!');
      setActiveProjId(null);
      setCoverLetter('');
      setRemainingCredits((c) => (c !== null && c > 0 ? c - 1 : c));
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Teklif gönderilemedi.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="w-full flex-1 px-4 py-10 sm:px-6 lg:px-10">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#059669]">
              Upwork Modeli Proje İhalesi
            </span>
            <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight">
              Açık Projeler ve İhaleler
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {remainingCredits !== null && (
              <span className="rounded-xl border border-[#059669]/30 bg-white px-4 py-2.5 text-xs font-bold text-[#059669]">
                Kalan Teklif Krediniz: {remainingCredits}
              </span>
            )}
            <Link
              href="/musteri"
              className="inline-flex items-center gap-2 rounded-xl bg-[#0F172A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#059669]"
            >
              <Briefcase className="h-4 w-4" />
              Proje İlanı Aç
            </Link>
          </div>
        </div>

        {msg && (
          <div className="mb-6 rounded-xl border border-[#059669]/30 bg-white px-4 py-3 text-sm font-medium text-[#059669]">
            {msg}
          </div>
        )}

        {projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D1D5DB] bg-white p-10 text-center text-sm text-[#475569]">
            Şu anda açık proje bulunmuyor. Müşteri panelinden yeni bir proje açabilirsiniz.
          </div>
        ) : (
          <div className="space-y-4">
            {projects.map((row) => (
              <div
                key={row.project.id}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#059669]">
                      <span className="rounded bg-[#FFFFFF] border border-[#E2E8F0] px-2 py-0.5">
                        {row.categoryName}
                      </span>
                      <span className="text-[#64748B]">• {row.customerName}</span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-[#0F172A]">{row.project.title}</h2>
                    <p className="mt-1.5 text-sm text-[#475569]">{row.project.description}</p>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <div className="text-xs text-[#64748B]">Bütçe Aralığı</div>
                    <div className="text-lg font-extrabold tabular-nums text-[#0F172A]">
                      {formatPrice(row.project.budgetMin)} – {formatPrice(row.project.budgetMax)}
                    </div>
                    <button
                      onClick={() =>
                        setActiveProjId(activeProjId === row.project.id ? null : row.project.id)
                      }
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#059669] px-4 py-2 text-xs font-bold text-white hover:bg-[#059669]"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Teklif Ver
                    </button>
                  </div>
                </div>

                {activeProjId === row.project.id && (
                  <form
                    onSubmit={(e) => handleSubmitProposal(e, row.project.id)}
                    className="border-t border-[#E2E8F0] pt-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
                  >
                    <input
                      type="number"
                      required
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="Teklif (TL)"
                      className="rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm"
                    />
                    <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm">
                      <Clock className="h-4 w-4 text-[#059669]" />
                      <input
                        type="number"
                        required
                        min={1}
                        value={deliveryDays}
                        onChange={(e) => setDeliveryDays(Number(e.target.value))}
                        className="w-full focus:outline-none"
                      />
                      <span className="text-xs text-[#64748B]">gün</span>
                    </div>
                    <button
                      type="submit"
                      className="rounded-xl bg-[#0F172A] py-2 text-xs font-bold text-white hover:bg-[#059669]"
                    >
                      Teklifi Gönder
                    </button>
                    <textarea
                      required
                      rows={2}
                      value={coverLetter}
                      onChange={(e) => setCoverLetter(e.target.value)}
                      placeholder="İş planınız ve deneyiminiz..."
                      className="sm:col-span-3 rounded-xl border border-[#E2E8F0] px-3 py-2 text-sm"
                    />
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
