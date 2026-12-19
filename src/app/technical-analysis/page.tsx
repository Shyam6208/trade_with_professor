import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_NAME, SITE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Indian Stock Technical Analysis — CPR, PDH/PDL, ORB 15m & OI Spurts Scanner',
  description:
    'Interactive TradingView-powered candlestick charts for NSE/BSE stocks with EMA 20/50/200, Bollinger Bands, VWAP, RSI, MACD, CPR/Floor/Camarilla pivots, PDH/PDL, ORB 15m, MTF Confluence, and F&O OI Spurts scanner.',
  alternates: { canonical: '/technical-analysis' },
  openGraph: {
    title: `Indian Stock Technical Analysis & Screener | ${SITE_NAME}`,
    description:
      'Intraday CPR pivots, ORB 15m levels, Multi-Timeframe Confluence, ATR stop-loss sizing, and live NSE OI buildup screener.',
    url: `${SITE_URL}/technical-analysis`,
  },
};

export default function TechnicalAnalysisSeoPage() {
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAME, item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Technical Analysis', item: `${SITE_URL}/technical-analysis` },
    ],
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-12 text-slate-200">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <Link href="/" className="text-xs font-semibold text-emerald-400 hover:underline">
        ← Back to Live Terminal
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight text-white">
        Technical Analysis, CPR Pivots, ORB 15m & F&O OI Spurts Scanner
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-400">
        Combine clean price-action levels with derivatives buildup and multi-timeframe alignment before placing any intraday or swing trade on NSE.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0c121e] p-5">
          <h2 className="text-base font-semibold text-emerald-300">CPR, PDH/PDL & ORB 15m Levels</h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Identify Narrow CPR trending days vs Wide CPR range-bound sessions automatically, with Previous Day High/Low, 15-minute Opening Range Breakout lines, and 1.5× ATR dynamic stop-loss position sizing.
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0c121e] p-5">
          <h2 className="text-base font-semibold text-amber-300">F&O OI Spurts & Heavyweight Scanner</h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Sort live NSE derivatives underlyings into Long Buildup, Short Covering, Short Buildup, and Long Unwinding — and export filtered technical scans to CSV in one click.
          </p>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link
          href="/?tab=charts"
          className="inline-flex items-center rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
        >
          Launch Chart Studio →
        </Link>
        <Link
          href="/?tab=screener"
          className="inline-flex items-center rounded-lg border border-slate-700 bg-slate-900 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-emerald-500/40"
        >
          Open OI Spurts Scanner →
        </Link>
      </div>
    </main>
  );
}
