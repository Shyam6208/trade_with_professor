import { NextRequest, NextResponse } from 'next/server';
import { analyzeCandles } from '@/lib/technicals';
import type { MtfTimeframeSignal } from '@/lib/types';
import { fetchChartRaw, parseCandles } from '@/lib/yahoo';

export const dynamic = 'force-dynamic';

const MTF_SETS = [
  { label: '5m', interval: '5m', range: '5d' },
  { label: '15m', interval: '15m', range: '5d' },
  { label: '1H', interval: '1h', range: '1mo' },
  { label: '1D', interval: '1d', range: '6mo' },
];

export async function GET(req: NextRequest) {
  const started = Date.now();
  const { searchParams } = new URL(req.url);
  const symbol = searchParams.get('symbol') || '^NSEI';

  const timeframes: MtfTimeframeSignal[] = await Promise.all(
    MTF_SETS.map(async (tf) => {
      try {
        const raw = await fetchChartRaw(symbol, tf.interval, tf.range);
        const candles = parseCandles(raw);
        if (candles.length < 20) {
          return {
            label: tf.label,
            interval: tf.interval,
            verdict: 'Neutral',
            score: 0,
            rsi14: null,
            aboveEma20: null,
            aboveEma50: null,
            price: candles.length ? candles[candles.length - 1].close : null,
          };
        }
        const analyzed = analyzeCandles(candles, null, tf.interval !== '1d');
        const lastClose = candles[candles.length - 1].close;
        const ema20 = analyzed.summary.indicators.ema20;
        const ema50 = analyzed.summary.indicators.ema50;
        return {
          label: tf.label,
          interval: tf.interval,
          verdict: analyzed.summary.verdict,
          score: analyzed.summary.score,
          rsi14: analyzed.summary.indicators.rsi14 ?? null,
          aboveEma20: ema20 != null ? lastClose > ema20 : null,
          aboveEma50: ema50 != null ? lastClose > ema50 : null,
          price: lastClose,
        };
      } catch {
        return {
          label: tf.label,
          interval: tf.interval,
          verdict: 'N/A',
          score: 0,
          rsi14: null,
          aboveEma20: null,
          aboveEma50: null,
          price: null,
        };
      }
    })
  );

  const valid = timeframes.filter((t) => t.verdict !== 'N/A');
  const avgScore = valid.length ? valid.reduce((a, b) => a + b.score, 0) / valid.length : 0;
  let overallBias = 'Mixed / Choppy';
  if (avgScore >= 35) overallBias = 'Aligned Bullish';
  else if (avgScore >= 12) overallBias = 'Mild Bullish';
  else if (avgScore <= -35) overallBias = 'Aligned Bearish';
  else if (avgScore <= -12) overallBias = 'Mild Bearish';

  return NextResponse.json({
    symbol,
    latencyMs: Date.now() - started,
    fetchedAt: new Date().toISOString(),
    timeframes,
    overallBias,
  });
}
