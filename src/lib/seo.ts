export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://trade-with-professor.vercel.app'
).replace(/\/$/, '');

export const SITE_NAME = 'ArthaPulse';
export const SITE_TITLE = 'ArthaPulse — Live Indian Stock Market, Option Chain & Macro Trading Terminal';
export const SITE_DESCRIPTION =
  'Real-time Indian stock market trading analysis terminal featuring live NIFTY 50, Bank Nifty, GIFT Nifty, NSE Option Chain with Greeks & Max Pain, FII/DII flows, USD/INR, Brent Crude, US 10Y yield correlations, CPR pivots, and breaking RBI & market news.';

export const SITE_KEYWORDS = [
  'Indian stock market live',
  'NIFTY 50 live chart',
  'Bank Nifty live analysis',
  'GIFT Nifty live',
  'NSE Option Chain live',
  'NIFTY PCR and Max Pain',
  'Option Greeks calculator India',
  'FII DII data today',
  'India VIX live',
  'Brent crude impact on Nifty',
  'USD INR live impact Indian market',
  'US 10Y yield FII flows',
  'CPR pivot points Nifty',
  'ORB breakout strategy India',
  'F&O OI spurts scanner',
  'intraday trading terminal India',
  'Black Scholes calculator INR',
  'Indian brokerage calculator',
];

export const DEFAULT_FAQS = [
  {
    q: 'What live Indian market data does ArthaPulse provide?',
    a: 'ArthaPulse streams live NIFTY 50, BANK NIFTY, SENSEX, FINNIFTY, NIFTY IT, India VIX, GIFT Nifty, market-wide advance/decline breadth, 139 NSE indices, FII/DII cash flows, F&O OI spurts, 5-level equity order books, and live NSE Option Chain data with Black-Scholes Greeks.',
  },
  {
    q: 'Which global macro factors affect the Indian stock market?',
    a: 'Indian equities react strongly to US equity indices (S&P 500, NASDAQ), US 10-Year Treasury Yield, US Dollar Index (DXY), USD/INR exchange rate, Brent Crude Oil prices, Asian markets (Nikkei, Hang Seng), and daily FII/DII institutional cash flows. ArthaPulse tracks all of them live with 60-day measured Pearson correlations against NIFTY 50, BANK NIFTY, and NIFTY IT.',
  },
  {
    q: 'How are PCR, Max Pain, and Option Greeks calculated?',
    a: 'Put-Call Ratio (PCR) is computed directly from live NSE Option Chain Open Interest and volume. Max Pain is calculated as the settlement strike minimizing total intrinsic payout for option writers. Delta, Gamma, Theta, and Vega are computed using the Black-Scholes-Merton model with live strike implied volatility and a 6.5% India risk-free rate proxy.',
  },
  {
    q: 'Does ArthaPulse include intraday tools like CPR, ORB, and Risk Management?',
    a: 'Yes. Chart Studio includes Central Pivot Range (CPR), Floor and Camarilla pivots, PDH/PDL/PDC, 15-minute Opening Range Breakout (ORB) levels, Multi-Timeframe Confluence (5m, 15m, 1H, 1D), ATR-based stop-loss sizing, Position Size & NSE Brokerage calculators, and a Trade Journal with Daily Risk Guard.',
  },
];
