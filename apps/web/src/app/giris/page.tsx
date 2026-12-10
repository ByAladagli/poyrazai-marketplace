'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch, setTokens } from '@/lib/api';
import { allowedLoginDestination } from '@/lib/request-draft';
import { useI18n } from '@/lib/i18n';

export default function LoginPage() {
  const { t } = useI18n();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ accessToken: string; refreshToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setTokens(res.accessToken, res.refreshToken);
      window.location.replace(allowedLoginDestination(new URLSearchParams(window.location.search).get('next')));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Giriş başarısız.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-8 shadow-sm">
          <h1 className="text-2xl font-extrabold tracking-tight">{t.authLoginTitle}</h1>
          <p className="mt-1.5 text-sm text-[#475569]">
            Tek hesapla hem müşteri hem uzman panelinize erişin.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] mb-1.5">
                E-posta veya Kullanıcı Adı
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="emre@pazaryeri.local"
                className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-[#475569] mb-1.5">
                Parola
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#059669] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !ready}
              className="w-full rounded-xl bg-[#059669] py-3 text-sm font-bold text-white hover:bg-[#059669] disabled:opacity-50 transition-colors"
            >
              {loading ? 'Giriş yapılıyor...' : 'Giriş Yap'}
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between text-xs text-[#475569]">
            <Link href="/sifremi-unuttum" className="font-semibold hover:underline">
              Şifremi Unuttum
            </Link>
            <Link href="/kayit" className="font-bold text-[#059669] hover:underline">
              Ücretsiz Kayıt Ol
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
