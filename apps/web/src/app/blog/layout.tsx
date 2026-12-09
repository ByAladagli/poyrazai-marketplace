import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/seo-server';

const title = 'Blog, Rehberler ve Sektör İçerikleri';
const description =
  'Freelance çalışma, dijital hizmet alımı, yapay zeka otomasyonları ve yerel usta seçimi üzerine güncel rehberler ve ipuçları.';
const canonical = absoluteUrl('/blog');

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { type: 'website', locale: 'tr_TR', title, description, url: canonical },
  twitter: { card: 'summary_large_image', title, description },
};

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return children;
}
