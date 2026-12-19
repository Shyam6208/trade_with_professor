'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ColorType, createChart, type Time } from 'lightweight-charts';
import { DollarSign, Flame, GitCompare, Globe, Percent } from 'lucide-react';
import { api } from '@/lib/api';
import type { MacroHubResponse, QuoteItem } from '@/lib/types';
import { formatPct, formatPrice, pnlColor } from '@/lib/format';
import { Sparkline } from './Sparkline';

interface MacroDriversTabProps {
  onSelectSymbol: (symbol: string) => void;
}

const COMPARE_DRIVERS = [
  { symbol: '^NSEI', label: 'NIFTY 50', color: '#10b981' },
  { symbol: '^GSPC', label: 'S&P 500', color: '#38bdf8' },
  { symbol: '^IXIC', label: 'NASDAQ', color: '#818cf8' },
  { symbol: 'BZ=F', label: 'Brent Crude', color: '#f59e0b' },
  { symbol: 'INR=X', label: 'USD/INR', color: '#f43f5e' },
  { symbol: '^TNX', label: 'US 10Y Yield', color: '#c084fc' },
  { symbol: 'GC=F', label: 'Gold', color: '#eab308' },
];

export const MacroDriversTab: React.FC<MacroDriversTabProps> = ({ onSelectSymbol }) => {
  const [data, setData] = useState<MacroHubResponse | null>(null);
  const [range, setRange] = useState<'3mo' | '6mo' | '1y'>('6mo');
  const [loading, setLoading] = useState(true);
  const [selectedOverlay, setSelectedOverlay] = useState<string[]>(['^NSEI', 'BZ=F', 'INR=X', '^GSPC']);
  const compareChartRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getMacro(range)
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [range]);

  useEffect(() => {
    if (!data || !compareChartRef.current) return;
    const norm = data.correlations.normalizedSeries;
    if (!norm || Object.keys(norm).length === 0) return;

    const chart = createChart(compareChartRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#090e18' },
        textColor: '#94a3b8',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(30, 41, 59, 0.45)' },
        horzLines: { color: 'rgba(30, 41, 59, 0.45)' },
      },
      rightPriceScale: { borderColor: '#1e293b' },
      timeScale: { borderColor: '#1e293b' },
      width: compareChartRef.current.clientWidth,
      height: 300,
    });

    for (const cfg of COMPARE_DRIVERS) {
      if (!selectedOverlay.includes(cfg.symbol)) continue;
      const pts = norm[cfg.symbol];
      if (!pts || !pts.length) continue;
      const line = chart.addLineSeries({
        color: cfg.color,
        lineWidth: cfg.symbol === '^NSEI' ? 3 : 2,
        title: cfg.label,
      });
      line.setData(pts.map((p) => ({ time: p.time as Time, value: p.value })));
    }
    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (compareChartRef.current) chart.applyOptions({ width: compareChartRef.current.clientWidth });
    });
    ro.observe(compareChartRef.current);
    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [data, selectedOverlay]);

  const toggleOverlay = (sym: string) => {
    setSelectedOverlay((prev) =>
      prev.includes(sym) ? (prev.length > 1 ? prev.filter((x) => x !== sym) : prev) : [...prev, sym]
    );
  };

  const renderGroup = (title: string, icon: React.ReactNode, items: QuoteItem[]) => (
    <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
      <div className="mb-3 flex items-center gap-2">
        {icon}
        <h3 className="text-sm font-semibold text-white">{title}</h3>
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((q) => {
          const pos = (q.changePercent ?? 0) >= 0;
          return (
            <button
              key={q.symbol}
              onClick={() => onSelectSymbol(q.symbol)}
              className="flex flex-col justify-between rounded-lg border border-slate-800/80 bg-slate-900/45 p-3 text-left transition hover:border-sky-500/40 hover:bg-slate-900/80"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-100">{q.short}</span>
                    {q.region && (
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                        {q.region}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 font-mono-num text-base font-bold text-white">
                    {formatPrice(q.price, q.currency, q.unit)}
                  </div>
                </div>
                <Sparkline data={q.sparkline} positive={pos} width={66} height={26} />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="truncate pr-2 text-[11px] text-slate-400">{q.impact}</span>
                <span className={`shrink-0 font-mono-num font-semibold ${pnlColor(q.changePercent)}`}>
                  {formatPct(q.changePercent)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  if (loading && !data) {
    return <div className="py-16 text-center text-sm text-slate-400">Computing global macro feeds & 60-day correlations...</div>;
  }
  if (!data) return null;

  const corrColor = (r: number | null) => {
    if (r === null) return 'text-slate-500 bg-slate-900';
    if (r >= 0.45) return 'text-emerald-300 bg-emerald-500/20 border-emerald-500/30';
    if (r >= 0.15) return 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
    if (r <= -0.45) return 'text-rose-300 bg-rose-500/20 border-rose-500/30';
    if (r <= -0.15) return 'text-rose-400 bg-rose-500/10 border-rose-500/20';
    return 'text-slate-300 bg-slate-800/60 border-slate-700/50';
  };

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 xl:col-span-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">
                Measured {data.correlations.windowDays}-Day Cross-Asset Correlation vs India
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">Pearson r on Daily Returns</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Global Driver</th>
                  {data.correlations.targets.map((t) => (
                    <th key={t} className="px-2 py-2 text-center font-medium">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {data.correlations.matrix.map((row) => (
                  <tr key={row.key} className="hover:bg-slate-900/40">
                    <td className="py-2.5 pr-3">
                      <button
                        onClick={() => onSelectSymbol(row.symbol)}
                        className="font-semibold text-slate-200 hover:text-emerald-300"
                      >
                        {row.label}
                      </button>
                    </td>
                    {data.correlations.targets.map((t) => {
                      const cell = row.correlations[t];
                      return (
                        <td key={t} className="px-2 py-1.5 text-center">
                          <div
                            title={cell?.strength}
                            className={`inline-block min-w-[64px] rounded border px-2 py-1 font-mono-num font-semibold ${corrColor(
                              cell?.r ?? null
                            )}`}
                          >
                            {cell?.r !== null && cell?.r !== undefined ? (cell.r > 0 ? `+${cell.r.toFixed(2)}` : cell.r.toFixed(2)) : '—'}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2.5 text-[11px] text-slate-400">
            Positive (+r) moves together with Indian equities; Negative (-r) moves inversely (e.g. rising India VIX, USD/INR, or Brent Crude).
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 xl:col-span-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Relative Performance Overlay (Base = 100)</h3>
            <div className="flex items-center gap-1 rounded border border-slate-800 bg-slate-900/70 p-0.5 text-xs">
              {(['3mo', '6mo', '1y'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={`rounded px-2 py-0.5 font-medium ${range === r ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'}`}
                >
                  {r.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-3 flex flex-wrap gap-1.5">
            {COMPARE_DRIVERS.map((cfg) => {
              const active = selectedOverlay.includes(cfg.symbol);
              return (
                <button
                  key={cfg.symbol}
                  onClick={() => toggleOverlay(cfg.symbol)}
                  className={`flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] font-medium transition ${
                    active ? 'border-slate-600 bg-slate-800 text-white' : 'border-slate-800 bg-slate-900/50 text-slate-500'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: cfg.color }} />
                  {cfg.label}
                </button>
              );
            })}
          </div>

          <div ref={compareChartRef} className="w-full overflow-hidden rounded-lg border border-slate-800/80" />
        </div>
      </section>

      {renderGroup('US, Asian & European Equity Cues', <Globe className="h-4 w-4 text-sky-400" />, data.globalIndices)}
      {renderGroup('Currency & Dollar Index (FX Pressure on FII & IT)', <DollarSign className="h-4 w-4 text-emerald-400" />, data.forex)}
      {renderGroup('Global Commodities (Crude Oil, Metals & Energy)', <Flame className="h-4 w-4 text-amber-400" />, data.commodities)}
      {renderGroup('Sovereign Bond Yields & Global Liquidity Gauges', <Percent className="h-4 w-4 text-purple-400" />, data.yieldsCrypto)}
    </div>
  );
};
