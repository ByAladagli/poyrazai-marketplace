import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/seo-server';

const title = 'Açık Projeler ve Teklif İhaleleri';
const description =
  'Yazılım, tasarım, yapay zeka, pazarlama ve yerel hizmet alanlarındaki açık müşteri projelerini inceleyin ve teklifinizi gönderin.';
const canonical = absoluteUrl('/projeler');

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical },
  openGraph: { type: 'website', locale: 'tr_TR', title, description, url: canonical },
  twitter: { card: 'summary_large_image', title, description },
};

export default function ProjelerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
