import { NextResponse } from 'next/server';
import { marketCache } from '@/lib/cache';
import { NIFTY50_HEAVYWEIGHTS } from '@/lib/config';
import { getMovers, getOiSpurts } from '@/lib/nse';
import { summarizeScannerRow } from '@/lib/technicals';
import type { TechnicalScanRow } from '@/lib/types';
import { fetchChartRaw, parseCandles } from '@/lib/yahoo';

export const dynamic = 'force-dynamic';

async function scanHeavyweights(): Promise<TechnicalScanRow[]> {
  const { value } = await marketCache.getOrFetch('screener:heavyweights', 120, async () => {
    const rows = await Promise.all(
      NIFTY50_HEAVYWEIGHTS.map(async (stock) => {
        try {
          const raw = await fetchChartRaw(stock.symbol, '1d', '1y');
          const candles = parseCandles(raw);
          const metrics = summarizeScannerRow(candles);
          if (!metrics) return null;
          return { ...stock, ...metrics } satisfies TechnicalScanRow;
        } catch {
          return null;
        }
      })
    );
    return rows.filter((r): r is TechnicalScanRow => r !== null);
  });
  return value;
}

export async function GET() {
  const [movers, oiSpurtsRes, technicalScan] = await Promise.all([
    getMovers().catch(() => null),
    getOiSpurts().catch(() => null),
    scanHeavyweights(),
  ]);

  return NextResponse.json({
    fetchedAt: new Date().toISOString(),
    movers,
    oiSpurts: oiSpurtsRes?.data ?? [],
    technicalScan,
  });
}
