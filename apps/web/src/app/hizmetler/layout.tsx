import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/seo-server';

const title = 'Tüm Hizmet İlanları ve Uzman Paketleri';
const description =
  'Dijital hizmetler ve 81 ilde konum bazlı yerel usta ilanları arasında şehir, kategori, fiyat ve puana göre filtreleyerek hemen sipariş verin.';
const canonical = absoluteUrl('/hizmetler');

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { type: 'website', locale: 'tr_TR', title, description, url: canonical },
  twitter: { card: 'summary_large_image', title, description },
};

export default function HizmetlerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
