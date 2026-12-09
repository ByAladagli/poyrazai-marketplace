'use client';

import Link from 'next/link';
import { Clock, MapPin, Star } from 'lucide-react';
import { useI18n } from '@/lib/i18n';

export interface ServiceCardItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  workMode: string;
  city: string | null;
  averageRating: string;
  orderCount: number;
  provider: { username: string; displayName: string };
  category: { name: string; slug: string };
  packages: { id: string; price: string; deliveryDays: number }[];
}

function getBannerTone(categoryName: string, slug: string): string {
  const key = `${slug} ${categoryName}`.toLocaleLowerCase('tr-TR');
  if (key.includes('tasarım') || key.includes('grafik') || key.includes('video') || key.includes('ses')) {
    return 'bg-[#1E1B4B]';
  }
  if (key.includes('klima') || key.includes('tesisat') || key.includes('tadilat') || key.includes('ev')) {
    return 'bg-[#134E4A]';
  }
  if (key.includes('pazarlama') || key.includes('seo') || key.includes('danışman')) {
    return 'bg-[#1E293B]';
  }
  return 'bg-[#064E3B]';
}

export function ServiceCard({ service }: { service: ServiceCardItem }) {
  const { formatPrice } = useI18n();
  const startPkg = service.packages?.[0];
  const initials = service.provider.displayName
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const bannerBg = getBannerTone(service.category.name, service.category.slug);

  return (
    <Link
      href={`/hizmetler/${service.slug}`}
      className="group flex h-full flex-col justify-between overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white hover:border-[#059669] hover:shadow-md transition-all"
    >
      <div>
        <div className={`relative h-28 w-full ${bannerBg} p-4 flex items-end justify-between`}>
          <span className="rounded-lg bg-white/12 border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white">
            {service.category.name}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-xs font-bold tabular-nums text-[#0F172A]">
            <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
            {service.averageRating} ({service.orderCount})
          </span>
        </div>

        <div className="p-5 pb-3">
          <div className="flex items-center gap-2 text-xs text-[#475569]">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#ECFDF5] text-[10px] font-extrabold text-[#059669]">
              {initials || 'PZ'}
            </span>
            <span className="font-semibold text-[#0F172A] truncate">
              {service.provider.displayName}
            </span>
          </div>
          <h3 className="mt-2.5 text-base font-bold text-[#0F172A] group-hover:text-[#059669] transition-colors line-clamp-2">
            {service.title}
          </h3>
          <p className="mt-1.5 text-xs text-[#475569] line-clamp-2">
            {service.description}
          </p>
        </div>
      </div>

      <div className="px-5 py-3.5 border-t border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-between">
        <div className="text-[11px] text-[#64748B] flex items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3 w-3" />
            {service.city || 'Uzaktan'}
          </span>
          {startPkg && (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {startPkg.deliveryDays}g
            </span>
          )}
        </div>
        {startPkg && (
          <span className="rounded-lg bg-[#ECFDF5] px-2.5 py-1 text-sm font-extrabold text-[#059669] tabular-nums">
            {formatPrice(startPkg.price)}
          </span>
        )}
      </div>
    </Link>
  );
}
