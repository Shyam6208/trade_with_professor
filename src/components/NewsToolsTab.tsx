'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, ExternalLink, Newspaper, Scale, ShieldCheck, Sigma } from 'lucide-react';
import { api } from '@/lib/api';
import type { NewsResponse } from '@/lib/types';
import { formatNumber, timeAgo } from '@/lib/format';

const NEWS_CATEGORIES = ['All', 'RBI & Rates', 'FII & Flows', 'Crude & Forex', 'Nifty & F&O', 'US & Global', 'Stocks & Market'];

export const NewsToolsTab: React.FC = () => {
  const [news, setNews] = useState<NewsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [catFilter, setCatFilter] = useState('All');
  const [newsSearch, setNewsSearch] = useState('');

  const [capital, setCapital] = useState(500000);
  const [riskPct, setRiskPct] = useState(1.0);
  const [entryPx, setEntryPx] = useState(1250);
  const [slPx, setSlPx] = useState(1225);
  const [targetPx, setTargetPx] = useState(1310);

  const [segment, setSegment] = useState<'intraday' | 'delivery' | 'futures' | 'options'>('intraday');
  const [buyPx, setBuyPx] = useState(1000);
  const [sellPx, setSellPx] = useState(1015);
  const [qty, setQty] = useState(100);
  const [brokerageFlat, setBrokerageFlat] = useState(20);

  // Black-Scholes Option Fair Value & Greeks Simulator
  const [bsSpot, setBsSpot] = useState(25730);
  const [bsStrike, setBsStrike] = useState(25750);
  const [bsDays, setBsDays] = useState(4);
  const [bsIv, setBsIv] = useState(13.4);
  const [bsRate, setBsRate] = useState(6.5);

  const bsOut = useMemo(() => {
    const S = Math.max(1, bsSpot);
    const K = Math.max(1, bsStrike);
    const T = Math.max(bsDays, 0.25) / 365;
    const sigma = Math.max(bsIv, 0.5) / 100;
    const r = bsRate / 100;
    const sqrtT = Math.sqrt(T);
    const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
    const d2 = d1 - sigma * sqrtT;
    const pdf = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
    const cdf = (x: number) => {
      const sign = x < 0 ? -1 : 1;
      const ax = Math.abs(x) / Math.sqrt(2);
      const t = 1 / (1 + 0.3275911 * ax);
      const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-ax * ax);
      return 0.5 * (1 + sign * y);
    };
    const disc = Math.exp(-r * T);
    const call = S * cdf(d1) - K * disc * cdf(d2);
    const put = K * disc * cdf(-d2) - S * cdf(-d1);
    const gamma = pdf(d1) / (S * sigma * sqrtT);
    const vega = (S * pdf(d1) * sqrtT) / 100;
    const callDelta = cdf(d1);
    const putDelta = callDelta - 1;
    const callTheta = (-(S * pdf(d1) * sigma) / (2 * sqrtT) - r * K * disc * cdf(d2)) / 365;
    const putTheta = (-(S * pdf(d1) * sigma) / (2 * sqrtT) + r * K * disc * cdf(-d2)) / 365;
    return { call, put, gamma, vega, callDelta, putDelta, callTheta, putTheta };
  }, [bsSpot, bsStrike, bsDays, bsIv, bsRate]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getNews()
      .then((res) => {
        if (active) setNews(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredNews = useMemo(() => {
    return (news?.articles || []).filter((a) => {
      if (catFilter !== 'All' && a.category !== catFilter) return false;
      if (newsSearch.trim()) {
        const q = newsSearch.toLowerCase();
        return a.title.toLowerCase().includes(q) || a.summary.toLowerCase().includes(q) || a.source.toLowerCase().includes(q);
      }
      return true;
    });
  }, [news, catFilter, newsSearch]);

  const riskRupees = (capital * riskPct) / 100;
  const riskPerShare = Math.abs(entryPx - slPx);
  const recommendedQty = riskPerShare > 0 ? Math.floor(riskRupees / riskPerShare) : 0;
  const capitalDeployed = recommendedQty * entryPx;
  const rewardPerShare = Math.abs(targetPx - entryPx);
  const rrRatio = riskPerShare > 0 ? rewardPerShare / riskPerShare : 0;
  const potentialProfit = recommendedQty * rewardPerShare;

  const charges = useMemo(() => {
    const buyVal = buyPx * qty;
    const sellVal = sellPx * qty;
    const turnover = buyVal + sellVal;

    let brokerage = 0;
    let stt = 0;
    let txnCharge = 0;
    let stampDuty = 0;

    if (segment === 'intraday') {
      brokerage = Math.min(brokerageFlat, buyVal * 0.0003) + Math.min(brokerageFlat, sellVal * 0.0003);
      stt = sellVal * 0.00025;
      txnCharge = turnover * 0.0000297;
      stampDuty = buyVal * 0.00003;
    } else if (segment === 'delivery') {
      brokerage = 0;
      stt = turnover * 0.001;
      txnCharge = turnover * 0.0000297;
      stampDuty = buyVal * 0.00015;
    } else if (segment === 'futures') {
      brokerage = Math.min(brokerageFlat, buyVal * 0.0003) + Math.min(brokerageFlat, sellVal * 0.0003);
      stt = sellVal * 0.0002;
      txnCharge = turnover * 0.0000173;
      stampDuty = buyVal * 0.00002;
    } else {
      brokerage = brokerageFlat * 2;
      stt = sellVal * 0.001;
      txnCharge = turnover * 0.0003503;
      stampDuty = buyVal * 0.00003;
    }

    const sebiFee = turnover * 0.000001;
    const ipft = turnover * (segment === 'options' ? 0.000005 : 0.000001);
    const gst = (brokerage + txnCharge + sebiFee) * 0.18;
    const totalCharges = brokerage + stt + txnCharge + stampDuty + sebiFee + ipft + gst;
    const grossPnl = sellVal - buyVal;
    const netPnl = grossPnl - totalCharges;
    const breakevenPts = qty > 0 ? totalCharges / qty : 0;

    return { brokerage, stt, txnCharge, stampDuty, sebiFee, gst, totalCharges, grossPnl, netPnl, breakevenPts };
  }, [segment, buyPx, sellPx, qty, brokerageFlat]);

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
      <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4 xl:col-span-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-semibold text-white">Live Indian Markets & Macro News Wire</h3>
          </div>
          <input
            type="text"
            value={newsSearch}
            onChange={(e) => setNewsSearch(e.target.value)}
            placeholder="Search RBI, Nifty, Crude, Fed..."
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-white placeholder-slate-500 outline-none"
          />
        </div>

        <div className="mb-3 flex flex-wrap gap-1.5">
          {NEWS_CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCatFilter(c)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                catFilter === c
                  ? 'bg-emerald-500 font-semibold text-slate-950'
                  : 'border border-slate-800 bg-slate-900/60 text-slate-400 hover:text-white'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {loading && !news ? (
          <div className="py-12 text-center text-sm text-slate-400">Aggregating ET, LiveMint, Business Standard, Moneycontrol...</div>
        ) : (
          <div className="max-h-[720px] space-y-2.5 overflow-y-auto pr-1">
            {filteredNews.map((art, i) => (
              <a
                key={`${art.link}-${i}`}
                href={art.link}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-lg border border-slate-800/80 bg-slate-900/40 p-3 transition hover:border-emerald-500/40 hover:bg-slate-900/80"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-semibold text-sky-300">
                      {art.source}
                    </span>
                    <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-300">
                      {art.category}
                    </span>
                    <span className="text-slate-500">{timeAgo(art.publishedAt)}</span>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                </div>
                <h4 className="mt-1.5 text-sm font-semibold leading-snug text-slate-100">{art.title}</h4>
                {art.summary && <p className="mt-1 text-xs leading-relaxed text-slate-400">{art.summary}</p>}
              </a>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-4 xl:col-span-5">
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
          <div className="mb-3 flex items-center gap-2">
            <Scale className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-semibold text-white">Position Size & Risk-Reward Calculator</h3>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3">
            <label className="block">
              <span className="text-slate-400">Capital (₹)</span>
              <input
                type="number"
                value={capital}
                onChange={(e) => setCapital(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-white outline-none"
              />
            </label>
            <label className="block">
              <span className="text-slate-400">Risk per Trade (%)</span>
              <input
                type="number"
                step="0.25"
                value={riskPct}
                onChange={(e) => setRiskPct(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-white outline-none"
              />
            </label>
            <label className="block">
              <span className="text-slate-400">Entry (₹)</span>
              <input
                type="number"
                value={entryPx}
                onChange={(e) => setEntryPx(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-white outline-none"
              />
            </label>
            <label className="block">
              <span className="text-slate-400">Stop Loss (₹)</span>
              <input
                type="number"
                value={slPx}
                onChange={(e) => setSlPx(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-rose-300 outline-none"
              />
            </label>
            <label className="block">
              <span className="text-slate-400">Target (₹)</span>
              <input
                type="number"
                value={targetPx}
                onChange={(e) => setTargetPx(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-emerald-300 outline-none"
              />
            </label>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs">
            <div>
              <div className="text-slate-400">Recommended Qty</div>
              <div className="font-mono-num text-lg font-bold text-white">{recommendedQty.toLocaleString('en-IN')}</div>
            </div>
            <div>
              <div className="text-slate-400">Risk : Reward</div>
              <div className={`font-mono-num text-lg font-bold ${rrRatio >= 2 ? 'text-emerald-400' : 'text-amber-300'}`}>
                1 : {rrRatio.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-slate-400">Max Risk</div>
              <div className="font-mono-num font-semibold text-rose-400">₹{formatNumber(riskRupees, 0)}</div>
            </div>
            <div>
              <div className="text-slate-400">Target Profit</div>
              <div className="font-mono-num font-semibold text-emerald-400">
                ₹{formatNumber(potentialProfit, 0)} (Cap ₹{formatNumber(capitalDeployed, 0)})
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-white">Indian Brokerage & Tax Estimator</h3>
            </div>
            <span className="flex items-center gap-1 text-[10px] text-slate-400">
              <ShieldCheck className="h-3 w-3 text-emerald-400" /> NSE Rates
            </span>
          </div>

          <div className="mb-3 grid grid-cols-4 gap-1 rounded-lg border border-slate-800 bg-slate-900/70 p-1 text-xs">
            {(
              [
                ['intraday', 'Intraday'],
                ['delivery', 'Delivery'],
                ['futures', 'Futures'],
                ['options', 'Options'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                onClick={() => setSegment(k)}
                className={`rounded py-1 font-medium transition ${
                  segment === k ? 'bg-sky-500 font-semibold text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
            <label className="block">
              <span className="text-slate-400">Buy Price</span>
              <input
                type="number"
                value={buyPx}
                onChange={(e) => setBuyPx(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono-num text-white outline-none"
              />
            </label>
            <label className="block">
              <span className="text-slate-400">Sell Price</span>
              <input
                type="number"
                value={sellPx}
                onChange={(e) => setSellPx(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono-num text-white outline-none"
              />
            </label>
            <label className="block">
              <span className="text-slate-400">Quantity</span>
              <input
                type="number"
                value={qty}
                onChange={(e) => setQty(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono-num text-white outline-none"
              />
            </label>
            <label className="block">
              <span className="text-slate-400">Brok / Order</span>
              <input
                type="number"
                value={brokerageFlat}
                onChange={(e) => setBrokerageFlat(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono-num text-white outline-none"
              />
            </label>
          </div>

          <div className="mt-3 space-y-1.5 rounded-lg border border-slate-800 bg-slate-900/60 p-3 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Brokerage + NSE Txn + SEBI + Stamp + GST</span>
              <span className="font-mono-num text-amber-300">₹{formatNumber(charges.totalCharges, 2)}</span>
            </div>
            <div className="flex justify-between text-[11px] text-slate-500">
              <span>
                Brok ₹{charges.brokerage.toFixed(1)} | STT ₹{charges.stt.toFixed(1)} | Txn ₹{charges.txnCharge.toFixed(1)} | Stamp ₹
                {charges.stampDuty.toFixed(1)} | GST ₹{charges.gst.toFixed(1)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-800 pt-2">
              <span className="text-slate-300">Points to Breakeven</span>
              <span className="font-mono-num font-semibold text-white">{charges.breakevenPts.toFixed(2)} pts</span>
            </div>
            <div className="flex justify-between">
              <span className="font-semibold text-slate-200">Net P&L After All Charges</span>
              <span className={`font-mono-num text-base font-bold ${charges.netPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {charges.netPnl >= 0 ? '+' : ''}₹{formatNumber(charges.netPnl, 2)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
          <div className="mb-3 flex items-center gap-2">
            <Sigma className="h-4 w-4 text-purple-400" />
            <h3 className="text-sm font-semibold text-white">Black-Scholes Option & Greeks Lab</h3>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
            <label className="block">
              <span className="text-slate-400">Spot</span>
              <input type="number" value={bsSpot} onChange={(e) => setBsSpot(Number(e.target.value) || 0)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono-num text-white outline-none" />
            </label>
            <label className="block">
              <span className="text-slate-400">Strike</span>
              <input type="number" value={bsStrike} onChange={(e) => setBsStrike(Number(e.target.value) || 0)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono-num text-white outline-none" />
            </label>
            <label className="block">
              <span className="text-slate-400">Days</span>
              <input type="number" value={bsDays} onChange={(e) => setBsDays(Number(e.target.value) || 0)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono-num text-white outline-none" />
            </label>
            <label className="block">
              <span className="text-slate-400">IV %</span>
              <input type="number" step="0.5" value={bsIv} onChange={(e) => setBsIv(Number(e.target.value) || 0)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono-num text-white outline-none" />
            </label>
            <label className="block">
              <span className="text-slate-400">Rate %</span>
              <input type="number" step="0.25" value={bsRate} onChange={(e) => setBsRate(Number(e.target.value) || 0)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono-num text-white outline-none" />
            </label>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-mono-num">
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] p-2.5">
              <div className="text-[11px] font-sans text-emerald-300">Call Fair Value</div>
              <div className="text-lg font-bold text-white">₹{bsOut.call.toFixed(2)}</div>
              <div className="mt-1 text-[10px] text-slate-400">Δ {bsOut.callDelta.toFixed(3)} · Θ {bsOut.callTheta.toFixed(2)}/d</div>
            </div>
            <div className="rounded-lg border border-rose-500/20 bg-rose-500/[0.06] p-2.5">
              <div className="text-[11px] font-sans text-rose-300">Put Fair Value</div>
              <div className="text-lg font-bold text-white">₹{bsOut.put.toFixed(2)}</div>
              <div className="mt-1 text-[10px] text-slate-400">Δ {bsOut.putDelta.toFixed(3)} · Θ {bsOut.putTheta.toFixed(2)}/d</div>
            </div>
            <div className="col-span-2 flex justify-between rounded bg-slate-900/60 px-3 py-1.5 text-[11px] text-slate-300">
              <span>Gamma: <strong>{bsOut.gamma.toFixed(5)}</strong></span>
              <span>Vega (per 1% IV): <strong>₹{bsOut.vega.toFixed(2)}</strong></span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
