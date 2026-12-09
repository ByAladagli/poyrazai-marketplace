'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { apiFetch } from '@/lib/api';

interface BlogPost {
  id: string;
  title: string;
  slug: string;
  summary: string;
  createdAt: string;
}

export default function BlogPage() {
  const [posts, setPosts] = useState<BlogPost[]>([]);

  useEffect(() => {
    apiFetch<BlogPost[]>('/blog')
      .then(setPosts)
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="w-full flex-1 px-4 py-12 sm:px-6 lg:px-10 space-y-8">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#059669]">
            Rehber & İçerikler
          </span>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight">PoyrazAI Blog</h1>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {posts.map((p) => (
            <Link
              key={p.id}
              href={`/blog/${p.slug}`}
              className="group rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-3 hover:border-[#059669] transition-colors flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="text-xs text-[#64748B]">
                  {new Date(p.createdAt).toLocaleDateString('tr-TR')}
                </div>
                <h2 className="text-xl font-bold text-[#0F172A] group-hover:text-[#059669]">
                  {p.title}
                </h2>
                <p className="text-sm text-[#475569] leading-relaxed">{p.summary}</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] pt-2">
                Yazıyı Oku
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
