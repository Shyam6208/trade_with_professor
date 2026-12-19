import { NextRequest, NextResponse } from 'next/server';
import { COMMODITY_DRIVERS, FOREX_DRIVERS, GLOBAL_INDICES, YIELD_CRYPTO_DRIVERS } from '@/lib/config';
import { computeMacroCorrelations } from '@/lib/macro';
import { fetchQuotesBatch } from '@/lib/yahoo';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const rawRange = searchParams.get('range') || '6mo';
  const rangeStr = ['3mo', '6mo', '1y', '2y'].includes(rawRange) ? rawRange : '6mo';

  const [globalIndices, forex, commodities, yieldsCrypto, correlations] = await Promise.all([
    fetchQuotesBatch(GLOBAL_INDICES),
    fetchQuotesBatch(FOREX_DRIVERS),
    fetchQuotesBatch(COMMODITY_DRIVERS),
    fetchQuotesBatch(YIELD_CRYPTO_DRIVERS),
    computeMacroCorrelations(rangeStr),
  ]);

  return NextResponse.json({
    fetchedAt: new Date().toISOString(),
    globalIndices,
    forex,
    commodities,
    yieldsCrypto,
    correlations,
  });
}
