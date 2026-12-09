'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch, setTokens } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

export default function RegisterPage() {
  const { t } = useI18n();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    username: '',
    email: '',
    password: '',
    asFreelancer: false,
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const roles = form.asFreelancer ? ['CUSTOMER', 'FREELANCER'] : ['CUSTOMER'];
      const res = await apiFetch<{ accessToken: string; refreshToken: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          firstName: form.firstName,
          lastName: form.lastName,
          username: form.username,
          email: form.email,
          password: form.password,
          roles,
        }),
      });
      setTokens(res.accessToken, res.refreshToken);
      window.location.href = form.asFreelancer ? '/freelancer' : '/musteri';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kayıt başarısız.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-extrabold tracking-tight">{t.authRegisterTitle}</h1>
          <p className="mt-1.5 text-sm text-[#475569]">
            Müşteri ve uzman yetkilerini tek hesapta birleştirin.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] mb-1">
                  Ad
                </label>
                <input
                  type="text"
                  required
                  value={form.firstName}
                  onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] mb-1">
                  Soyad
                </label>
                <input
                  type="text"
                  required
                  value={form.lastName}
                  onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] mb-1">
                Kullanıcı Adı
              </label>
              <input
                type="text"
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] mb-1">
                E-posta
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] mb-1">
                Parola (En az 8 karakter)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.asFreelancer}
                onChange={(e) => setForm({ ...form, asFreelancer: e.target.checked })}
                className="h-4 w-4 accent-[#059669]"
              />
              <span className="text-xs font-semibold text-[#0F172A]">
                Hizmet veren (Freelancer / Usta) olarak da satış yapmak istiyorum
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-[#059669] py-3 text-sm font-bold text-white hover:bg-[#059669] disabled:opacity-50 transition-colors"
            >
              {loading ? 'Hesap oluşturuluyor...' : 'Kayıt Ol'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#475569]">
            Zaten hesabın var mı?{' '}
            <Link href="/giris" className="font-bold text-[#059669] hover:underline">
              Giriş Yap
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
