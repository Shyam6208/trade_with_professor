'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ColorType,
  CrosshairMode,
  LineStyle,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type Time,
} from 'lightweight-charts';
import { Activity, BookOpen, Compass, RefreshCw, Search, SlidersHorizontal, Star, Zap } from 'lucide-react';
import { api } from '@/lib/api';
import type { CandlePoint, ChartResponse, MtfResponse, SearchResult } from '@/lib/types';
import { formatCompactIN, formatNumber, formatPct, formatPrice, pnlBg, pnlColor } from '@/lib/format';

interface ChartStudioTabProps {
  symbol: string;
  onChangeSymbol: (symbol: string) => void;
  watchlist: string[];
  onToggleWatchlist: (symbol: string) => void;
}

const TIMEFRAMES: { label: string; interval: string; range: string }[] = [
  { label: '5m', interval: '5m', range: '5d' },
  { label: '15m', interval: '15m', range: '5d' },
  { label: '1H', interval: '1h', range: '1mo' },
  { label: '1D', interval: '1d', range: '6mo' },
  { label: '1D (1Y)', interval: '1d', range: '1y' },
  { label: '1W', interval: '1wk', range: '2y' },
];

const QUICK_SYMBOLS = [
  { label: 'NIFTY 50', sym: '^NSEI' },
  { label: 'BANK NIFTY', sym: '^NSEBANK' },
  { label: 'SENSEX', sym: '^BSESN' },
  { label: 'RELIANCE', sym: 'RELIANCE.NS' },
  { label: 'HDFCBANK', sym: 'HDFCBANK.NS' },
  { label: 'TCS', sym: 'TCS.NS' },
  { label: 'INFY', sym: 'INFY.NS' },
  { label: 'SBIN', sym: 'SBIN.NS' },
  { label: 'USD/INR', sym: 'INR=X' },
  { label: 'BRENT', sym: 'BZ=F' },
  { label: 'US 10Y', sym: '^TNX' },
];

export const ChartStudioTab: React.FC<ChartStudioTabProps> = ({
  symbol,
  onChangeSymbol,
  watchlist,
  onToggleWatchlist,
}) => {
  const [tfIdx, setTfIdx] = useState<number>(1);
  const [data, setData] = useState<ChartResponse | null>(null);
  const [mtf, setMtf] = useState<MtfResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [livePollSec, setLivePollSec] = useState<number>(5);
  const [hoverCandle, setHoverCandle] = useState<CandlePoint | null>(null);

  const [showEma20, setShowEma20] = useState(true);
  const [showEma50, setShowEma50] = useState(true);
  const [showEma200, setShowEma200] = useState(false);
  const [showBB, setShowBB] = useState(false);
  const [showVwap, setShowVwap] = useState(true);
  const [showCprLines, setShowCprLines] = useState(true);
  const [subPane, setSubPane] = useState<'rsi' | 'macd'>('rsi');
  const [pivotMode, setPivotMode] = useState<'standard' | 'camarilla'>('standard');

  const [searchQ, setSearchQ] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  const mainChartRef = useRef<HTMLDivElement | null>(null);
  const subChartRef = useRef<HTMLDivElement | null>(null);

  const chartApiRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const overlaySeriesRef = useRef<Record<string, ISeriesApi<'Line'>>>({});
  const cprLinesRef = useRef<IPriceLine[]>([]);
  const candleMapRef = useRef<Map<number, CandlePoint>>(new Map());
  const mountedKeyRef = useRef<string>('');

  const tf = TIMEFRAMES[tfIdx];
  const chartKey = `${symbol}|${tf.interval}|${tf.range}`;

  const fetchChart = useCallback(
    async (isBackground = false, forceFresh = false) => {
      if (!isBackground) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await api.getChart(symbol, tf.interval, tf.range, forceFresh);
        setData(res);
        setError(null);
      } catch (err) {
        if (!isBackground) {
          setError(err instanceof Error ? err.message : 'Failed to load chart');
        }
      } finally {
        if (!isBackground) setLoading(false);
      }
    },
    [symbol, tf.interval, tf.range]
  );

  useEffect(() => {
    fetchChart(false, false);
  }, [fetchChart]);

  useEffect(() => {
    let active = true;
    api
      .getMtf(symbol)
      .then((res) => {
        if (active) setMtf(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [symbol]);

  useEffect(() => {
    if (!livePollSec) return;
    const id = setInterval(() => {
      fetchChart(true, false);
    }, livePollSec * 1000);
    return () => clearInterval(id);
  }, [livePollSec, fetchChart]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (!searchOpen && !searchQ.trim()) return;
      api
        .searchSymbols(searchQ)
        .then((res) => setSearchResults(res.results))
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [searchQ, searchOpen]);

  useEffect(() => {
    if (!data || !mainChartRef.current) return;
    if (data.symbol !== symbol || data.interval !== tf.interval) return;
    const candles = data.analysis.candles;
    if (!candles.length) return;

    const cMap = new Map<number, CandlePoint>();
    for (const c of candles) cMap.set(c.time, c);
    candleMapRef.current = cMap;

    const istTimeFormatter = (ts: number) =>
      new Date(ts * 1000).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        ...(data.isIntraday ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
      });

    const needRebuild = mountedKeyRef.current !== chartKey || !chartApiRef.current;

    if (needRebuild) {
      if (chartApiRef.current) {
        chartApiRef.current.remove();
        chartApiRef.current = null;
      }
      cprLinesRef.current = [];
      overlaySeriesRef.current = {};

      const chart = createChart(mainChartRef.current, {
        layout: {
          background: { type: ColorType.Solid, color: '#090e18' },
          textColor: '#94a3b8',
          fontFamily: 'JetBrains Mono, monospace',
          fontSize: 11,
        },
        grid: {
          vertLines: { color: 'rgba(30, 41, 59, 0.5)' },
          horzLines: { color: 'rgba(30, 41, 59, 0.5)' },
        },
        crosshair: { mode: CrosshairMode.Normal },
        rightPriceScale: { borderColor: '#1e293b' },
        timeScale: {
          borderColor: '#1e293b',
          timeVisible: data.isIntraday,
          secondsVisible: false,
        },
        localization: {
          timeFormatter: (time: Time) => (typeof time === 'number' ? istTimeFormatter(time) : String(time)),
        },
        width: mainChartRef.current.clientWidth,
        height: 410,
      });

      const candleSeries = chart.addCandlestickSeries({
        upColor: '#10b981',
        downColor: '#f43f5e',
        borderVisible: false,
        wickUpColor: '#10b981',
        wickDownColor: '#f43f5e',
      });

      const volSeries = chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: '',
      });
      volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });

      overlaySeriesRef.current = {
        ema20: chart.addLineSeries({ color: '#38bdf8', lineWidth: 2, priceLineVisible: false, lastValueVisible: true }),
        ema50: chart.addLineSeries({ color: '#f59e0b', lineWidth: 2, priceLineVisible: false, lastValueVisible: true }),
        ema200: chart.addLineSeries({ color: '#c084fc', lineWidth: 2, priceLineVisible: false, lastValueVisible: true }),
        bbUpper: chart.addLineSeries({
          color: 'rgba(148, 163, 184, 0.55)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: false,
        }),
        bbLower: chart.addLineSeries({
          color: 'rgba(148, 163, 184, 0.55)',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          priceLineVisible: false,
          lastValueVisible: false,
        }),
        vwap: chart.addLineSeries({ color: '#f472b6', lineWidth: 2, priceLineVisible: false, lastValueVisible: true }),
      };

      chart.subscribeCrosshairMove((param) => {
        if (!param.time || typeof param.time !== 'number') {
          setHoverCandle(null);
          return;
        }
        const hit = candleMapRef.current.get(param.time);
        setHoverCandle(hit ?? null);
      });

      chartApiRef.current = chart;
      candleSeriesRef.current = candleSeries;
      volSeriesRef.current = volSeries;
      mountedKeyRef.current = chartKey;
    }

    const candleSeries = candleSeriesRef.current!;
    candleSeries.setData(
      candles.map((c) => ({ time: c.time as Time, open: c.open, high: c.high, low: c.low, close: c.close }))
    );

    const hasVol = candles.some((c) => c.volume > 0);
    if (volSeriesRef.current) {
      volSeriesRef.current.setData(
        hasVol
          ? candles.map((c) => ({
              time: c.time as Time,
              value: c.volume,
              color: c.close >= c.open ? 'rgba(16, 185, 129, 0.28)' : 'rgba(244, 63, 94, 0.28)',
            }))
          : []
      );
    }

    for (const [k, s] of Object.entries(overlaySeriesRef.current)) {
      const pts = data.analysis.overlays[k] ?? [];
      s.setData(pts.map((p) => ({ time: p.time as Time, value: p.value })));
    }

    if (needRebuild && chartApiRef.current) {
      chartApiRef.current.timeScale().fitContent();
    }
  }, [data, symbol, tf.interval, chartKey]);

  useEffect(() => {
    const ov = overlaySeriesRef.current;
    if (ov.ema20) ov.ema20.applyOptions({ visible: showEma20 });
    if (ov.ema50) ov.ema50.applyOptions({ visible: showEma50 });
    if (ov.ema200) ov.ema200.applyOptions({ visible: showEma200 });
    if (ov.bbUpper) ov.bbUpper.applyOptions({ visible: showBB });
    if (ov.bbLower) ov.bbLower.applyOptions({ visible: showBB });
    if (ov.vwap) ov.vwap.applyOptions({ visible: Boolean(showVwap && data?.isIntraday) });
  }, [showEma20, showEma50, showEma200, showBB, showVwap, data?.isIntraday, data]);

  useEffect(() => {
    const series = candleSeriesRef.current;
    if (!series) return;
    for (const pl of cprLinesRef.current) {
      try {
        series.removePriceLine(pl);
      } catch {
        // Ignore
      }
    }
    cprLinesRef.current = [];
    if (showCprLines && data?.analysis.pivots) {
      const { cpr, standard } = data.analysis.pivots;
      const defs: [number, string, string][] = [
        [cpr.tc, '#fbbf24', 'CPR TC'],
        [cpr.bc, '#fbbf24', 'CPR BC'],
        [standard.r1, '#fb7185', 'R1'],
        [standard.s1, '#34d399', 'S1'],
      ];
      if (data.sessionLevels?.pdh) defs.push([data.sessionLevels.pdh, '#f97316', 'PDH']);
      if (data.sessionLevels?.pdl) defs.push([data.sessionLevels.pdl, '#06b6d4', 'PDL']);
      if (data.sessionLevels?.orbHigh) defs.push([data.sessionLevels.orbHigh, '#22c55e', 'ORB H']);
      if (data.sessionLevels?.orbLow) defs.push([data.sessionLevels.orbLow, '#ef4444', 'ORB L']);
      cprLinesRef.current = defs.map(([price, color, title]) =>
        series.createPriceLine({
          price,
          color,
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title,
        })
      );
    }
  }, [showCprLines, data?.analysis.pivots, data?.sessionLevels, data?.symbol]);

  useEffect(() => {
    const el = mainChartRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (chartApiRef.current && mainChartRef.current) {
        chartApiRef.current.applyOptions({ width: mainChartRef.current.clientWidth });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (chartApiRef.current) {
        chartApiRef.current.remove();
        chartApiRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!data || !subChartRef.current) return;
    const istTimeFormatter = (ts: number) =>
      new Date(ts * 1000).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        ...(data.isIntraday ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
      });

    const subChart = createChart(subChartRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#090e18' },
        textColor: '#94a3b8',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(30, 41, 59, 0.4)' },
        horzLines: { color: 'rgba(30, 41, 59, 0.4)' },
      },
      rightPriceScale: { borderColor: '#1e293b' },
      timeScale: { borderColor: '#1e293b', timeVisible: data.isIntraday },
      localization: {
        timeFormatter: (time: Time) => (typeof time === 'number' ? istTimeFormatter(time) : String(time)),
      },
      width: subChartRef.current.clientWidth,
      height: 150,
    });

    if (subPane === 'rsi') {
      const rsiPts = data.analysis.oscillators.rsi14 || [];
      const rsiSeries = subChart.addLineSeries({ color: '#a78bfa', lineWidth: 2, priceLineVisible: false });
      rsiSeries.setData(rsiPts.map((p) => ({ time: p.time as Time, value: p.value })));
      rsiSeries.createPriceLine({ price: 70, color: 'rgba(244, 63, 94, 0.5)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OB 70' });
      rsiSeries.createPriceLine({ price: 30, color: 'rgba(16, 185, 129, 0.5)', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: 'OS 30' });
    } else {
      const histPts = data.analysis.oscillators.macdHist || [];
      const macdPts = data.analysis.oscillators.macd || [];
      const sigPts = data.analysis.oscillators.macdSignal || [];
      const histSeries = subChart.addHistogramSeries({ priceLineVisible: false });
      histSeries.setData(
        histPts.map((p) => ({
          time: p.time as Time,
          value: p.value,
          color: p.value >= 0 ? 'rgba(16, 185, 129, 0.6)' : 'rgba(244, 63, 94, 0.6)',
        }))
      );
      const macdLine = subChart.addLineSeries({ color: '#38bdf8', lineWidth: 2, priceLineVisible: false });
      macdLine.setData(macdPts.map((p) => ({ time: p.time as Time, value: p.value })));
      const sigLine = subChart.addLineSeries({ color: '#f59e0b', lineWidth: 2, priceLineVisible: false });
      sigLine.setData(sigPts.map((p) => ({ time: p.time as Time, value: p.value })));
    }
    subChart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (subChartRef.current) subChart.applyOptions({ width: subChartRef.current.clientWidth });
    });
    ro.observe(subChartRef.current);

    return () => {
      ro.disconnect();
      subChart.remove();
    };
  }, [data, subPane]);

  const quote = data?.quote;
  const summary = data?.analysis.summary;
  const pivots = data?.analysis.pivots;
  const depth = data?.nseDepth;
  const isWatched = watchlist.includes(symbol);

  const legendBar =
    hoverCandle ?? (data?.analysis.candles.length ? data.analysis.candles[data.analysis.candles.length - 1] : null);
  const legendChgPct =
    legendBar && legendBar.open ? ((legendBar.close - legendBar.open) / legendBar.open) * 100 : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0c121e] p-3">
        <div className="relative w-full max-w-sm">
          <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQ}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search any NSE/BSE stock, Nifty, Brent, USDINR..."
              className="w-full bg-transparent text-xs text-white placeholder-slate-500 outline-none"
            />
          </div>
          {searchOpen && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border border-slate-700 bg-[#0b111e] p-1 shadow-2xl">
              {searchResults.map((res) => (
                <button
                  key={res.symbol}
                  onMouseDown={() => {
                    onChangeSymbol(res.symbol);
                    setSearchQ('');
                    setSearchOpen(false);
                  }}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-xs transition hover:bg-slate-800"
                >
                  <div>
                    <div className="font-semibold text-white">{res.symbol}</div>
                    <div className="text-[11px] text-slate-400">{res.name}</div>
                  </div>
                  <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                    {res.exchange}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_SYMBOLS.map((item) => (
            <button
              key={item.sym}
              onClick={() => onChangeSymbol(item.sym)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                symbol === item.sym
                  ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                  : 'border border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {mtf && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0c121e] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-amber-400" />
            <span className="text-xs font-semibold text-slate-200">MTF Confluence:</span>
            <span
              className={`rounded border px-2 py-0.5 text-[11px] font-bold ${
                mtf.overallBias.includes('Bullish')
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                  : mtf.overallBias.includes('Bearish')
                    ? 'border-rose-500/30 bg-rose-500/15 text-rose-300'
                    : 'border-amber-500/30 bg-amber-500/15 text-amber-300'
              }`}
            >
              {mtf.overallBias}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {mtf.timeframes.map((t) => {
              const bull = t.verdict.includes('Buy');
              const bear = t.verdict.includes('Sell');
              return (
                <div
                  key={t.label}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] ${
                    bull
                      ? 'border-emerald-500/25 bg-emerald-500/10'
                      : bear
                        ? 'border-rose-500/25 bg-rose-500/10'
                        : 'border-slate-800 bg-slate-900/60'
                  }`}
                >
                  <span className="font-bold text-white">{t.label}</span>
                  <span className={`font-semibold ${bull ? 'text-emerald-300' : bear ? 'text-rose-300' : 'text-slate-300'}`}>
                    {t.verdict}
                  </span>
                  {t.rsi14 !== null && (
                    <span className="font-mono-num text-slate-400">RSI {t.rsi14}</span>
                  )}
                </div>
              );
            })}
            <span className="font-mono-num text-[10px] text-slate-500">{mtf.latencyMs}ms</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-8">
          <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-white">{quote?.name || symbol}</h2>
                  <span className="rounded bg-slate-800 px-2 py-0.5 font-mono-num text-[11px] text-slate-300">
                    {symbol}
                  </span>
                  <button
                    onClick={() => onToggleWatchlist(symbol)}
                    className={`flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium transition ${
                      isWatched
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                        : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Star className={`h-3 w-3 ${isWatched ? 'fill-amber-300' : ''}`} />
                    {isWatched ? 'Watched' : 'Watch'}
                  </button>
                  {depth?.sector && (
                    <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-300">
                      {depth.sector}
                    </span>
                  )}
                  {data?.latencyMs != null && (
                    <span className="rounded border border-emerald-500/20 bg-emerald-500/10 px-1.5 py-0.5 font-mono-num text-[10px] text-emerald-300">
                      {data.latencyMs}ms
                    </span>
                  )}
                </div>
                {quote && (
                  <div className="mt-1 flex flex-wrap items-baseline gap-3">
                    <span className="font-mono-num text-2xl font-bold text-white">
                      {formatPrice(quote.price, quote.currency, quote.unit)}
                    </span>
                    <span className={`rounded border px-2 py-0.5 font-mono-num text-xs font-semibold ${pnlBg(quote.changePercent)}`}>
                      {(quote.change ?? 0) >= 0 ? '+' : ''}
                      {formatNumber(quote.change, 2)} ({formatPct(quote.changePercent)})
                    </span>
                    <span className="text-xs text-slate-400">
                      H: <strong className="font-mono-num text-slate-200">{formatNumber(quote.dayHigh, 2)}</strong> | L:{' '}
                      <strong className="font-mono-num text-slate-200">{formatNumber(quote.dayLow, 2)}</strong>
                      {quote.fiftyTwoWeekHigh ? (
                        <>
                          {' '}| 52W: <strong className="font-mono-num text-slate-200">{formatNumber(quote.fiftyTwoWeekLow, 0)}–{formatNumber(quote.fiftyTwoWeekHigh, 0)}</strong>
                        </>
                      ) : null}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-1 text-[11px]">
                  <select
                    value={livePollSec}
                    onChange={(e) => setLivePollSec(Number(e.target.value))}
                    className="cursor-pointer bg-transparent px-1 text-slate-300 outline-none"
                    title="Live chart auto-update"
                  >
                    <option value={3} className="bg-slate-900">3s Tick</option>
                    <option value={5} className="bg-slate-900">5s Tick</option>
                    <option value={15} className="bg-slate-900">15s</option>
                    <option value={0} className="bg-slate-900">Paused</option>
                  </select>
                  <button
                    onClick={() => fetchChart(true, true)}
                    className="rounded bg-slate-800 p-1 text-slate-300 hover:text-white"
                    title="Force fresh candles"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-1">
                  {TIMEFRAMES.map((t, idx) => (
                    <button
                      key={t.label}
                      onClick={() => setTfIdx(idx)}
                      className={`rounded px-2.5 py-1 text-xs font-semibold transition ${
                        tfIdx === idx ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <SlidersHorizontal className="mr-1 h-3.5 w-3.5 text-slate-400" />
                {[
                  { label: 'EMA 20', active: showEma20, toggle: () => setShowEma20((v) => !v), activeCls: 'text-sky-300 border-sky-500/40 bg-sky-500/10' },
                  { label: 'EMA 50', active: showEma50, toggle: () => setShowEma50((v) => !v), activeCls: 'text-amber-300 border-amber-500/40 bg-amber-500/10' },
                  { label: 'EMA 200', active: showEma200, toggle: () => setShowEma200((v) => !v), activeCls: 'text-purple-300 border-purple-500/40 bg-purple-500/10' },
                  { label: 'Bollinger', active: showBB, toggle: () => setShowBB((v) => !v), activeCls: 'text-slate-200 border-slate-500/50 bg-slate-700/40' },
                  { label: 'CPR/Pivots', active: showCprLines, toggle: () => setShowCprLines((v) => !v), activeCls: 'text-yellow-300 border-yellow-500/40 bg-yellow-500/10' },
                  ...(data?.isIntraday
                    ? [{ label: 'VWAP', active: showVwap, toggle: () => setShowVwap((v) => !v), activeCls: 'text-pink-300 border-pink-500/40 bg-pink-500/10' }]
                    : []),
                ].map((opt) => (
                  <button
                    key={opt.label}
                    onClick={opt.toggle}
                    className={`rounded border px-2 py-0.5 text-[11px] font-medium transition ${
                      opt.active ? opt.activeCls : 'border-slate-800 bg-slate-900/50 text-slate-500'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1 rounded border border-slate-800 bg-slate-900/60 p-0.5">
                <button
                  onClick={() => setSubPane('rsi')}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    subPane === 'rsi' ? 'bg-purple-500/20 text-purple-300' : 'text-slate-400'
                  }`}
                >
                  RSI (14)
                </button>
                <button
                  onClick={() => setSubPane('macd')}
                  className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                    subPane === 'macd' ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400'
                  }`}
                >
                  MACD (12,26,9)
                </button>
              </div>
            </div>

            {legendBar && (
              <div className="mb-2 flex flex-wrap items-center gap-3 rounded-md border border-slate-800/70 bg-[#080c15] px-2.5 py-1 font-mono-num text-[11px] text-slate-400">
                <span>
                  O <strong className="text-slate-200">{formatNumber(legendBar.open, 2)}</strong>
                </span>
                <span>
                  H <strong className="text-emerald-300">{formatNumber(legendBar.high, 2)}</strong>
                </span>
                <span>
                  L <strong className="text-rose-300">{formatNumber(legendBar.low, 2)}</strong>
                </span>
                <span>
                  C <strong className={pnlColor(legendChgPct)}>{formatNumber(legendBar.close, 2)}</strong>
                </span>
                <span className={pnlColor(legendChgPct)}>{formatPct(legendChgPct)}</span>
                {legendBar.volume > 0 && (
                  <span>
                    Vol <strong className="text-slate-300">{formatCompactIN(legendBar.volume)}</strong>
                  </span>
                )}
              </div>
            )}

            <div className="relative space-y-2">
              <div ref={mainChartRef} className="min-h-[410px] w-full overflow-hidden rounded-lg border border-slate-800/80 bg-[#090e18]" />
              <div ref={subChartRef} className="min-h-[150px] w-full overflow-hidden rounded-lg border border-slate-800/80 bg-[#090e18]" />
              {loading && (
                <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-[#090e18]/85 text-sm text-slate-300 backdrop-blur-[1px]">
                  <div className="flex items-center gap-2">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
                    <span>Loading live OHLCV candles & calculating indicators...</span>
                  </div>
                </div>
              )}
              {!loading && error && (
                <div className="absolute inset-0 z-10 flex items-center justify-center rounded-lg bg-[#090e18]/95 p-6 text-center text-sm text-rose-400">
                  {error}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4 xl:col-span-4">
          {summary && (
            <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold text-white">Technical Consensus</h3>
                </div>
                <span
                  className={`rounded-md border px-2.5 py-0.5 text-xs font-bold ${
                    summary.verdict.includes('Buy')
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : summary.verdict.includes('Sell')
                        ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {summary.verdict}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 py-2">
                  <div className="text-[11px] text-emerald-300">Buy</div>
                  <div className="font-mono-num text-base font-bold text-emerald-400">{summary.counts.buy}</div>
                </div>
                <div className="rounded-lg border border-slate-700/60 bg-slate-800/50 py-2">
                  <div className="text-[11px] text-slate-400">Neutral</div>
                  <div className="font-mono-num text-base font-bold text-slate-200">{summary.counts.neutral}</div>
                </div>
                <div className="rounded-lg border border-rose-500/20 bg-rose-500/10 py-2">
                  <div className="text-[11px] text-rose-300">Sell</div>
                  <div className="font-mono-num text-base font-bold text-rose-400">{summary.counts.sell}</div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="flex justify-between rounded bg-slate-900/60 px-2.5 py-1.5">
                  <span className="text-slate-400">RSI (14)</span>
                  <span className="font-mono-num font-semibold text-white">{summary.indicators.rsi14 ?? '—'}</span>
                </div>
                <div className="flex justify-between rounded bg-slate-900/60 px-2.5 py-1.5">
                  <span className="text-slate-400">ADX (14)</span>
                  <span className="font-mono-num font-semibold text-white">{summary.indicators.adx14 ?? '—'}</span>
                </div>
                <div className="flex justify-between rounded bg-slate-900/60 px-2.5 py-1.5">
                  <span className="text-slate-400">ATR (14)</span>
                  <span className="font-mono-num font-semibold text-white">
                    {summary.indicators.atr14 ?? '—'} ({summary.indicators.atrPct ?? 0}%)
                  </span>
                </div>
                <div className="flex justify-between rounded bg-slate-900/60 px-2.5 py-1.5">
                  <span className="text-slate-400">Stoch %K</span>
                  <span className="font-mono-num font-semibold text-white">{summary.indicators.stochK ?? '—'}</span>
                </div>
              </div>

              {summary.indicators.atr14 != null && summary.indicators.atr14 > 0 && (
                <div className="mt-2.5 rounded-lg border border-sky-500/20 bg-sky-500/[0.06] px-2.5 py-2 text-[11px]">
                  <div className="flex justify-between text-sky-200">
                    <span>1.5× ATR Dynamic SL:</span>
                    <strong className="font-mono-num">
                      ±{(summary.indicators.atr14 * 1.5).toFixed(2)} pts
                    </strong>
                  </div>
                  <div className="mt-0.5 flex justify-between text-slate-400">
                    <span>Suggested Qty (₹2,500 Risk):</span>
                    <strong className="font-mono-num text-white">
                      {Math.max(1, Math.floor(2500 / (summary.indicators.atr14 * 1.5))).toLocaleString('en-IN')}
                    </strong>
                  </div>
                </div>
              )}

              <div className="mt-3 max-h-40 space-y-1 overflow-y-auto pr-1 text-xs">
                {[...summary.movingAverages, ...summary.oscillatorBreakdown].map((sig) => (
                  <div key={sig.name} className="flex items-center justify-between border-b border-slate-800/50 py-1">
                    <span className="text-slate-400">{sig.name}</span>
                    <div className="flex items-center gap-3">
                      <span className="font-mono-num text-slate-200">{formatNumber(sig.value, 2)}</span>
                      <span
                        className={`w-14 text-right font-semibold ${
                          sig.signal === 'Buy'
                            ? 'text-emerald-400'
                            : sig.signal === 'Sell'
                              ? 'text-rose-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {sig.signal}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {pivots && (
            <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Compass className="h-4 w-4 text-amber-400" />
                  <h3 className="text-sm font-semibold text-white">CPR & Key Pivot Levels</h3>
                </div>
                <div className="flex rounded border border-slate-800 bg-slate-900/70 p-0.5 text-[11px]">
                  <button
                    onClick={() => setPivotMode('standard')}
                    className={`rounded px-2 py-0.5 ${pivotMode === 'standard' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}
                  >
                    Floor
                  </button>
                  <button
                    onClick={() => setPivotMode('camarilla')}
                    className={`rounded px-2 py-0.5 ${pivotMode === 'camarilla' ? 'bg-slate-800 text-white' : 'text-slate-400'}`}
                  >
                    Camarilla
                  </button>
                </div>
              </div>

              <div className="mb-3 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] p-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-amber-300">CPR Width: {pivots.cpr.widthPct}%</span>
                  <span className="font-mono-num text-slate-300">
                    TC {pivots.cpr.tc} / P {pivots.cpr.pivot} / BC {pivots.cpr.bc}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-amber-200/80">{pivots.cpr.regime}</div>
              </div>

              {pivotMode === 'standard' ? (
                <div className="grid grid-cols-3 gap-1.5 text-center font-mono-num text-xs">
                  {(['s3', 's2', 's1'] as const).map((k) => (
                    <div key={k} className="rounded bg-emerald-500/10 py-1.5 text-emerald-300">
                      <div className="text-[10px] uppercase text-emerald-400/70">{k}</div>
                      {pivots.standard[k]}
                    </div>
                  ))}
                  {(['r1', 'r2', 'r3'] as const).map((k) => (
                    <div key={k} className="rounded bg-rose-500/10 py-1.5 text-rose-300">
                      <div className="text-[10px] uppercase text-rose-400/70">{k}</div>
                      {pivots.standard[k]}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-1.5 text-center font-mono-num text-xs">
                  {(['s4', 's3', 's2', 's1'] as const).map((k) => (
                    <div key={k} className="rounded bg-emerald-500/10 py-1.5 text-emerald-300">
                      <div className="text-[10px] uppercase">{k}</div>
                      {pivots.camarilla[k]}
                    </div>
                  ))}
                  {(['r1', 'r2', 'r3', 'r4'] as const).map((k) => (
                    <div key={k} className="rounded bg-rose-500/10 py-1.5 text-rose-300">
                      <div className="text-[10px] uppercase">{k}</div>
                      {pivots.camarilla[k]}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {depth && (
            <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-sky-400" />
                  <h3 className="text-sm font-semibold text-white">NSE Order Book & Fundamentals</h3>
                </div>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">NSE Live</span>
              </div>

              <div className="mb-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded bg-slate-900/60 px-2.5 py-1.5">
                  <span className="text-slate-400">MCap:</span>{' '}
                  <strong className="font-mono-num text-white">
                    {depth.marketCapCr ? `₹${formatNumber(depth.marketCapCr, 0)} Cr` : '—'}
                  </strong>
                </div>
                <div className="rounded bg-slate-900/60 px-2.5 py-1.5">
                  <span className="text-slate-400">Delivery %:</span>{' '}
                  <strong className="font-mono-num text-emerald-300">
                    {depth.deliveryPct ? `${depth.deliveryPct}%` : '—'}
                  </strong>
                </div>
                <div className="rounded bg-slate-900/60 px-2.5 py-1.5">
                  <span className="text-slate-400">P/E:</span>{' '}
                  <strong className="font-mono-num text-white">{depth.pe ?? '—'}</strong>{' '}
                  <span className="text-[10px] text-slate-500">(Sec {depth.sectorPe ?? '—'})</span>
                </div>
                <div className="rounded bg-slate-900/60 px-2.5 py-1.5">
                  <span className="text-slate-400">VWAP:</span>{' '}
                  <strong className="font-mono-num text-white">₹{formatNumber(depth.vwap, 2)}</strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-emerald-400">
                    <span>Bid Qty</span>
                    <span>Bid Price</span>
                  </div>
                  {depth.bids.map((b, i) => (
                    <div key={i} className="flex justify-between border-b border-slate-800/50 py-1 font-mono-num">
                      <span className="text-slate-300">{formatCompactIN(b.qty)}</span>
                      <span className="text-emerald-400">{formatNumber(b.price, 2)}</span>
                    </div>
                  ))}
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[11px] text-rose-400">
                    <span>Ask Price</span>
                    <span>Ask Qty</span>
                  </div>
                  {depth.asks.map((a, i) => (
                    <div key={i} className="flex justify-between border-b border-slate-800/50 py-1 font-mono-num">
                      <span className="text-rose-400">{formatNumber(a.price, 2)}</span>
                      <span className="text-slate-300">{formatCompactIN(a.qty)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
