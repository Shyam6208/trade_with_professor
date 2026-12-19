import Link from 'next/link';
import { TradingTerminal } from '@/components/TradingTerminal';
import { DEFAULT_FAQS, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/seo';

export default function HomePage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: SITE_URL,
        name: SITE_NAME,
        description: SITE_DESCRIPTION,
        inLanguage: 'en-IN',
      },
      {
        '@type': 'SoftwareApplication',
        name: `${SITE_NAME} Trading Terminal`,
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'Web',
        url: SITE_URL,
        description: SITE_DESCRIPTION,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'INR',
        },
        featureList: [
          '1-second SSE live Indian market ticks (NIFTY 50, Bank Nifty, Sensex, GIFT Nifty)',
          'Live NSE Option Chain with PCR, Max Pain, IV Skew, HV20 spread and Black-Scholes Greeks',
          'Global Macro Impact Engine with 60-day Pearson correlations (USD/INR, Brent, US 10Y, DXY)',
          'Technical Chart Studio with CPR, Floor/Camarilla pivots, PDH/PDL, ORB 15m, and MTF Confluence',
          'F&O OI Spurts Scanner, Heavyweight Technical Screener, CSV Export',
          'Trade Journal, Daily Risk Guard, Position Size and NSE Brokerage Calculators',
          'Breaking News Wire across 10 Indian financial and RBI official RSS feeds',
        ],
      },
      {
        '@type': 'FAQPage',
        mainEntity: DEFAULT_FAQS.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.a,
          },
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <TradingTerminal />

      {/* Server-rendered semantic overview & FAQ for search indexing and trader reference */}
      <section
        aria-label="About ArthaPulse Indian Trading Analysis Platform"
        className="border-t border-slate-800/70 bg-[#070b13] px-4 py-10"
      >
        <div className="mx-auto max-w-[1600px] space-y-8">
          <div className="max-w-4xl">
            <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              ArthaPulse — Live Indian Stock Market, Option Chain & Global Macro Analysis Terminal
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Built for active Indian equity, F&O, and swing traders who need genuine real-time market context in one fast workspace. Track live NIFTY 50, BANK NIFTY, SENSEX, GIFT Nifty, India VIX, institutional FII/DII flows, NSE advance/decline breadth, and every major global macro driver — including USD/INR, Brent Crude Oil, US 10Y Treasury yields, DXY, S&P 500, and NASDAQ — alongside 10 live Indian financial and RBI breaking news wires.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Link
              href="/option-chain"
              className="rounded-xl border border-slate-800 bg-[#0c121e] p-4 transition hover:border-emerald-500/40"
            >
              <h2 className="text-sm font-semibold text-emerald-300">
                NSE Option Chain, PCR, Max Pain & Greeks →
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Live NIFTY, BANKNIFTY, FINNIFTY, MIDCPNIFTY & equity option chains with IV Skew curve, HV20 vs IV edge, Gamma Squeeze alerts, and Strategy Payoff Lab.
              </p>
            </Link>

            <Link
              href="/global-macro"
              className="rounded-xl border border-slate-800 bg-[#0c121e] p-4 transition hover:border-sky-500/40"
            >
              <h2 className="text-sm font-semibold text-sky-300">
                Global Macro Impact & 60D Correlations →
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                See exactly how Brent Crude, USD/INR, DXY, US 10Y yields, NASDAQ, and Hang Seng move NIFTY 50, BANK NIFTY, and NIFTY IT with measured rolling correlations.
              </p>
            </Link>

            <Link
              href="/technical-analysis"
              className="rounded-xl border border-slate-800 bg-[#0c121e] p-4 transition hover:border-amber-500/40"
            >
              <h2 className="text-sm font-semibold text-amber-300">
                CPR, PDH/PDL, ORB 15m & OI Spurts Scanner →
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Multi-timeframe confluence (5m/15m/1H/1D), Floor & Camarilla pivots, ATR-based dynamic stop-loss sizing, F&O OI buildup scanner, and Risk Guard journal.
              </p>
            </Link>
          </div>

          <div className="space-y-2.5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Frequently Asked Questions
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {DEFAULT_FAQS.map((item) => (
                <details
                  key={item.q}
                  className="rounded-lg border border-slate-800/80 bg-[#0c121e] px-4 py-3 text-xs"
                >
                  <summary className="cursor-pointer font-semibold text-slate-200">
                    {item.q}
                  </summary>
                  <p className="mt-2 leading-relaxed text-slate-400">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
