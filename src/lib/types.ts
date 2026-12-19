export interface QuoteItem {
  symbol: string;
  name: string;
  short: string;
  price: number | null;
  prevClose: number | null;
  change: number | null;
  changePercent: number | null;
  dayHigh?: number | null;
  dayLow?: number | null;
  volume?: number | null;
  fiftyTwoWeekHigh?: number | null;
  fiftyTwoWeekLow?: number | null;
  currency?: string;
  exchange?: string;
  marketTime?: number | null;
  updatedAt?: string;
  sparkline?: number[];
  category?: string;
  region?: string;
  unit?: string;
  impact?: string;
  source?: string;
  error?: boolean;
}

export interface MacroFactor {
  name: string;
  value: string;
  changeText: string;
  impact: 'Tailwind' | 'Headwind' | 'Neutral';
  score: number;
  weight: number;
  reason: string;
}

export interface SectorPlaybookItem {
  sector: string;
  bias: 'Tailwind' | 'Headwind' | 'Neutral';
  drivers: string;
  note: string;
}

export interface MacroScorecard {
  score: number;
  regime: string;
  factors: MacroFactor[];
  sectorPlaybook: SectorPlaybookItem[];
}

export interface NseIndexRow {
  group: string;
  index: string;
  symbol: string;
  last: number;
  variation: number;
  percentChange: number;
  open: number;
  high: number;
  low: number;
  previousClose: number;
  yearHigh?: number;
  yearLow?: number;
  pe?: string | number;
  pb?: string | number;
  dy?: string | number;
  advances?: number | null;
  declines?: number | null;
  unchanged?: number | null;
}

export interface MoverRow {
  symbol: string;
  yahooSymbol: string;
  ltp: number;
  open?: number;
  high?: number;
  low?: number;
  prevClose?: number;
  change?: number;
  perChange: number;
  volume?: number;
  turnoverCr?: number | null;
  dayHigh?: number;
  dayLow?: number;
}

export interface NseMarketStatus {
  capitalMarket?: {
    status: string;
    message: string;
    tradeDate: string;
    niftyLast: number;
    niftyChange: number;
    niftyPct: number;
  };
  giftNifty?: {
    lastPrice: number;
    dayChange: number;
    perChange: number;
    expiryDate: string;
    contractsTraded: number;
    timestamp: string;
  };
  marketCap?: {
    usdTrillion: number;
    inrLakhCr: string;
    inrCr: string;
    date: string;
  };
  usdInrFuture?: {
    last: string;
    expiryDate: string;
    updatedTime: string;
  };
  allStates?: {
    market: string;
    status: string;
    message: string;
    tradeDate: string;
  }[];
  source?: string;
}

export interface FiiDiiRow {
  category: string;
  date: string;
  buyValue: number;
  sellValue: number;
  netValue: number;
}

export interface FiiDiiData {
  fii?: FiiDiiRow | null;
  dii?: FiiDiiRow | null;
  combinedNet: number;
  date?: string;
  source?: string;
}

export interface MarketBreadth {
  timestamp: string;
  advances: number;
  declines: number;
  unchanged: number;
  total: number;
  adRatio: number | null;
  source?: string;
}

export interface MoversData {
  niftyGainers: MoverRow[];
  niftyLosers: MoverRow[];
  bankGainers: MoverRow[];
  bankLosers: MoverRow[];
  allGainers: MoverRow[];
  allLosers: MoverRow[];
  mostActive: MoverRow[];
  source?: string;
}

export interface OverviewResponse {
  fetchedAt: string;
  latencyMs?: number;
  feedHealth?: {
    nseStale: boolean;
    nseAgeMs: number;
  };
  indiaBenchmarks: QuoteItem[];
  globalIndices: QuoteItem[];
  forex: QuoteItem[];
  commodities: QuoteItem[];
  yieldsCrypto: QuoteItem[];
  nseStatus: NseMarketStatus | null;
  fiiDii: FiiDiiData | null;
  breadth: MarketBreadth | null;
  broadIndices: NseIndexRow[];
  sectoralIndices: NseIndexRow[];
  movers: MoversData | null;
  macroScorecard: MacroScorecard;
}

export interface CandlePoint {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface LinePoint {
  time: number;
  value: number;
}

export interface NseEquityDepth {
  symbol: string;
  companyName?: string;
  sector?: string;
  industry?: string;
  isin?: string;
  lastPrice?: number;
  vwap?: number;
  pChange?: number;
  marketCapCr?: number | null;
  deliveryPct?: number | null;
  pe?: number | string | null;
  sectorPe?: number | string | null;
  totalBuyQty?: number;
  totalSellQty?: number;
  bids: { price: number; qty: number }[];
  asks: { price: number; qty: number }[];
  upperCircuit?: string | number;
  lowerCircuit?: string | number;
  source?: string;
}

export interface ChartResponse {
  symbol: string;
  interval: string;
  range: string;
  isIntraday: boolean;
  quote: QuoteItem;
  nseDepth: NseEquityDepth | null;
  analysis: {
    candles: CandlePoint[];
    overlays: Record<string, LinePoint[]>;
    oscillators: Record<string, LinePoint[]>;
    summary: {
      verdict: string;
      score: number;
      counts: {
        buy: number;
        neutral: number;
        sell: number;
        maBuy: number;
        maNeutral: number;
        maSell: number;
        oscBuy: number;
        oscNeutral: number;
        oscSell: number;
      };
      indicators: Record<string, number | null>;
      movingAverages: { name: string; value: number; signal: string }[];
      oscillatorBreakdown: { name: string; value: number; signal: string }[];
    };
    pivots: {
      baseBar: { high: number; low: number; close: number };
      cpr: { pivot: number; tc: number; bc: number; widthPct: number; regime: string };
      standard: Record<string, number>;
      camarilla: Record<string, number>;
    } | null;
  };
  fetchedAt: string;
  latencyMs?: number;
  sessionLevels?: {
    pdh: number | null;
    pdl: number | null;
    pdc: number | null;
    orbHigh: number | null;
    orbLow: number | null;
    sessionDate: string | null;
  };
}

export interface SearchResult {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
  isIndian: boolean;
}

export interface MacroHubResponse {
  fetchedAt: string;
  globalIndices: QuoteItem[];
  forex: QuoteItem[];
  commodities: QuoteItem[];
  yieldsCrypto: QuoteItem[];
  correlations: {
    windowDays: number;
    range: string;
    targets: string[];
    matrix: {
      key: string;
      symbol: string;
      label: string;
      correlations: Record<string, { r: number | null; strength: string }>;
    }[];
    normalizedSeries: Record<string, { time: string; value: number }[]>;
    source: string;
  };
}

export interface OptionLeg {
  oi: number;
  chgOi: number;
  vol: number;
  iv: number | null;
  ltp: number;
  change: number;
  pChange: number;
  buildup: string;
  delta: number | null;
  gamma: number | null;
  theta: number | null;
  vega: number | null;
}

export interface OptionChainResponse {
  symbol: string;
  kind: string;
  expiry: string;
  expiries: string[];
  timestamp: string;
  spot: number;
  indiaVix: number | null;
  supportedIndices: string[];
  summary: {
    atmStrike: number | null;
    maxPain: number | null;
    pcrOi: number | null;
    pcrVol: number | null;
    pcrBias: string;
    totalCallOi: number;
    totalPutOi: number;
    totalCallChgOi: number;
    totalPutChgOi: number;
    atmStraddlePrice: number | null;
    impliedMovePct: number | null;
    upperBreakeven: number | null;
    lowerBreakeven: number | null;
    vixDailyRangePts: number | null;
    vixWeeklyRangePts: number | null;
    resistanceWalls: { strike: number; oi: number; chgOi: number }[];
    supportWalls: { strike: number; oi: number; chgOi: number }[];
  };
  strikes: { strike: number; ce: OptionLeg; pe: OptionLeg }[];
  totalStrikesCount: number;
  source: string;
  fetchedAt?: string;
  latencyMs?: number;
  isStale?: boolean;
  ageMs?: number;
  hv20?: number | null;
  atmIv?: number | null;
  ivHvSpread?: number | null;
  gammaAlerts?: string[];
  oiHistory?: IntradayOiPoint[];
}

export interface OISpurtRow {
  symbol: string;
  yahooSymbol: string;
  latestOI: number;
  prevOI: number;
  changeInOI: number;
  oiChangePct: number;
  volume: number;
  underlyingValue: number | null;
  priceChangePct: number | null;
  buildup: string;
}

export interface TechnicalScanRow {
  symbol: string;
  nse: string;
  name: string;
  sector: string;
  price: number;
  change1dPct: number;
  change5dPct: number | null;
  change1mPct: number | null;
  rsi14: number | null;
  ema20: number;
  ema50: number;
  ema200: number | null;
  aboveEma20: boolean;
  aboveEma50: boolean;
  aboveEma200: boolean | null;
  atrPct: number | null;
  volumeRatio: number | null;
  tags: string[];
}

export interface ScreenerResponse {
  fetchedAt: string;
  movers: MoversData | null;
  oiSpurts: OISpurtRow[];
  technicalScan: TechnicalScanRow[];
}

export interface NewsArticle {
  title: string;
  link: string;
  summary: string;
  source: string;
  category: string;
  publishedAt: string;
  timestamp: number;
}

export interface NewsResponse {
  articles: NewsArticle[];
  count: number;
  sources: string[];
  fetchedAt?: string;
}

export interface PulseResponse {
  fetchedAt: string;
  latencyMs: number;
  indiaBenchmarks: QuoteItem[];
  macroTicks: QuoteItem[];
  watchlistQuotes: QuoteItem[];
  nseStatus: NseMarketStatus | null;
  feedHealth: {
    yahooStale: boolean;
    nseStale: boolean;
    nseAgeMs: number;
  };
}

export interface MtfTimeframeSignal {
  label: string;
  interval: string;
  verdict: string;
  score: number;
  rsi14: number | null;
  aboveEma20: boolean | null;
  aboveEma50: boolean | null;
  price: number | null;
}

export interface MtfResponse {
  symbol: string;
  latencyMs: number;
  fetchedAt: string;
  timeframes: MtfTimeframeSignal[];
  overallBias: string;
}

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: 'above' | 'below';
  targetPrice: number;
  triggered: boolean;
  triggeredAt?: string;
  lastPrice?: number;
}

export interface IntradayOiPoint {
  ts: number;
  label: string;
  spot: number;
  totalCeOi: number;
  totalPeOi: number;
  pcr: number | null;
  atmStraddle: number | null;
  maxPain: number | null;
}

export interface FiiDiiHistoryPoint {
  date: string;
  fiiNet: number;
  diiNet: number;
  combinedNet: number;
  savedAt: string;
}

export interface ProIntelResponse {
  niftySpot: number;
  niftyPrev: number;
  giftGapPts: number | null;
  vixLast: number | null;
  vixDailyMove: number | null;
  hv20: number | null;
  sessionLevels: {
    pdh: number | null;
    pdl: number | null;
    pdc: number | null;
    orbHigh: number | null;
    orbLow: number | null;
    sessionDate: string | null;
  };
  cpr: { pivot: number; tc: number; bc: number; widthPct: number; regime: string } | null;
  totalTrackedPts: number;
  topPositive: { nse: string; symbol: string; weight: number; price: number | null; changePercent: number | null; points: number }[];
  topNegative: { nse: string; symbol: string; weight: number; price: number | null; changePercent: number | null; points: number }[];
  rsRatios: { label: string; ratio: number; chg1dPct: number; chg5dPct: number; signal: string }[];
  signals: { type: 'bull' | 'bear' | 'warn'; title: string; detail: string }[];
  fiiDiiHistory: FiiDiiHistoryPoint[];
  niftyOiHistory: IntradayOiPoint[];
  latencyMs: number;
  fetchedAt: string;
}

export interface TradeLogEntry {
  id: string;
  date: string;
  symbol: string;
  side: 'LONG' | 'SHORT';
  entry: number;
  exit: number;
  qty: number;
  riskRupees: number;
  setup: string;
  mistake: string;
  notes: string;
  pnl: number;
  rMultiple: number;
}
