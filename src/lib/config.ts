export interface InstrumentConfig {
  symbol: string;
  name: string;
  short: string;
  category?: string;
  currency?: string;
  region?: string;
  unit?: string;
  impact?: string;
}

export const INDIA_BENCHMARKS: InstrumentConfig[] = [
  { symbol: '^NSEI', name: 'NIFTY 50', short: 'NIFTY 50', category: 'India Index', currency: 'INR' },
  { symbol: '^NSEBANK', name: 'NIFTY BANK', short: 'BANK NIFTY', category: 'India Index', currency: 'INR' },
  { symbol: '^BSESN', name: 'BSE SENSEX', short: 'SENSEX', category: 'India Index', currency: 'INR' },
  { symbol: 'NIFTY_FIN_SERVICE.NS', name: 'NIFTY FIN SERVICE', short: 'FINNIFTY', category: 'India Index', currency: 'INR' },
  { symbol: '^CNXIT', name: 'NIFTY IT', short: 'NIFTY IT', category: 'India Index', currency: 'INR' },
  { symbol: '^INDIAVIX', name: 'INDIA VIX', short: 'INDIA VIX', category: 'Volatility', currency: '' },
];

export const GLOBAL_INDICES: InstrumentConfig[] = [
  { symbol: '^GSPC', name: 'S&P 500', short: 'S&P 500', region: 'US', impact: 'Global risk appetite & overnight FII flow cue' },
  { symbol: '^IXIC', name: 'NASDAQ Composite', short: 'NASDAQ', region: 'US', impact: 'Direct overnight cue for Indian IT (TCS, INFY, HCLTECH)' },
  { symbol: '^DJI', name: 'Dow Jones', short: 'DOW 30', region: 'US', impact: 'US industrial & cyclical sentiment' },
  { symbol: '^VIX', name: 'CBOE VIX', short: 'US VIX', region: 'US', impact: 'Global risk-off fear gauge; spike hurts EM flows' },
  { symbol: '^N225', name: 'Nikkei 225', short: 'NIKKEI', region: 'Asia', impact: 'Asian morning session & yen carry-trade cue' },
  { symbol: '^HSI', name: 'Hang Seng', short: 'HANG SENG', region: 'Asia', impact: 'China/EM allocation competition & metal demand' },
  { symbol: '000001.SS', name: 'Shanghai Composite', short: 'SHANGHAI', region: 'Asia', impact: 'China stimulus/slowdown proxy impacting Indian Metals' },
  { symbol: '^KS11', name: 'KOSPI', short: 'KOSPI', region: 'Asia', impact: 'Asian tech & export manufacturing bellwether' },
  { symbol: '^FTSE', name: 'FTSE 100', short: 'FTSE 100', region: 'Europe', impact: 'European session opening cue for Indian afternoon trade' },
  { symbol: '^GDAXI', name: 'DAX 40', short: 'DAX', region: 'Europe', impact: 'Eurozone industrial & global risk tone' },
];

export const FOREX_DRIVERS: InstrumentConfig[] = [
  { symbol: 'INR=X', name: 'USD / INR', short: 'USD/INR', impact: 'Weakening INR pressures FII returns & importers; helps IT/Pharma' },
  { symbol: 'DX-Y.NYB', name: 'US Dollar Index', short: 'DXY', impact: 'Stronger DXY (>105) tightens global EM liquidity' },
  { symbol: 'EURINR=X', name: 'EUR / INR', short: 'EUR/INR', impact: 'European trade & IT billing cross rate' },
  { symbol: 'GBPINR=X', name: 'GBP / INR', short: 'GBP/INR', impact: 'UK exposure for Tata Motors, TCS, Infosys' },
  { symbol: 'JPY=X', name: 'USD / JPY', short: 'USD/JPY', impact: 'Global yen carry trade stability indicator' },
];

export const COMMODITY_DRIVERS: InstrumentConfig[] = [
  { symbol: 'BZ=F', name: 'Brent Crude Oil', short: 'BRENT CRUDE', unit: '$/bbl', impact: 'India imports ~85% oil; spike hurts CAD, INR, OMCs, Paints, Aviation' },
  { symbol: 'CL=F', name: 'WTI Crude Oil', short: 'WTI CRUDE', unit: '$/bbl', impact: 'Global energy inflation benchmark' },
  { symbol: 'GC=F', name: 'Gold Futures', short: 'GOLD', unit: '$/oz', impact: 'Safe-haven demand; impacts Titan, Kalyan & NBFC gold lenders' },
  { symbol: 'SI=F', name: 'Silver Futures', short: 'SILVER', unit: '$/oz', impact: 'Industrial + precious metal sentiment' },
  { symbol: 'HG=F', name: 'Copper Futures', short: 'COPPER', unit: '$/lb', impact: 'Global growth bellwether; drives Hindalco, Vedanta, Tata Steel' },
  { symbol: 'NG=F', name: 'Natural Gas', short: 'NAT GAS', unit: '$/MMBtu', impact: 'Impacts IGL, MGL, Gujarat Gas & fertilizer input costs' },
];

export const YIELD_CRYPTO_DRIVERS: InstrumentConfig[] = [
  { symbol: '^TNX', name: 'US 10Y Treasury Yield', short: 'US 10Y YIELD', unit: '%', impact: 'Key FII hurdle rate; >4.5% triggers EM equity outflows' },
  { symbol: '^FVX', name: 'US 5Y Treasury Yield', short: 'US 5Y YIELD', unit: '%', impact: 'Medium-term Fed policy rate expectations' },
  { symbol: '^TYX', name: 'US 30Y Treasury Yield', short: 'US 30Y YIELD', unit: '%', impact: 'Long-duration global discount rate' },
  { symbol: 'BTC-USD', name: 'Bitcoin (USD)', short: 'BITCOIN', unit: '$', impact: '24/7 global speculative risk-on liquidity indicator' },
];

export const CORRELATION_TARGETS: Record<string, string> = {
  'NIFTY 50': '^NSEI',
  'BANK NIFTY': '^NSEBANK',
  'NIFTY IT': '^CNXIT',
};

export const CORRELATION_DRIVERS = [
  { key: 'SP500', symbol: '^GSPC', label: 'S&P 500' },
  { key: 'NASDAQ', symbol: '^IXIC', label: 'NASDAQ' },
  { key: 'USDINR', symbol: 'INR=X', label: 'USD/INR' },
  { key: 'DXY', symbol: 'DX-Y.NYB', label: 'DXY' },
  { key: 'BRENT', symbol: 'BZ=F', label: 'Brent Crude' },
  { key: 'US10Y', symbol: '^TNX', label: 'US 10Y Yield' },
  { key: 'GOLD', symbol: 'GC=F', label: 'Gold' },
  { key: 'INDIAVIX', symbol: '^INDIAVIX', label: 'India VIX' },
];

export const NIFTY50_HEAVYWEIGHTS = [
  { symbol: 'RELIANCE.NS', nse: 'RELIANCE', name: 'Reliance Industries', sector: 'Energy' },
  { symbol: 'HDFCBANK.NS', nse: 'HDFCBANK', name: 'HDFC Bank', sector: 'Banking' },
  { symbol: 'ICICIBANK.NS', nse: 'ICICIBANK', name: 'ICICI Bank', sector: 'Banking' },
  { symbol: 'INFY.NS', nse: 'INFY', name: 'Infosys', sector: 'IT' },
  { symbol: 'TCS.NS', nse: 'TCS', name: 'Tata Consultancy Services', sector: 'IT' },
  { symbol: 'BHARTIARTL.NS', nse: 'BHARTIARTL', name: 'Bharti Airtel', sector: 'Telecom' },
  { symbol: 'SBIN.NS', nse: 'SBIN', name: 'State Bank of India', sector: 'Banking' },
  { symbol: 'LT.NS', nse: 'LT', name: 'Larsen & Toubro', sector: 'Infra' },
  { symbol: 'ITC.NS', nse: 'ITC', name: 'ITC Limited', sector: 'FMCG' },
  { symbol: 'KOTAKBANK.NS', nse: 'KOTAKBANK', name: 'Kotak Mahindra Bank', sector: 'Banking' },
  { symbol: 'AXISBANK.NS', nse: 'AXISBANK', name: 'Axis Bank', sector: 'Banking' },
  { symbol: 'HINDUNILVR.NS', nse: 'HINDUNILVR', name: 'Hindustan Unilever', sector: 'FMCG' },
  { symbol: 'BAJFINANCE.NS', nse: 'BAJFINANCE', name: 'Bajaj Finance', sector: 'Finance' },
  { symbol: 'MARUTI.NS', nse: 'MARUTI', name: 'Maruti Suzuki', sector: 'Auto' },
  { symbol: 'M&M.NS', nse: 'M&M', name: 'Mahindra & Mahindra', sector: 'Auto' },
  { symbol: 'SUNPHARMA.NS', nse: 'SUNPHARMA', name: 'Sun Pharma', sector: 'Pharma' },
  { symbol: 'TATASTEEL.NS', nse: 'TATASTEEL', name: 'Tata Steel', sector: 'Metals' },
  { symbol: 'NTPC.NS', nse: 'NTPC', name: 'NTPC Limited', sector: 'Power' },
  { symbol: 'HCLTECH.NS', nse: 'HCLTECH', name: 'HCL Technologies', sector: 'IT' },
  { symbol: 'ASIANPAINT.NS', nse: 'ASIANPAINT', name: 'Asian Paints', sector: 'Consumer' },
  { symbol: 'TITAN.NS', nse: 'TITAN', name: 'Titan Company', sector: 'Consumer' },
  { symbol: 'ADANIPORTS.NS', nse: 'ADANIPORTS', name: 'Adani Ports', sector: 'Infra' },
  { symbol: 'ULTRACEMCO.NS', nse: 'ULTRACEMCO', name: 'UltraTech Cement', sector: 'Materials' },
  { symbol: 'BEL.NS', nse: 'BEL', name: 'Bharat Electronics', sector: 'Defence' },
];

export const QUICK_WATCHLIST_PRESETS: Record<string, string[]> = {
  'Indian Indices': ['^NSEI', '^NSEBANK', '^BSESN', 'NIFTY_FIN_SERVICE.NS', '^CNXIT', '^CNXAUTO', '^CNXPHARMA', '^CNXMETAL', '^INDIAVIX'],
  'Nifty Heavyweights': ['RELIANCE.NS', 'HDFCBANK.NS', 'ICICIBANK.NS', 'INFY.NS', 'TCS.NS', 'BHARTIARTL.NS', 'SBIN.NS', 'LT.NS', 'ITC.NS', 'BAJFINANCE.NS'],
  'Global & Macro': ['^GSPC', '^IXIC', 'INR=X', 'DX-Y.NYB', 'BZ=F', 'GC=F', '^TNX', '^N225', '^HSI'],
};

export const NEWS_RSS_FEEDS = [
  { source: 'CNBC-TV18', url: 'https://www.cnbctv18.com/commonfeeds/v1/cne/rss/market.xml' },
  { source: 'Economic Times', url: 'https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms' },
  { source: 'LiveMint Markets', url: 'https://www.livemint.com/rss/markets' },
  { source: 'Business Standard', url: 'https://www.business-standard.com/rss/markets-106.rss' },
  { source: 'Moneycontrol', url: 'https://www.moneycontrol.com/rss/marketreports.xml' },
  { source: 'NDTV Profit', url: 'https://feeds.feedburner.com/ndtvprofit-latest' },
  { source: 'Zee Business', url: 'https://www.zeebiz.com/india-markets.xml' },
  { source: 'RBI Official', url: 'https://www.rbi.org.in/pressreleases_rss.xml' },
  { source: 'Google News IN', url: 'https://news.google.com/rss/search?q=Nifty+OR+Sensex+OR+RBI+OR+Indian+stock+market&hl=en-IN&gl=IN&ceid=IN:en' },
  { source: 'Global Macro Wire', url: 'https://news.google.com/rss/search?q=Federal+Reserve+OR+Brent+crude+OR+US+10Y+yield+OR+FII+India&hl=en-IN&gl=IN&ceid=IN:en' },
];

/** Approximate NIFTY 50 constituent free-float index weights (%) for live point attribution */
export const NIFTY50_WEIGHTS: { symbol: string; nse: string; weight: number }[] = [
  { symbol: 'HDFCBANK.NS', nse: 'HDFCBANK', weight: 12.6 },
  { symbol: 'ICICIBANK.NS', nse: 'ICICIBANK', weight: 8.6 },
  { symbol: 'RELIANCE.NS', nse: 'RELIANCE', weight: 8.4 },
  { symbol: 'INFY.NS', nse: 'INFY', weight: 5.8 },
  { symbol: 'BHARTIARTL.NS', nse: 'BHARTIARTL', weight: 4.4 },
  { symbol: 'LT.NS', nse: 'LT', weight: 4.0 },
  { symbol: 'ITC.NS', nse: 'ITC', weight: 3.7 },
  { symbol: 'TCS.NS', nse: 'TCS', weight: 3.6 },
  { symbol: 'SBIN.NS', nse: 'SBIN', weight: 3.2 },
  { symbol: 'AXISBANK.NS', nse: 'AXISBANK', weight: 3.0 },
  { symbol: 'KOTAKBANK.NS', nse: 'KOTAKBANK', weight: 2.8 },
  { symbol: 'M&M.NS', nse: 'M&M', weight: 2.4 },
  { symbol: 'BAJFINANCE.NS', nse: 'BAJFINANCE', weight: 2.1 },
  { symbol: 'HINDUNILVR.NS', nse: 'HINDUNILVR', weight: 2.0 },
  { symbol: 'SUNPHARMA.NS', nse: 'SUNPHARMA', weight: 1.8 },
  { symbol: 'NTPC.NS', nse: 'NTPC', weight: 1.6 },
  { symbol: 'MARUTI.NS', nse: 'MARUTI', weight: 1.5 },
  { symbol: 'HCLTECH.NS', nse: 'HCLTECH', weight: 1.5 },
  { symbol: 'TITAN.NS', nse: 'TITAN', weight: 1.3 },
  { symbol: 'ULTRACEMCO.NS', nse: 'ULTRACEMCO', weight: 1.3 },
  { symbol: 'TATASTEEL.NS', nse: 'TATASTEEL', weight: 1.1 },
  { symbol: 'ADANIPORTS.NS', nse: 'ADANIPORTS', weight: 0.9 },
  { symbol: 'ASIANPAINT.NS', nse: 'ASIANPAINT', weight: 0.9 },
  { symbol: 'BEL.NS', nse: 'BEL', weight: 0.9 },
];

export const NSE_OPTION_INDICES = ['NIFTY', 'BANKNIFTY', 'FINNIFTY', 'MIDCPNIFTY'];

export const SECTOR_YAHOO_MAP: Record<string, string> = {
  'NIFTY BANK': '^NSEBANK',
  'NIFTY IT': '^CNXIT',
  'NIFTY AUTO': '^CNXAUTO',
  'NIFTY PHARMA': '^CNXPHARMA',
  'NIFTY METAL': '^CNXMETAL',
  'NIFTY FMCG': '^CNXFMCG',
  'NIFTY ENERGY': '^CNXENERGY',
  'NIFTY REALTY': '^CNXREALTY',
  'NIFTY PSU BANK': '^CNXPSUBANK',
  'NIFTY INFRA': '^CNXINFRA',
  'NIFTY MEDIA': '^CNXMEDIA',
  'NIFTY INDIA CONSUMPTION': '^CNXCONSUM',
  'NIFTY FINANCIAL SERVICES': 'NIFTY_FIN_SERVICE.NS',
  'NIFTY MIDCAP 100': 'NIFTY_MIDCAP_100.NS',
  'NIFTY MIDCAP 50': '^NSEMDCP50',
  'NIFTY 500': '^CRSLDX',
};

export const PULSE_MACRO_SYMBOLS: InstrumentConfig[] = [
  { symbol: 'INR=X', name: 'USD / INR', short: 'USD/INR', currency: 'INR' },
  { symbol: 'DX-Y.NYB', name: 'US Dollar Index', short: 'DXY' },
  { symbol: 'BZ=F', name: 'Brent Crude Oil', short: 'BRENT', unit: '$/bbl' },
  { symbol: 'GC=F', name: 'Gold Futures', short: 'GOLD', unit: '$/oz' },
  { symbol: '^TNX', name: 'US 10Y Treasury Yield', short: 'US 10Y', unit: '%' },
  { symbol: '^GSPC', name: 'S&P 500', short: 'S&P 500' },
  { symbol: '^IXIC', name: 'NASDAQ Composite', short: 'NASDAQ' },
];
