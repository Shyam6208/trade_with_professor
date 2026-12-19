'use client';

import React, { useEffect, useState } from 'react';
import { Activity, Bell, RefreshCw, Search, Star, Terminal } from 'lucide-react';
import type { OverviewResponse, QuoteItem } from '@/lib/types';
import { formatNumber, formatPct, pnlColor } from '@/lib/format';

interface TopTickerBarProps {
  overview: OverviewResponse | null;
  liveQuotes: Record<string, QuoteItem>;
  pulseLatencyMs: number | null;
  yahooStale: boolean;
  sseConnected: boolean;
  refreshIntervalSec: number;
  onChangeRefreshInterval: (sec: number) => void;
  onManualRefresh: () => void;
  isRefreshing: boolean;
  onSelectSymbol: (symbol: string) => void;
  onOpenSearch: () => void;
  watchlistCount: number;
  triggeredAlertCount: number;
  onToggleWatchlist: () => void;
}

export const TopTickerBar: React.FC<TopTickerBarProps> = ({
  overview,
  liveQuotes,
  pulseLatencyMs,
  yahooStale,
  sseConnected,
  refreshIntervalSec,
  onChangeRefreshInterval,
  onManualRefresh,
  isRefreshing,
  onSelectSymbol,
  onOpenSearch,
  watchlistCount,
  triggeredAlertCount,
  onToggleWatchlist,
}) => {
  const [istClock, setIstClock] = useState<string>('');

  useEffect(() => {
    const updateClock = () => {
      setIstClock(
        new Date().toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        })
      );
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, []);

  const capStatus = overview?.nseStatus?.capitalMarket?.status || 'Unknown';
  const isMarketOpen = capStatus.toLowerCase() === 'open';
  const gift = overview?.nseStatus?.giftNifty;

  const tickerItems: { label: string; symbol: string; value: string; pct: number | null }[] = [];

  if (overview) {
    for (const q0 of overview.indiaBenchmarks) {
      const q = liveQuotes[q0.symbol] ?? q0;
      if (q.price !== null) {
        tickerItems.push({
          label: q.short,
          symbol: q.symbol,
          value: formatNumber(q.price, 2),
          pct: q.changePercent,
        });
      }
    }
    if (gift?.lastPrice) {
      tickerItems.push({
        label: 'GIFT NIFTY',
        symbol: '^NSEI',
        value: formatNumber(gift.lastPrice, 1),
        pct: gift.perChange ?? null,
      });
    }
    const macroPicks = [
      ...overview.forex.filter((x) => x.symbol === 'INR=X' || x.symbol === 'DX-Y.NYB'),
      ...overview.commodities.filter((x) => x.symbol === 'BZ=F' || x.symbol === 'GC=F'),
      ...overview.yieldsCrypto.filter((x) => x.symbol === '^TNX'),
      ...overview.globalIndices.filter((x) => x.symbol === '^GSPC' || x.symbol === '^IXIC'),
    ];
    for (const q0 of macroPicks) {
      const q = liveQuotes[q0.symbol] ?? q0;
      if (q.price !== null) {
        const val =
          q.symbol === 'INR=X'
            ? `₹${formatNumber(q.price, 2)}`
            : q.symbol === '^TNX'
              ? `${formatNumber(q.price, 2)}%`
              : q.symbol === 'BZ=F' || q.symbol === 'GC=F'
                ? `$${formatNumber(q.price, 2)}`
                : formatNumber(q.price, 2);
        tickerItems.push({
          label: q.short,
          symbol: q.symbol,
          value: val,
          pct: q.changePercent,
        });
      }
    }
  }

  const doubledTickers = tickerItems.length > 0 ? [...tickerItems, ...tickerItems] : [];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#070b13]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
            <Terminal className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white">ArthaPulse</span>
              <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                India Live
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Indian Markets, Derivatives & Global Macro Intelligence</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={onOpenSearch}
            className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/80 px-3 py-1.5 text-xs text-slate-300 transition hover:border-emerald-500/50 hover:text-white"
          >
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <span>Search NSE Stock / Index / Global...</span>
            <kbd className="hidden rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400 sm:inline">/</kbd>
          </button>

          <button
            onClick={onToggleWatchlist}
            className={`relative flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              triggeredAlertCount > 0
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                : 'border-slate-700/80 bg-slate-900/80 text-slate-200 hover:border-amber-500/40'
            }`}
            title="Open live Watchlist & Price Alerts"
          >
            {triggeredAlertCount > 0 ? (
              <Bell className="h-3.5 w-3.5 animate-bounce text-amber-400" />
            ) : (
              <Star className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span className="hidden sm:inline">Watchlist</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[10px] text-slate-300">
              {watchlistCount}
            </span>
            {triggeredAlertCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                {triggeredAlertCount}
              </span>
            )}
          </button>

          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                isMarketOpen ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
              }`}
            />
            <span className="font-medium text-slate-200">NSE {capStatus.toUpperCase()}</span>
            <span className="text-slate-600">|</span>
            <span className="font-mono-num text-slate-300">{istClock || '--:--:--'} IST</span>
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-1 text-xs">
            <Activity className={`ml-1.5 h-3.5 w-3.5 ${sseConnected && !yahooStale ? 'animate-pulse text-emerald-400' : yahooStale ? 'text-amber-400' : 'text-sky-400'}`} />
            <span
              className={`hidden px-1 font-mono-num text-[10px] font-semibold md:inline ${
                yahooStale ? 'text-amber-300' : 'text-emerald-300'
              }`}
              title={sseConnected ? '1s Server-Sent Events persistent stream connected' : 'Polling mode'}
            >
              {sseConnected ? (yahooStale ? 'SSE SWR' : 'SSE LIVE') : 'POLL'}
              {pulseLatencyMs != null ? ` ${pulseLatencyMs}ms` : ''}
            </span>
            <select
              value={refreshIntervalSec}
              onChange={(e) => onChangeRefreshInterval(Number(e.target.value))}
              className="cursor-pointer bg-transparent pr-1 text-xs text-slate-300 outline-none"
              title="Live feed speed"
            >
              <option value={1} className="bg-slate-900">1s SSE Stream</option>
              <option value={2} className="bg-slate-900">2s Poll</option>
              <option value={5} className="bg-slate-900">5s Poll</option>
              <option value={15} className="bg-slate-900">15s</option>
              <option value={0} className="bg-slate-900">Manual</option>
            </select>
            <button
              onClick={onManualRefresh}
              disabled={isRefreshing}
              className="flex items-center gap-1 rounded bg-slate-800 px-2 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-50"
              title="Force fetch fresh data from NSE & Yahoo Finance"
            >
              <RefreshCw className={`h-3 w-3 ${isRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
              <span className="hidden sm:inline">Sync</span>
            </button>
          </div>
        </div>
      </div>

      {doubledTickers.length > 0 && (
        <div className="overflow-hidden border-t border-slate-800/70 bg-[#05080f] py-1.5">
          <div className="ticker-animate flex w-max items-center gap-6 px-4">
            {doubledTickers.map((item, idx) => (
              <button
                key={`${item.label}-${idx}`}
                onClick={() => onSelectSymbol(item.symbol)}
                className="flex items-center gap-2 text-xs transition hover:opacity-80"
              >
                <span className="font-semibold text-slate-400">{item.label}</span>
                <span className="font-mono-num font-semibold text-slate-100">{item.value}</span>
                <span className={`font-mono-num font-medium ${pnlColor(item.pct)}`}>
                  {formatPct(item.pct)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
};
