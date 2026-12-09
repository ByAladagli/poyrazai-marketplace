'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Award, CheckCircle2, MapPin, MessageCircle, MessageSquare, Star } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch, getToken } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface ProfileData {
  userId: string;
  displayName: string;
  headline: string | null;
  bio: string | null;
  city: string | null;
  workMode: string;
  freelancerLevel: string;
  completedJobsCount: number;
  averageRating: string;
  reviewCount: number;
  skills: string[];
  isPremium?: boolean;
  whatsappUrl?: string | null;
  user: { username: string; isIdentityVerified: boolean };
  services?: {
    id: string;
    slug: string;
    title: string;
    coverImageUrl?: string | null;
    averageRating: string;
    orderCount: number;
    minPrice: number;
  }[];
  reviews?: {
    id: string;
    overallRating: number;
    comment: string | null;
    response?: string | null;
    createdAt: string;
    reviewerName: string;
  }[];
}

export default function ProviderProfileClient({
  initialProfile = null,
}: {
  initialProfile?: ProfileData | null;
}) {
  const { formatPrice } = useI18n();
  const params = useParams<{ username: string }>();
  const [profile, setProfile] = useState<ProfileData | null>(initialProfile);

  useEffect(() => {
    if (initialProfile || !params.username) return;
    apiFetch<ProfileData>(`/profiles/${params.username}`)
      .then(setProfile)
      .catch(() => {});
  }, [initialProfile, params.username]);

  const handleMessage = async () => {
    if (!profile) return;
    if (!getToken()) {
      window.location.href = '/giris';
      return;
    }
    await apiFetch('/messaging/conversations', {
      method: 'POST',
      body: JSON.stringify({ recipientId: profile.userId }),
    });
    window.location.href = '/mesajlar';
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="w-full flex-1 px-4 py-10 sm:px-6 lg:px-10">
        {!profile ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#475569]">
            Uzman profili yükleniyor...
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-2xl sm:text-3xl font-extrabold">{profile.displayName}</h1>
                  {profile.user.isIdentityVerified && (
                    <CheckCircle2 className="h-5 w-5 text-[#059669]" />
                  )}
                </div>
                <p className="text-sm font-medium text-[#059669] mt-1">
                  {profile.headline || 'Hizmet Veren Uzman'}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#475569]">
                  <span className="inline-flex items-center gap-1 font-bold text-[#0F172A] tabular-nums">
                    <Star className="h-4 w-4 fill-[#D97706] text-[#D97706]" />
                    {profile.averageRating} ({profile.reviewCount} yorum)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Award className="h-4 w-4 text-[#059669]" />
                    {profile.freelancerLevel}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-4 w-4" />
                    {profile.city || 'Türkiye'} • {profile.workMode}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                {profile.isPremium && profile.whatsappUrl && (
                  <a
                    href={profile.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-5 py-3 text-sm font-bold text-white hover:bg-[#1EBE5D]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    WhatsApp&apos;tan Yaz
                  </a>
                )}
                <button
                  onClick={handleMessage}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#059669] px-5 py-3 text-sm font-bold text-white hover:bg-[#059669]"
                >
                  <MessageSquare className="h-4 w-4" />
                  İletişime Geç
                </button>
              </div>
            </div>

            {profile.bio && (
              <div className="border-t border-[#E2E8F0] pt-5 text-sm text-[#374151] leading-relaxed">
                {profile.bio}
              </div>
            )}

            {profile.skills?.length > 0 && (
              <div className="border-t border-[#E2E8F0] pt-5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[#64748B] mb-3">
                  Uzmanlık Alanları
                </h2>
                <div className="flex flex-wrap gap-2">
                  {profile.skills.map((s) => (
                    <span
                      key={s}
                      className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-3 py-1 text-xs font-semibold"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {profile.services && profile.services.length > 0 && (
              <div className="border-t border-[#E2E8F0] pt-6 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#64748B]">
                  Aktif Hizmet İlanları ({profile.services.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {profile.services.map((srv) => (
                    <Link
                      key={srv.id}
                      href={`/hizmetler/${srv.slug}`}
                      className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 hover:border-[#059669] transition-colors flex flex-col justify-between gap-2"
                    >
                      <div className="font-bold text-sm text-[#0F172A]">{srv.title}</div>
                      <div className="flex items-center justify-between text-xs text-[#475569]">
                        <span>★ {srv.averageRating} • {srv.orderCount} sipariş</span>
                        <span className="font-extrabold text-[#059669]">
                          {formatPrice(srv.minPrice)}&apos;den
                        </span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {profile.reviews && profile.reviews.length > 0 && (
              <div className="border-t border-[#E2E8F0] pt-6 space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#64748B]">
                  Müşteri Yorumları ({profile.reviews.length})
                </h2>
                <div className="space-y-3">
                  {profile.reviews.map((rev) => (
                    <div key={rev.id} className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#0F172A]">{rev.reviewerName}</span>
                        <span className="font-bold text-[#D97706]">★ {rev.overallRating}/5</span>
                      </div>
                      {rev.comment && <p className="text-xs text-[#374151]">{rev.comment}</p>}
                      {rev.response && (
                        <div className="mt-2 rounded-lg border-l-2 border-[#059669] bg-white px-3 py-2 text-xs text-[#0F172A]">
                          <span className="font-bold text-[#059669]">Uzman Yanıtı: </span>
                          {rev.response}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
