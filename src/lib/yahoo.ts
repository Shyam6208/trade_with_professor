import dns from 'node:dns';
import { marketCache } from './cache';
import type { InstrumentConfig } from './config';
import type { CandlePoint, QuoteItem, SearchResult } from './types';

try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // Ignore if unsupported
}

const YAHOO_HOSTS = ['https://query2.finance.yahoo.com', 'https://query1.finance.yahoo.com'];
const DEFAULT_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json,text/plain,*/*',
  'Accept-Language': 'en-US,en;q=0.9',
};

interface YahooChartResult {
  meta?: Record<string, unknown>;
  timestamp?: (number | null)[];
  indicators?: {
    quote?: {
      open?: (number | null)[];
      high?: (number | null)[];
      low?: (number | null)[];
      close?: (number | null)[];
      volume?: (number | null)[];
    }[];
  };
}

async function fetchYahooJson<T>(path: string): Promise<T> {
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const host = YAHOO_HOSTS[attempt % YAHOO_HOSTS.length];
    try {
      const resp = await fetch(`${host}${path}`, {
        headers: DEFAULT_HEADERS,
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      return (await resp.json()) as T;
    } catch (err) {
      lastError = err;
      await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
    }
  }
  throw new Error(`Yahoo request failed for ${path}: ${String(lastError)}`);
}

export async function fetchChartRaw(
  symbol: string,
  interval = '1d',
  rangeStr = '6mo',
  forceFresh = false
): Promise<YahooChartResult> {
  const encoded = encodeURIComponent(symbol);
  const cacheKey = `yf:chart:${encoded}:${interval}:${rangeStr}`;
  const isFast = ['1m', '2m', '5m', '15m', '30m'].includes(interval);
  const ttl = isFast ? 5 : 25;

  const { value } = await marketCache.getOrFetch(
    cacheKey,
    ttl,
    async () => {
      const data = await fetchYahooJson<{
        chart?: { error?: unknown; result?: YahooChartResult[] };
      }>(`/v8/finance/chart/${encoded}?interval=${interval}&range=${rangeStr}&includePrePost=false`);

      const chart = data.chart ?? {};
      if (chart.error) {
        throw new Error(`Yahoo chart error for ${symbol}: ${JSON.stringify(chart.error)}`);
      }
      const result = chart.result?.[0];
      if (!result) throw new Error(`No chart result for ${symbol}`);
      return result;
    },
    { hardTtlSeconds: isFast ? 60 : 300, forceFresh }
  );

  return value;
}

export async function fetchFastQuote(
  symbol: string,
  metaExtra?: Partial<InstrumentConfig>,
  forceFresh = false
): Promise<{ quote: QuoteItem; isStale: boolean }> {
  const encoded = encodeURIComponent(symbol);
  const cacheKey = `yf:fast:${encoded}`;

  const res = await marketCache.getOrFetch(
    cacheKey,
    1,
    async () => {
      const data = await fetchYahooJson<{
        chart?: { result?: YahooChartResult[] };
      }>(`/v8/finance/chart/${encoded}?interval=1d&range=2d&includePrePost=false`);
      const chartRes = data.chart?.result?.[0];
      if (!chartRes) throw new Error(`No fast quote for ${symbol}`);

      const meta = (chartRes.meta ?? {}) as Record<string, unknown>;
      const candles = parseCandles(chartRes);

      let price = meta.regularMarketPrice as number | undefined;
      if (price == null && candles.length > 0) price = candles[candles.length - 1].close;

      let prevClose = meta.previousClose as number | undefined;
      if (prevClose == null && candles.length >= 2) {
        const mktTs = meta.regularMarketTime as number | undefined;
        if (mktTs) {
          const lastDate = new Date(candles[candles.length - 1].time * 1000).toISOString().slice(0, 10);
          const mktDate = new Date(mktTs * 1000).toISOString().slice(0, 10);
          prevClose = lastDate === mktDate ? candles[candles.length - 2].close : candles[candles.length - 1].close;
        } else {
          prevClose = candles[candles.length - 2].close;
        }
      }
      if (prevClose == null) {
        prevClose = (meta.chartPreviousClose as number | undefined) ?? price;
      }

      const priceF = Number(price ?? 0);
      const prevF = Number(prevClose ?? priceF);
      const change = Number((priceF - prevF).toFixed(4));
      const changePct = prevF ? Number(((change / prevF) * 100).toFixed(2)) : 0;
      const mktTs = meta.regularMarketTime as number | undefined;

      return {
        symbol,
        name: metaExtra?.name || (meta.shortName as string) || (meta.longName as string) || symbol,
        short: metaExtra?.short || symbol.replace('.NS', '').replace('.BO', ''),
        price: Number(priceF.toFixed(4)),
        prevClose: Number(prevF.toFixed(4)),
        change,
        changePercent: changePct,
        dayHigh: (meta.regularMarketDayHigh as number | undefined) ?? null,
        dayLow: (meta.regularMarketDayLow as number | undefined) ?? null,
        volume: (meta.regularMarketVolume as number | undefined) ?? null,
        currency: (meta.currency as string) || metaExtra?.currency || '',
        exchange: (meta.fullExchangeName as string) || (meta.exchangeName as string) || '',
        marketTime: mktTs ?? null,
        updatedAt: mktTs ? new Date(mktTs * 1000).toISOString() : new Date().toISOString(),
        source: 'Yahoo Finance',
        ...metaExtra,
      } satisfies QuoteItem;
    },
    { hardTtlSeconds: 60, forceFresh }
  );

  return { quote: res.value, isStale: res.isStale };
}

export async function fetchFastQuotesBatch(
  items: InstrumentConfig[],
  forceFresh = false
): Promise<{ quotes: QuoteItem[]; anyStale: boolean }> {
  const results = await Promise.all(
    items.map(async (item) => {
      try {
        return await fetchFastQuote(item.symbol, item, forceFresh);
      } catch {
        return {
          quote: {
            ...item,
            price: null,
            prevClose: null,
            change: null,
            changePercent: null,
            error: true,
          } satisfies QuoteItem,
          isStale: true,
        };
      }
    })
  );
  return {
    quotes: results.map((r) => r.quote),
    anyStale: results.some((r) => r.isStale),
  };
}

export function parseCandles(result: YahooChartResult): CandlePoint[] {
  const timestamps = result.timestamp ?? [];
  const quotes = result.indicators?.quote?.[0] ?? {};
  const opens = quotes.open ?? [];
  const highs = quotes.high ?? [];
  const lows = quotes.low ?? [];
  const closes = quotes.close ?? [];
  const volumes = quotes.volume ?? [];

  const candles: CandlePoint[] = [];
  const seenTs = new Set<number>();

  for (let i = 0; i < timestamps.length; i++) {
    const ts = timestamps[i];
    if (ts === null || ts === undefined || seenTs.has(ts)) continue;
    const o = opens[i];
    const h = highs[i];
    const l = lows[i];
    const c = closes[i];
    const v = volumes[i] ?? 0;
    if (o == null || h == null || l == null || c == null) continue;
    seenTs.add(ts);
    candles.push({
      time: Math.trunc(ts),
      open: Number(o.toFixed(4)),
      high: Number(h.toFixed(4)),
      low: Number(l.toFixed(4)),
      close: Number(c.toFixed(4)),
      volume: Math.trunc(v || 0),
    });
  }
  candles.sort((a, b) => a.time - b.time);
  return candles;
}

export async function fetchQuoteSummary(
  symbol: string,
  metaExtra?: Partial<InstrumentConfig>
): Promise<QuoteItem> {
  const encoded = encodeURIComponent(symbol);
  const cacheKey = `yf:quote:${encoded}`;

  const { value } = await marketCache.getOrFetch(cacheKey, 25, async () => {
    const res = await fetchChartRaw(symbol, '1d', '5d');
    const meta = (res.meta ?? {}) as Record<string, unknown>;
    const candles = parseCandles(res);

    let price = meta.regularMarketPrice as number | undefined;
    if (price == null && candles.length > 0) {
      price = candles[candles.length - 1].close;
    }

    let prevClose = meta.previousClose as number | undefined;
    if (prevClose == null && candles.length >= 2) {
      const mktTs = meta.regularMarketTime as number | undefined;
      if (mktTs) {
        const lastDate = new Date(candles[candles.length - 1].time * 1000).toISOString().slice(0, 10);
        const mktDate = new Date(mktTs * 1000).toISOString().slice(0, 10);
        prevClose = lastDate === mktDate ? candles[candles.length - 2].close : candles[candles.length - 1].close;
      } else {
        prevClose = candles[candles.length - 2].close;
      }
    }
    if (prevClose == null) {
      prevClose = (meta.chartPreviousClose as number | undefined) ?? price;
    }

    const priceF = Number(price ?? 0);
    const prevF = Number(prevClose ?? priceF);
    const change = Number((priceF - prevF).toFixed(4));
    const changePct = prevF ? Number(((change / prevF) * 100).toFixed(2)) : 0;
    const mktTs = meta.regularMarketTime as number | undefined;

    return {
      symbol,
      name: metaExtra?.name || (meta.shortName as string) || (meta.longName as string) || symbol,
      short: metaExtra?.short || symbol.replace('.NS', ''),
      price: Number(priceF.toFixed(4)),
      prevClose: Number(prevF.toFixed(4)),
      change,
      changePercent: changePct,
      dayHigh: (meta.regularMarketDayHigh as number | undefined) ?? null,
      dayLow: (meta.regularMarketDayLow as number | undefined) ?? null,
      volume: (meta.regularMarketVolume as number | undefined) ?? null,
      fiftyTwoWeekHigh: (meta.fiftyTwoWeekHigh as number | undefined) ?? null,
      fiftyTwoWeekLow: (meta.fiftyTwoWeekLow as number | undefined) ?? null,
      currency: (meta.currency as string) || metaExtra?.currency || '',
      exchange: (meta.fullExchangeName as string) || (meta.exchangeName as string) || '',
      marketTime: mktTs ?? null,
      updatedAt: mktTs ? new Date(mktTs * 1000).toISOString() : new Date().toISOString(),
      sparkline: candles.map((c) => c.close),
      source: 'Yahoo Finance',
      ...metaExtra,
    } satisfies QuoteItem;
  });

  return value;
}

export async function fetchQuotesBatch(items: InstrumentConfig[]): Promise<QuoteItem[]> {
  const results = await Promise.all(
    items.map(async (item) => {
      try {
        return await fetchQuoteSummary(item.symbol, item);
      } catch {
        return {
          ...item,
          price: null,
          prevClose: null,
          change: null,
          changePercent: null,
          error: true,
        } satisfies QuoteItem;
      }
    })
  );
  return results;
}

export async function searchSymbols(query: string): Promise<SearchResult[]> {
  const q = query.trim();
  if (!q) return [];
  const encoded = encodeURIComponent(q);
  const cacheKey = `yf:search:${encoded.toLowerCase()}`;

  const { value } = await marketCache.getOrFetch(cacheKey, 120, async () => {
    const data = await fetchYahooJson<{
      quotes?: {
        symbol?: string;
        shortname?: string;
        longname?: string;
        exchDisp?: string;
        exchange?: string;
        quoteType?: string;
      }[];
    }>(`/v1/finance/search?q=${encoded}&quotesCount=14&newsCount=0`);

    const cleaned: SearchResult[] = [];
    for (const item of data.quotes ?? []) {
      if (!item.symbol) continue;
      const sym = item.symbol;
      cleaned.push({
        symbol: sym,
        name: item.shortname || item.longname || sym,
        exchange: item.exchDisp || item.exchange || '',
        type: item.quoteType || '',
        isIndian:
          sym.endsWith('.NS') ||
          sym.endsWith('.BO') ||
          ['^NSEI', '^NSEBANK', '^BSESN', '^INDIAVIX', '^CNXIT'].includes(sym),
      });
    }
    cleaned.sort((a, b) => (a.isIndian === b.isIndian ? 0 : a.isIndian ? -1 : 1));
    return cleaned;
  });

  return value;
}
