'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<'REQUEST' | 'RESET'>('REQUEST');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      const res = await apiFetch<{ message: string; devCode?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMsg(res.devCode ? `${res.message} (Test Kodu: ${res.devCode})` : res.message);
      setStep('RESET');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'İşlem başarısız.');
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    try {
      await apiFetch('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, code, newPassword }),
      });
      setMsg('Parolanız başarıyla güncellendi! Giriş sayfasına yönlendiriliyorsunuz...');
      setTimeout(() => {
        window.location.href = '/giris';
      }, 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Parola sıfırlanamadı.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-8 shadow-sm space-y-4">
          <h1 className="text-2xl font-extrabold tracking-tight">Parola Sıfırlama</h1>
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          {msg && (
            <div className="rounded-xl bg-[#F8FAFC] border border-[#059669]/30 px-3 py-2 text-xs text-[#059669]">
              {msg}
            </div>
          )}

          {step === 'REQUEST' ? (
            <form onSubmit={handleRequest} className="space-y-4">
              <input
                type="email"
                required
                placeholder="Kayıtlı e-posta adresiniz"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-[#059669] py-3 text-sm font-bold text-white"
              >
                Sıfırlama Kodu Gönder
              </button>
            </form>
          ) : (
            <form onSubmit={handleReset} className="space-y-4">
              <input
                type="text"
                required
                placeholder="6 Haneli Kod"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Yeni Parola (En az 8 karakter)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-[#059669] py-3 text-sm font-bold text-white"
              >
                Parolayı Güncelle
              </button>
            </form>
          )}

          <p className="text-center text-xs text-[#475569]">
            <Link href="/giris" className="font-bold text-[#059669] hover:underline">
              Giriş Ekranına Dön
            </Link>
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
