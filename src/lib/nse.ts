import dns from 'node:dns';
import { marketCache } from './cache';
import type {
  FiiDiiData,
  MarketBreadth,
  MoverRow,
  MoversData,
  NseEquityDepth,
  NseIndexRow,
  NseMarketStatus,
  OISpurtRow,
} from './types';

try {
  dns.setDefaultResultOrder('ipv4first');
} catch {
  // Ignore
}

const NSE_BASE = 'https://www.nseindia.com';
const NSE_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: '*/*',
  'Accept-Language': 'en-US,en;q=0.9',
  Referer: 'https://www.nseindia.com/option-chain',
};

const gNse = globalThis as unknown as {
  __nseCookieHeader?: string;
  __nseLastRefresh?: number;
  __nseCookiePromise?: Promise<void>;
};

async function refreshNseCookies(force = false): Promise<void> {
  const now = Date.now();
  if (!force && gNse.__nseLastRefresh && now - gNse.__nseLastRefresh < 240_000 && gNse.__nseCookieHeader) {
    return;
  }
  if (gNse.__nseCookiePromise) {
    return gNse.__nseCookiePromise;
  }
  gNse.__nseCookiePromise = (async () => {
    try {
      const resp = await fetch(`${NSE_BASE}/option-chain`, {
        headers: NSE_HEADERS,
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
      });
      const setCookies =
        typeof resp.headers.getSetCookie === 'function' ? resp.headers.getSetCookie() : [];
      if (setCookies.length > 0) {
        gNse.__nseCookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');
      }
      gNse.__nseLastRefresh = Date.now();
    } catch {
      gNse.__nseLastRefresh = Date.now();
    } finally {
      gNse.__nseCookiePromise = undefined;
    }
  })();
  return gNse.__nseCookiePromise;
}

async function fetchNseJson<T>(path: string, needCookies = false): Promise<T> {
  if (needCookies) {
    await refreshNseCookies();
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    const headers: Record<string, string> = { ...NSE_HEADERS };
    if (gNse.__nseCookieHeader) {
      headers.Cookie = gNse.__nseCookieHeader;
    }
    const resp = await fetch(`${NSE_BASE}${path}`, {
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(14000),
    });
    if ((resp.status === 401 || resp.status === 403) && attempt === 0) {
      await refreshNseCookies(true);
      continue;
    }
    if (!resp.ok) {
      throw new Error(`NSE HTTP ${resp.status} for ${path}`);
    }
    return (await resp.json()) as T;
  }
  throw new Error(`NSE request failed for ${path}`);
}

export async function getMarketStatus(forceFresh = false): Promise<{
  data: NseMarketStatus;
  isStale: boolean;
  ageMs: number;
}> {
  const res = await marketCache.getOrFetch(
    'nse:marketStatus',
    3,
    async () => {
      const raw = await fetchNseJson<{
        marketState?: Record<string, unknown>[];
        giftnifty?: Record<string, unknown>;
        marketcap?: Record<string, unknown>;
      }>('/api/marketStatus');

      const states = raw.marketState ?? [];
      const capital = states.find((m) => m.market === 'Capital Market') ?? {};
      const currencyFut = states.find((m) => m.market === 'currencyfuture') ?? {};
      const gift = raw.giftnifty ?? {};
      const mcap = raw.marketcap ?? {};

      return {
        capitalMarket: {
          status: String(capital.marketStatus ?? 'Unknown'),
          message: String(capital.marketStatusMessage ?? ''),
          tradeDate: String(capital.tradeDate ?? ''),
          niftyLast: Number(capital.last ?? 0),
          niftyChange: Number(capital.variation ?? 0),
          niftyPct: Number(capital.percentChange ?? 0),
        },
        giftNifty: {
          lastPrice: Number(gift.LASTPRICE ?? 0),
          dayChange: Number(gift.DAYCHANGE ?? 0),
          perChange: Number(gift.PERCHANGE ?? 0),
          expiryDate: String(gift.EXPIRYDATE ?? ''),
          contractsTraded: Number(gift.CONTRACTSTRADED ?? 0),
          timestamp: String(gift.TIMESTMP ?? ''),
        },
        marketCap: {
          usdTrillion: Number(mcap.marketCapinTRDollars ?? 0),
          inrLakhCr: String(mcap.marketCapinLACCRRupeesFormatted ?? ''),
          inrCr: String(mcap.marketCapinCRRupeesFormatted ?? ''),
          date: String(mcap.timeStamp ?? ''),
        },
        usdInrFuture: {
          last: String(currencyFut.last ?? ''),
          expiryDate: String(currencyFut.expiryDate ?? ''),
          updatedTime: String(currencyFut.updated_time ?? ''),
        },
        allStates: states
          .filter((s) => Boolean(s.market))
          .map((s) => ({
            market: String(s.market),
            status: String(s.marketStatus ?? ''),
            message: String(s.marketStatusMessage ?? ''),
            tradeDate: String(s.tradeDate ?? ''),
          })),
        source: 'NSE India',
      } satisfies NseMarketStatus;
    },
    { hardTtlSeconds: 60, forceFresh }
  );
  return { data: res.value, isStale: res.isStale, ageMs: res.ageMs };
}

export async function getFiiDii(): Promise<FiiDiiData> {
  const { value } = await marketCache.getOrFetch('nse:fiidii', 60, async () => {
    const rows = await fetchNseJson<Record<string, unknown>[]>('/api/fiidiiTradeReact');
    const parsed = rows.map((r) => ({
      category: String(r.category ?? ''),
      date: String(r.date ?? ''),
      buyValue: Number(r.buyValue ?? 0),
      sellValue: Number(r.sellValue ?? 0),
      netValue: Number(r.netValue ?? 0),
    }));
    const fii = parsed.find((x) => x.category.includes('FII')) ?? null;
    const dii = parsed.find((x) => x.category.includes('DII')) ?? null;
    const combinedNet = Number(((fii?.netValue ?? 0) + (dii?.netValue ?? 0)).toFixed(2));
    return {
      fii,
      dii,
      combinedNet,
      date: fii?.date ?? dii?.date,
      source: 'NSE India',
    } satisfies FiiDiiData;
  });
  return value;
}

export async function getAllIndices(): Promise<{
  timestamp?: string;
  indices: NseIndexRow[];
  source: string;
}> {
  const { value } = await marketCache.getOrFetch('nse:allIndices', 25, async () => {
    const raw = await fetchNseJson<{ timestamp?: string; data?: Record<string, unknown>[] }>(
      '/api/allIndices'
    );
    const cleaned: NseIndexRow[] = [];
    for (const x of raw.data ?? []) {
      const grp = String(x.key ?? '');
      if (grp === 'FIXED INCOME') continue;
      const advRaw = String(x.advances ?? '');
      const decRaw = String(x.declines ?? '');
      const uncRaw = String(x.unchanged ?? '');
      cleaned.push({
        group: grp,
        index: String(x.index ?? ''),
        symbol: String(x.indexSymbol ?? ''),
        last: Number(x.last ?? 0),
        variation: Number(x.variation ?? 0),
        percentChange: Number(x.percentChange ?? 0),
        open: Number(x.open ?? 0),
        high: Number(x.high ?? 0),
        low: Number(x.low ?? 0),
        previousClose: Number(x.previousClose ?? 0),
        yearHigh: x.yearHigh != null ? Number(x.yearHigh) : undefined,
        yearLow: x.yearLow != null ? Number(x.yearLow) : undefined,
        pe: x.pe as string | number | undefined,
        pb: x.pb as string | number | undefined,
        dy: x.dy as string | number | undefined,
        advances: /^\d+$/.test(advRaw) ? Number(advRaw) : null,
        declines: /^\d+$/.test(decRaw) ? Number(decRaw) : null,
        unchanged: /^\d+$/.test(uncRaw) ? Number(uncRaw) : null,
      });
    }
    return { timestamp: raw.timestamp, indices: cleaned, source: 'NSE India' };
  });
  return value;
}

export async function getMarketBreadth(): Promise<MarketBreadth> {
  const { value } = await marketCache.getOrFetch('nse:breadth', 30, async () => {
    const raw = await fetchNseJson<{
      timestamp?: string;
      advance?: { count?: Record<string, unknown> };
    }>('/api/live-analysis-advance');
    const cnt = raw.advance?.count ?? {};
    const advances = Number(cnt.Advances ?? 0);
    const declines = Number(cnt.Declines ?? 0);
    const unchanged = Number(cnt.Unchange ?? 0);
    const total = Number(cnt.Total ?? advances + declines + unchanged);
    return {
      timestamp: String(raw.timestamp ?? ''),
      advances,
      declines,
      unchanged,
      total,
      adRatio: declines > 0 ? Number((advances / declines).toFixed(2)) : null,
      source: 'NSE India',
    } satisfies MarketBreadth;
  });
  return value;
}

export async function getMovers(): Promise<MoversData> {
  const { value } = await marketCache.getOrFetch('nse:movers', 30, async () => {
    const [gainersRaw, losersRaw, activeRaw] = await Promise.all([
      fetchNseJson<Record<string, { data?: Record<string, unknown>[] }>>(
        '/api/live-analysis-variations?index=gainers'
      ),
      fetchNseJson<Record<string, { data?: Record<string, unknown>[] }>>(
        '/api/live-analysis-variations?index=loosers'
      ),
      fetchNseJson<{ data?: Record<string, unknown>[] }>(
        '/api/live-analysis-most-active-securities?index=value'
      ),
    ]);

    const extractGroup = (
      raw: Record<string, { data?: Record<string, unknown>[] }>,
      key: string
    ): MoverRow[] => {
      const rows = raw[key]?.data ?? [];
      return rows.slice(0, 15).map((r) => {
        const ltp = Number(r.ltp ?? 0);
        const prev = Number(r.prev_price ?? 0);
        return {
          symbol: String(r.symbol ?? ''),
          yahooSymbol: `${String(r.symbol ?? '')}.NS`,
          open: Number(r.open_price ?? 0),
          high: Number(r.high_price ?? 0),
          low: Number(r.low_price ?? 0),
          ltp,
          prevClose: prev,
          change: Number((ltp - prev).toFixed(2)),
          perChange: Number(r.perChange ?? 0),
          volume: Number(r.trade_quantity ?? 0),
          turnoverCr: r.turnover ? Number((Number(r.turnover) / 1e7).toFixed(2)) : null,
        };
      });
    };

    const mostActive: MoverRow[] = (activeRaw.data ?? []).slice(0, 15).map((r) => ({
      symbol: String(r.symbol ?? ''),
      yahooSymbol: `${String(r.symbol ?? '')}.NS`,
      ltp: Number(r.lastPrice ?? 0),
      perChange: Number(r.pChange ?? 0),
      volume: Number(r.quantityTraded ?? 0),
      turnoverCr: r.totalTradedValue ? Number((Number(r.totalTradedValue) / 1e7).toFixed(2)) : null,
      dayHigh: Number(r.dayHigh ?? 0),
      dayLow: Number(r.dayLow ?? 0),
    }));

    return {
      niftyGainers: extractGroup(gainersRaw, 'NIFTY'),
      niftyLosers: extractGroup(losersRaw, 'NIFTY'),
      bankGainers: extractGroup(gainersRaw, 'BANKNIFTY'),
      bankLosers: extractGroup(losersRaw, 'BANKNIFTY'),
      allGainers: extractGroup(gainersRaw, 'allSec'),
      allLosers: extractGroup(losersRaw, 'allSec'),
      mostActive,
      source: 'NSE India',
    } satisfies MoversData;
  });
  return value;
}

export async function getOiSpurts(): Promise<{ data: OISpurtRow[]; source: string }> {
  const { value } = await marketCache.getOrFetch('nse:oi_spurts', 35, async () => {
    const raw = await fetchNseJson<{ data?: Record<string, unknown>[] }>(
      '/api/live-analysis-oi-spurts-underlyings'
    );
    const parsed: OISpurtRow[] = (raw.data ?? []).slice(0, 40).map((r) => {
      const chgOi = Number(r.changeInOI ?? 0);
      const avgOiPct = Number(r.avgInOI ?? 0);
      let pChg = r.pChange != null ? Number(r.pChange) : null;
      if (pChg == null && r.underlyingValue != null && r.prevClose != null) {
        const prev = Number(r.prevClose);
        pChg = prev ? ((Number(r.underlyingValue) - prev) / prev) * 100 : 0;
      }
      const pChgF = pChg ?? 0;
      let buildup = 'Long Unwinding';
      if (chgOi > 0 && pChgF >= 0) buildup = 'Long Buildup';
      else if (chgOi > 0 && pChgF < 0) buildup = 'Short Buildup';
      else if (chgOi < 0 && pChgF >= 0) buildup = 'Short Covering';

      return {
        symbol: String(r.symbol ?? ''),
        yahooSymbol: `${String(r.symbol ?? '')}.NS`,
        latestOI: Number(r.latestOI ?? 0),
        prevOI: Number(r.prevOI ?? 0),
        changeInOI: chgOi,
        oiChangePct: Number(avgOiPct.toFixed(2)),
        volume: Number(r.volume ?? 0),
        underlyingValue: r.underlyingValue != null ? Number(r.underlyingValue) : null,
        priceChangePct: pChg != null ? Number(pChgF.toFixed(2)) : null,
        buildup,
      };
    });
    return { data: parsed, source: 'NSE India' };
  });
  return value;
}

export async function getOptionChainRaw(symbol = 'NIFTY', expiry?: string | null, forceFresh = false) {
  const sym = symbol.toUpperCase().trim();
  const kind = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY', 'NIFTYNXT50'].includes(sym)
    ? 'Indices'
    : 'Equity';
  const cacheKey = `nse:oc:${kind}:${sym}:${expiry || 'nearest'}`;

  const res = await marketCache.getOrFetch(
    cacheKey,
    5,
    async () => {
      const info = await fetchNseJson<{ expiryDates?: string[] }>(
        `/api/option-chain-contract-info?symbol=${encodeURIComponent(sym)}`,
        true
      );
      const expiries = info.expiryDates ?? [];
      if (expiries.length === 0) throw new Error(`No option expiries found for ${sym}`);
      const targetExpiry = expiry && expiries.includes(expiry) ? expiry : expiries[0];

      const oc = await fetchNseJson<{
        records?: {
          timestamp?: string;
          underlyingValue?: number;
          data?: Record<string, unknown>[];
        };
      }>(
        `/api/option-chain-v3?type=${kind}&symbol=${encodeURIComponent(sym)}&expiry=${encodeURIComponent(
          targetExpiry
        )}`,
        true
      );

      const records = oc.records ?? {};
      return {
        symbol: sym,
        kind,
        expiry: targetExpiry,
        expiries: expiries.slice(0, 10),
        timestamp: String(records.timestamp ?? ''),
        underlyingValue: Number(records.underlyingValue ?? 0),
        data: records.data ?? [],
      };
    },
    { hardTtlSeconds: 60, forceFresh }
  );

  return { ...res.value, isStale: res.isStale, ageMs: res.ageMs };
}

export async function getEquityDepth(nseSymbol: string, forceFresh = false): Promise<NseEquityDepth | null> {
  const sym = nseSymbol.toUpperCase().trim().replace('.NS', '').replace('.BO', '');
  if (sym.startsWith('^') || sym.includes('=') || sym.includes('-')) return null;

  try {
    const { value } = await marketCache.getOrFetch(
      `nse:eq:${sym}`,
      5,
      async () => {
        const raw = await fetchNseJson<{ equityResponse?: Record<string, unknown>[] }>(
          `/api/NextApi/apiClient/GetQuoteApi?functionName=getSymbolData&marketType=N&series=EQ&symbol=${encodeURIComponent(
            sym
          )}`,
          true
        );
        const eq = raw.equityResponse?.[0];
        if (!eq) return null;

        const meta = (eq.metaData ?? {}) as Record<string, unknown>;
        const trade = (eq.tradeInfo ?? {}) as Record<string, unknown>;
        const priceInfo = (eq.priceInfo ?? {}) as Record<string, unknown>;
        const secInfo = (eq.secInfo ?? {}) as Record<string, unknown>;
        const ob = (eq.orderBook ?? {}) as Record<string, unknown>;

        const bids: { price: number; qty: number }[] = [];
        const asks: { price: number; qty: number }[] = [];
        for (let idx = 1; idx <= 5; idx++) {
          const bp = Number(ob[`buyPrice${idx}`] ?? 0);
          const bq = Number(ob[`buyQuantity${idx}`] ?? 0);
          const sp = Number(ob[`sellPrice${idx}`] ?? 0);
          const sq = Number(ob[`sellQuantity${idx}`] ?? 0);
          if (bp || bq) bids.push({ price: bp, qty: bq });
          if (sp || sq) asks.push({ price: sp, qty: sq });
        }

        return {
          symbol: sym,
          companyName: meta.companyName as string | undefined,
          sector: (secInfo.basicIndustry ?? secInfo.sector) as string | undefined,
          industry: secInfo.industry as string | undefined,
          isin: meta.isinCode as string | undefined,
          lastPrice: meta.lastPrice != null ? Number(meta.lastPrice) : undefined,
          vwap: meta.averagePrice != null ? Number(meta.averagePrice) : undefined,
          pChange: meta.pChange != null ? Number(meta.pChange) : undefined,
          marketCapCr: trade.totalMarketCap ? Number(Number(trade.totalMarketCap).toFixed(2)) : null,
          deliveryPct: (priceInfo.deliveryToTradedQuantity ?? trade.deliveryToTradedQuantity) as number | null,
          pe: secInfo.pdSymbolPe as number | string | null,
          sectorPe: secInfo.pdSectorPe as number | string | null,
          totalBuyQty: ob.totalBuyQuantity != null ? Number(ob.totalBuyQuantity) : undefined,
          totalSellQty: ob.totalSellQuantity != null ? Number(ob.totalSellQuantity) : undefined,
          bids,
          asks,
          upperCircuit: priceInfo.upperCP as string | number | undefined,
          lowerCircuit: priceInfo.lowerCP as string | number | undefined,
          source: 'NSE India',
        } satisfies NseEquityDepth;
      },
      { hardTtlSeconds: 60, forceFresh }
    );
    return value;
  } catch {
    return null;
  }
}
