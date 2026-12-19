'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart2, RefreshCw, Search, ShieldAlert, Target, TrendingUp, Zap } from 'lucide-react';
import { api } from '@/lib/api';
import type { OptionChainResponse } from '@/lib/types';
import { formatCompactIN, formatNumber, pnlColor } from '@/lib/format';

const INDICES = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY'];
const EQUITY_SUGGESTIONS = ['RELIANCE', 'HDFCBANK', 'ICICIBANK', 'TCS', 'INFY', 'SBIN'];

type PayoffPreset = 'shortStraddle' | 'longStraddle' | 'shortStrangle' | 'bullCallSpread' | 'ironCondor';

interface PayoffLeg {
  side: 'BUY' | 'SELL';
  type: 'CE' | 'PE';
  strike: number;
  premium: number;
}

const DEFAULT_LOT_SIZE: Record<string, number> = {
  NIFTY: 75,
  BANKNIFTY: 30,
  FINNIFTY: 65,
  MIDCPNIFTY: 120,
};

export const OptionChainTab: React.FC = () => {
  const [symbol, setSymbol] = useState('NIFTY');
  const [customInput, setCustomInput] = useState('');
  const [expiry, setExpiry] = useState<string | undefined>(undefined);
  const [data, setData] = useState<OptionChainResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pollSec, setPollSec] = useState(10);
  const [chartMetric, setChartMetric] = useState<'oi' | 'chgOi'>('oi');
  const [showGreeks, setShowGreeks] = useState(true);
  const [subView, setSubView] = useState<'oi' | 'skew' | 'payoff'>('oi');
  const [preset, setPreset] = useState<PayoffPreset>('shortStraddle');
  const [lotSize, setLotSize] = useState<number>(75);

  const loadOc = useCallback(
    async (bg = false, fresh = false) => {
      if (!bg) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await api.getOptionChain(symbol, expiry, fresh);
        setData(res);
        setError(null);
        if (!expiry || !res.expiries.includes(expiry)) {
          setExpiry(res.expiry);
        }
      } catch (err) {
        if (!bg) setError(err instanceof Error ? err.message : 'Unable to load option chain');
      } finally {
        if (!bg) setLoading(false);
      }
    },
    [symbol, expiry]
  );

  useEffect(() => {
    loadOc(false, false);
  }, [loadOc]);

  useEffect(() => {
    if (!pollSec) return;
    const id = setInterval(() => loadOc(true, false), pollSec * 1000);
    return () => clearInterval(id);
  }, [pollSec, loadOc]);

  const handleSymbolChange = (sym: string) => {
    const clean = sym.trim().toUpperCase().replace('.NS', '');
    if (!clean) return;
    setExpiry(undefined);
    setSymbol(clean);
    setLotSize(DEFAULT_LOT_SIZE[clean] ?? 1);
  };

  const s = data?.summary;
  const maxChartVal =
    data?.strikes.reduce((acc, row) => {
      const cVal = Math.abs(chartMetric === 'oi' ? row.ce.oi : row.ce.chgOi);
      const pVal = Math.abs(chartMetric === 'oi' ? row.pe.oi : row.pe.chgOi);
      return Math.max(acc, cVal, pVal);
    }, 1) || 1;

  // Build IV Skew SVG path
  const skewSvg = useMemo(() => {
    if (!data || !data.strikes.length) return null;
    const pts = data.strikes.filter((r) => (r.ce.iv ?? 0) > 0 || (r.pe.iv ?? 0) > 0);
    if (pts.length < 3) return null;
    const ivs = pts.flatMap((r) => [r.ce.iv, r.pe.iv]).filter((v): v is number => v != null && v > 0);
    const minIv = Math.max(0, Math.min(...ivs) - 1.5);
    const maxIv = Math.max(...ivs) + 1.5;
    const span = maxIv - minIv || 1;
    const w = 680;
    const h = 150;
    const padX = 36;
    const padY = 14;

    const xOf = (i: number) => padX + (i / Math.max(pts.length - 1, 1)) * (w - padX * 2);
    const yOf = (iv: number) => h - padY - ((iv - minIv) / span) * (h - padY * 2);

    const buildPath = (key: 'ce' | 'pe') => {
      let d = '';
      pts.forEach((r, i) => {
        const iv = r[key].iv;
        if (!iv || iv <= 0) return;
        d += `${d ? ' L ' : 'M '}${xOf(i).toFixed(1)},${yOf(iv).toFixed(1)}`;
      });
      return d;
    };

    const atmIdx = data.summary.atmStrike
      ? pts.findIndex((r) => r.strike === data.summary.atmStrike)
      : -1;

    return { w, h, padX, padY, minIv, maxIv, cePath: buildPath('ce'), pePath: buildPath('pe'), pts, xOf, atmIdx };
  }, [data]);

  // Strategy Payoff Calculator from live NSE premiums
  const payoff = useMemo(() => {
    if (!data || !data.strikes.length || !data.summary.atmStrike) return null;
    const strikes = data.strikes;
    const atmIdx = strikes.findIndex((r) => r.strike === data.summary.atmStrike);
    if (atmIdx < 0) return null;

    const at = (offset: number) => strikes[Math.max(0, Math.min(strikes.length - 1, atmIdx + offset))];
    let legs: PayoffLeg[] = [];

    if (preset === 'shortStraddle') {
      const r = at(0);
      legs = [
        { side: 'SELL', type: 'CE', strike: r.strike, premium: r.ce.ltp },
        { side: 'SELL', type: 'PE', strike: r.strike, premium: r.pe.ltp },
      ];
    } else if (preset === 'longStraddle') {
      const r = at(0);
      legs = [
        { side: 'BUY', type: 'CE', strike: r.strike, premium: r.ce.ltp },
        { side: 'BUY', type: 'PE', strike: r.strike, premium: r.pe.ltp },
      ];
    } else if (preset === 'shortStrangle') {
      const peLeg = at(-2);
      const ceLeg = at(2);
      legs = [
        { side: 'SELL', type: 'PE', strike: peLeg.strike, premium: peLeg.pe.ltp },
        { side: 'SELL', type: 'CE', strike: ceLeg.strike, premium: ceLeg.ce.ltp },
      ];
    } else if (preset === 'bullCallSpread') {
      const b = at(0);
      const sl = at(2);
      legs = [
        { side: 'BUY', type: 'CE', strike: b.strike, premium: b.ce.ltp },
        { side: 'SELL', type: 'CE', strike: sl.strike, premium: sl.ce.ltp },
      ];
    } else {
      const sPe = at(-2);
      const bPe = at(-4);
      const sCe = at(2);
      const bCe = at(4);
      legs = [
        { side: 'BUY', type: 'PE', strike: bPe.strike, premium: bPe.pe.ltp },
        { side: 'SELL', type: 'PE', strike: sPe.strike, premium: sPe.pe.ltp },
        { side: 'SELL', type: 'CE', strike: sCe.strike, premium: sCe.ce.ltp },
        { side: 'BUY', type: 'CE', strike: bCe.strike, premium: bCe.ce.ltp },
      ];
    }

    const low = strikes[0].strike;
    const high = strikes[strikes.length - 1].strike;
    const steps = 60;
    const curve: { spot: number; pnl: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const st = low + ((high - low) * i) / steps;
      let total = 0;
      for (const leg of legs) {
        const intrinsic = leg.type === 'CE' ? Math.max(0, st - leg.strike) : Math.max(0, leg.strike - st);
        const legPnl = leg.side === 'BUY' ? intrinsic - leg.premium : leg.premium - intrinsic;
        total += legPnl * lotSize;
      }
      curve.push({ spot: st, pnl: total });
    }

    const pnls = curve.map((c) => c.pnl);
    const maxProfit = Math.max(...pnls);
    const maxLoss = Math.min(...pnls);
    const breakevens: number[] = [];
    for (let i = 1; i < curve.length; i++) {
      const a = curve[i - 1];
      const b = curve[i];
      if ((a.pnl <= 0 && b.pnl >= 0) || (a.pnl >= 0 && b.pnl <= 0)) {
        const ratio = Math.abs(a.pnl) / Math.max(Math.abs(a.pnl) + Math.abs(b.pnl), 1e-6);
        breakevens.push(Math.round(a.spot + (b.spot - a.spot) * ratio));
      }
    }

    const w = 680;
    const h = 150;
    const padX = 40;
    const padY = 14;
    const minP = Math.min(maxLoss, -100);
    const maxP = Math.max(maxProfit, 100);
    const span = maxP - minP || 1;
    const xOf = (i: number) => padX + (i / (curve.length - 1)) * (w - padX * 2);
    const yOf = (v: number) => h - padY - ((v - minP) / span) * (h - padY * 2);
    const zeroY = yOf(0);
    const path = curve.map((c, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)},${yOf(c.pnl).toFixed(1)}`).join(' ');

    return { legs, curve, maxProfit, maxLoss, breakevens, w, h, zeroY, path, low, high };
  }, [data, preset, lotSize]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {INDICES.map((idx) => (
            <button
              key={idx}
              onClick={() => handleSymbolChange(idx)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                symbol === idx
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700 hover:text-white'
              }`}
            >
              {idx}
            </button>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSymbolChange(customInput);
              setCustomInput('');
            }}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1"
          >
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="F&O stock e.g. RELIANCE"
              className="w-36 bg-transparent text-xs text-white placeholder-slate-500 outline-none"
            />
          </form>
          <div className="hidden items-center gap-1 xl:flex">
            {EQUITY_SUGGESTIONS.slice(0, 4).map((eq) => (
              <button
                key={eq}
                onClick={() => handleSymbolChange(eq)}
                className={`rounded px-2 py-1 text-[10px] font-medium ${
                  symbol === eq ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                {eq}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {data?.expiries && (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Expiry:</span>
              <select
                value={data.expiry}
                onChange={(e) => setExpiry(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-xs text-white outline-none"
              >
                {data.expiries.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-1 text-[11px]">
            <select
              value={pollSec}
              onChange={(e) => setPollSec(Number(e.target.value))}
              className="cursor-pointer bg-transparent px-1 text-slate-300 outline-none"
            >
              <option value={5} className="bg-slate-900">5s Live</option>
              <option value={10} className="bg-slate-900">10s Live</option>
              <option value={30} className="bg-slate-900">30s</option>
              <option value={0} className="bg-slate-900">Manual</option>
            </select>
            <button onClick={() => loadOc(true, true)} className="rounded bg-slate-800 p-1 hover:text-white" title="Force fresh option chain">
              <RefreshCw className="h-3 w-3" />
            </button>
          </div>

          <button
            onClick={() => setShowGreeks((v) => !v)}
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              showGreeks
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                : 'border-slate-800 bg-slate-900 text-slate-400'
            }`}
          >
            {showGreeks ? 'Greeks: ON' : 'Greeks: OFF'}
          </button>

          {data?.latencyMs != null && (
            <span
              className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-semibold ${
                data.isStale ? 'bg-amber-500/15 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {data.isStale ? 'SWR' : 'LIVE'} {data.latencyMs}ms
            </span>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="py-16 text-center text-sm text-slate-400">Fetching live NSE Option Chain & computing Black-Scholes Greeks...</div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-center text-sm text-rose-300">
          {error}
        </div>
      ) : data && s ? (
        <>
          {data.gammaAlerts && data.gammaAlerts.length > 0 && (
            <div className="space-y-1.5">
              {data.gammaAlerts.map((msg, i) => (
                <div key={i} className="rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-2 text-xs font-semibold text-amber-200">
                  ⚠ {msg}
                </div>
              ))}
            </div>
          )}

          {data.hv20 != null && data.atmIv != null && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-[#0b111d] px-3.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-3 font-mono-num">
                <span>ATM IV: <strong className="text-sky-300">{data.atmIv}%</strong></span>
                <span>Realized HV20: <strong className="text-slate-200">{data.hv20}%</strong></span>
                <span>
                  Spread (IV−HV):{' '}
                  <strong className={(data.ivHvSpread ?? 0) >= 2 ? 'text-amber-300' : (data.ivHvSpread ?? 0) <= -1 ? 'text-emerald-300' : 'text-slate-200'}>
                    {(data.ivHvSpread ?? 0) >= 0 ? '+' : ''}{data.ivHvSpread}%
                  </strong>
                </span>
              </div>
              <span className="text-[11px] text-slate-400">
                {(data.ivHvSpread ?? 0) >= 2
                  ? 'Edge: Options expensive → favor credit spreads / selling'
                  : (data.ivHvSpread ?? 0) <= -1
                    ? 'Edge: Options cheap → favor directional buying'
                    : 'Volatility fairly priced vs 20D realized move'}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Spot / ATM Strike</div>
              <div className="mt-1 font-mono-num text-xl font-bold text-white">
                {formatNumber(data.spot, 2)}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                ATM: <strong className="font-mono-num text-amber-300">{s.atmStrike}</strong> · {data.timestamp?.slice(12) || ''}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-slate-400">
                <span>PCR (OI / Vol)</span>
                <Target className="h-3.5 w-3.5 text-emerald-400" />
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span
                  className={`font-mono-num text-xl font-bold ${
                    (s.pcrOi ?? 1) >= 1.05 ? 'text-emerald-400' : (s.pcrOi ?? 1) <= 0.75 ? 'text-rose-400' : 'text-amber-300'
                  }`}
                >
                  {s.pcrOi ?? '—'}
                </span>
                <span className="font-mono-num text-xs text-slate-400">/ {s.pcrVol ?? '—'}</span>
              </div>
              <div className="mt-1 truncate text-[11px] text-slate-300">{s.pcrBias}</div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-slate-400">
                <span>Max Pain Strike</span>
                <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-amber-300">
                {s.maxPain ?? '—'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                {s.maxPain && data.spot
                  ? `${s.maxPain - data.spot >= 0 ? '+' : ''}${formatNumber(s.maxPain - data.spot, 0)} pts vs Spot`
                  : ''}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-slate-400">
                <span>ATM Straddle / VIX Move</span>
                <Zap className="h-3.5 w-3.5 text-sky-400" />
              </div>
              <div className="mt-1 font-mono-num text-xl font-bold text-white">
                ₹{formatNumber(s.atmStraddlePrice, 1)}{' '}
                <span className="text-xs font-normal text-sky-300">(±{s.impliedMovePct}%)</span>
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                BE: {s.lowerBreakeven} – {s.upperBreakeven}
                {s.vixDailyRangePts ? ` | VIX 1D: ±${s.vixDailyRangePts}` : ''}
              </div>
            </div>

            <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
              <div className="text-[11px] font-semibold uppercase text-slate-400">Key OI Walls</div>
              <div className="mt-1.5 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-rose-400">Res (Max CE):</span>
                  <strong className="font-mono-num text-slate-100">
                    {s.resistanceWalls[0]?.strike ?? '—'} ({formatCompactIN(s.resistanceWalls[0]?.oi)})
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-emerald-400">Sup (Max PE):</span>
                  <strong className="font-mono-num text-slate-100">
                    {s.supportWalls[0]?.strike ?? '—'} ({formatCompactIN(s.supportWalls[0]?.oi)})
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Analytics Panel Switcher: OI Walls / IV Skew / Strategy Payoff Lab */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-1 text-xs">
                <button
                  onClick={() => setSubView('oi')}
                  className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-semibold ${subView === 'oi' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}
                >
                  <BarChart2 className="h-3.5 w-3.5 text-emerald-400" /> OI Walls
                </button>
                <button
                  onClick={() => setSubView('skew')}
                  className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-semibold ${subView === 'skew' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}
                >
                  <TrendingUp className="h-3.5 w-3.5 text-sky-400" /> IV Skew Smile
                </button>
                <button
                  onClick={() => setSubView('payoff')}
                  className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-semibold ${subView === 'payoff' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}
                >
                  <Zap className="h-3.5 w-3.5 text-amber-400" /> Strategy Payoff Lab
                </button>
              </div>

              {subView === 'oi' && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="flex items-center gap-1 text-rose-400">
                      <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Call OI
                    </span>
                    <span className="flex items-center gap-1 text-emerald-400">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Put OI
                    </span>
                  </div>
                  <div className="flex rounded border border-slate-800 bg-slate-900/70 p-0.5 text-xs">
                    <button
                      onClick={() => setChartMetric('oi')}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${chartMetric === 'oi' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}
                    >
                      Total OI
                    </button>
                    <button
                      onClick={() => setChartMetric('chgOi')}
                      className={`rounded px-2 py-0.5 text-[11px] font-medium ${chartMetric === 'chgOi' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}
                    >
                      Chg in OI
                    </button>
                  </div>
                </div>
              )}

              {subView === 'payoff' && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {(
                    [
                      ['shortStraddle', 'Short Straddle'],
                      ['longStraddle', 'Long Straddle'],
                      ['shortStrangle', 'Short Strangle'],
                      ['bullCallSpread', 'Bull Call Spread'],
                      ['ironCondor', 'Iron Condor'],
                    ] as [PayoffPreset, string][]
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      onClick={() => setPreset(k)}
                      className={`rounded border px-2 py-1 text-[11px] font-medium ${
                        preset === k
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                  <label className="ml-1 flex items-center gap-1 text-[11px] text-slate-400">
                    Qty:
                    <input
                      type="number"
                      value={lotSize}
                      onChange={(e) => setLotSize(Math.max(1, Number(e.target.value) || 1))}
                      className="w-16 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 font-mono-num text-white outline-none"
                    />
                  </label>
                </div>
              )}
            </div>

            {subView === 'oi' && (
              <div className="flex items-end gap-1 overflow-x-auto pb-2 pt-4" style={{ minHeight: 165 }}>
                {data.strikes
                  .filter((row, idx) => idx % 2 === 0 || Math.abs(row.strike - (s.atmStrike || 0)) <= 400)
                  .slice(0, 25)
                  .map((row) => {
                    const cVal = chartMetric === 'oi' ? row.ce.oi : row.ce.chgOi;
                    const pVal = chartMetric === 'oi' ? row.pe.oi : row.pe.chgOi;
                    const cH = Math.max(2, Math.round((Math.abs(cVal) / maxChartVal) * 110));
                    const pH = Math.max(2, Math.round((Math.abs(pVal) / maxChartVal) * 110));
                    const isAtm = row.strike === s.atmStrike;
                    return (
                      <div
                        key={row.strike}
                        className={`flex min-w-[34px] flex-1 flex-col items-center rounded px-0.5 py-1 ${
                          isAtm ? 'bg-amber-500/10 ring-1 ring-amber-500/40' : ''
                        }`}
                      >
                        <div className="flex h-[114px] items-end gap-1">
                          <div
                            title={`CE ${row.strike}: ${cVal.toLocaleString('en-IN')}`}
                            className={`w-2.5 rounded-t ${cVal >= 0 ? 'bg-rose-500/85' : 'border border-rose-500/50 bg-rose-900/60'}`}
                            style={{ height: cH }}
                          />
                          <div
                            title={`PE ${row.strike}: ${pVal.toLocaleString('en-IN')}`}
                            className={`w-2.5 rounded-t ${pVal >= 0 ? 'bg-emerald-500/85' : 'border border-emerald-500/50 bg-emerald-900/60'}`}
                            style={{ height: pH }}
                          />
                        </div>
                        <span className={`mt-1.5 font-mono-num text-[10px] ${isAtm ? 'font-bold text-amber-300' : 'text-slate-400'}`}>
                          {row.strike}
                        </span>
                      </div>
                    );
                  })}
              </div>
            )}

            {subView === 'skew' && skewSvg && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <span>Implied Volatility (%) across strikes around ATM</span>
                  <div className="flex items-center gap-3">
                    <span className="text-rose-400">● Call IV</span>
                    <span className="text-emerald-400">● Put IV</span>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <svg viewBox={`0 0 ${skewSvg.w} ${skewSvg.h}`} className="h-[165px] w-full">
                    <line x1={skewSvg.padX} y1={skewSvg.padY} x2={skewSvg.padX} y2={skewSvg.h - skewSvg.padY} stroke="#1e293b" />
                    <line x1={skewSvg.padX} y1={skewSvg.h - skewSvg.padY} x2={skewSvg.w - skewSvg.padX} y2={skewSvg.h - skewSvg.padY} stroke="#1e293b" />
                    {skewSvg.atmIdx >= 0 && (
                      <line
                        x1={skewSvg.xOf(skewSvg.atmIdx)}
                        y1={skewSvg.padY}
                        x2={skewSvg.xOf(skewSvg.atmIdx)}
                        y2={skewSvg.h - skewSvg.padY}
                        stroke="#fbbf24"
                        strokeDasharray="4 3"
                        strokeOpacity="0.6"
                      />
                    )}
                    <path d={skewSvg.cePath} fill="none" stroke="#f43f5e" strokeWidth="2.2" />
                    <path d={skewSvg.pePath} fill="none" stroke="#10b981" strokeWidth="2.2" />
                    <text x={4} y={skewSvg.padY + 6} fill="#94a3b8" fontSize="10">{skewSvg.maxIv.toFixed(1)}%</text>
                    <text x={4} y={skewSvg.h - skewSvg.padY} fill="#94a3b8" fontSize="10">{skewSvg.minIv.toFixed(1)}%</text>
                    <text x={skewSvg.padX} y={skewSvg.h - 2} fill="#94a3b8" fontSize="10">{skewSvg.pts[0].strike}</text>
                    <text x={skewSvg.w - skewSvg.padX - 30} y={skewSvg.h - 2} fill="#94a3b8" fontSize="10">{skewSvg.pts[skewSvg.pts.length - 1].strike}</text>
                  </svg>
                </div>
              </div>
            )}

            {subView === 'payoff' && payoff && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-4">
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-2.5">
                    <div className="text-[11px] text-emerald-300">Range Max Profit</div>
                    <div className="font-mono-num text-base font-bold text-emerald-400">
                      ₹{formatNumber(payoff.maxProfit, 0)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 p-2.5">
                    <div className="text-[11px] text-rose-300">Range Max Loss</div>
                    <div className="font-mono-num text-base font-bold text-rose-400">
                      ₹{formatNumber(payoff.maxLoss, 0)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
                    <div className="text-[11px] text-slate-400">Breakeven(s) at Expiry</div>
                    <div className="font-mono-num text-sm font-bold text-amber-300">
                      {payoff.breakevens.length ? payoff.breakevens.join(' / ') : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-sky-500/20 bg-sky-500/[0.06] p-2.5 font-mono-num text-[11px]">
                    <div className="font-sans text-[10px] text-sky-300">Net Portfolio Greeks (×{lotSize})</div>
                    {(() => {
                      let netD = 0, netT = 0, netV = 0;
                      for (const l of payoff.legs) {
                        const row = data.strikes.find((r) => r.strike === l.strike);
                        const legData = row ? (l.type === 'CE' ? row.ce : row.pe) : null;
                        const sign = l.side === 'BUY' ? 1 : -1;
                        netD += sign * (legData?.delta ?? 0) * lotSize;
                        netT += sign * (legData?.theta ?? 0) * lotSize;
                        netV += sign * (legData?.vega ?? 0) * lotSize;
                      }
                      return (
                        <div className="mt-1 space-y-0.5 text-slate-200">
                          <div>Δ {netD.toFixed(1)} · Θ ₹{netT.toFixed(0)}/d</div>
                          <div>Vega ₹{netV.toFixed(0)}/1%</div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
                <svg viewBox={`0 0 ${payoff.w} ${payoff.h}`} className="h-[160px] w-full rounded-lg border border-slate-800/70 bg-[#080c15]">
                  <line x1={40} y1={payoff.zeroY} x2={payoff.w - 40} y2={payoff.zeroY} stroke="#475569" strokeDasharray="4 4" />
                  <path d={payoff.path} fill="none" stroke="#38bdf8" strokeWidth="2.5" />
                  <text x={40} y={payoff.h - 4} fill="#94a3b8" fontSize="10">{payoff.low}</text>
                  <text x={payoff.w - 75} y={payoff.h - 4} fill="#94a3b8" fontSize="10">{payoff.high}</text>
                </svg>
                <div className="flex flex-wrap gap-2 text-[11px]">
                  {payoff.legs.map((leg, idx) => (
                    <span
                      key={idx}
                      className={`rounded border px-2 py-1 font-mono-num ${
                        leg.side === 'BUY'
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                      }`}
                    >
                      {leg.side} {leg.strike} {leg.type} @ ₹{leg.premium}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0c121e]">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-right font-mono-num text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#080c15] text-[10px] uppercase tracking-wider text-slate-400">
                    {showGreeks && (
                      <>
                        <th className="px-2 py-2.5">CE Δ</th>
                        <th className="px-2 py-2.5">CE Θ</th>
                      </>
                    )}
                    <th className="px-2 py-2.5">OI</th>
                    <th className="px-2 py-2.5">Chg OI</th>
                    <th className="px-2 py-2.5">Vol</th>
                    <th className="px-2 py-2.5">IV</th>
                    <th className="px-2 py-2.5 text-rose-300">Call LTP</th>
                    <th className="sticky left-0 z-10 bg-slate-900 px-3 py-2.5 text-center text-amber-300">STRIKE</th>
                    <th className="px-2 py-2.5 text-emerald-300">Put LTP</th>
                    <th className="px-2 py-2.5">IV</th>
                    <th className="px-2 py-2.5">Vol</th>
                    <th className="px-2 py-2.5">Chg OI</th>
                    <th className="px-2 py-2.5">OI</th>
                    {showGreeks && (
                      <>
                        <th className="px-2 py-2.5">PE Θ</th>
                        <th className="px-2 py-2.5">PE Δ</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {data.strikes.map((row) => {
                    const isAtm = row.strike === s.atmStrike;
                    const isMaxPain = row.strike === s.maxPain;
                    const ceItm = row.strike < data.spot;
                    const peItm = row.strike > data.spot;

                    return (
                      <tr key={row.strike} className={`transition hover:bg-slate-800/40 ${isAtm ? 'bg-amber-500/[0.08]' : ''}`}>
                        {showGreeks && (
                          <>
                            <td className={`px-2 py-2 text-slate-400 ${ceItm ? 'bg-sky-500/[0.04]' : ''}`}>{row.ce.delta ?? '—'}</td>
                            <td className={`px-2 py-2 text-slate-400 ${ceItm ? 'bg-sky-500/[0.04]' : ''}`}>{row.ce.theta ?? '—'}</td>
                          </>
                        )}
                        <td className={`px-2 py-2 text-slate-200 ${ceItm ? 'bg-sky-500/[0.04]' : ''}`}>{formatCompactIN(row.ce.oi)}</td>
                        <td className={`px-2 py-2 ${pnlColor(row.ce.chgOi)} ${ceItm ? 'bg-sky-500/[0.04]' : ''}`}>
                          {row.ce.chgOi > 0 ? '+' : ''}
                          {formatCompactIN(row.ce.chgOi)}
                        </td>
                        <td className={`px-2 py-2 text-slate-400 ${ceItm ? 'bg-sky-500/[0.04]' : ''}`}>{formatCompactIN(row.ce.vol)}</td>
                        <td className={`px-2 py-2 text-slate-300 ${ceItm ? 'bg-sky-500/[0.04]' : ''}`}>{row.ce.iv ? `${row.ce.iv}%` : '—'}</td>
                        <td className={`px-2 py-2 font-semibold text-white ${ceItm ? 'bg-sky-500/[0.04]' : ''}`}>{formatNumber(row.ce.ltp, 2)}</td>

                        <td className="sticky left-0 z-10 bg-slate-900/95 px-3 py-2 text-center font-bold text-slate-100">
                          <div className="flex items-center justify-center gap-1">
                            <span className={isAtm ? 'text-amber-300' : ''}>{row.strike}</span>
                            {isMaxPain && (
                              <span className="rounded bg-amber-500/20 px-1 text-[9px] text-amber-300" title="Max Pain">
                                MP
                              </span>
                            )}
                          </div>
                        </td>

                        <td className={`px-2 py-2 font-semibold text-white ${peItm ? 'bg-sky-500/[0.04]' : ''}`}>{formatNumber(row.pe.ltp, 2)}</td>
                        <td className={`px-2 py-2 text-slate-300 ${peItm ? 'bg-sky-500/[0.04]' : ''}`}>{row.pe.iv ? `${row.pe.iv}%` : '—'}</td>
                        <td className={`px-2 py-2 text-slate-400 ${peItm ? 'bg-sky-500/[0.04]' : ''}`}>{formatCompactIN(row.pe.vol)}</td>
                        <td className={`px-2 py-2 ${pnlColor(row.pe.chgOi)} ${peItm ? 'bg-sky-500/[0.04]' : ''}`}>
                          {row.pe.chgOi > 0 ? '+' : ''}
                          {formatCompactIN(row.pe.chgOi)}
                        </td>
                        <td className={`px-2 py-2 text-slate-200 ${peItm ? 'bg-sky-500/[0.04]' : ''}`}>{formatCompactIN(row.pe.oi)}</td>
                        {showGreeks && (
                          <>
                            <td className={`px-2 py-2 text-slate-400 ${peItm ? 'bg-sky-500/[0.04]' : ''}`}>{row.pe.theta ?? '—'}</td>
                            <td className={`px-2 py-2 text-slate-400 ${peItm ? 'bg-sky-500/[0.04]' : ''}`}>{row.pe.delta ?? '—'}</td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {data.oiHistory && data.oiHistory.length > 0 && (
            <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
              <div className="mb-2 flex items-center justify-between text-xs">
                <h3 className="font-semibold text-white">
                  Intraday OI / PCR / Straddle Snapshot Log ({data.oiHistory.length} pts)
                </h3>
                <span className="text-[11px] text-slate-400">Auto-recorded locally during polling</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right font-mono-num text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-1.5 text-left">Time (IST)</th>
                      <th className="px-2 py-1.5">Spot</th>
                      <th className="px-2 py-1.5">PCR</th>
                      <th className="px-2 py-1.5">Straddle</th>
                      <th className="px-2 py-1.5">Call OI</th>
                      <th className="px-2 py-1.5">Put OI</th>
                      <th className="px-2 py-1.5">Max Pain</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/40">
                    {[...data.oiHistory].reverse().slice(0, 8).map((pt) => (
                      <tr key={pt.ts}>
                        <td className="py-1 text-left text-slate-300">{pt.label}</td>
                        <td className="px-2 py-1 text-white">{formatNumber(pt.spot, 1)}</td>
                        <td className="px-2 py-1 text-amber-300">{pt.pcr ?? '—'}</td>
                        <td className="px-2 py-1 text-sky-300">₹{pt.atmStraddle ?? '—'}</td>
                        <td className="px-2 py-1 text-rose-300">{formatCompactIN(pt.totalCeOi)}</td>
                        <td className="px-2 py-1 text-emerald-300">{formatCompactIN(pt.totalPeOi)}</td>
                        <td className="px-2 py-1 text-slate-300">{pt.maxPain ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};
