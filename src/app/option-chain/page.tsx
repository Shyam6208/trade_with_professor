import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_NAME, SITE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Live NSE Option Chain Analysis — PCR, Max Pain, IV Skew & Greeks',
  description:
    'Analyze live NIFTY, BANKNIFTY, FINNIFTY, MIDCPNIFTY, and NSE stock option chains with Put-Call Ratio (PCR), Max Pain, ATM Straddle range, IV vs HV20 volatility edge, Gamma Squeeze alerts, and Black-Scholes Greeks.',
  alternates: { canonical: '/option-chain' },
  openGraph: {
    title: `Live NSE Option Chain Analysis | ${SITE_NAME}`,
    description:
      'PCR, Max Pain, IV Skew, HV20 spread, Gamma alerts & multi-leg Strategy Payoff Lab for Indian F&O traders.',
    url: `${SITE_URL}/option-chain`,
  },
};

export default function OptionChainSeoPage() {
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAME, item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Option Chain Analysis', item: `${SITE_URL}/option-chain` },
    ],
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-12 text-slate-200">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <Link href="/" className="text-xs font-semibold text-emerald-400 hover:underline">
        ← Back to Live Terminal
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight text-white">
        Live NSE Option Chain — PCR, Max Pain, IV Skew & Black-Scholes Greeks
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-400">
        ArthaPulse connects directly to live NSE derivatives data to give Indian F&O traders instant clarity on institutional positioning across NIFTY, BANKNIFTY, FINNIFTY, MIDCPNIFTY, and liquid equity options like RELIANCE, HDFCBANK, TCS, and INFY.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0c121e] p-5">
          <h2 className="text-base font-semibold text-emerald-300">PCR, Max Pain & OI Walls</h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Track live Put-Call Ratio (OI and volume), exact payout-minimizing Max Pain strike, and the top Call Resistance / Put Support walls with strike-by-strike Change in OI bar charts.
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0c121e] p-5">
          <h2 className="text-base font-semibold text-sky-300">IV Skew, HV20 Edge & Gamma Alerts</h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Compare live ATM Implied Volatility against 20-day realized historical volatility (HV20) to know whether options are rich (credit spread edge) or cheap (directional buy edge), plus automatic proximity warnings near heavy OI walls.
          </p>
        </div>
      </div>

      <div className="mt-8">
        <Link
          href="/?tab=options"
          className="inline-flex items-center rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
        >
          Open Live Option Chain Terminal →
        </Link>
      </div>
    </main>
  );
}
