'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  BookText,
  CandlestickChart,
  Globe2,
  LayoutDashboard,
  Layers,
  Newspaper,
  Plus,
  Radar,
  Radio,
  Search,
  Star,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { NewsArticle, OverviewResponse, PriceAlert, ProIntelResponse, QuoteItem, SearchResult } from '@/lib/types';
import { formatISTTime, formatNumber, formatPct, pnlColor } from '@/lib/format';
import { ChartStudioTab } from './ChartStudioTab';
import { JournalRiskTab } from './JournalRiskTab';
import { MacroDriversTab } from './MacroDriversTab';
import { NewsToolsTab } from './NewsToolsTab';
import { OptionChainTab } from './OptionChainTab';
import { OverviewTab } from './OverviewTab';
import { ScreenerTab } from './ScreenerTab';
import { TopTickerBar } from './TopTickerBar';

type TabKey = 'overview' | 'charts' | 'macro' | 'options' | 'screener' | 'journal' | 'news';
const VALID_TABS: TabKey[] = ['overview', 'charts', 'macro', 'options', 'screener', 'journal', 'news'];

const TABS: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'overview', label: 'Market Command', icon: LayoutDashboard },
  { key: 'charts', label: 'Chart & Technicals', icon: CandlestickChart },
  { key: 'macro', label: 'Global & Macro', icon: Globe2 },
  { key: 'options', label: 'Option Chain', icon: Layers },
  { key: 'screener', label: 'Screener & OI', icon: Radar },
  { key: 'journal', label: 'Journal & Risk', icon: BookText },
  { key: 'news', label: 'News & Tools', icon: Newspaper },
];

const DEFAULT_WATCHLIST = ['^NSEI', '^NSEBANK', 'RELIANCE.NS', 'HDFCBANK.NS', 'INFY.NS', 'TCS.NS'];

function playAlertBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch {
    // Ignore autoplay restrictions
  }
}

export function TradingTerminal() {
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [activeSymbol, setActiveSymbol] = useState<string>('^NSEI');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [proIntel, setProIntel] = useState<ProIntelResponse | null>(null);
  const [liveQuotes, setLiveQuotes] = useState<Record<string, QuoteItem>>({});
  const [tickFlash, setTickFlash] = useState<Record<string, 'up' | 'down'>>({});
  const [pulseLatencyMs, setPulseLatencyMs] = useState<number | null>(null);
  const [yahooStale, setYahooStale] = useState<boolean>(false);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [breakingNews, setBreakingNews] = useState<NewsArticle[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshIntervalSec, setRefreshIntervalSec] = useState<number>(1);

  // Watchlist & Price Alerts (persisted in localStorage)
  const [watchlist, setWatchlist] = useState<string[]>(DEFAULT_WATCHLIST);
  const [alerts, setAlerts] = useState<PriceAlert[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [alertSym, setAlertSym] = useState('RELIANCE.NS');
  const [alertCond, setAlertCond] = useState<'above' | 'below'>('above');
  const [alertPrice, setAlertPrice] = useState('');
  const [watchAddInput, setWatchAddInput] = useState('');

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);

  const prevPricesRef = useRef<Record<string, number>>({});
  const watchlistRef = useRef<string[]>(DEFAULT_WATCHLIST);
  const alertsRef = useRef<PriceAlert[]>([]);
  const soundRef = useRef<boolean>(true);

  useEffect(() => {
    watchlistRef.current = watchlist;
  }, [watchlist]);
  useEffect(() => {
    alertsRef.current = alerts;
  }, [alerts]);
  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  // Restore URL query params & localStorage once on mount
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get('tab') as TabKey | null;
      const sym = sp.get('symbol');
      if (t && VALID_TABS.includes(t)) setActiveTab(t);
      if (sym) setActiveSymbol(sym);

      const savedWl = localStorage.getItem('ap_watchlist');
      if (savedWl) {
        const parsed = JSON.parse(savedWl);
        if (Array.isArray(parsed) && parsed.length > 0) setWatchlist(parsed);
      }
      const savedAlerts = localStorage.getItem('ap_alerts');
      if (savedAlerts) {
        const parsed = JSON.parse(savedAlerts);
        if (Array.isArray(parsed)) setAlerts(parsed);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Sync URL query params for instant refresh persistence
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', activeTab);
      url.searchParams.set('symbol', activeSymbol);
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore
    }
  }, [activeTab, activeSymbol]);

  useEffect(() => {
    try {
      localStorage.setItem('ap_watchlist', JSON.stringify(watchlist));
    } catch {
      // Ignore
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem('ap_alerts', JSON.stringify(alerts));
    } catch {
      // Ignore
    }
  }, [alerts]);

  const checkAlerts = useCallback((quotesMap: Record<string, QuoteItem>) => {
    const current = alertsRef.current;
    if (!current.length) return;
    let changed = false;
    const updated = current.map((al) => {
      if (al.triggered) return al;
      const q = quotesMap[al.symbol];
      if (!q || q.price == null) return al;
      const hit =
        (al.condition === 'above' && q.price >= al.targetPrice) ||
        (al.condition === 'below' && q.price <= al.targetPrice);
      if (hit) {
        changed = true;
        if (soundRef.current) playAlertBeep();
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification(`ArthaPulse Alert: ${al.symbol}`, {
              body: `${al.symbol} crossed ${al.condition} ${al.targetPrice} (LTP: ${q.price})`,
            });
          } catch {
            // Ignore
          }
        }
        return { ...al, triggered: true, triggeredAt: new Date().toISOString(), lastPrice: q.price };
      }
      return al;
    });
    if (changed) setAlerts(updated);
  }, []);

  const applyPulsePayload = useCallback(
    (res: {
      fetchedAt: string;
      latencyMs: number;
      indiaBenchmarks: QuoteItem[];
      macroTicks: QuoteItem[];
      watchlistQuotes: QuoteItem[];
      nseStatus: OverviewResponse['nseStatus'];
      feedHealth: { yahooStale: boolean };
    }) => {
      setPulseLatencyMs(res.latencyMs);
      setYahooStale(res.feedHealth.yahooStale);

      const nextMap: Record<string, QuoteItem> = {};
      const flashes: Record<string, 'up' | 'down'> = {};
      const allIncoming = [...res.indiaBenchmarks, ...res.macroTicks, ...res.watchlistQuotes];

      for (const q of allIncoming) {
        if (q.price == null) continue;
        nextMap[q.symbol] = q;
        const prev = prevPricesRef.current[q.symbol];
        if (prev !== undefined && prev !== q.price) {
          flashes[q.symbol] = q.price > prev ? 'up' : 'down';
        }
        prevPricesRef.current[q.symbol] = q.price;
      }

      setLiveQuotes((old) => ({ ...old, ...nextMap }));
      if (Object.keys(flashes).length > 0) {
        setTickFlash(flashes);
        setTimeout(() => setTickFlash({}), 600);
      }

      setOverview((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          fetchedAt: res.fetchedAt,
          nseStatus: res.nseStatus ?? prev.nseStatus,
          indiaBenchmarks: prev.indiaBenchmarks.map((b) => {
            const live = nextMap[b.symbol];
            return live ? { ...b, ...live, sparkline: b.sparkline } : b;
          }),
        };
      });

      checkAlerts(nextMap);
    },
    [checkAlerts]
  );

  const loadPulse = useCallback(
    async (forceFresh = false) => {
      try {
        const res = await api.getPulse(watchlistRef.current, forceFresh);
        applyPulsePayload(res);
      } catch {
        // Silent retry on next tick
      }
    },
    [applyPulsePayload]
  );

  const loadOverview = useCallback(async (forceBust = false) => {
    try {
      setIsRefreshing(true);
      if (forceBust) {
        await api.refreshAll().catch(() => {});
      }
      const [res, intel] = await Promise.all([
        api.getOverview(forceBust),
        api.getProIntel().catch(() => null),
      ]);
      setOverview(res);
      if (intel) setProIntel(intel);
      setError(null);
      if (res.latencyMs != null) setPulseLatencyMs((cur) => cur ?? res.latencyMs ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to ArthaPulse API');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOverview(false);
  }, [loadOverview]);

  // 1-second persistent SSE stream when refreshIntervalSec === 1
  const wlKey = watchlist.join(',');
  useEffect(() => {
    if (refreshIntervalSec !== 1) {
      setSseConnected(false);
      if (!refreshIntervalSec) return;
      const id = setInterval(() => loadPulse(false), refreshIntervalSec * 1000);
      return () => clearInterval(id);
    }

    const url = `/api/stream${wlKey ? `?symbols=${encodeURIComponent(wlKey)}` : ''}`;
    const es = new EventSource(url);
    es.onopen = () => setSseConnected(true);
    es.onerror = () => setSseConnected(false);

    es.addEventListener('tick', (ev) => {
      try {
        applyPulsePayload(JSON.parse((ev as MessageEvent).data));
      } catch {
        // Ignore malformed frame
      }
    });

    es.addEventListener('news_init', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as { latest: NewsArticle[] };
        if (payload.latest?.length) setBreakingNews(payload.latest.slice(0, 4));
      } catch {
        // Ignore
      }
    });

    es.addEventListener('news_breaking', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as { articles: NewsArticle[] };
        if (payload.articles?.length) {
          if (soundRef.current) playAlertBeep();
          setBreakingNews((prev) => [...payload.articles, ...prev].slice(0, 6));
        }
      } catch {
        // Ignore
      }
    });

    return () => {
      setSseConnected(false);
      es.close();
    };
  }, [refreshIntervalSec, wlKey, applyPulsePayload, loadPulse]);

  // Slow heavy Overview loop (breadth, FII/DII, 139 sectoral indices, movers) every 25s
  useEffect(() => {
    if (!refreshIntervalSec) return;
    const id = setInterval(() => loadOverview(false), 25_000);
    return () => clearInterval(id);
  }, [refreshIntervalSec, loadOverview]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!searchOpen) return;
    const timer = setTimeout(() => {
      api
        .searchSymbols(searchQuery)
        .then((res) => setSearchResults(res.results))
        .catch(() => {});
    }, 180);
    return () => clearTimeout(timer);
  }, [searchOpen, searchQuery]);

  const handleSelectSymbol = (sym: string) => {
    setActiveSymbol(sym);
    setActiveTab('charts');
    setSearchOpen(false);
  };

  const toggleWatchlist = (sym: string) => {
    setWatchlist((prev) => (prev.includes(sym) ? prev.filter((x) => x !== sym) : [...prev, sym]));
    setTimeout(() => loadPulse(false), 100);
  };

  const addWatchSymbolManual = (e: React.FormEvent) => {
    e.preventDefault();
    let s = watchAddInput.trim().toUpperCase();
    if (!s) return;
    if (!s.includes('.') && !s.startsWith('^') && !s.includes('=') && !s.includes('-')) {
      s = `${s}.NS`;
    }
    if (!watchlist.includes(s)) {
      setWatchlist((prev) => [...prev, s]);
      setTimeout(() => loadPulse(false), 100);
    }
    setWatchAddInput('');
  };

  const addPriceAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(alertPrice);
    if (!alertSym.trim() || !target || Number.isNaN(target)) return;
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    let s = alertSym.trim().toUpperCase();
    if (!s.includes('.') && !s.startsWith('^') && !s.includes('=')) s = `${s}.NS`;
    if (!watchlist.includes(s)) setWatchlist((prev) => [...prev, s]);
    setAlerts((prev) => [
      { id: `${Date.now()}`, symbol: s, condition: alertCond, targetPrice: target, triggered: false },
      ...prev,
    ]);
    setAlertPrice('');
    setTimeout(() => loadPulse(false), 100);
  };

  const triggeredCount = alerts.filter((a) => a.triggered).length;

  return (
    <div className="min-h-screen bg-[#06090f] text-slate-100">
      <TopTickerBar
        overview={overview}
        liveQuotes={liveQuotes}
        pulseLatencyMs={pulseLatencyMs}
        yahooStale={yahooStale}
        sseConnected={sseConnected}
        refreshIntervalSec={refreshIntervalSec}
        onChangeRefreshInterval={setRefreshIntervalSec}
        onManualRefresh={() => {
          loadPulse(true);
          loadOverview(true);
        }}
        isRefreshing={isRefreshing}
        onSelectSymbol={handleSelectSymbol}
        onOpenSearch={() => setSearchOpen(true)}
        watchlistCount={watchlist.length}
        triggeredAlertCount={triggeredCount}
        onToggleWatchlist={() => setDrawerOpen((v) => !v)}
      />

      <nav className="border-b border-slate-800/80 bg-[#080c16]">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-4 overflow-x-auto px-4">
          <div className="flex items-center gap-1 py-2">
            {TABS.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  onClick={() => setActiveTab(key)}
                  className={`flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/35'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          {overview?.fetchedAt && (
            <div className="hidden shrink-0 items-center gap-2 text-[11px] text-slate-500 lg:flex">
              <span>
                Last Tick: <span className="font-mono-num text-slate-300">{formatISTTime(overview.fetchedAt)} IST</span>
              </span>
              {overview.feedHealth && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    overview.feedHealth.nseStale
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  NSE {overview.feedHealth.nseStale ? 'SWR' : 'LIVE'}
                </span>
              )}
            </div>
          )}
        </div>
      </nav>

      {/* Triggered Alert Banner */}
      {triggeredCount > 0 && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-amber-400" />
              <strong>{triggeredCount} Price Alert(s) Hit!</strong>
              <button
                onClick={() => setDrawerOpen(true)}
                className="underline hover:text-white"
              >
                View Watchlist & Alerts
              </button>
            </div>
            <button
              onClick={() => setAlerts((prev) => prev.filter((a) => !a.triggered))}
              className="rounded bg-amber-500/20 px-2 py-0.5 font-semibold hover:bg-amber-500/30"
            >
              Clear Triggered
            </button>
          </div>
        </div>
      )}

      {/* Live Breaking News Flash Wire */}
      {breakingNews.length > 0 && (
        <div className="border-b border-sky-500/20 bg-sky-500/[0.06] px-4 py-1.5 text-xs">
          <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2 overflow-hidden">
              <span className="flex shrink-0 items-center gap-1 rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-rose-300">
                <Radio className="h-3 w-3 animate-pulse" /> Wire
              </span>
              <a
                href={breakingNews[0].link}
                target="_blank"
                rel="noopener noreferrer"
                className="truncate font-medium text-slate-100 hover:text-sky-300"
              >
                <span className="mr-1.5 text-[11px] font-semibold text-sky-300">[{breakingNews[0].source}]</span>
                {breakingNews[0].title}
              </a>
            </div>
            <button
              onClick={() => setActiveTab('news')}
              className="shrink-0 text-[11px] font-semibold text-sky-300 hover:text-white"
            >
              All 10 Feeds →
            </button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1600px] px-4 py-5">
        {error && (
          <div className="mb-4 flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <span>Live data warning: {error}</span>
            <button
              onClick={() => loadOverview(true)}
              className="rounded bg-rose-500/20 px-2.5 py-1 font-semibold hover:bg-rose-500/30"
            >
              Retry
            </button>
          </div>
        )}

        {activeTab === 'overview' && (
          loading && !overview ? (
            <div className="flex h-80 flex-col items-center justify-center gap-2 text-sm text-slate-400">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
              <span>Connecting to NSE India & Global Macro Feeds...</span>
            </div>
          ) : overview ? (
            <OverviewTab
              data={overview}
              proIntel={proIntel}
              tickFlash={tickFlash}
              onSelectSymbol={handleSelectSymbol}
              onOpenOptionChain={() => setActiveTab('options')}
              onOpenMacro={() => setActiveTab('macro')}
            />
          ) : null
        )}

        {activeTab === 'charts' && (
          <ChartStudioTab
            symbol={activeSymbol}
            onChangeSymbol={setActiveSymbol}
            watchlist={watchlist}
            onToggleWatchlist={toggleWatchlist}
          />
        )}

        {activeTab === 'macro' && <MacroDriversTab onSelectSymbol={handleSelectSymbol} />}

        {activeTab === 'options' && <OptionChainTab />}

        {activeTab === 'screener' && <ScreenerTab onSelectSymbol={handleSelectSymbol} />}

        {activeTab === 'journal' && <JournalRiskTab />}

        {activeTab === 'news' && <NewsToolsTab />}
      </main>

      <footer className="mt-8 border-t border-slate-800/70 bg-[#05080f] py-4 text-center text-[11px] text-slate-500">
        ArthaPulse Terminal — Low-Latency SWR Pulse ({refreshIntervalSec || 'Manual'}s) | Live NSE India, Yahoo Finance & Indian RSS Wires.
      </footer>

      {/* Live Watchlist & Price Alerts Slide-Over Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]" onClick={() => setDrawerOpen(false)}>
          <aside
            className="flex h-full w-full max-w-sm flex-col border-l border-slate-800 bg-[#090e19] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Live Watchlist & Alerts</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSoundEnabled((v) => !v)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  title="Toggle alert chime sound"
                >
                  {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4" />}
                </button>
                <button onClick={() => setDrawerOpen(false)} className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <form onSubmit={addWatchSymbolManual} className="mb-3 flex gap-1.5">
              <input
                type="text"
                value={watchAddInput}
                onChange={(e) => setWatchAddInput(e.target.value)}
                placeholder="Add NSE ticker e.g. SBIN, ITC..."
                className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none"
              />
              <button
                type="submit"
                className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </form>

            <div className="flex-1 space-y-1.5 overflow-y-auto pr-1">
              {watchlist.map((sym) => {
                const q = liveQuotes[sym];
                const flash = tickFlash[sym];
                return (
                  <div
                    key={sym}
                    className={`flex items-center justify-between rounded-lg border border-slate-800/80 bg-slate-900/50 px-3 py-2 text-xs transition ${
                      flash === 'up' ? 'tick-up' : flash === 'down' ? 'tick-down' : ''
                    }`}
                  >
                    <button
                      onClick={() => {
                        handleSelectSymbol(sym);
                        setDrawerOpen(false);
                      }}
                      className="text-left hover:text-emerald-300"
                    >
                      <div className="font-bold text-slate-100">{sym.replace('.NS', '')}</div>
                      <div className="text-[10px] text-slate-500">{sym}</div>
                    </button>
                    <div className="flex items-center gap-2.5">
                      <div className="text-right font-mono-num">
                        <div className="font-semibold text-white">
                          {q?.price != null ? formatNumber(q.price, 2) : '—'}
                        </div>
                        <div className={`text-[10px] font-semibold ${pnlColor(q?.changePercent)}`}>
                          {formatPct(q?.changePercent)}
                        </div>
                      </div>
                      <button
                        onClick={() => toggleWatchlist(sym)}
                        className="text-slate-600 hover:text-rose-400"
                        title="Remove from watchlist"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Price Alerts Section */}
            <div className="mt-4 border-t border-slate-800 pt-3">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Bell className="h-3.5 w-3.5 text-amber-400" />
                <span>Price Alerts (Browser + Chime)</span>
              </div>
              <form onSubmit={addPriceAlert} className="mb-2 grid grid-cols-12 gap-1.5 text-xs">
                <input
                  type="text"
                  value={alertSym}
                  onChange={(e) => setAlertSym(e.target.value)}
                  placeholder="SYMBOL"
                  className="col-span-5 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-white outline-none"
                />
                <select
                  value={alertCond}
                  onChange={(e) => setAlertCond(e.target.value as 'above' | 'below')}
                  className="col-span-3 rounded border border-slate-700 bg-slate-900 px-1 py-1 text-white outline-none"
                >
                  <option value="above">≥</option>
                  <option value="below">≤</option>
                </select>
                <input
                  type="number"
                  step="any"
                  value={alertPrice}
                  onChange={(e) => setAlertPrice(e.target.value)}
                  placeholder="Price"
                  className="col-span-4 rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono-num text-white outline-none"
                />
                <button
                  type="submit"
                  className="col-span-12 rounded bg-amber-500/20 py-1 font-semibold text-amber-300 ring-1 ring-amber-500/40 hover:bg-amber-500/30"
                >
                  Set Alert
                </button>
              </form>
              <div className="max-h-36 space-y-1 overflow-y-auto text-[11px]">
                {alerts.map((al) => (
                  <div
                    key={al.id}
                    className={`flex items-center justify-between rounded border px-2 py-1.5 ${
                      al.triggered
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                        : 'border-slate-800 bg-slate-900/50 text-slate-300'
                    }`}
                  >
                    <span className="font-mono-num">
                      {al.symbol.replace('.NS', '')} {al.condition === 'above' ? '≥' : '≤'} {al.targetPrice}
                      {al.triggered && <strong className="ml-1 text-emerald-300">HIT</strong>}
                    </span>
                    <button
                      onClick={() => setAlerts((prev) => prev.filter((x) => x.id !== al.id))}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                {!alerts.length && <div className="text-center text-slate-500">No alerts set yet.</div>}
              </div>
            </div>
          </aside>
        </div>
      )}

      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-20 backdrop-blur-sm"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-700 bg-[#0b111e] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
              <Search className="h-4 w-4 text-emerald-400" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Type Indian stock (RELIANCE, TCS, ZOMATO), Index (^NSEI), or Global (BZ=F)..."
                className="w-full bg-transparent text-sm text-white placeholder-slate-500 outline-none"
              />
              <button onClick={() => setSearchOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-2 max-h-80 overflow-y-auto">
              {searchResults.map((res) => (
                <button
                  key={res.symbol}
                  onClick={() => handleSelectSymbol(res.symbol)}
                  className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs transition hover:bg-slate-800/80"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{res.symbol}</span>
                      {res.isIndian && (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          INDIA
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">{res.name}</div>
                  </div>
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
                    {res.exchange}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
