'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch } from '@/lib/api';

interface BlogPost {
  id: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  createdAt: string;
}

export default function BlogDetailClient({ initialPost = null }: { initialPost?: BlogPost | null }) {
  const params = useParams<{ slug: string }>();
  const [post, setPost] = useState<BlogPost | null>(initialPost);

  useEffect(() => {
    if (initialPost || !params.slug) return;
    apiFetch<BlogPost>(`/blog/${params.slug}`)
      .then(setPost)
      .catch(() => {});
  }, [initialPost, params.slug]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6 lg:px-8 space-y-6">
        <Link
          href="/blog"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#059669] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Tüm Blog Yazıları
        </Link>

        {!post ? (
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-10 text-center text-sm text-[#475569]">
            Yazı yükleniyor...
          </div>
        ) : (
          <article className="rounded-2xl border border-[#E2E8F0] bg-white p-8 space-y-4">
            <div className="text-xs text-[#64748B]">
              {new Date(post.createdAt).toLocaleDateString('tr-TR')}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{post.title}</h1>
            <p className="text-base font-medium text-[#059669]">{post.summary}</p>
            <div className="border-t border-[#E2E8F0] pt-5 text-sm text-[#374151] leading-relaxed whitespace-pre-line">
              {post.content}
            </div>
          </article>
        )}
      </main>
      <Footer />
    </div>
  );
}
