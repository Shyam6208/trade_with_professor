'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Filter, Flame, Radar, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { api } from '@/lib/api';
import type { ScreenerResponse } from '@/lib/types';
import { formatCompactIN, formatNumber, formatPct, pnlBg, pnlColor } from '@/lib/format';

interface ScreenerTabProps {
  onSelectSymbol: (symbol: string) => void;
}

type TechSortKey = 'change1dPct' | 'change5dPct' | 'change1mPct' | 'rsi14' | 'volumeRatio' | 'atrPct' | 'price';
type OiSortKey = 'oiChangePct' | 'changeInOI' | 'priceChangePct' | 'latestOI' | 'volume' | 'underlyingValue';

function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const ScreenerTab: React.FC<ScreenerTabProps> = ({ onSelectSymbol }) => {
  const [data, setData] = useState<ScreenerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'tech' | 'oi' | 'movers'>('tech');
  const [techFilter, setTechFilter] = useState<string>('ALL');
  const [oiFilter, setOiFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  const [techSort, setTechSort] = useState<{ key: TechSortKey; dir: 'asc' | 'desc' }>({ key: 'change1dPct', dir: 'desc' });
  const [oiSort, setOiSort] = useState<{ key: OiSortKey; dir: 'asc' | 'desc' }>({ key: 'oiChangePct', dir: 'desc' });

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getScreener()
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleTechSort = (key: TechSortKey) => {
    setTechSort((prev) => ({ key, dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc' }));
  };

  const toggleOiSort = (key: OiSortKey) => {
    setOiSort((prev) => ({ key, dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc' }));
  };

  const filteredTech = useMemo(() => {
    const list = (data?.technicalScan || []).filter((row) => {
      if (query.trim()) {
        const q = query.toLowerCase();
        if (!row.nse.toLowerCase().includes(q) && !row.name.toLowerCase().includes(q) && !row.sector.toLowerCase().includes(q)) {
          return false;
        }
      }
      if (techFilter === 'BULLISH') return row.aboveEma20 && row.aboveEma50;
      if (techFilter === 'OVERSOLD') return (row.rsi14 ?? 50) <= 38;
      if (techFilter === 'OVERBOUGHT') return (row.rsi14 ?? 50) >= 68;
      if (techFilter === 'HIGHVOL') return (row.volumeRatio ?? 0) >= 1.4;
      return true;
    });
    list.sort((a, b) => {
      const av = a[techSort.key] ?? -Infinity;
      const bv = b[techSort.key] ?? -Infinity;
      return techSort.dir === 'desc' ? Number(bv) - Number(av) : Number(av) - Number(bv);
    });
    return list;
  }, [data, techFilter, query, techSort]);

  const filteredOi = useMemo(() => {
    const list = (data?.oiSpurts || []).filter((row) => {
      if (query.trim() && !row.symbol.toLowerCase().includes(query.toLowerCase())) return false;
      if (oiFilter === 'ALL') return true;
      return row.buildup === oiFilter;
    });
    list.sort((a, b) => {
      const av = a[oiSort.key] ?? -Infinity;
      const bv = b[oiSort.key] ?? -Infinity;
      return oiSort.dir === 'desc' ? Number(bv) - Number(av) : Number(av) - Number(bv);
    });
    return list;
  }, [data, oiFilter, query, oiSort]);

  if (loading && !data) {
    return <div className="py-16 text-center text-sm text-slate-400">Scanning Nifty heavyweights, RSI/EMA breakouts & NSE F&O OI spurts...</div>;
  }
  if (!data) return null;

  const SortIcon = ({ active, dir }: { active: boolean; dir: 'asc' | 'desc' }) =>
    active ? (
      dir === 'desc' ? <ArrowDown className="ml-0.5 inline h-3 w-3 text-emerald-400" /> : <ArrowUp className="ml-0.5 inline h-3 w-3 text-emerald-400" />
    ) : null;

  const handleExport = () => {
    if (subTab === 'tech') {
      downloadCsv(
        'arthapulse-technical-scan.csv',
        ['Symbol', 'Name', 'Sector', 'Price', '1D%', '5D%', '1M%', 'RSI14', 'EMA20', 'EMA50', 'VolRatio', 'ATR%', 'Signals'],
        filteredTech.map((r) => [r.nse, r.name, r.sector, r.price, r.change1dPct, r.change5dPct, r.change1mPct, r.rsi14, r.ema20, r.ema50, r.volumeRatio, r.atrPct, r.tags.join(' | ')])
      );
    } else if (subTab === 'oi') {
      downloadCsv(
        'arthapulse-oi-spurts.csv',
        ['Symbol', 'Spot', 'PriceChg%', 'LatestOI', 'ChgOI', 'OISpurt%', 'Volume', 'Buildup'],
        filteredOi.map((r) => [r.symbol, r.underlyingValue, r.priceChangePct, r.latestOI, r.changeInOI, r.oiChangePct, r.volume, r.buildup])
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'tech' as const, label: 'Technical Scanner (Nifty Heavyweights)', Icon: Radar },
            { key: 'oi' as const, label: 'F&O OI Spurts & Buildup', Icon: Flame },
            { key: 'movers' as const, label: 'All NSE Top Movers', Icon: TrendingUp },
          ].map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => setSubTab(key)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                subTab === key
                  ? 'bg-emerald-500 text-slate-950'
                  : 'border border-slate-800 bg-slate-900/70 text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter symbol or sector..."
              className="w-40 bg-transparent text-xs text-white placeholder-slate-500 outline-none"
            />
          </div>
          {subTab !== 'movers' && (
            <button
              onClick={handleExport}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-emerald-500/40 hover:text-white"
              title="Export visible rows to CSV"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" /> CSV
            </button>
          )}
        </div>
      </div>

      {subTab === 'tech' && (
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <Filter className="h-3.5 w-3.5 text-emerald-400" />
              <span>Quick Scan Filter:</span>
              {[
                ['ALL', 'All Stocks'],
                ['BULLISH', 'Above 20 & 50 EMA'],
                ['OVERSOLD', 'Oversold (RSI ≤ 38)'],
                ['OVERBOUGHT', 'Momentum / OB (RSI ≥ 68)'],
                ['HIGHVOL', 'Volume Spike (≥ 1.4x)'],
              ].map(([k, lbl]) => (
                <button
                  key={k}
                  onClick={() => setTechFilter(k)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    techFilter === k
                      ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                      : 'border border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-400">{filteredTech.length} stocks (click headers to sort)</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="sticky left-0 z-10 bg-[#0c121e] py-2.5 pr-3">Symbol</th>
                  <th className="px-2 py-2.5">Sector</th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleTechSort('price')}>
                    Price (₹)<SortIcon active={techSort.key === 'price'} dir={techSort.dir} />
                  </th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleTechSort('change1dPct')}>
                    1D %<SortIcon active={techSort.key === 'change1dPct'} dir={techSort.dir} />
                  </th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleTechSort('change5dPct')}>
                    5D %<SortIcon active={techSort.key === 'change5dPct'} dir={techSort.dir} />
                  </th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleTechSort('change1mPct')}>
                    1M %<SortIcon active={techSort.key === 'change1mPct'} dir={techSort.dir} />
                  </th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleTechSort('rsi14')}>
                    RSI (14)<SortIcon active={techSort.key === 'rsi14'} dir={techSort.dir} />
                  </th>
                  <th className="px-2 py-2.5 text-center">EMA Trend (20/50/200)</th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleTechSort('volumeRatio')}>
                    Vol Ratio<SortIcon active={techSort.key === 'volumeRatio'} dir={techSort.dir} />
                  </th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleTechSort('atrPct')}>
                    ATR %<SortIcon active={techSort.key === 'atrPct'} dir={techSort.dir} />
                  </th>
                  <th className="py-2.5 pl-3">Signals</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredTech.map((r) => (
                  <tr key={r.symbol} className="transition hover:bg-slate-900/50">
                    <td className="sticky left-0 z-10 bg-[#0c121e] py-2.5 pr-3">
                      <button onClick={() => onSelectSymbol(r.symbol)} className="text-left hover:text-emerald-300">
                        <div className="font-bold text-slate-100">{r.nse}</div>
                        <div className="text-[10px] text-slate-500">{r.name}</div>
                      </button>
                    </td>
                    <td className="px-2 py-2.5 text-slate-400">{r.sector}</td>
                    <td className="px-2 py-2.5 text-right font-mono-num font-semibold text-white">{formatNumber(r.price, 2)}</td>
                    <td className={`px-2 py-2.5 text-right font-mono-num font-semibold ${pnlColor(r.change1dPct)}`}>{formatPct(r.change1dPct)}</td>
                    <td className={`px-2 py-2.5 text-right font-mono-num ${pnlColor(r.change5dPct)}`}>{formatPct(r.change5dPct)}</td>
                    <td className={`px-2 py-2.5 text-right font-mono-num ${pnlColor(r.change1mPct)}`}>{formatPct(r.change1mPct)}</td>
                    <td className="px-2 py-2.5 text-right font-mono-num">
                      <span
                        className={`rounded px-1.5 py-0.5 font-semibold ${
                          (r.rsi14 ?? 50) >= 70
                            ? 'bg-rose-500/15 text-rose-300'
                            : (r.rsi14 ?? 50) <= 35
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'text-slate-200'
                        }`}
                      >
                        {r.rsi14 ?? '—'}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <div className="inline-flex gap-1 text-[10px] font-semibold">
                        <span className={`rounded px-1.5 py-0.5 ${r.aboveEma20 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>20</span>
                        <span className={`rounded px-1.5 py-0.5 ${r.aboveEma50 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>50</span>
                        {r.aboveEma200 !== null && (
                          <span className={`rounded px-1.5 py-0.5 ${r.aboveEma200 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}`}>200</span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono-num text-slate-200">{r.volumeRatio ? `${r.volumeRatio}x` : '—'}</td>
                    <td className="px-2 py-2.5 text-right font-mono-num text-slate-400">{r.atrPct ? `${r.atrPct}%` : '—'}</td>
                    <td className="py-2.5 pl-3">
                      <div className="flex flex-wrap gap-1">
                        {r.tags.map((t) => (
                          <span
                            key={t}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              t.includes('Bullish') || t.includes('Oversold') || t.includes('Breakout')
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : t.includes('Overbought') || t.includes('Bearish')
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'bg-sky-500/15 text-sky-300'
                            }`}
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'oi' && (
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {['ALL', 'Long Buildup', 'Short Covering', 'Short Buildup', 'Long Unwinding'].map((mode) => (
                <button
                  key={mode}
                  onClick={() => setOiFilter(mode)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    oiFilter === mode
                      ? 'border border-amber-500/40 bg-amber-500/20 text-amber-300'
                      : 'border border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
                  }`}
                >
                  {mode === 'ALL' ? 'All OI Spurts' : mode}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-400">Live NSE Derivatives (click headers to sort)</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="sticky left-0 z-10 bg-[#0c121e] py-2.5 pr-3">Symbol</th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleOiSort('underlyingValue')}>
                    Spot (₹)<SortIcon active={oiSort.key === 'underlyingValue'} dir={oiSort.dir} />
                  </th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleOiSort('priceChangePct')}>
                    Price Chg %<SortIcon active={oiSort.key === 'priceChangePct'} dir={oiSort.dir} />
                  </th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleOiSort('latestOI')}>
                    Latest OI<SortIcon active={oiSort.key === 'latestOI'} dir={oiSort.dir} />
                  </th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleOiSort('changeInOI')}>
                    Chg in OI<SortIcon active={oiSort.key === 'changeInOI'} dir={oiSort.dir} />
                  </th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleOiSort('oiChangePct')}>
                    OI Spurt %<SortIcon active={oiSort.key === 'oiChangePct'} dir={oiSort.dir} />
                  </th>
                  <th className="cursor-pointer px-2 py-2.5 text-right hover:text-white" onClick={() => toggleOiSort('volume')}>
                    Futures Vol<SortIcon active={oiSort.key === 'volume'} dir={oiSort.dir} />
                  </th>
                  <th className="py-2.5 pl-3 text-right">Interpretation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {filteredOi.map((r) => (
                  <tr key={r.symbol} className="transition hover:bg-slate-900/50">
                    <td className="sticky left-0 z-10 bg-[#0c121e] py-2.5 pr-3">
                      <button onClick={() => onSelectSymbol(r.yahooSymbol)} className="font-bold text-slate-100 hover:text-emerald-300">
                        {r.symbol}
                      </button>
                    </td>
                    <td className="px-2 py-2.5 text-right font-mono-num text-white">{formatNumber(r.underlyingValue, 2)}</td>
                    <td className={`px-2 py-2.5 text-right font-mono-num font-semibold ${pnlColor(r.priceChangePct)}`}>{formatPct(r.priceChangePct)}</td>
                    <td className="px-2 py-2.5 text-right font-mono-num text-slate-300">{formatCompactIN(r.latestOI)}</td>
                    <td className={`px-2 py-2.5 text-right font-mono-num ${pnlColor(r.changeInOI)}`}>
                      {r.changeInOI > 0 ? '+' : ''}
                      {formatCompactIN(r.changeInOI)}
                    </td>
                    <td className={`px-2 py-2.5 text-right font-mono-num font-bold ${pnlColor(r.oiChangePct)}`}>{formatPct(r.oiChangePct)}</td>
                    <td className="px-2 py-2.5 text-right font-mono-num text-slate-400">{formatCompactIN(r.volume)}</td>
                    <td className="py-2.5 pl-3 text-right">
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${
                          r.buildup === 'Long Buildup' || r.buildup === 'Short Covering'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        {r.buildup}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'movers' && data.movers && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-emerald-400">
              <TrendingUp className="h-4 w-4" /> Top NSE Gainers (All Securities)
            </h3>
            <div className="space-y-1.5">
              {data.movers.allGainers.map((m) => (
                <button
                  key={m.symbol}
                  onClick={() => onSelectSymbol(m.yahooSymbol)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-800/70 bg-slate-900/40 px-3 py-2 text-xs hover:border-emerald-500/40"
                >
                  <span className="font-bold text-slate-100">{m.symbol}</span>
                  <div className="flex items-center gap-3 font-mono-num">
                    <span className="text-slate-300">₹{formatNumber(m.ltp, 2)}</span>
                    <span className={`rounded border px-1.5 py-0.5 font-semibold ${pnlBg(m.perChange)}`}>{formatPct(m.perChange)}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-rose-400">
              <TrendingDown className="h-4 w-4" /> Top NSE Losers (All Securities)
            </h3>
            <div className="space-y-1.5">
              {data.movers.allLosers.map((m) => (
                <button
                  key={m.symbol}
                  onClick={() => onSelectSymbol(m.yahooSymbol)}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-800/70 bg-slate-900/40 px-3 py-2 text-xs hover:border-rose-500/40"
                >
                  <span className="font-bold text-slate-100">{m.symbol}</span>
                  <div className="flex items-center gap-3 font-mono-num">
                    <span className="text-slate-300">₹{formatNumber(m.ltp, 2)}</span>
                    <span className={`rounded border px-1.5 py-0.5 font-semibold ${pnlBg(m.perChange)}`}>{formatPct(m.perChange)}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
