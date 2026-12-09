import { NextResponse } from 'next/server';

const INDEXNOW_KEY = 'poyrazai-indexnow-2026';

export async function GET() {
  return new NextResponse(INDEXNOW_KEY, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
