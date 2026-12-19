import { NextRequest, NextResponse } from 'next/server';
import {
  COMMODITY_DRIVERS,
  FOREX_DRIVERS,
  GLOBAL_INDICES,
  INDIA_BENCHMARKS,
  YIELD_CRYPTO_DRIVERS,
} from '@/lib/config';
import { buildIndiaMacroScorecard } from '@/lib/macro';
import { recordFiiDii } from '@/lib/historyStore';
import { getAllIndices, getFiiDii, getMarketBreadth, getMarketStatus, getMovers } from '@/lib/nse';
import { fetchQuotesBatch } from '@/lib/yahoo';

export const dynamic = 'force-dynamic';

async function safe<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const started = Date.now();
  const { searchParams } = new URL(req.url);
  const fresh = searchParams.get('fresh') === '1';

  const [
    indiaList,
    globalList,
    forexList,
    commodityList,
    yieldList,
    nseStatusRes,
    fiiDii,
    breadth,
    allIndices,
    movers,
  ] = await Promise.all([
    fetchQuotesBatch(INDIA_BENCHMARKS),
    fetchQuotesBatch(GLOBAL_INDICES),
    fetchQuotesBatch(FOREX_DRIVERS),
    fetchQuotesBatch(COMMODITY_DRIVERS),
    fetchQuotesBatch(YIELD_CRYPTO_DRIVERS),
    safe(getMarketStatus(fresh)),
    safe(getFiiDii()),
    safe(getMarketBreadth()),
    safe(getAllIndices()),
    safe(getMovers()),
  ]);

  const nseStatus = nseStatusRes?.data ?? null;
  if (fiiDii?.date && (fiiDii.fii || fiiDii.dii)) {
    recordFiiDii({
      date: fiiDii.date,
      fiiNet: fiiDii.fii?.netValue ?? 0,
      diiNet: fiiDii.dii?.netValue ?? 0,
      combinedNet: fiiDii.combinedNet,
    });
  }
  const toMap = <T extends { symbol: string }>(arr: T[]) =>
    Object.fromEntries(arr.map((item) => [item.symbol, item]));

  const macroScorecard = buildIndiaMacroScorecard({
    indiaQuotes: toMap(indiaList),
    globalQuotes: toMap(globalList),
    forexQuotes: toMap(forexList),
    commodityQuotes: toMap(commodityList),
    yieldQuotes: toMap(yieldList),
    nseStatus,
    fiiDii,
  });

  const indicesData = allIndices?.indices ?? [];
  const broadIndices = indicesData.filter((x) =>
    ['BROAD MARKET INDICES', 'INDICES ELIGIBLE IN DERIVATIVES'].includes(x.group)
  );
  const sectoralIndices = indicesData.filter((x) => x.group === 'SECTORAL INDICES');

  return NextResponse.json({
    fetchedAt: new Date().toISOString(),
    latencyMs: Date.now() - started,
    indiaBenchmarks: indiaList,
    globalIndices: globalList,
    forex: forexList,
    commodities: commodityList,
    yieldsCrypto: yieldList,
    nseStatus,
    fiiDii,
    breadth,
    broadIndices,
    sectoralIndices,
    movers,
    macroScorecard,
    feedHealth: {
      nseStale: nseStatusRes ? nseStatusRes.isStale : true,
      nseAgeMs: nseStatusRes?.ageMs ?? 0,
    },
  });
}
