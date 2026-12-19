import { NextRequest, NextResponse } from 'next/server';
import { getEquityDepth } from '@/lib/nse';
import { computeSessionLevels } from '@/lib/proIntel';
import { analyzeCandles } from '@/lib/technicals';
import { fetchChartRaw, fetchFastQuote, fetchQuoteSummary, parseCandles } from '@/lib/yahoo';

export const dynamic = 'force-dynamic';

const ALLOWED_INTERVALS = new Set(['1m', '5m', '15m', '30m', '1h', '1d', '1wk', '1mo']);
const ALLOWED_RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y']);

export async function GET(req: NextRequest) {
  const started = Date.now();
  const { searchParams } = new URL(req.url);
  const symbol = searchParams.get('symbol') || '^NSEI';
  const interval = searchParams.get('interval') || '1d';
  const rangeStr = searchParams.get('range') || '6mo';
  const fresh = searchParams.get('fresh') === '1';

  if (!ALLOWED_INTERVALS.has(interval)) {
    return NextResponse.json({ detail: `Unsupported interval: ${interval}` }, { status: 400 });
  }
  if (!ALLOWED_RANGES.has(rangeStr)) {
    return NextResponse.json({ detail: `Unsupported range: ${rangeStr}` }, { status: 400 });
  }

  const isIntraday = ['1m', '5m', '15m', '30m', '1h'].includes(interval);

  try {
    const [rawChart, quoteRes, rawDaily, nseDepth] = await Promise.all([
      fetchChartRaw(symbol, interval, rangeStr, fresh),
      fresh
        ? fetchFastQuote(symbol, undefined, true).then((r) => r.quote)
        : fetchQuoteSummary(symbol),
      isIntraday ? fetchChartRaw(symbol, '1d', '1mo').catch(() => null) : Promise.resolve(null),
      symbol.toUpperCase().endsWith('.NS') ? getEquityDepth(symbol, fresh) : Promise.resolve(null),
    ]);

    const candles = parseCandles(rawChart);
    const dailyCandles = rawDaily ? parseCandles(rawDaily) : null;
    const analysis = analyzeCandles(candles, dailyCandles, isIntraday);
    const sessionLevels = computeSessionLevels(
      isIntraday && interval === '5m' ? candles : [],
      dailyCandles ?? candles
    );

    return NextResponse.json({
      symbol,
      interval,
      range: rangeStr,
      isIntraday,
      quote: quoteRes,
      nseDepth,
      analysis,
      sessionLevels,
      latencyMs: Date.now() - started,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    return NextResponse.json(
      { detail: `Unable to load chart for ${symbol}: ${err instanceof Error ? err.message : String(err)}` },
      { status: 404 }
    );
  }
}
