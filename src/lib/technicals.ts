import type { CandlePoint, LinePoint } from './types';

function roundOpt(v: number | null | undefined, digits = 2): number | null {
  if (v === null || v === undefined || Number.isNaN(v) || !Number.isFinite(v)) return null;
  return Number(v.toFixed(digits));
}

function emaSeries(values: number[], span: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length === 0) return out;
  const k = 2 / (span + 1);
  let prev = values[0];
  out[0] = prev;
  for (let i = 1; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function wilderRma(values: (number | null)[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  const alpha = 1 / period;
  let prev: number | null = null;
  let count = 0;

  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v === null || Number.isNaN(v)) continue;
    count++;
    if (prev === null) {
      prev = v;
    } else {
      prev = alpha * v + (1 - alpha) * prev;
    }
    if (count >= period) {
      out[i] = prev;
    }
  }
  return out;
}

function smaSeries(values: number[], window: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= window) sum -= values[i - window];
    if (i >= window - 1) out[i] = sum / window;
  }
  return out;
}

function rollingStd(values: number[], window: number, sma: (number | null)[]): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  for (let i = window - 1; i < values.length; i++) {
    const mean = sma[i];
    if (mean === null) continue;
    let sq = 0;
    for (let j = i - window + 1; j <= i; j++) {
      const d = values[j] - mean;
      sq += d * d;
    }
    out[i] = Math.sqrt(sq / (window - 1));
  }
  return out;
}

function toLinePoints(times: number[], values: (number | null)[], digits = 2): LinePoint[] {
  const out: LinePoint[] = [];
  for (let i = 0; i < times.length; i++) {
    const v = values[i];
    if (v === null || v === undefined || Number.isNaN(v) || !Number.isFinite(v)) continue;
    out.push({ time: times[i], value: Number(v.toFixed(digits)) });
  }
  return out;
}

export function computePivotsFromBar(high: number, low: number, close: number) {
  const p = (high + low + close) / 3;
  const bc = (high + low) / 2;
  const tc = p - bc + p;
  const cprTop = Math.max(tc, bc);
  const cprBottom = Math.min(tc, bc);
  const cprWidthPct = p ? ((cprTop - cprBottom) / p) * 100 : 0;

  let cprRegime = 'Wide CPR (Sideways / range-bound mean reversion)';
  if (cprWidthPct < 0.25) cprRegime = 'Narrow CPR (High-probability trending breakout)';
  else if (cprWidthPct <= 0.6) cprRegime = 'Moderate CPR (Balanced trend / directional bias)';

  const rng = high - low;
  return {
    baseBar: { high: Number(high.toFixed(2)), low: Number(low.toFixed(2)), close: Number(close.toFixed(2)) },
    cpr: {
      pivot: Number(p.toFixed(2)),
      tc: Number(cprTop.toFixed(2)),
      bc: Number(cprBottom.toFixed(2)),
      widthPct: Number(cprWidthPct.toFixed(3)),
      regime: cprRegime,
    },
    standard: {
      r3: Number((high + 2 * (p - low)).toFixed(2)),
      r2: Number((p + rng).toFixed(2)),
      r1: Number((2 * p - low).toFixed(2)),
      pivot: Number(p.toFixed(2)),
      s1: Number((2 * p - high).toFixed(2)),
      s2: Number((p - rng).toFixed(2)),
      s3: Number((low - 2 * (high - p)).toFixed(2)),
    },
    camarilla: {
      r4: Number((close + (rng * 1.1) / 2).toFixed(2)),
      r3: Number((close + (rng * 1.1) / 4).toFixed(2)),
      r2: Number((close + (rng * 1.1) / 6).toFixed(2)),
      r1: Number((close + (rng * 1.1) / 12).toFixed(2)),
      s1: Number((close - (rng * 1.1) / 12).toFixed(2)),
      s2: Number((close - (rng * 1.1) / 6).toFixed(2)),
      s3: Number((close - (rng * 1.1) / 4).toFixed(2)),
      s4: Number((close - (rng * 1.1) / 2).toFixed(2)),
    },
  };
}

export function analyzeCandles(
  candles: CandlePoint[],
  dailyCandlesForPivots?: CandlePoint[] | null,
  isIntraday = false
) {
  if (!candles.length) {
    return {
      candles: [],
      overlays: {},
      oscillators: {},
      summary: {
        verdict: 'Neutral',
        score: 0,
        counts: { buy: 0, neutral: 0, sell: 0, maBuy: 0, maNeutral: 0, maSell: 0, oscBuy: 0, oscNeutral: 0, oscSell: 0 },
        indicators: {},
        movingAverages: [],
        oscillatorBreakdown: [],
      },
      pivots: null,
    };
  }

  const n = candles.length;
  const times = candles.map((c) => c.time);
  const close = candles.map((c) => c.close);
  const high = candles.map((c) => c.high);
  const low = candles.map((c) => c.low);
  const volume = candles.map((c) => c.volume);

  const ema9 = emaSeries(close, 9);
  const ema20 = emaSeries(close, 20);
  const ema50 = emaSeries(close, 50);
  const ema200 = emaSeries(close, 200);
  const sma20 = smaSeries(close, 20);
  const sma50 = smaSeries(close, 50);
  const sma200 = smaSeries(close, 200);

  const bbStd = rollingStd(close, 20, sma20);
  const bbUpper = sma20.map((m, i) => (m !== null && bbStd[i] !== null ? m + 2 * bbStd[i]! : null));
  const bbLower = sma20.map((m, i) => (m !== null && bbStd[i] !== null ? m - 2 * bbStd[i]! : null));

  // RSI (14)
  const gains: (number | null)[] = [null];
  const losses: (number | null)[] = [null];
  for (let i = 1; i < n; i++) {
    const d = close[i] - close[i - 1];
    gains.push(d > 0 ? d : 0);
    losses.push(d < 0 ? -d : 0);
  }
  const avgGain = wilderRma(gains, 14);
  const avgLoss = wilderRma(losses, 14);
  const rsi14 = avgGain.map((g, i) => {
    const l = avgLoss[i];
    if (g === null || l === null) return null;
    if (l === 0) return 100;
    const rs = g / l;
    return 100 - 100 / (1 + rs);
  });

  // MACD (12, 26, 9)
  const ema12 = emaSeries(close, 12);
  const ema26 = emaSeries(close, 26);
  const macdLine = ema12.map((v, i) => (v !== null && ema26[i] !== null ? v - ema26[i]! : null));
  const macdNums = macdLine.map((v) => v ?? 0);
  const macdSignalRaw = emaSeries(macdNums, 9);
  const macdSignal = macdLine.map((v, i) => (v !== null ? macdSignalRaw[i] : null));
  const macdHist = macdLine.map((v, i) => (v !== null && macdSignal[i] !== null ? v - macdSignal[i]! : null));

  // ATR (14) & ADX (14)
  const tr: (number | null)[] = [high[0] - low[0]];
  const plusDm: (number | null)[] = [0];
  const minusDm: (number | null)[] = [0];
  for (let i = 1; i < n; i++) {
    const trVal = Math.max(high[i] - low[i], Math.abs(high[i] - close[i - 1]), Math.abs(low[i] - close[i - 1]));
    tr.push(trVal);
    const up = high[i] - high[i - 1];
    const dn = low[i - 1] - low[i];
    plusDm.push(up > dn && up > 0 ? up : 0);
    minusDm.push(dn > up && dn > 0 ? dn : 0);
  }
  const atr14 = wilderRma(tr, 14);
  const rmaPlus = wilderRma(plusDm, 14);
  const rmaMinus = wilderRma(minusDm, 14);
  const plusDi = atr14.map((a, i) => (a && rmaPlus[i] !== null ? (100 * rmaPlus[i]!) / a : null));
  const minusDi = atr14.map((a, i) => (a && rmaMinus[i] !== null ? (100 * rmaMinus[i]!) / a : null));
  const dx = plusDi.map((p, i) => {
    const m = minusDi[i];
    if (p === null || m === null || p + m === 0) return null;
    return (100 * Math.abs(p - m)) / (p + m);
  });
  const adx14 = wilderRma(dx, 14);

  // Stochastic (14, 3)
  const stochK: (number | null)[] = new Array(n).fill(null);
  for (let i = 13; i < n; i++) {
    let lo14 = Infinity;
    let hi14 = -Infinity;
    for (let j = i - 13; j <= i; j++) {
      if (low[j] < lo14) lo14 = low[j];
      if (high[j] > hi14) hi14 = high[j];
    }
    stochK[i] = hi14 !== lo14 ? ((close[i] - lo14) / (hi14 - lo14)) * 100 : 50;
  }
  const stochD: (number | null)[] = new Array(n).fill(null);
  for (let i = 15; i < n; i++) {
    const k0 = stochK[i];
    const k1 = stochK[i - 1];
    const k2 = stochK[i - 2];
    if (k0 !== null && k1 !== null && k2 !== null) stochD[i] = (k0 + k1 + k2) / 3;
  }

  // Session VWAP grouped by IST date
  const vwapSeries: (number | null)[] = new Array(n).fill(null);
  if (isIntraday && volume.some((v) => v > 0)) {
    let currentDay = '';
    let cumPv = 0;
    let cumVol = 0;
    const istFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
    for (let i = 0; i < n; i++) {
      const dayKey = istFmt.format(new Date(times[i] * 1000));
      if (dayKey !== currentDay) {
        currentDay = dayKey;
        cumPv = 0;
        cumVol = 0;
      }
      const tp = (high[i] + low[i] + close[i]) / 3;
      cumPv += tp * volume[i];
      cumVol += volume[i];
      vwapSeries[i] = cumVol > 0 ? cumPv / cumVol : null;
    }
  }

  const lastClose = close[n - 1];
  const maChecks: [string, number | null][] = [
    ['EMA 9', roundOpt(ema9[n - 1])],
    ['EMA 20', roundOpt(ema20[n - 1])],
    ['SMA 20', roundOpt(sma20[n - 1])],
    ['EMA 50', roundOpt(ema50[n - 1])],
    ['SMA 50', roundOpt(sma50[n - 1])],
    ['EMA 200', n >= 50 ? roundOpt(ema200[n - 1]) : null],
    ['SMA 200', n >= 200 ? roundOpt(sma200[n - 1]) : null],
  ];

  const movingAverages: { name: string; value: number; signal: string }[] = [];
  let maBuy = 0;
  let maSell = 0;
  let maNeutral = 0;

  for (const [label, val] of maChecks) {
    if (val === null) continue;
    const diffPct = val ? ((lastClose - val) / val) * 100 : 0;
    let signal = 'Neutral';
    if (diffPct > 0.15) {
      signal = 'Buy';
      maBuy++;
    } else if (diffPct < -0.15) {
      signal = 'Sell';
      maSell++;
    } else {
      maNeutral++;
    }
    movingAverages.push({ name: label, value: val, signal });
  }

  const lastRsi = roundOpt(rsi14[n - 1]);
  const lastMacd = roundOpt(macdLine[n - 1]);
  const lastSig = roundOpt(macdSignal[n - 1]);
  const lastHist = roundOpt(macdHist[n - 1]);
  const lastStochK = roundOpt(stochK[n - 1]);
  const lastAdx = roundOpt(adx14[n - 1]);
  const lastPdi = roundOpt(plusDi[n - 1]);
  const lastNdi = roundOpt(minusDi[n - 1]);
  const lastAtr = roundOpt(atr14[n - 1]);

  const oscillatorBreakdown: { name: string; value: number; signal: string }[] = [];
  let oscBuy = 0;
  let oscSell = 0;
  let oscNeutral = 0;

  if (lastRsi !== null) {
    let sig = 'Neutral';
    if (lastRsi < 35 || lastRsi >= 55) {
      sig = lastRsi > 70 ? 'Sell' : 'Buy';
    } else if (lastRsi <= 45) {
      sig = 'Sell';
    }
    if (sig === 'Buy') oscBuy++;
    else if (sig === 'Sell') oscSell++;
    else oscNeutral++;
    oscillatorBreakdown.push({ name: 'RSI (14)', value: lastRsi, signal: sig });
  }

  if (lastMacd !== null && lastSig !== null) {
    let sig = 'Neutral';
    if (lastMacd > lastSig && (lastHist ?? 0) > 0) {
      sig = 'Buy';
      oscBuy++;
    } else if (lastMacd < lastSig && (lastHist ?? 0) < 0) {
      sig = 'Sell';
      oscSell++;
    } else {
      oscNeutral++;
    }
    oscillatorBreakdown.push({ name: 'MACD (12,26,9)', value: lastMacd, signal: sig });
  }

  if (lastStochK !== null) {
    let sig = 'Neutral';
    if (lastStochK < 20) {
      sig = 'Buy';
      oscBuy++;
    } else if (lastStochK > 80) {
      sig = 'Sell';
      oscSell++;
    } else {
      oscNeutral++;
    }
    oscillatorBreakdown.push({ name: 'Stochastic %K (14)', value: lastStochK, signal: sig });
  }

  if (lastAdx !== null && lastPdi !== null && lastNdi !== null) {
    let sig = 'Neutral';
    if (lastAdx >= 20 && lastPdi > lastNdi) {
      sig = 'Buy';
      oscBuy++;
    } else if (lastAdx >= 20 && lastNdi > lastPdi) {
      sig = 'Sell';
      oscSell++;
    } else {
      oscNeutral++;
    }
    oscillatorBreakdown.push({ name: 'ADX (14) Trend', value: lastAdx, signal: sig });
  }

  const bbU = roundOpt(bbUpper[n - 1]);
  const bbL = roundOpt(bbLower[n - 1]);
  if (bbU !== null && bbL !== null) {
    let sig = 'Neutral';
    if (lastClose >= bbU) {
      sig = 'Sell';
      oscSell++;
    } else if (lastClose <= bbL) {
      sig = 'Buy';
      oscBuy++;
    } else {
      oscNeutral++;
    }
    const pctB = Number((((lastClose - bbL) / Math.max(bbU - bbL, 1e-6)) * 100).toFixed(1));
    oscillatorBreakdown.push({ name: 'Bollinger (20,2)', value: pctB, signal: sig });
  }

  const totalBuy = maBuy + oscBuy;
  const totalSell = maSell + oscSell;
  const totalNeutral = maNeutral + oscNeutral;
  const totalVotes = Math.max(totalBuy + totalSell + totalNeutral, 1);
  const netScore = Number((((totalBuy - totalSell) / totalVotes) * 100).toFixed(1));

  let verdict = 'Neutral';
  if (netScore >= 45) verdict = 'Strong Buy';
  else if (netScore >= 15) verdict = 'Buy';
  else if (netScore <= -45) verdict = 'Strong Sell';
  else if (netScore <= -15) verdict = 'Sell';

  const pivotSrc = dailyCandlesForPivots && dailyCandlesForPivots.length ? dailyCandlesForPivots : candles;
  let pivots = null;
  if (pivotSrc.length >= 2) {
    const prev = pivotSrc[pivotSrc.length - 2];
    pivots = computePivotsFromBar(prev.high, prev.low, prev.close);
  } else if (pivotSrc.length === 1) {
    const b = pivotSrc[0];
    pivots = computePivotsFromBar(b.high, b.low, b.close);
  }

  return {
    candles,
    overlays: {
      ema9: toLinePoints(times, ema9),
      ema20: toLinePoints(times, ema20),
      ema50: toLinePoints(times, ema50),
      ema200: n >= 50 ? toLinePoints(times, ema200) : [],
      bbUpper: toLinePoints(times, bbUpper),
      bbMiddle: toLinePoints(times, sma20),
      bbLower: toLinePoints(times, bbLower),
      vwap: isIntraday ? toLinePoints(times, vwapSeries) : [],
    },
    oscillators: {
      rsi14: toLinePoints(times, rsi14),
      macd: toLinePoints(times, macdLine),
      macdSignal: toLinePoints(times, macdSignal),
      macdHist: toLinePoints(times, macdHist),
    },
    summary: {
      verdict,
      score: netScore,
      counts: {
        buy: totalBuy,
        neutral: totalNeutral,
        sell: totalSell,
        maBuy,
        maNeutral,
        maSell,
        oscBuy,
        oscNeutral,
        oscSell,
      },
      indicators: {
        rsi14: lastRsi,
        macd: lastMacd,
        macdSignal: lastSig,
        macdHist: lastHist,
        atr14: lastAtr,
        atrPct: lastAtr && lastClose ? Number(((lastAtr / lastClose) * 100).toFixed(2)) : null,
        adx14: lastAdx,
        plusDi: lastPdi,
        minusDi: lastNdi,
        stochK: lastStochK,
        stochD: roundOpt(stochD[n - 1]),
        ema20: roundOpt(ema20[n - 1]),
        ema50: roundOpt(ema50[n - 1]),
        ema200: n >= 50 ? roundOpt(ema200[n - 1]) : null,
        vwap: isIntraday ? roundOpt(vwapSeries[n - 1]) : null,
      },
      movingAverages,
      oscillatorBreakdown,
    },
    pivots,
  };
}

export function summarizeScannerRow(candles: CandlePoint[]) {
  if (candles.length < 20) return null;
  const n = candles.length;
  const close = candles.map((c) => c.close);
  const high = candles.map((c) => c.high);
  const low = candles.map((c) => c.low);
  const vol = candles.map((c) => c.volume);

  const ema20 = emaSeries(close, 20)[n - 1] ?? close[n - 1];
  const ema50 = emaSeries(close, 50)[n - 1] ?? close[n - 1];
  const ema200 = n >= 120 ? emaSeries(close, 200)[n - 1] : null;

  const gains: (number | null)[] = [null];
  const losses: (number | null)[] = [null];
  const tr: (number | null)[] = [high[0] - low[0]];
  for (let i = 1; i < n; i++) {
    const d = close[i] - close[i - 1];
    gains.push(d > 0 ? d : 0);
    losses.push(d < 0 ? -d : 0);
    tr.push(Math.max(high[i] - low[i], Math.abs(high[i] - close[i - 1]), Math.abs(low[i] - close[i - 1])));
  }
  const avgG = wilderRma(gains, 14)[n - 1];
  const avgL = wilderRma(losses, 14)[n - 1];
  let rsi: number | null = null;
  if (avgG !== null && avgL !== null) {
    rsi = avgL === 0 ? 100 : 100 - 100 / (1 + avgG / avgL);
  }
  const atr14 = wilderRma(tr, 14)[n - 1] ?? 0;

  const volSlice = vol.length > 21 ? vol.slice(-21, -1) : vol;
  const avgVol20 = volSlice.reduce((a, b) => a + b, 0) / Math.max(volSlice.length, 1);
  const volRatio = avgVol20 > 0 ? Number((vol[n - 1] / avgVol20).toFixed(2)) : null;

  const last = close[n - 1];
  const prev = n >= 2 ? close[n - 2] : last;
  const chg1d = prev ? Number((((last - prev) / prev) * 100).toFixed(2)) : 0;
  const chg5d = n >= 6 ? Number((((last - close[n - 6]) / close[n - 6]) * 100).toFixed(2)) : null;
  const chg1m = n >= 22 ? Number((((last - close[n - 22]) / close[n - 22]) * 100).toFixed(2)) : null;

  const tags: string[] = [];
  if (last > ema20 && ema20 > ema50) tags.push('Bullish Alignment');
  else if (last < ema20 && ema20 < ema50) tags.push('Bearish Alignment');
  if (rsi !== null && rsi >= 70) tags.push('Overbought RSI');
  else if (rsi !== null && rsi <= 35) tags.push('Oversold RSI');
  if (volRatio && volRatio >= 1.5) tags.push('High Volume');
  if (ema200 && last > ema200 && prev <= ema200) tags.push('200 EMA Breakout');

  return {
    price: Number(last.toFixed(2)),
    change1dPct: chg1d,
    change5dPct: chg5d,
    change1mPct: chg1m,
    rsi14: rsi !== null ? Number(rsi.toFixed(1)) : null,
    ema20: Number(ema20.toFixed(2)),
    ema50: Number(ema50.toFixed(2)),
    ema200: ema200 !== null ? Number(ema200.toFixed(2)) : null,
    aboveEma20: last > ema20,
    aboveEma50: last > ema50,
    aboveEma200: ema200 !== null ? last > ema200 : null,
    atrPct: last ? Number(((atr14 / last) * 100).toFixed(2)) : null,
    volumeRatio: volRatio,
    tags,
  };
}
