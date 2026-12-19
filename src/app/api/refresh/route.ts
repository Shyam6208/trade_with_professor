import { NextResponse } from 'next/server';
import { marketCache } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export async function POST() {
  marketCache.clear();
  return NextResponse.json({ cleared: true, timestamp: new Date().toISOString() });
}
