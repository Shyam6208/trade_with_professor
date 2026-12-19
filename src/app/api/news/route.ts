import { NextResponse } from 'next/server';
import { fetchLiveNews } from '@/lib/news';

export const dynamic = 'force-dynamic';

export async function GET() {
  const data = await fetchLiveNews();
  return NextResponse.json({
    ...data,
    fetchedAt: new Date().toISOString(),
  });
}
