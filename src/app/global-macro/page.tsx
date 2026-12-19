import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_NAME, SITE_URL } from '@/lib/seo';

export const metadata: Metadata = {
  title: 'Global Macro Drivers Affecting Indian Stock Market — Correlations & FII Flows',
  description:
    'Live tracker for GIFT Nifty, USD/INR, Brent Crude Oil, US 10Y Treasury Yield, DXY, S&P 500, NASDAQ, Nikkei, Hang Seng, Gold, and FII/DII flows with measured 60-day correlations against NIFTY 50, BANK NIFTY, and NIFTY IT.',
  alternates: { canonical: '/global-macro' },
  openGraph: {
    title: `Global Macro Impact on Indian Market | ${SITE_NAME}`,
    description:
      'Live cross-asset scorecard and 60-day Pearson correlations showing what really moves NIFTY 50 and Indian sectors.',
    url: `${SITE_URL}/global-macro`,
  },
};

export default function GlobalMacroSeoPage() {
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: SITE_NAME, item: SITE_URL },
      { '@type': 'ListItem', position: 2, name: 'Global Macro Impact', item: `${SITE_URL}/global-macro` },
    ],
  };

  return (
    <main className="mx-auto max-w-4xl px-4 py-12 text-slate-200">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <Link href="/" className="text-xs font-semibold text-emerald-400 hover:underline">
        ← Back to Live Terminal
      </Link>
      <h1 className="mt-4 text-3xl font-bold tracking-tight text-white">
        Global Macro Drivers Affecting the Indian Stock Market
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-400">
        Indian equities do not move in isolation. Overnight US cues, crude oil spikes, currency weakness, and sovereign bond yields dictate FII risk appetite and sector rotation across IT, Banking, OMCs, Paints, Aviation, and Metals.
      </p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-800 bg-[#0c121e] p-5">
          <h2 className="text-base font-semibold text-amber-300">Brent Crude & USD/INR Pressure</h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            Because India imports ~85% of its crude oil, rising Brent prices widen the current account deficit and pressure INR, OMCs, paints, and aviation stocks — while a weaker Rupee can cushion IT and Pharma exporters.
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-[#0c121e] p-5">
          <h2 className="text-base font-semibold text-purple-300">US 10Y Yield, DXY & FII Flows</h2>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            When US 10-Year Treasury yields and the Dollar Index (DXY) climb, emerging-market hurdle rates rise and foreign institutional investors (FII/FPI) typically trim large-cap Indian bank and equity exposure.
          </p>
        </div>
      </div>

      <div className="mt-8">
        <Link
          href="/?tab=macro"
          className="inline-flex items-center rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-sky-400"
        >
          Explore Live Macro Correlation Hub →
        </Link>
      </div>
    </main>
  );
}
