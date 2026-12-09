'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Bell, Briefcase, Globe, LogOut, Menu, Search, ShieldCheck, User, X } from 'lucide-react';
import { apiFetch, clearTokens, getToken } from '@/lib/api';
import { useSiteContent } from '@/lib/site-content';
import { CurrencyCode, LocaleCode, useI18n } from '@/lib/i18n';

interface NotifItem {
  id: string;
  title: string;
  body: string;
  linkUrl?: string | null;
  isRead: boolean;
  createdAt: string;
}

export function Navbar() {
  const router = useRouter();
  const { content } = useSiteContent();
  const { locale, currency, t, setLocale, setCurrency } = useI18n();
  const [navSearch, setNavSearch] = useState('');
  const [loggedIn, setLoggedIn] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifs, setNotifs] = useState<NotifItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadMessages, setUnreadMessages] = useState(0);

  const loadNotifs = () => {
    if (!getToken()) return;
    apiFetch<NotifItem[]>('/notifications/me')
      .then(setNotifs)
      .catch(() => {});
    apiFetch<{ unreadCount?: number }[]>('/messaging/conversations')
      .then((convs) => {
        const total = convs.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
        setUnreadMessages(total);
      })
      .catch(() => {});
  };

  useEffect(() => {
    const hasToken = Boolean(getToken());
    setLoggedIn(hasToken);
    if (!hasToken) return;
    loadNotifs();
    const timer = setInterval(loadNotifs, 15000);
    return () => clearInterval(timer);
  }, []);

  const unreadCount = notifs.filter((n) => !n.isRead).length;

  const markReadAndGo = async (n: NotifItem) => {
    await apiFetch(`/notifications/${n.id}/read`, { method: 'PATCH' }).catch(() => {});
    setNotifs((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
    setNotifOpen(false);
    if (n.linkUrl) window.location.href = n.linkUrl;
  };

  const markAllRead = async () => {
    await apiFetch('/notifications/read-all', { method: 'PATCH' }).catch(() => {});
    setNotifs((prev) => prev.map((x) => ({ ...x, isRead: true })));
  };

  const handleLogout = () => {
    clearTokens();
    setLoggedIn(false);
    window.location.href = '/';
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E2E8F0] bg-[#FFFFFF]/90 backdrop-blur-md">
      <div className="flex w-full items-center justify-between px-4 py-3.5 sm:px-6 lg:px-10">
        <div className="flex items-center gap-8">
          <Link href="/" className="flex items-center gap-2.5 group">
            {content.logoData ? <img src={content.logoData} alt="" className="h-9 max-w-[7rem] object-contain" /> : (
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F172A] text-white font-bold text-lg tracking-tight group-hover:bg-[#059669] transition-colors">
                {content.brandName.slice(0,1).toLocaleUpperCase('tr-TR')}
              </span>
            )}
            <span className="max-w-32 truncate text-lg font-extrabold tracking-tight text-[#0F172A] sm:max-w-52">{content.brandName}</span>
          </Link>

          <nav className="hidden lg:flex items-center gap-4 2xl:gap-6 text-sm font-medium text-[#475569]">
            <Link href="/hizmetler" className="hover:text-[#0F172A] transition-colors whitespace-nowrap">
              {t.navExplore}
            </Link>
            <Link href="/projeler" className="hover:text-[#0F172A] transition-colors whitespace-nowrap">
              {t.navProjects}
            </Link>
            <Link href="/blog" className="hover:text-[#0F172A] transition-colors whitespace-nowrap">
              {t.navBlog}
            </Link>
            <Link href="/mesajlar" className="inline-flex items-center gap-1.5 hover:text-[#0F172A] transition-colors whitespace-nowrap">
              {t.navMessages}
              {unreadMessages > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#059669] px-1 text-[10px] font-bold text-white">
                  {unreadMessages > 9 ? '9+' : unreadMessages}
                </span>
              )}
            </Link>
            <Link href="/firma" className="hover:text-[#0F172A] transition-colors whitespace-nowrap">
              {t.navCompany}
            </Link>
          </nav>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = navSearch.trim();
            router.push(q ? `/hizmetler?q=${encodeURIComponent(q)}` : '/hizmetler');
          }}
          className="hidden xl:flex items-center w-44 2xl:w-64 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 focus-within:border-[#059669] focus-within:bg-white transition-colors shrink-0"
        >
          <Search className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
          <input
            type="text"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder="Hizmet veya uzman ara..."
            className="w-full bg-transparent pl-2 text-xs text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
          />
        </form>

        <div className="hidden md:flex items-center gap-2 shrink-0 whitespace-nowrap">
          <div className="flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2 py-1 text-xs font-bold">
            <Globe className="h-3.5 w-3.5 text-[#059669]" />
            <select
              aria-label="Dil"
              value={locale}
              onChange={(e) => setLocale(e.target.value as LocaleCode)}
              className="bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="tr">TR</option>
              <option value="en">EN</option>
              <option value="de">DE</option>
              <option value="ar">AR</option>
            </select>
            <span className="text-[#E2E8F0]">|</span>
            <select
              aria-label="Para Birimi"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="TRY">₺ TRY</option>
              <option value="USD">$ USD</option>
              <option value="EUR">€ EUR</option>
            </select>
          </div>
          {loggedIn ? (
            <>
              <div className="relative">
                <button
                  onClick={() => setNotifOpen(!notifOpen)}
                  title="Bildirimler"
                  className="relative rounded-lg p-2 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#4F46E5] text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-xl z-50 space-y-2 max-h-96 overflow-y-auto">
                    <div className="flex items-center justify-between px-1 pb-1 border-b border-[#E2E8F0]">
                      <span className="text-xs font-bold uppercase text-[#64748B]">
                        Bildirimler ({unreadCount} yeni)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          onClick={markAllRead}
                          className="text-[11px] font-bold text-[#059669] hover:underline"
                        >
                          Tümünü Okundu Yap
                        </button>
                      )}
                    </div>
                    {notifs.length === 0 ? (
                      <div className="text-xs text-[#64748B] px-1 py-3">Henüz bildirim yok.</div>
                    ) : (
                      notifs.slice(0, 10).map((n) => (
                        <button
                          key={n.id}
                          onClick={() => markReadAndGo(n)}
                          className={`w-full text-left rounded-xl p-2.5 text-xs transition-colors ${
                            n.isRead
                              ? 'text-[#64748B] hover:bg-[#FFFFFF]'
                              : 'bg-[#F8FAFC] font-semibold text-[#0F172A] hover:bg-[#F1F5F9]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span>{n.title}</span>
                            {!n.isRead && <span className="h-2 w-2 rounded-full bg-[#4F46E5] shrink-0" />}
                          </div>
                          <div className="text-[11px] opacity-80 mt-0.5">{n.body}</div>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <Link
                href="/musteri"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-semibold text-[#0F172A] hover:border-[#0F172A] transition-colors"
              >
                <User className="h-4 w-4 text-[#059669]" />
                {t.navCustomerPanel}
              </Link>
              <Link
                href="/freelancer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#059669] transition-colors"
              >
                <Briefcase className="h-4 w-4" />
                {t.navProviderPanel}
              </Link>
              <button
                onClick={handleLogout}
                title="Çıkış Yap"
                className="inline-flex items-center justify-center rounded-lg p-2 text-[#475569] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link
                href="/giris"
                className="rounded-lg px-3.5 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
              >
                {t.navLogin}
              </Link>
              <Link
                href="/kayit"
                className="rounded-lg border border-[#0F172A] px-3.5 py-2 text-sm font-semibold text-[#0F172A] hover:bg-[#0F172A] hover:text-white transition-colors"
              >
                {t.navRegister}
              </Link>
              <Link
                href="/kayit?role=FREELANCER"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-4 py-2 text-sm font-semibold text-white hover:bg-[#059669] transition-colors"
              >
                <ShieldCheck className="h-4 w-4" />
                {t.navSell}
              </Link>
            </>
          )}
        </div>

        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="lg:hidden rounded-lg p-2 text-[#0F172A] hover:bg-[#F1F5F9]"
          aria-label="Menüyü aç"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#E2E8F0] bg-white px-4 py-4 lg:hidden space-y-3">
          <div className="flex flex-col gap-2 text-sm font-medium">
            <Link href="/hizmetler" onClick={() => setMobileOpen(false)} className="py-1.5">
              Kategoriler & Hizmetler
            </Link>
            <Link href="/projeler" onClick={() => setMobileOpen(false)} className="py-1.5">
              Projeler
            </Link>
            <Link href="/blog" onClick={() => setMobileOpen(false)} className="py-1.5">
              Blog
            </Link>
            <Link href="/mesajlar" onClick={() => setMobileOpen(false)} className="py-1.5 inline-flex items-center gap-2">
              {t.navMessages}
              {unreadMessages > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#059669] px-1 text-[10px] font-bold text-white">
                  {unreadMessages}
                </span>
              )}
            </Link>
          </div>
          <div className="flex flex-col gap-2 pt-2 border-t border-[#E2E8F0]">
            {loggedIn ? (
              <>
                <Link href="/musteri" className="rounded-lg border px-3 py-2 text-center text-sm font-semibold">
                  Müşteri Paneli
                </Link>
                <Link href="/freelancer" className="rounded-lg bg-[#059669] px-3 py-2 text-center text-sm font-semibold text-white">
                  Uzman Paneli
                </Link>
              </>
            ) : (
              <>
                <Link href="/giris" className="rounded-lg border px-3 py-2 text-center text-sm font-semibold">
                  Giriş Yap
                </Link>
                <Link href="/kayit" className="rounded-lg bg-[#059669] px-3 py-2 text-center text-sm font-semibold text-white">
                  Kayıt Ol / Hizmet Sat
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
