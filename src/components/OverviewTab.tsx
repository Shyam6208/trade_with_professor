'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Flame,
  Gauge,
  Globe2,
  Landmark,
  Layers,
  Scale,
  TrendingDown,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type { NseIndexRow, OverviewResponse, ProIntelResponse, QuoteItem } from '@/lib/types';
import { SECTOR_YAHOO_MAP } from '@/lib/config';
import { formatCompactIN, formatNumber, formatPct, formatPrice, pnlBg, pnlColor } from '@/lib/format';
import { Sparkline } from './Sparkline';

interface OverviewTabProps {
  data: OverviewResponse;
  proIntel: ProIntelResponse | null;
  tickFlash: Record<string, 'up' | 'down'>;
  onSelectSymbol: (symbol: string) => void;
  onOpenOptionChain: () => void;
  onOpenMacro: () => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  data,
  proIntel,
  tickFlash,
  onSelectSymbol,
  onOpenOptionChain,
  onOpenMacro,
}) => {
  const [sectorSort, setSectorSort] = useState<'pctDesc' | 'pctAsc' | 'name'>('pctDesc');
  const [moverTab, setMoverTab] = useState<'nifty' | 'bank' | 'active'>('nifty');

  const sortedSectors = useMemo(() => {
    const list = [...(data.sectoralIndices || [])];
    if (sectorSort === 'pctDesc') list.sort((a, b) => (b.percentChange ?? 0) - (a.percentChange ?? 0));
    else if (sectorSort === 'pctAsc') list.sort((a, b) => (a.percentChange ?? 0) - (b.percentChange ?? 0));
    else list.sort((a, b) => a.index.localeCompare(b.index));
    return list;
  }, [data.sectoralIndices, sectorSort]);

  const breadth = data.breadth;
  const advPct = breadth && breadth.total > 0 ? (breadth.advances / breadth.total) * 100 : 50;
  const decPct = breadth && breadth.total > 0 ? (breadth.declines / breadth.total) * 100 : 50;

  const fii = data.fiiDii?.fii;
  const dii = data.fiiDii?.dii;
  const gift = data.nseStatus?.giftNifty;
  const mcap = data.nseStatus?.marketCap;
  const scorecard = data.macroScorecard;

  const globalPulseItems: QuoteItem[] = [
    ...data.forex.filter((q) => q.symbol === 'INR=X' || q.symbol === 'DX-Y.NYB'),
    ...data.commodities.filter((q) => q.symbol === 'BZ=F' || q.symbol === 'GC=F'),
    ...data.yieldsCrypto.filter((q) => q.symbol === '^TNX'),
    ...data.globalIndices.filter((q) => ['^GSPC', '^IXIC', '^N225', '^HSI'].includes(q.symbol)),
  ];

  return (
    <div className="space-y-6">
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-200">
              Indian Benchmark Pulse
            </h2>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            {mcap?.inrLakhCr && (
              <span>
                NSE MCap: <strong className="font-mono-num text-slate-200">₹{mcap.inrLakhCr} L Cr</strong> (${mcap.usdTrillion}T)
              </span>
            )}
            <button
              onClick={onOpenOptionChain}
              className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
            >
              Open Nifty Option Chain →
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {data.indiaBenchmarks.map((q) => {
            const pos = (q.changePercent ?? 0) >= 0;
            const flash = tickFlash[q.symbol];
            return (
              <button
                key={q.symbol}
                onClick={() => onSelectSymbol(q.symbol)}
                className={`group flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5 text-left transition hover:border-emerald-500/40 hover:bg-[#101828] ${
                  flash === 'up' ? 'tick-up' : flash === 'down' ? 'tick-down' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-400 group-hover:text-emerald-300">
                      {q.short}
                    </div>
                    <div className="mt-1 font-mono-num text-lg font-bold text-white">
                      {formatNumber(q.price, 2)}
                    </div>
                  </div>
                  <Sparkline data={q.sparkline} positive={pos} width={72} height={28} />
                </div>
                <div className="mt-2.5 flex items-center justify-between text-xs">
                  <span className={`font-mono-num font-semibold ${pnlColor(q.change)}`}>
                    {(q.change ?? 0) >= 0 ? '+' : ''}
                    {formatNumber(q.change, 2)}
                  </span>
                  <span className={`rounded border px-1.5 py-0.5 font-mono-num font-semibold ${pnlBg(q.changePercent)}`}>
                    {formatPct(q.changePercent)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 lg:col-span-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              GIFT Nifty & USDINR Fut
            </span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">NSE IX</span>
          </div>
          {gift?.lastPrice ? (
            <div className="mt-3 space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="font-mono-num text-2xl font-bold text-white">
                  {formatNumber(gift.lastPrice, 1)}
                </span>
                <span className={`rounded border px-2 py-0.5 font-mono-num text-xs font-semibold ${pnlBg(gift.perChange)}`}>
                  {gift.dayChange >= 0 ? '+' : ''}
                  {formatNumber(gift.dayChange, 1)} ({formatPct(gift.perChange)})
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-slate-400">
                <div>
                  Expiry: <span className="text-slate-200">{gift.expiryDate}</span>
                </div>
                <div className="text-right">
                  Vol: <span className="font-mono-num text-slate-200">{formatCompactIN(gift.contractsTraded)}</span>
                </div>
              </div>
              <div className="border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                Updated: {gift.timestamp} IST
                {data.nseStatus?.usdInrFuture?.last && (
                  <span className="ml-2 text-slate-300">
                    | USDINR Fut: <strong className="font-mono-num">₹{data.nseStatus.usdInrFuture.last}</strong>
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-4 text-xs text-slate-500">GIFT Nifty feed unavailable right now.</div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 lg:col-span-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              NSE Market Breadth
            </span>
            <span className="text-[11px] text-slate-400">
              {breadth ? `${breadth.total.toLocaleString('en-IN')} Stocks` : 'NSE'}
            </span>
          </div>
          {breadth ? (
            <div className="mt-3 space-y-3">
              <div className="flex items-end justify-between">
                <div>
                  <div className="text-[11px] text-emerald-400">Advances</div>
                  <div className="font-mono-num text-xl font-bold text-emerald-400">
                    {breadth.advances.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="text-center">
                  <div className="text-[11px] text-slate-400">A/D Ratio</div>
                  <div className="font-mono-num text-base font-bold text-slate-100">
                    {breadth.adRatio ?? '—'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-rose-400">Declines</div>
                  <div className="font-mono-num text-xl font-bold text-rose-400">
                    {breadth.declines.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div className="bg-emerald-500 transition-all" style={{ width: `${advPct}%` }} />
                <div className="bg-slate-600" style={{ width: `${Math.max(0, 100 - advPct - decPct)}%` }} />
                <div className="bg-rose-500 transition-all" style={{ width: `${decPct}%` }} />
              </div>
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>{advPct.toFixed(1)}% Advancing</span>
                <span>Unchanged: {breadth.unchanged}</span>
                <span>{decPct.toFixed(1)}% Declining</span>
              </div>
            </div>
          ) : (
            <div className="mt-4 text-xs text-slate-500">Breadth feed loading...</div>
          )}
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Landmark className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                FII / FPI & DII Cash Activity (₹ Cr)
              </span>
            </div>
            <span className="text-[11px] text-slate-400">{data.fiiDii?.date || 'Latest Session'}</span>
          </div>
          {fii || dii ? (
            <div className="mt-3 grid grid-cols-3 gap-3">
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
                <div className="text-[11px] text-slate-400">FII / FPI Net</div>
                <div className={`mt-1 font-mono-num text-base font-bold ${pnlColor(fii?.netValue)}`}>
                  {fii ? `${fii.netValue >= 0 ? '+' : ''}₹${formatNumber(fii.netValue, 0)}` : '—'}
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
                  Buy {formatNumber(fii?.buyValue, 0)} | Sell {formatNumber(fii?.sellValue, 0)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
                <div className="text-[11px] text-slate-400">DII Net</div>
                <div className={`mt-1 font-mono-num text-base font-bold ${pnlColor(dii?.netValue)}`}>
                  {dii ? `${dii.netValue >= 0 ? '+' : ''}₹${formatNumber(dii.netValue, 0)}` : '—'}
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
                  Buy {formatNumber(dii?.buyValue, 0)} | Sell {formatNumber(dii?.sellValue, 0)}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
                <div className="text-[11px] text-slate-400">Net Institutional</div>
                <div className={`mt-1 font-mono-num text-base font-bold ${pnlColor(data.fiiDii?.combinedNet)}`}>
                  {(data.fiiDii?.combinedNet ?? 0) >= 0 ? '+' : ''}₹{formatNumber(data.fiiDii?.combinedNet, 0)}
                </div>
                <div className="mt-1 text-[10px] text-slate-400">
                  {(data.fiiDii?.combinedNet ?? 0) > 0 ? 'Net Liquidity Inflow' : 'Net Liquidity Outflow'}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 text-xs text-slate-500">FII/DII data unavailable.</div>
          )}
        </div>
      </section>

      {/* Pro Desk: Pre-Market / Live Brief + Nifty Point Contribution + Relative Strength */}
      {proIntel && (
        <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Auto Signals & Session Levels */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 xl:col-span-5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-white">Pro Desk Briefing & Key Levels</h3>
              </div>
              <span className="font-mono-num text-[10px] text-slate-500">
                HV20: {proIntel.hv20 ?? '—'}% · VIX: {proIntel.vixLast?.toFixed(1) ?? '—'}%
              </span>
            </div>

            <div className="mb-3 grid grid-cols-3 gap-2 text-center font-mono-num text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2">
                <div className="text-[10px] text-slate-400">PDH / PDL</div>
                <div className="mt-0.5 text-slate-100">
                  {proIntel.sessionLevels.pdh ?? '—'} / {proIntel.sessionLevels.pdl ?? '—'}
                </div>
              </div>
              <div className="rounded-lg border border-sky-500/20 bg-sky-500/[0.06] p-2">
                <div className="text-[10px] text-sky-300">ORB 15m H/L</div>
                <div className="mt-0.5 text-white">
                  {proIntel.sessionLevels.orbHigh ?? '—'} / {proIntel.sessionLevels.orbLow ?? '—'}
                </div>
              </div>
              <div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.06] p-2">
                <div className="text-[10px] text-amber-300">VIX 1D Range</div>
                <div className="mt-0.5 text-white">
                  ±{proIntel.vixDailyMove ?? '—'} pts
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              {proIntel.signals.length > 0 ? (
                proIntel.signals.map((sig, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg border px-2.5 py-2 text-xs ${
                      sig.type === 'bull'
                        ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-200'
                        : sig.type === 'bear'
                          ? 'border-rose-500/25 bg-rose-500/10 text-rose-200'
                          : 'border-amber-500/25 bg-amber-500/10 text-amber-200'
                    }`}
                  >
                    <div className="font-bold">{sig.title}</div>
                    <div className="mt-0.5 text-[11px] opacity-85">{sig.detail}</div>
                  </div>
                ))
              ) : (
                <div className="rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs text-slate-400">
                  No extreme ORB / Gap / Volatility edge signals firing right now. Watch CPR & VWAP reactions.
                </div>
              )}
            </div>
          </div>

          {/* Nifty 50 Heavyweight Point Contribution */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 xl:col-span-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">NIFTY Point Attribution</h3>
              </div>
              <span className={`font-mono-num text-xs font-bold ${pnlColor(proIntel.totalTrackedPts)}`}>
                {proIntel.totalTrackedPts >= 0 ? '+' : ''}
                {proIntel.totalTrackedPts} pts (Top 24)
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase text-emerald-400">Pulling UP</div>
                {proIntel.topPositive.filter((x) => x.points > 0).slice(0, 5).map((c) => (
                  <button
                    key={c.nse}
                    onClick={() => onSelectSymbol(c.symbol)}
                    className="flex w-full items-center justify-between rounded bg-emerald-500/[0.06] px-2 py-1 hover:bg-emerald-500/15"
                  >
                    <span className="font-semibold text-slate-200">{c.nse}</span>
                    <span className="font-mono-num font-bold text-emerald-400">+{c.points.toFixed(1)}</span>
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold uppercase text-rose-400">Dragging DOWN</div>
                {proIntel.topNegative.filter((x) => x.points < 0).slice(0, 5).map((c) => (
                  <button
                    key={c.nse}
                    onClick={() => onSelectSymbol(c.symbol)}
                    className="flex w-full items-center justify-between rounded bg-rose-500/[0.06] px-2 py-1 hover:bg-rose-500/15"
                  >
                    <span className="font-semibold text-slate-200">{c.nse}</span>
                    <span className="font-mono-num font-bold text-rose-400">{c.points.toFixed(1)}</span>
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-2 text-[10px] text-slate-500">
              Estimated index points using free-float weights × live % move. Click any stock for chart.
            </p>
          </div>

          {/* Relative Strength Rotation Ratios */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 xl:col-span-3">
            <h3 className="mb-2.5 text-sm font-semibold text-white">Rotation Ratios (RS vs Nifty)</h3>
            <div className="space-y-2 text-xs">
              {proIntel.rsRatios.map((r) => (
                <div key={r.label} className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">{r.label}</span>
                    <span className={`font-mono-num text-[11px] font-bold ${pnlColor(r.chg5dPct)}`}>
                      5D {formatPct(r.chg5dPct)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-mono-num">Ratio {r.ratio}</span>
                    <span className={r.signal === 'Outperforming' ? 'text-emerald-300' : r.signal === 'Underperforming' ? 'text-rose-300' : 'text-slate-300'}>
                      {r.signal}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {proIntel.fiiDiiHistory.length > 0 && (
              <div className="mt-3 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
                FII/DII History Saved: <strong className="text-slate-200">{proIntel.fiiDiiHistory.length}</strong> day(s)
              </div>
            )}
          </div>
        </section>
      )}

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 xl:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">
                Global-to-India Macro Impact Engine
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  scorecard.score >= 10
                    ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                    : scorecard.score <= -10
                      ? 'border-rose-500/30 bg-rose-500/15 text-rose-300'
                      : 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                }`}
              >
                {scorecard.regime} ({scorecard.score > 0 ? '+' : ''}
                {scorecard.score})
              </span>
              <button
                onClick={onOpenMacro}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                60D Correlations →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {scorecard.factors.map((f) => {
              const badgeCls =
                f.impact === 'Tailwind'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : f.impact === 'Headwind'
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                    : 'border-slate-700 bg-slate-800/60 text-slate-300';
              return (
                <div
                  key={f.name}
                  className="rounded-lg border border-slate-800/90 bg-slate-900/50 p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">{f.name}</span>
                    <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badgeCls}`}>
                      {f.impact}
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <span className="font-mono-num text-sm font-bold text-white">{f.value}</span>
                    <span className="font-mono-num text-[11px] text-slate-400">{f.changeText}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-slate-400">{f.reason}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-4 border-t border-slate-800/80 pt-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Live Sector Sensitivity Playbook
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {scorecard.sectorPlaybook.map((sp) => (
                <div
                  key={sp.sector}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-800/70 bg-[#080d17] px-3 py-2"
                >
                  <div>
                    <div className="text-xs font-medium text-slate-200">{sp.sector}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{sp.note}</div>
                  </div>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      sp.bias === 'Tailwind'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : sp.bias === 'Headwind'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {sp.bias}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 xl:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe2 className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">Key Global Drivers Affecting India</h3>
            </div>
            <button onClick={onOpenMacro} className="text-xs text-sky-400 hover:text-sky-300">
              All Global & Macro →
            </button>
          </div>
          <div className="space-y-2">
            {globalPulseItems.map((q) => {
              const pos = (q.changePercent ?? 0) >= 0;
              return (
                <button
                  key={q.symbol}
                  onClick={() => onSelectSymbol(q.symbol)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-800/80 bg-slate-900/45 px-3 py-2 text-left transition hover:border-sky-500/40 hover:bg-slate-900/80"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-100">{q.short}</span>
                      <span className="truncate text-[11px] text-slate-500">{q.name}</span>
                    </div>
                    {q.impact && <p className="mt-0.5 truncate text-[11px] text-slate-400">{q.impact}</p>}
                  </div>
                  <Sparkline data={q.sparkline} positive={pos} width={58} height={22} />
                  <div className="w-24 text-right">
                    <div className="font-mono-num text-xs font-bold text-white">
                      {formatPrice(q.price, q.currency, q.unit)}
                    </div>
                    <div className={`font-mono-num text-[11px] font-semibold ${pnlColor(q.changePercent)}`}>
                      {formatPct(q.changePercent)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 xl:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">NSE Sectoral Performance & Breadth</h3>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-0.5 text-xs">
              {(['pctDesc', 'pctAsc', 'name'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setSectorSort(mode)}
                  className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                    sectorSort === mode ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode === 'pctDesc' ? 'Top Gainers' : mode === 'pctAsc' ? 'Top Drags' : 'A-Z'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sortedSectors.map((sec: NseIndexRow) => {
              const pos = (sec.percentChange ?? 0) >= 0;
              const chartSym = SECTOR_YAHOO_MAP[sec.index] ?? null;
              return (
                <button
                  key={sec.index}
                  onClick={() => chartSym && onSelectSymbol(chartSym)}
                  disabled={!chartSym}
                  title={chartSym ? `Open ${sec.index} live chart` : `${sec.index} (index summary)`}
                  className={`rounded-lg border p-2.5 text-left transition ${
                    chartSym ? 'cursor-pointer hover:border-sky-400/50 hover:bg-slate-900/70' : 'cursor-default'
                  } ${
                    pos
                      ? 'border-emerald-500/20 bg-emerald-500/[0.04]'
                      : 'border-rose-500/20 bg-rose-500/[0.04]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">
                      {sec.index.replace('NIFTY ', '')}
                    </span>
                    <span className={`font-mono-num text-xs font-bold ${pnlColor(sec.percentChange)}`}>
                      {formatPct(sec.percentChange)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-mono-num text-slate-300">{formatNumber(sec.last, 1)}</span>
                    {sec.advances !== null && sec.advances !== undefined && sec.declines !== null && sec.declines !== undefined && (
                      <span>
                        <span className="text-emerald-400">{sec.advances}↑</span> /{' '}
                        <span className="text-rose-400">{sec.declines}↓</span>
                      </span>
                    )}
                    {sec.pe && sec.pe !== '-' && <span>PE {sec.pe}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 xl:col-span-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">Live Market Movers</h3>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-0.5 text-xs">
              {(
                [
                  ['nifty', 'NIFTY 50'],
                  ['bank', 'BANK NIFTY'],
                  ['active', 'Most Active'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setMoverTab(k)}
                  className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                    moverTab === k ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {moverTab !== 'active' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase text-emerald-400">
                  <TrendingUp className="h-3.5 w-3.5" /> Gainers
                </div>
                <div className="space-y-1.5">
                  {(moverTab === 'nifty' ? data.movers?.niftyGainers : data.movers?.bankGainers)
                    ?.slice(0, 6)
                    .map((m) => (
                      <button
                        key={m.symbol}
                        onClick={() => onSelectSymbol(m.yahooSymbol)}
                        className="flex w-full items-center justify-between rounded-md border border-slate-800/70 bg-slate-900/40 px-2.5 py-1.5 text-xs transition hover:border-emerald-500/40"
                      >
                        <span className="font-semibold text-slate-200">{m.symbol}</span>
                        <div className="text-right font-mono-num">
                          <span className="mr-2 text-slate-300">₹{formatNumber(m.ltp, 1)}</span>
                          <span className="inline-flex items-center text-emerald-400">
                            <ArrowUpRight className="h-3 w-3" />
                            {formatPct(m.perChange)}
                          </span>
                        </div>
                      </button>
                    ))}
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold uppercase text-rose-400">
                  <TrendingDown className="h-3.5 w-3.5" /> Losers
                </div>
                <div className="space-y-1.5">
                  {(moverTab === 'nifty' ? data.movers?.niftyLosers : data.movers?.bankLosers)
                    ?.slice(0, 6)
                    .map((m) => (
                      <button
                        key={m.symbol}
                        onClick={() => onSelectSymbol(m.yahooSymbol)}
                        className="flex w-full items-center justify-between rounded-md border border-slate-800/70 bg-slate-900/40 px-2.5 py-1.5 text-xs transition hover:border-rose-500/40"
                      >
                        <span className="font-semibold text-slate-200">{m.symbol}</span>
                        <div className="text-right font-mono-num">
                          <span className="mr-2 text-slate-300">₹{formatNumber(m.ltp, 1)}</span>
                          <span className="inline-flex items-center text-rose-400">
                            <ArrowDownRight className="h-3 w-3" />
                            {formatPct(m.perChange)}
                          </span>
                        </div>
                      </button>
                    ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              {(data.movers?.mostActive || []).slice(0, 8).map((m) => (
                <button
                  key={m.symbol}
                  onClick={() => onSelectSymbol(m.yahooSymbol)}
                  className="flex w-full items-center justify-between rounded-md border border-slate-800/70 bg-slate-900/40 px-3 py-1.5 text-xs transition hover:border-sky-500/40"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-100">{m.symbol}</span>
                    {m.turnoverCr && (
                      <span className="text-[11px] text-slate-400">₹{formatNumber(m.turnoverCr, 0)} Cr</span>
                    )}
                  </div>
                  <div className="font-mono-num">
                    <span className="mr-2.5 text-slate-200">₹{formatNumber(m.ltp, 2)}</span>
                    <span className={pnlColor(m.perChange)}>{formatPct(m.perChange)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
