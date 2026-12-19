import { NextRequest, NextResponse } from 'next/server';
import { INDIA_BENCHMARKS, PULSE_MACRO_SYMBOLS } from '@/lib/config';
import { getMarketStatus } from '@/lib/nse';
import { fetchFastQuotesBatch } from '@/lib/yahoo';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const started = Date.now();
  const { searchParams } = new URL(req.url);
  const fresh = searchParams.get('fresh') === '1';
  const rawSymbols = searchParams.get('symbols') || '';

  const customSymbols = rawSymbols
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .slice(0, 20)
    .map((symbol) => ({
      symbol,
      name: symbol,
      short: symbol.replace('.NS', '').replace('.BO', ''),
    }));

  const [indiaRes, macroRes, watchRes, nseRes] = await Promise.all([
    fetchFastQuotesBatch(INDIA_BENCHMARKS, fresh),
    fetchFastQuotesBatch(PULSE_MACRO_SYMBOLS, fresh),
    customSymbols.length > 0
      ? fetchFastQuotesBatch(customSymbols, fresh)
      : Promise.resolve({ quotes: [], anyStale: false }),
    getMarketStatus(fresh).catch(() => null),
  ]);

  const latencyMs = Date.now() - started;

  return NextResponse.json({
    fetchedAt: new Date().toISOString(),
    latencyMs,
    indiaBenchmarks: indiaRes.quotes,
    macroTicks: macroRes.quotes,
    watchlistQuotes: watchRes.quotes,
    nseStatus: nseRes?.data ?? null,
    feedHealth: {
      yahooStale: indiaRes.anyStale || macroRes.anyStale || watchRes.anyStale,
      nseStale: nseRes ? nseRes.isStale : true,
      nseAgeMs: nseRes?.ageMs ?? 0,
    },
  });
}
