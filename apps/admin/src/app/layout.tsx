import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Zanaat & İş | Admin Kontrol Merkezi',
  description: 'Pazaryeri yönetim, moderasyon, kategori ve finans kontrol paneli.',
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body className="min-h-screen bg-[#0F1115] text-[#F3F4F6]">{children}</body>
    </html>
  );
}
