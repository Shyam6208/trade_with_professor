import { marketCache } from './cache';
import { CORRELATION_DRIVERS, CORRELATION_TARGETS } from './config';
import type {
  FiiDiiData,
  MacroFactor,
  MacroScorecard,
  NseMarketStatus,
  QuoteItem,
  SectorPlaybookItem,
} from './types';
import { fetchChartRaw, parseCandles } from './yahoo';

function classifyCorrelation(r: number | null): string {
  if (r === null) return 'Insufficient data';
  const ar = Math.abs(r);
  const dir = r >= 0 ? 'Positive' : 'Inverse';
  if (ar >= 0.6) return `Strong ${dir}`;
  if (ar >= 0.3) return `Moderate ${dir}`;
  if (ar >= 0.15) return `Mild ${dir}`;
  return 'Low / Decoupled';
}

function pearson(x: number[], y: number[]): number | null {
  const n = Math.min(x.length, y.length);
  if (n < 15) return null;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += x[i];
    sumY += y[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (!den) return null;
  const r = num / den;
  return Number.isNaN(r) ? null : Number(r.toFixed(3));
}

export async function computeMacroCorrelations(rangeStr = '6mo') {
  const { value } = await marketCache.getOrFetch(`macro:corr:${rangeStr}`, 300, async () => {
    const allItems = [
      ...Object.entries(CORRELATION_TARGETS).map(([k, v]) => ({ key: k, symbol: v, label: k })),
      ...CORRELATION_DRIVERS,
    ];

    const seriesEntries = await Promise.all(
      allItems.map(async (item) => {
        try {
          const raw = await fetchChartRaw(item.symbol, '1d', rangeStr);
          const candles = parseCandles(raw);
          const byDate = new Map<string, number>();
          for (const c of candles) {
            const d = new Date(c.time * 1000).toISOString().slice(0, 10);
            byDate.set(d, c.close);
          }
          return [item.symbol, byDate] as const;
        } catch {
          return [item.symbol, new Map<string, number>()] as const;
        }
      })
    );

    const seriesMap = new Map<string, Map<string, number>>();
    const allDatesSet = new Set<string>();
    for (const [sym, map] of seriesEntries) {
      if (map.size > 0) {
        seriesMap.set(sym, map);
        for (const d of map.keys()) allDatesSet.add(d);
      }
    }

    const sortedDates = [...allDatesSet].sort();
    // Forward-fill missing holiday dates across timezones
    const filled = new Map<string, Map<string, number>>();
    for (const [sym, map] of seriesMap.entries()) {
      const f = new Map<string, number>();
      let lastVal: number | null = null;
      for (const d of sortedDates) {
        const v = map.get(d);
        if (v !== undefined) lastVal = v;
        if (lastVal !== null) f.set(d, lastVal);
      }
      filled.set(sym, f);
    }

    // Compute daily % returns
    const returnsMap = new Map<string, Map<string, number>>();
    for (const [sym, f] of filled.entries()) {
      const rMap = new Map<string, number>();
      let prev: number | null = null;
      for (const d of sortedDates) {
        const cur = f.get(d);
        if (cur !== undefined && prev !== null && prev !== 0) {
          rMap.set(d, (cur - prev) / prev);
        }
        if (cur !== undefined) prev = cur;
      }
      returnsMap.set(sym, rMap);
    }

    const recentDates = sortedDates.slice(-60);
    const matrix = CORRELATION_DRIVERS.map((drv) => {
      const dRet = returnsMap.get(drv.symbol);
      const correlations: Record<string, { r: number | null; strength: string }> = {};

      for (const [tName, tSym] of Object.entries(CORRELATION_TARGETS)) {
        const tRet = returnsMap.get(tSym);
        let rVal: number | null = null;
        if (dRet && tRet) {
          const xs: number[] = [];
          const ys: number[] = [];
          for (const d of recentDates) {
            const xv = dRet.get(d);
            const yv = tRet.get(d);
            if (xv !== undefined && yv !== undefined) {
              xs.push(xv);
              ys.push(yv);
            }
          }
          rVal = pearson(xs, ys);
        }
        correlations[tName] = { r: rVal, strength: classifyCorrelation(rVal) };
      }
      return {
        key: drv.key,
        symbol: drv.symbol,
        label: drv.label,
        correlations,
      };
    });

    // Normalized base-100 series over last 90 trading dates
    const normDates = sortedDates.slice(-90);
    const normalizedSeries: Record<string, { time: string; value: number }[]> = {};
    for (const item of allItems) {
      const f = filled.get(item.symbol);
      if (!f) continue;
      const pts: { time: string; value: number }[] = [];
      let base: number | null = null;
      for (const d of normDates) {
        const v = f.get(d);
        if (v === undefined) continue;
        if (base === null) base = v;
        if (base) pts.push({ time: d, value: Number(((v / base) * 100).toFixed(2)) });
      }
      if (pts.length > 0) normalizedSeries[item.symbol] = pts;
    }

    return {
      windowDays: Math.min(60, Math.max(0, recentDates.length - 1)),
      range: rangeStr,
      targets: Object.keys(CORRELATION_TARGETS),
      matrix,
      normalizedSeries,
      source: 'Yahoo Finance (60D Daily Return Pearson r)',
    };
  });

  return value;
}

export function buildIndiaMacroScorecard(params: {
  indiaQuotes: Record<string, QuoteItem>;
  globalQuotes: Record<string, QuoteItem>;
  forexQuotes: Record<string, QuoteItem>;
  commodityQuotes: Record<string, QuoteItem>;
  yieldQuotes: Record<string, QuoteItem>;
  nseStatus: NseMarketStatus | null;
  fiiDii: FiiDiiData | null;
}): MacroScorecard {
  const { indiaQuotes, globalQuotes, forexQuotes, commodityQuotes, yieldQuotes, nseStatus, fiiDii } = params;
  const factors: MacroFactor[] = [];
  let totalScore = 0;
  let maxWeight = 0;

  const niftySpot = indiaQuotes['^NSEI']?.price;
  const gift = nseStatus?.giftNifty;
  if (gift?.lastPrice && niftySpot) {
    const spread = gift.lastPrice - niftySpot;
    const pct = gift.perChange ?? 0;
    const pts = Math.max(-20, Math.min(20, pct * 15));
    totalScore += pts;
    maxWeight += 20;
    factors.push({
      name: 'GIFT Nifty Cue',
      value: `${gift.lastPrice.toLocaleString('en-IN', { maximumFractionDigits: 1 })} (${spread >= 0 ? '+' : ''}${spread.toFixed(1)} vs Spot)`,
      changeText: `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`,
      impact: pts > 2 ? 'Tailwind' : pts < -2 ? 'Headwind' : 'Neutral',
      score: Number(pts.toFixed(1)),
      weight: 20,
      reason: 'Direct GIFT City futures cue for Nifty 50 opening / sentiment.',
    });
  }

  const sp = globalQuotes['^GSPC'];
  const ndx = globalQuotes['^IXIC'];
  if (sp?.changePercent != null) {
    const avgUs = (sp.changePercent + (ndx?.changePercent ?? sp.changePercent)) / 2;
    const pts = Math.max(-15, Math.min(15, avgUs * 8));
    totalScore += pts;
    maxWeight += 15;
    factors.push({
      name: 'US Equity Cue (S&P / NASDAQ)',
      value: `S&P ${sp.changePercent >= 0 ? '+' : ''}${sp.changePercent.toFixed(2)}% | NDX ${(ndx?.changePercent ?? 0) >= 0 ? '+' : ''}${(ndx?.changePercent ?? 0).toFixed(2)}%`,
      changeText: `Avg ${avgUs >= 0 ? '+' : ''}${avgUs.toFixed(2)}%`,
      impact: pts > 2 ? 'Tailwind' : pts < -2 ? 'Headwind' : 'Neutral',
      score: Number(pts.toFixed(1)),
      weight: 15,
      reason: 'Drives global risk-on FII allocation and Indian IT ADR sentiment.',
    });
  }

  const brent = commodityQuotes['BZ=F'];
  if (brent?.price != null) {
    const bPx = brent.price;
    const bChg = brent.changePercent ?? 0;
    const pts = Math.max(-15, Math.min(15, (80 - bPx) * 0.35 - bChg * 3));
    totalScore += pts;
    maxWeight += 15;
    factors.push({
      name: 'Brent Crude Oil',
      value: `$${bPx.toFixed(2)}/bbl`,
      changeText: `${bChg >= 0 ? '+' : ''}${bChg.toFixed(2)}%`,
      impact: pts > 2 ? 'Tailwind' : pts < -2 ? 'Headwind' : 'Neutral',
      score: Number(pts.toFixed(1)),
      weight: 15,
      reason: 'India imports ~85% of crude; lower oil eases inflation, CAD & OMC/Paint costs.',
    });
  }

  const usdinr = forexQuotes['INR=X'];
  if (usdinr?.price != null) {
    const fxPx = usdinr.price;
    const fxChg = usdinr.changePercent ?? 0;
    const pts = Math.max(-15, Math.min(15, -fxChg * 18));
    totalScore += pts;
    maxWeight += 15;
    factors.push({
      name: 'USD / INR Currency',
      value: `₹${fxPx.toFixed(2)}`,
      changeText: `${fxChg >= 0 ? '+' : ''}${fxChg.toFixed(2)}%`,
      impact: pts > 2 ? 'Tailwind' : pts < -2 ? 'Headwind' : 'Neutral',
      score: Number(pts.toFixed(1)),
      weight: 15,
      reason: 'INR appreciation attracts FII equity flows; INR depreciation lifts IT/Pharma exports.',
    });
  }

  const tnx = yieldQuotes['^TNX'];
  if (tnx?.price != null) {
    const yPx = tnx.price;
    const yChg = tnx.changePercent ?? 0;
    const pts = Math.max(-15, Math.min(15, (4.25 - yPx) * 10 - yChg * 2));
    totalScore += pts;
    maxWeight += 15;
    factors.push({
      name: 'US 10Y Treasury Yield',
      value: `${yPx.toFixed(2)}%`,
      changeText: `${yChg >= 0 ? '+' : ''}${yChg.toFixed(2)}%`,
      impact: pts > 2 ? 'Tailwind' : pts < -2 ? 'Headwind' : 'Neutral',
      score: Number(pts.toFixed(1)),
      weight: 15,
      reason: 'Elevated US yields (>4.5%) raise global hurdle rates and tighten FII liquidity.',
    });
  }

  const vix = indiaQuotes['^INDIAVIX'];
  if (vix?.price != null) {
    const vPx = vix.price;
    const vChg = vix.changePercent ?? 0;
    let pts = Math.max(-5, Math.min(5, -vChg * 0.6));
    if (vPx < 15) pts = 6 + Math.max(-4, Math.min(4, -vChg * 0.6));
    else if (vPx > 20) pts = -7 + Math.max(-3, Math.min(3, -vChg * 0.5));
    totalScore += pts;
    maxWeight += 10;
    factors.push({
      name: 'India VIX Volatility',
      value: `${vPx.toFixed(2)}`,
      changeText: `${vChg >= 0 ? '+' : ''}${vChg.toFixed(2)}%`,
      impact: pts > 1.5 ? 'Tailwind' : pts < -1.5 ? 'Headwind' : 'Neutral',
      score: Number(pts.toFixed(1)),
      weight: 10,
      reason: 'VIX <15 reflects calm trend stability; VIX >20 warns of sharp swings.',
    });
  }

  const fii = fiiDii?.fii;
  if (fii?.netValue != null) {
    const pts = Math.max(-10, Math.min(10, fii.netValue / 350));
    totalScore += pts;
    maxWeight += 10;
    const diiNet = fiiDii?.dii?.netValue ?? 0;
    factors.push({
      name: 'FII / FPI Cash Flow',
      value: `₹${fii.netValue >= 0 ? '+' : ''}${Math.round(fii.netValue).toLocaleString('en-IN')} Cr`,
      changeText: `DII ₹${diiNet >= 0 ? '+' : ''}${Math.round(diiNet).toLocaleString('en-IN')} Cr`,
      impact: pts > 1.5 ? 'Tailwind' : pts < -1.5 ? 'Headwind' : 'Neutral',
      score: Number(pts.toFixed(1)),
      weight: 10,
      reason: 'FII cash buying/selling directly drives large-cap Nifty 50 & Bank Nifty liquidity.',
    });
  }

  const score = maxWeight > 0 ? Number(((totalScore / maxWeight) * 100).toFixed(1)) : 0;
  let regime = 'Balanced / Mixed Macro Cues';
  if (score >= 30) regime = 'Bullish Macro Tailwind';
  else if (score >= 10) regime = 'Mild Positive Bias';
  else if (score <= -30) regime = 'Risk-Off Macro Headwind';
  else if (score <= -10) regime = 'Cautious / Mild Headwind';

  const copper = commodityQuotes['HG=F'];
  const hsi = globalQuotes['^HSI'];
  const dxy = forexQuotes['DX-Y.NYB'];

  const itBias: SectorPlaybookItem['bias'] =
    (ndx?.changePercent ?? 0) > 0.3 || (usdinr?.changePercent ?? 0) > 0.1
      ? 'Tailwind'
      : (ndx?.changePercent ?? 0) < -0.5
        ? 'Headwind'
        : 'Neutral';

  const oilBias: SectorPlaybookItem['bias'] =
    (brent?.changePercent ?? 0) < -0.7
      ? 'Tailwind'
      : (brent?.changePercent ?? 0) > 0.8 || (brent?.price ?? 0) > 90
        ? 'Headwind'
        : 'Neutral';

  const bankBias: SectorPlaybookItem['bias'] =
    (fii?.netValue ?? 0) > 500 && (tnx?.changePercent ?? 0) <= 0.5
      ? 'Tailwind'
      : (fii?.netValue ?? 0) < -1000 || (tnx?.price ?? 0) > 5.0
        ? 'Headwind'
        : 'Neutral';

  const metalBias: SectorPlaybookItem['bias'] =
    (copper?.changePercent ?? 0) > 0.5 || (hsi?.changePercent ?? 0) > 0.6
      ? 'Tailwind'
      : (copper?.changePercent ?? 0) < -0.6
        ? 'Headwind'
        : 'Neutral';

  const sectorPlaybook: SectorPlaybookItem[] = [
    {
      sector: 'IT Services (TCS, INFY, HCLTECH)',
      bias: itBias,
      drivers: 'NASDAQ + USD/INR',
      note: `NASDAQ ${(ndx?.changePercent ?? 0).toFixed(2)}% | USD/INR ₹${(usdinr?.price ?? 0).toFixed(2)}`,
    },
    {
      sector: 'OMCs, Paints & Aviation (BPCL, ASIANPAINT, INDIGO)',
      bias: oilBias,
      drivers: 'Brent Crude + USD/INR',
      note: `Brent $${(brent?.price ?? 0).toFixed(2)} (${(brent?.changePercent ?? 0).toFixed(2)}%)`,
    },
    {
      sector: 'Banking & Financials (HDFCBANK, ICICIBANK, SBIN)',
      bias: bankBias,
      drivers: 'FII Flows + US 10Y + VIX',
      note: `FII ₹${Math.round(fii?.netValue ?? 0).toLocaleString('en-IN')} Cr | US 10Y ${(tnx?.price ?? 0).toFixed(2)}%`,
    },
    {
      sector: 'Metals & Mining (TATASTEEL, HINDALCO, JSWSTEEL)',
      bias: metalBias,
      drivers: 'Copper + Hang Seng + DXY',
      note: `Copper ${(copper?.changePercent ?? 0).toFixed(2)}% | DXY ${(dxy?.price ?? 0).toFixed(2)}`,
    },
  ];

  return { score, regime, factors, sectorPlaybook };
}
