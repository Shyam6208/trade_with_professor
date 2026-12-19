import { NextRequest, NextResponse } from 'next/server';
import { recordOiSnapshot } from '@/lib/historyStore';
import { getOptionChainRaw } from '@/lib/nse';
import { analyzeOptionChain } from '@/lib/options';
import { computeHistoricalVol20 } from '@/lib/proIntel';
import { fetchChartRaw, fetchFastQuote, parseCandles } from '@/lib/yahoo';

export const dynamic = 'force-dynamic';

const INDEX_TO_YAHOO: Record<string, string> = {
  NIFTY: '^NSEI',
  BANKNIFTY: '^NSEBANK',
  FINNIFTY: 'NIFTY_FIN_SERVICE.NS',
  MIDCPNIFTY: 'NIFTY_MIDCAP_100.NS',
};

export async function GET(req: NextRequest) {
  const started = Date.now();
  const { searchParams } = new URL(req.url);
  const symbol = (searchParams.get('symbol') || 'NIFTY').toUpperCase().trim();
  const expiry = searchParams.get('expiry');
  const fresh = searchParams.get('fresh') === '1';

  const underlyingYahoo = INDEX_TO_YAHOO[symbol] ?? `${symbol}.NS`;

  try {
    const [rawOc, vixRes, dailyRaw] = await Promise.all([
      getOptionChainRaw(symbol, expiry, fresh),
      fetchFastQuote('^INDIAVIX', undefined, fresh).catch(() => null),
      fetchChartRaw(underlyingYahoo, '1d', '3mo').catch(() => null),
    ]);
    const analyzed = analyzeOptionChain(rawOc, vixRes?.quote.price ?? null);

    // Realized Vol HV20 vs ATM IV
    const hv20 = dailyRaw ? computeHistoricalVol20(parseCandles(dailyRaw)) : null;
    const atmRow = analyzed.strikes.find((r) => r.strike === analyzed.summary.atmStrike);
    const atmIv = atmRow
      ? Number(
          (((atmRow.ce.iv ?? 0) + (atmRow.pe.iv ?? 0)) /
            ((atmRow.ce.iv ? 1 : 0) + (atmRow.pe.iv ? 1 : 0) || 1)).toFixed(2)
        )
      : null;

    // Gamma Squeeze Proximity check (within ±0.6% of max OI wall)
    const maxCeWall = analyzed.summary.resistanceWalls[0]?.strike ?? null;
    const maxPeWall = analyzed.summary.supportWalls[0]?.strike ?? null;
    const spot = analyzed.spot;
    const gammaAlerts: string[] = [];
    if (spot > 0 && maxCeWall && Math.abs(spot - maxCeWall) / spot <= 0.006) {
      gammaAlerts.push(`Spot near Max Call Wall (${maxCeWall}) — watch short-covering breakout!`);
    }
    if (spot > 0 && maxPeWall && Math.abs(spot - maxPeWall) / spot <= 0.006) {
      gammaAlerts.push(`Spot near Max Put Wall (${maxPeWall}) — watch put-writer unwind / bounce!`);
    }

    // Record live intraday snapshot for OI / PCR / Straddle decay chart
    const label = new Date().toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const oiHistory = recordOiSnapshot(symbol, {
      ts: Date.now(),
      label,
      spot: analyzed.spot,
      totalCeOi: analyzed.summary.totalCallOi,
      totalPeOi: analyzed.summary.totalPutOi,
      pcr: analyzed.summary.pcrOi,
      atmStraddle: analyzed.summary.atmStraddlePrice,
      maxPain: analyzed.summary.maxPain,
    });

    return NextResponse.json({
      ...analyzed,
      hv20,
      atmIv,
      ivHvSpread: atmIv != null && hv20 != null ? Number((atmIv - hv20).toFixed(2)) : null,
      gammaAlerts,
      oiHistory,
      latencyMs: Date.now() - started,
      isStale: rawOc.isStale,
      ageMs: rawOc.ageMs,
    });
  } catch (err) {
    return NextResponse.json(
      { detail: `Option chain fetch error for ${symbol}: ${err instanceof Error ? err.message : String(err)}` },
      { status: 502 }
    );
  }
}
