import { NextRequest, NextResponse } from 'next/server';
import { NIFTY50_HEAVYWEIGHTS, QUICK_WATCHLIST_PRESETS } from '@/lib/config';
import { searchSymbols } from '@/lib/yahoo';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q') || '';
  if (!q.trim()) {
    return NextResponse.json({
      query: '',
      results: NIFTY50_HEAVYWEIGHTS.slice(0, 10).map((h) => ({
        symbol: h.symbol,
        name: h.name,
        exchange: 'NSE',
        type: 'EQUITY',
        isIndian: true,
      })),
      presets: QUICK_WATCHLIST_PRESETS,
    });
  }
  const results = await searchSymbols(q);
  return NextResponse.json({ query: q, results, presets: QUICK_WATCHLIST_PRESETS });
}
