import { NIFTY50_WEIGHTS } from './config';
import { marketCache } from './cache';
import { getFiiDiiHistory, getOiHistory } from './historyStore';
import { getMarketStatus } from './nse';
import { computePivotsFromBar } from './technicals';
import type { CandlePoint } from './types';
import { fetchChartRaw, fetchFastQuotesBatch, parseCandles } from './yahoo';

export function computeHistoricalVol20(dailyCandles: CandlePoint[]): number | null {
  if (dailyCandles.length < 22) return null;
  const recent = dailyCandles.slice(-21);
  const rets: number[] = [];
  for (let i = 1; i < recent.length; i++) {
    if (recent[i - 1].close > 0 && recent[i].close > 0) {
      rets.push(Math.log(recent[i].close / recent[i - 1].close));
    }
  }
  if (rets.length < 15) return null;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
  return Number((Math.sqrt(variance) * Math.sqrt(252) * 100).toFixed(2));
}

export function computeSessionLevels(
  intraday5m: CandlePoint[],
  dailyCandles: CandlePoint[]
): {
  pdh: number | null;
  pdl: number | null;
  pdc: number | null;
  orbHigh: number | null;
  orbLow: number | null;
  sessionDate: string | null;
} {
  let pdh: number | null = null;
  let pdl: number | null = null;
  let pdc: number | null = null;
  if (dailyCandles.length >= 2) {
    const prev = dailyCandles[dailyCandles.length - 2];
    pdh = Number(prev.high.toFixed(2));
    pdl = Number(prev.low.toFixed(2));
    pdc = Number(prev.close.toFixed(2));
  }

  let orbHigh: number | null = null;
  let orbLow: number | null = null;
  let sessionDate: string | null = null;

  if (intraday5m.length > 0) {
    const istDateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
    const istTimeFmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const lastDay = istDateFmt.format(new Date(intraday5m[intraday5m.length - 1].time * 1000));
    sessionDate = lastDay;

    // 15-minute Opening Range Breakout: 09:15, 09:20, 09:25 candles
    const orbBars = intraday5m.filter((c) => {
      const dt = new Date(c.time * 1000);
      if (istDateFmt.format(dt) !== lastDay) return false;
      const hm = istTimeFmt.format(dt);
      return hm >= '09:15' && hm < '09:30';
    });

    if (orbBars.length > 0) {
      orbHigh = Number(Math.max(...orbBars.map((b) => b.high)).toFixed(2));
      orbLow = Number(Math.min(...orbBars.map((b) => b.low)).toFixed(2));
    }
  }

  return { pdh, pdl, pdc, orbHigh, orbLow, sessionDate };
}

function calcRatioPair(
  numCandles: CandlePoint[],
  denCandles: CandlePoint[],
  label: string
) {
  const denByDate = new Map<string, number>();
  for (const c of denCandles) {
    denByDate.set(new Date(c.time * 1000).toISOString().slice(0, 10), c.close);
  }
  const ratios: number[] = [];
  for (const c of numCandles) {
    const d = new Date(c.time * 1000).toISOString().slice(0, 10);
    const den = denByDate.get(d);
    if (den && den > 0) ratios.push(c.close / den);
  }
  if (ratios.length < 6) return null;
  const last = ratios[ratios.length - 1];
  const prev1 = ratios[ratios.length - 2];
  const prev5 = ratios[ratios.length - 6];
  const chg1d = prev1 ? Number((((last - prev1) / prev1) * 100).toFixed(2)) : 0;
  const chg5d = prev5 ? Number((((last - prev5) / prev5) * 100).toFixed(2)) : 0;
  return {
    label,
    ratio: Number(last.toFixed(4)),
    chg1dPct: chg1d,
    chg5dPct: chg5d,
    signal: chg5d > 0.4 ? 'Outperforming' : chg5d < -0.4 ? 'Underperforming' : 'Inline',
  };
}

export async function buildProIntel() {
  const started = Date.now();
  const { value } = await marketCache.getOrFetch(
    'pro:intel',
    15,
    async () => {
      const [
        niftyDailyRaw,
        nifty5mRaw,
        bnDailyRaw,
        itDailyRaw,
        midDailyRaw,
        vixRaw,
        nseStatusRes,
        weightQuotesRes,
      ] = await Promise.all([
        fetchChartRaw('^NSEI', '1d', '3mo').catch(() => null),
        fetchChartRaw('^NSEI', '5m', '5d').catch(() => null),
        fetchChartRaw('^NSEBANK', '1d', '1mo').catch(() => null),
        fetchChartRaw('^CNXIT', '1d', '1mo').catch(() => null),
        fetchChartRaw('NIFTY_MIDCAP_100.NS', '1d', '1mo').catch(() => null),
        fetchChartRaw('^INDIAVIX', '1d', '5d').catch(() => null),
        getMarketStatus(false).catch(() => null),
        fetchFastQuotesBatch(
          NIFTY50_WEIGHTS.map((w) => ({ symbol: w.symbol, name: w.nse, short: w.nse }))
        ),
      ]);

      const niftyDaily = niftyDailyRaw ? parseCandles(niftyDailyRaw) : [];
      const nifty5m = nifty5mRaw ? parseCandles(nifty5mRaw) : [];
      const bnDaily = bnDailyRaw ? parseCandles(bnDailyRaw) : [];
      const itDaily = itDailyRaw ? parseCandles(itDailyRaw) : [];
      const midDaily = midDailyRaw ? parseCandles(midDailyRaw) : [];
      const vixCandles = vixRaw ? parseCandles(vixRaw) : [];

      const niftySpot = niftyDaily.length ? niftyDaily[niftyDaily.length - 1].close : 0;
      const niftyPrev = niftyDaily.length >= 2 ? niftyDaily[niftyDaily.length - 2].close : niftySpot;
      const vixLast = vixCandles.length ? vixCandles[vixCandles.length - 1].close : null;

      // 1. Heavyweight Nifty 50 Point Contribution Attribution
      const qMap = Object.fromEntries(weightQuotesRes.quotes.map((q) => [q.symbol, q]));
      const contributors = NIFTY50_WEIGHTS.map((w) => {
        const q = qMap[w.symbol];
        const pct = q?.changePercent ?? 0;
        const pts = niftySpot ? (niftySpot * (w.weight / 100) * (pct / 100)) : 0;
        return {
          nse: w.nse,
          symbol: w.symbol,
          weight: w.weight,
          price: q?.price ?? null,
          changePercent: q?.changePercent ?? null,
          points: Number(pts.toFixed(2)),
        };
      });
      contributors.sort((a, b) => b.points - a.points);
      const totalTrackedPts = Number(contributors.reduce((a, b) => a + b.points, 0).toFixed(2));

      // 2. Session Levels (PDH / PDL / PDC / ORB 15m) & CPR
      const sessionLevels = computeSessionLevels(nifty5m, niftyDaily);
      const pivots =
        niftyDaily.length >= 2
          ? computePivotsFromBar(
              niftyDaily[niftyDaily.length - 2].high,
              niftyDaily[niftyDaily.length - 2].low,
              niftyDaily[niftyDaily.length - 2].close
            )
          : null;

      // 3. HV20 vs VIX edge
      const hv20 = computeHistoricalVol20(niftyDaily);
      const vixDailyMove =
        niftySpot && vixLast ? Number(((niftySpot * (vixLast / 100)) / Math.sqrt(252)).toFixed(1)) : null;

      // 4. Relative Strength Ratios
      const rsRatios = [
        calcRatioPair(bnDaily, niftyDaily, 'BANKNIFTY / NIFTY'),
        calcRatioPair(itDaily, niftyDaily, 'NIFTY IT / NIFTY'),
        calcRatioPair(midDaily, niftyDaily, 'MIDCAP 100 / NIFTY'),
      ].filter(Boolean);

      // 5. Auto Pre-Market / Live Reversal Signals
      const gift = nseStatusRes?.data.giftNifty;
      const gapPts = gift?.lastPrice && niftySpot ? Number((gift.lastPrice - niftySpot).toFixed(1)) : null;
      const signals: { type: 'bull' | 'bear' | 'warn'; title: string; detail: string }[] = [];

      if (gapPts != null) {
        if (gapPts >= 60) {
          signals.push({
            type: 'bull',
            title: `Gap-Up Cue (+${gapPts} pts)`,
            detail: `GIFT Nifty at ${gift?.lastPrice} vs Nifty ${niftySpot}. Watch 15m ORB High hold for continuation.`,
          });
        } else if (gapPts <= -60) {
          signals.push({
            type: 'bear',
            title: `Gap-Down Cue (${gapPts} pts)`,
            detail: `GIFT Nifty at ${gift?.lastPrice} vs Nifty ${niftySpot}. Watch PDL / ORB Low for bounce or breakdown.`,
          });
        }
      }

      if (sessionLevels.orbHigh && niftySpot > sessionLevels.orbHigh) {
        signals.push({
          type: 'bull',
          title: 'Above ORB 15m High',
          detail: `Nifty (${niftySpot}) closed above 15m Opening Range High (${sessionLevels.orbHigh}).`,
        });
      } else if (sessionLevels.orbLow && niftySpot < sessionLevels.orbLow) {
        signals.push({
          type: 'bear',
          title: 'Below ORB 15m Low',
          detail: `Nifty (${niftySpot}) trading below 15m Opening Range Low (${sessionLevels.orbLow}).`,
        });
      }

      if (pivots && pivots.cpr.widthPct < 0.25) {
        signals.push({
          type: 'warn',
          title: `Narrow CPR (${pivots.cpr.widthPct}%)`,
          detail: 'High-probability trending breakout day — avoid naked short straddles without strict SL.',
        });
      }

      if (hv20 != null && vixLast != null) {
        const diff = Number((vixLast - hv20).toFixed(2));
        if (diff >= 3) {
          signals.push({
            type: 'warn',
            title: `IV > HV20 (+${diff} vol pts)`,
            detail: `Options priced rich (VIX ${vixLast.toFixed(1)}% vs HV20 ${hv20}%). Favorable for credit spreads.`,
          });
        } else if (diff <= -2) {
          signals.push({
            type: 'bull',
            title: `IV < HV20 (${diff} vol pts)`,
            detail: `Options relatively cheap (VIX ${vixLast.toFixed(1)}% vs HV20 ${hv20}%). Favorable for directional buying.`,
          });
        }
      }

      return {
        niftySpot,
        niftyPrev,
        giftGapPts: gapPts,
        vixLast,
        vixDailyMove,
        hv20,
        sessionLevels,
        cpr: pivots?.cpr ?? null,
        totalTrackedPts,
        topPositive: contributors.slice(0, 6),
        topNegative: [...contributors].sort((a, b) => a.points - b.points).slice(0, 6),
        rsRatios,
        signals,
        fiiDiiHistory: getFiiDiiHistory(),
        niftyOiHistory: getOiHistory('NIFTY'),
      };
    },
    { hardTtlSeconds: 120 }
  );

  return {
    ...value,
    latencyMs: Date.now() - started,
    fetchedAt: new Date().toISOString(),
  };
}
