import type { OptionChainResponse, OptionLeg } from './types';
import { NSE_OPTION_INDICES } from './config';

const INDIA_RISK_FREE_RATE = 0.065;
const MONTHS: Record<string, number> = {
  Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5,
  Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11,
};

function normPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

// High-precision Abramowitz & Stegun normal CDF approximation
function normCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.sqrt(2);
  const t = 1 / (1 + 0.3275911 * absX);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t) *
      Math.exp(-absX * absX);
  return 0.5 * (1 + sign * y);
}

function bsGreeks(
  spot: number,
  strike: number,
  tYears: number,
  ivPct: number,
  optionType: 'CE' | 'PE',
  r = INDIA_RISK_FREE_RATE
) {
  if (spot <= 0 || strike <= 0 || tYears <= 0 || ivPct <= 0) {
    return { delta: null, gamma: null, theta: null, vega: null };
  }
  const sigma = ivPct / 100;
  const sqrtT = Math.sqrt(tYears);
  const d1 = (Math.log(spot / strike) + (r + 0.5 * sigma * sigma) * tYears) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const pdfD1 = normPdf(d1);

  const gamma = pdfD1 / (spot * sigma * sqrtT);
  const vega = (spot * pdfD1 * sqrtT) / 100;

  let delta: number;
  let theta: number;
  if (optionType === 'CE') {
    delta = normCdf(d1);
    theta = (-(spot * pdfD1 * sigma) / (2 * sqrtT) - r * strike * Math.exp(-r * tYears) * normCdf(d2)) / 365;
  } else {
    delta = normCdf(d1) - 1;
    theta = (-(spot * pdfD1 * sigma) / (2 * sqrtT) + r * strike * Math.exp(-r * tYears) * normCdf(-d2)) / 365;
  }

  return {
    delta: Number(delta.toFixed(3)),
    gamma: Number(gamma.toFixed(5)),
    theta: Number(theta.toFixed(2)),
    vega: Number(vega.toFixed(2)),
  };
}

function parseTimeToExpiry(expiryStr: string): number {
  const m = /^(\d{2})-([A-Za-z]{3})-(\d{4})$/.exec(expiryStr.trim());
  if (!m) return 7 / 365;
  const day = Number(m[1]);
  const mon = MONTHS[m[2]];
  const year = Number(m[3]);
  if (mon === undefined) return 7 / 365;
  // 15:30 IST == 10:00 UTC
  const expUtcMs = Date.UTC(year, mon, day, 10, 0, 0);
  const diffHours = Math.max((expUtcMs - Date.now()) / 3600_000, 4);
  return diffHours / (365 * 24);
}

function classifyOiBuildup(chgOi: number, priceChg: number): string {
  if (chgOi > 0 && priceChg >= 0) return 'Long Buildup';
  if (chgOi > 0 && priceChg < 0) return 'Short Buildup';
  if (chgOi < 0 && priceChg >= 0) return 'Short Covering';
  if (chgOi < 0 && priceChg < 0) return 'Long Unwinding';
  return 'Neutral';
}

export function analyzeOptionChain(
  rawOc: {
    symbol: string;
    kind: string;
    expiry: string;
    expiries: string[];
    timestamp: string;
    underlyingValue: number;
    data: Record<string, unknown>[];
  },
  indiaVix: number | null = null,
  strikesAroundAtm = 16
): OptionChainResponse {
  const rows = rawOc.data ?? [];
  const spot = Number(rawOc.underlyingValue || 0);
  const tYears = parseTimeToExpiry(rawOc.expiry);

  let totalCeOi = 0;
  let totalPeOi = 0;
  let totalCeChgOi = 0;
  let totalPeChgOi = 0;
  let totalCeVol = 0;
  let totalPeVol = 0;

  const parsedRows: { strike: number; ce: OptionLeg; pe: OptionLeg }[] = [];

  for (const row of rows) {
    const strike = Number(row.strikePrice ?? 0);
    if (strike <= 0) continue;
    const ce = (row.CE ?? {}) as Record<string, unknown>;
    const pe = (row.PE ?? {}) as Record<string, unknown>;

    const ceOi = Number(ce.openInterest ?? 0);
    const peOi = Number(pe.openInterest ?? 0);
    const ceChgOi = Number(ce.changeinOpenInterest ?? 0);
    const peChgOi = Number(pe.changeinOpenInterest ?? 0);
    const ceVol = Number(ce.totalTradedVolume ?? 0);
    const peVol = Number(pe.totalTradedVolume ?? 0);

    totalCeOi += ceOi;
    totalPeOi += peOi;
    totalCeChgOi += ceChgOi;
    totalPeChgOi += peChgOi;
    totalCeVol += ceVol;
    totalPeVol += peVol;

    const ceIv = Number(ce.impliedVolatility ?? 0);
    const peIv = Number(pe.impliedVolatility ?? 0);
    const ceLtp = Number(ce.lastPrice ?? 0);
    const peLtp = Number(pe.lastPrice ?? 0);
    const ceChg = Number(ce.change ?? 0);
    const peChg = Number(pe.change ?? 0);

    parsedRows.push({
      strike,
      ce: {
        oi: Math.trunc(ceOi),
        chgOi: Math.trunc(ceChgOi),
        vol: Math.trunc(ceVol),
        iv: ceIv ? Number(ceIv.toFixed(2)) : null,
        ltp: Number(ceLtp.toFixed(2)),
        change: Number(ceChg.toFixed(2)),
        pChange: Number(Number(ce.pChange ?? 0).toFixed(2)),
        buildup: classifyOiBuildup(ceChgOi, ceChg),
        ...bsGreeks(spot, strike, tYears, ceIv, 'CE'),
      },
      pe: {
        oi: Math.trunc(peOi),
        chgOi: Math.trunc(peChgOi),
        vol: Math.trunc(peVol),
        iv: peIv ? Number(peIv.toFixed(2)) : null,
        ltp: Number(peLtp.toFixed(2)),
        change: Number(peChg.toFixed(2)),
        pChange: Number(Number(pe.pChange ?? 0).toFixed(2)),
        buildup: classifyOiBuildup(peChgOi, peChg),
        ...bsGreeks(spot, strike, tYears, peIv, 'PE'),
      },
    });
  }

  parsedRows.sort((a, b) => a.strike - b.strike);

  const atmRow =
    parsedRows.length && spot > 0
      ? parsedRows.reduce((best, r) => (Math.abs(r.strike - spot) < Math.abs(best.strike - spot) ? r : best))
      : null;
  const atmStrike = atmRow?.strike ?? null;
  const atmStraddle = atmRow ? Number((atmRow.ce.ltp + atmRow.pe.ltp).toFixed(2)) : null;
  const straddlePct = atmStraddle && spot ? Number(((atmStraddle / spot) * 100).toFixed(2)) : null;

  let maxPainStrike: number | null = null;
  if (parsedRows.length > 0) {
    let minPayout = Infinity;
    const active = parsedRows.filter((r) => r.ce.oi + r.pe.oi > 0);
    const candidates = active.length ? active : parsedRows;
    for (const settle of candidates) {
      const sPx = settle.strike;
      let payout = 0;
      for (const r of candidates) {
        if (sPx > r.strike) payout += (sPx - r.strike) * r.ce.oi;
        else if (sPx < r.strike) payout += (r.strike - sPx) * r.pe.oi;
      }
      if (payout < minPayout) {
        minPayout = payout;
        maxPainStrike = sPx;
      }
    }
  }

  const topCe = [...parsedRows].sort((a, b) => b.ce.oi - a.ce.oi).slice(0, 3);
  const topPe = [...parsedRows].sort((a, b) => b.pe.oi - a.pe.oi).slice(0, 3);

  const pcrOi = totalCeOi > 0 ? Number((totalPeOi / totalCeOi).toFixed(2)) : null;
  const pcrVol = totalCeVol > 0 ? Number((totalPeVol / totalCeVol).toFixed(2)) : null;

  let pcrBias = 'Unavailable';
  if (pcrOi !== null) {
    if (pcrOi >= 1.35) pcrBias = 'Overbought / Strong Put Writing Support';
    else if (pcrOi >= 1.05) pcrBias = 'Bullish Put Support';
    else if (pcrOi >= 0.8) pcrBias = 'Neutral / Balanced';
    else if (pcrOi >= 0.6) pcrBias = 'Bearish Call Writing Pressure';
    else pcrBias = 'Oversold / Heavy Call Resistance';
  }

  let focusedRows = parsedRows;
  if (atmStrike !== null && parsedRows.length > strikesAroundAtm * 2 + 1) {
    const atmIdx = parsedRows.findIndex((r) => r.strike === atmStrike);
    const lo = Math.max(0, atmIdx - strikesAroundAtm);
    const hi = Math.min(parsedRows.length, atmIdx + strikesAroundAtm + 1);
    focusedRows = parsedRows.slice(lo, hi);
  }

  return {
    symbol: rawOc.symbol,
    kind: rawOc.kind,
    expiry: rawOc.expiry,
    expiries: rawOc.expiries,
    timestamp: rawOc.timestamp,
    spot,
    indiaVix,
    supportedIndices: NSE_OPTION_INDICES,
    summary: {
      atmStrike,
      maxPain: maxPainStrike,
      pcrOi,
      pcrVol,
      pcrBias,
      totalCallOi: Math.trunc(totalCeOi),
      totalPutOi: Math.trunc(totalPeOi),
      totalCallChgOi: Math.trunc(totalCeChgOi),
      totalPutChgOi: Math.trunc(totalPeChgOi),
      atmStraddlePrice: atmStraddle,
      impliedMovePct: straddlePct,
      upperBreakeven: atmStrike && atmStraddle ? Number((atmStrike + atmStraddle).toFixed(2)) : null,
      lowerBreakeven: atmStrike && atmStraddle ? Number((atmStrike - atmStraddle).toFixed(2)) : null,
      vixDailyRangePts: spot && indiaVix ? Number(((spot * (indiaVix / 100)) / Math.sqrt(252)).toFixed(2)) : null,
      vixWeeklyRangePts: spot && indiaVix ? Number(((spot * (indiaVix / 100)) / Math.sqrt(52)).toFixed(2)) : null,
      resistanceWalls: topCe.map((r) => ({ strike: r.strike, oi: r.ce.oi, chgOi: r.ce.chgOi })),
      supportWalls: topPe.map((r) => ({ strike: r.strike, oi: r.pe.oi, chgOi: r.pe.chgOi })),
    },
    strikes: focusedRows,
    totalStrikesCount: parsedRows.length,
    source: 'NSE India',
    fetchedAt: new Date().toISOString(),
  };
}
