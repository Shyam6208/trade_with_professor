'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BookText, Download, Plus, ShieldAlert, Trash2, TrendingUp } from 'lucide-react';
import type { TradeLogEntry } from '@/lib/types';
import { formatNumber, pnlColor } from '@/lib/format';

const SETUPS = ['ORB Breakout', 'CPR Bounce', 'VWAP Reclaim', 'Short Covering', 'Swing Breakout', 'Option Selling', 'Other'];
const MISTAKES = ['None', 'FOMO Entry', 'Early Exit', 'Moved SL', 'Overtrading', 'Revenge Trade'];

export const JournalRiskTab: React.FC = () => {
  const [trades, setTrades] = useState<TradeLogEntry[]>([]);
  const [maxDailyLoss, setMaxDailyLoss] = useState<number>(5000);
  const [maxDailyTrades, setMaxDailyTrades] = useState<number>(5);

  const [symbol, setSymbol] = useState('NIFTY');
  const [side, setSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [entry, setEntry] = useState('');
  const [exit, setExit] = useState('');
  const [qty, setQty] = useState('75');
  const [riskRs, setRiskRs] = useState('2500');
  const [setup, setSetup] = useState(SETUPS[0]);
  const [mistake, setMistake] = useState(MISTAKES[0]);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('ap_journal');
      if (saved) setTrades(JSON.parse(saved));
      const cfg = localStorage.getItem('ap_risk_cfg');
      if (cfg) {
        const parsed = JSON.parse(cfg);
        if (parsed.maxDailyLoss) setMaxDailyLoss(parsed.maxDailyLoss);
        if (parsed.maxDailyTrades) setMaxDailyTrades(parsed.maxDailyTrades);
      }
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('ap_journal', JSON.stringify(trades));
    } catch {
      // Ignore
    }
  }, [trades]);

  useEffect(() => {
    try {
      localStorage.setItem('ap_risk_cfg', JSON.stringify({ maxDailyLoss, maxDailyTrades }));
    } catch {
      // Ignore
    }
  }, [maxDailyLoss, maxDailyTrades]);

  const addTrade = (e: React.FormEvent) => {
    e.preventDefault();
    const en = Number(entry);
    const ex = Number(exit);
    const q = Number(qty);
    const rk = Math.max(1, Number(riskRs) || 1);
    if (!symbol.trim() || Number.isNaN(en) || Number.isNaN(ex) || !q) return;
    const pnl = Number(((side === 'LONG' ? ex - en : en - ex) * q).toFixed(2));
    const rMult = Number((pnl / rk).toFixed(2));
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    setTrades((prev) => [
      {
        id: `${Date.now()}`,
        date: today,
        symbol: symbol.toUpperCase().trim(),
        side,
        entry: en,
        exit: ex,
        qty: q,
        riskRupees: rk,
        setup,
        mistake,
        notes: notes.trim(),
        pnl,
        rMultiple: rMult,
      },
      ...prev,
    ]);
    setEntry('');
    setExit('');
    setNotes('');
  };

  const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  const stats = useMemo(() => {
    const todayTrades = trades.filter((t) => t.date === todayKey);
    const todayPnl = todayTrades.reduce((a, b) => a + b.pnl, 0);
    const totalPnl = trades.reduce((a, b) => a + b.pnl, 0);
    const wins = trades.filter((t) => t.pnl > 0);
    const losses = trades.filter((t) => t.pnl <= 0);
    const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
    const grossWin = wins.reduce((a, b) => a + b.pnl, 0);
    const grossLoss = Math.abs(losses.reduce((a, b) => a + b.pnl, 0));
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0;
    const avgR = trades.length ? trades.reduce((a, b) => a + b.rMultiple, 0) / trades.length : 0;

    // Equity curve & Max Drawdown (oldest -> newest)
    const chron = [...trades].reverse();
    let eq = 0;
    let peak = 0;
    let maxDd = 0;
    const curve: number[] = [0];
    for (const t of chron) {
      eq += t.pnl;
      if (eq > peak) peak = eq;
      const dd = peak - eq;
      if (dd > maxDd) maxDd = dd;
      curve.push(eq);
    }

    const limitHit = todayPnl <= -Math.abs(maxDailyLoss) || todayTrades.length >= maxDailyTrades;

    return { todayTrades, todayPnl, totalPnl, winRate, profitFactor, avgR, maxDd, curve, limitHit };
  }, [trades, todayKey, maxDailyLoss, maxDailyTrades]);

  const exportCsv = () => {
    const headers = ['Date', 'Symbol', 'Side', 'Entry', 'Exit', 'Qty', 'RiskRs', 'PnL', 'R', 'Setup', 'Mistake', 'Notes'];
    const rows = trades.map((t) => [t.date, t.symbol, t.side, t.entry, t.exit, t.qty, t.riskRupees, t.pnl, t.rMultiple, t.setup, t.mistake, t.notes]);
    const csv = [headers.join(','), ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'arthapulse-trade-journal.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  // Equity curve SVG
  const eqSvg = useMemo(() => {
    if (stats.curve.length < 2) return null;
    const w = 640;
    const h = 110;
    const min = Math.min(...stats.curve, 0);
    const max = Math.max(...stats.curve, 100);
    const span = max - min || 1;
    const xOf = (i: number) => 16 + (i / (stats.curve.length - 1)) * (w - 32);
    const yOf = (v: number) => h - 14 - ((v - min) / span) * (h - 28);
    const path = stats.curve.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)},${yOf(v).toFixed(1)}`).join(' ');
    return { w, h, zeroY: yOf(0), path };
  }, [stats.curve]);

  return (
    <div className="space-y-4">
      {/* Daily Tilt & Risk Guard Banner */}
      {stats.limitHit && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-3 text-sm text-rose-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400" />
          <div>
            <strong>STOP TRADING — DAILY RISK GUARD TRIGGERED!</strong> Today P&L: ₹{formatNumber(stats.todayPnl, 0)} (Max Loss: ₹{formatNumber(maxDailyLoss, 0)}) · Trades Today: {stats.todayTrades.length}/{maxDailyTrades}. Protect your capital!
          </div>
        </div>
      )}

      {/* Risk KPI Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
          <div className="text-[11px] uppercase text-slate-400">Today P&L</div>
          <div className={`mt-1 font-mono-num text-lg font-bold ${pnlColor(stats.todayPnl)}`}>
            {stats.todayPnl >= 0 ? '+' : ''}₹{formatNumber(stats.todayPnl, 0)}
          </div>
          <div className="text-[10px] text-slate-500">{stats.todayTrades.length}/{maxDailyTrades} trades</div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
          <div className="text-[11px] uppercase text-slate-400">Total P&L</div>
          <div className={`mt-1 font-mono-num text-lg font-bold ${pnlColor(stats.totalPnl)}`}>
            {stats.totalPnl >= 0 ? '+' : ''}₹{formatNumber(stats.totalPnl, 0)}
          </div>
          <div className="text-[10px] text-slate-500">{trades.length} total trades</div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
          <div className="text-[11px] uppercase text-slate-400">Win Rate</div>
          <div className="mt-1 font-mono-num text-lg font-bold text-white">{stats.winRate.toFixed(1)}%</div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
          <div className="text-[11px] uppercase text-slate-400">Profit Factor</div>
          <div className="mt-1 font-mono-num text-lg font-bold text-emerald-300">
            {stats.profitFactor === Infinity ? '∞' : stats.profitFactor.toFixed(2)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
          <div className="text-[11px] uppercase text-slate-400">Expectancy (Avg R)</div>
          <div className={`mt-1 font-mono-num text-lg font-bold ${pnlColor(stats.avgR)}`}>
            {stats.avgR >= 0 ? '+' : ''}{stats.avgR.toFixed(2)}R
          </div>
        </div>
        <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-3.5">
          <div className="text-[11px] uppercase text-slate-400">Max Drawdown</div>
          <div className="mt-1 font-mono-num text-lg font-bold text-rose-400">₹{formatNumber(stats.maxDd, 0)}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Log New Trade + Risk Limits */}
        <div className="space-y-4 xl:col-span-4">
          <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
            <div className="mb-3 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">Daily Risk Guard Settings</h3>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="block">
                <span className="text-slate-400">Max Daily Loss (₹)</span>
                <input type="number" value={maxDailyLoss} onChange={(e) => setMaxDailyLoss(Math.max(100, Number(e.target.value) || 0))} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-white outline-none" />
              </label>
              <label className="block">
                <span className="text-slate-400">Max Trades / Day</span>
                <input type="number" value={maxDailyTrades} onChange={(e) => setMaxDailyTrades(Math.max(1, Number(e.target.value) || 1))} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-white outline-none" />
              </label>
            </div>
          </div>

          <form onSubmit={addTrade} className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
            <div className="mb-3 flex items-center gap-2">
              <BookText className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-white">Log Executed Trade</h3>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <label className="block">
                <span className="text-slate-400">Symbol</span>
                <input type="text" value={symbol} onChange={(e) => setSymbol(e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white outline-none" required />
              </label>
              <label className="block">
                <span className="text-slate-400">Direction</span>
                <select value={side} onChange={(e) => setSide(e.target.value as 'LONG' | 'SHORT')} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-white outline-none">
                  <option value="LONG">LONG (Buy)</option>
                  <option value="SHORT">SHORT (Sell)</option>
                </select>
              </label>
              <label className="block">
                <span className="text-slate-400">Entry (₹)</span>
                <input type="number" step="any" value={entry} onChange={(e) => setEntry(e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-white outline-none" required />
              </label>
              <label className="block">
                <span className="text-slate-400">Exit (₹)</span>
                <input type="number" step="any" value={exit} onChange={(e) => setExit(e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-white outline-none" required />
              </label>
              <label className="block">
                <span className="text-slate-400">Qty</span>
                <input type="number" value={qty} onChange={(e) => setQty(e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-white outline-none" required />
              </label>
              <label className="block">
                <span className="text-slate-400">Planned Risk (₹)</span>
                <input type="number" value={riskRs} onChange={(e) => setRiskRs(e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono-num text-white outline-none" required />
              </label>
              <label className="block">
                <span className="text-slate-400">Setup Tag</span>
                <select value={setup} onChange={(e) => setSetup(e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-white outline-none">
                  {SETUPS.map((s) => <option key={s}>{s}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-400">Mistake</span>
                <select value={mistake} onChange={(e) => setMistake(e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-white outline-none">
                  {MISTAKES.map((m) => <option key={m}>{m}</option>)}
                </select>
              </label>
              <label className="col-span-2 block">
                <span className="text-slate-400">Notes</span>
                <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Why did you enter/exit?" className="mt-1 w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white outline-none" />
              </label>
              <button type="submit" className="col-span-2 flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 py-2 font-bold text-slate-950 hover:bg-emerald-400">
                <Plus className="h-4 w-4" /> Save Trade to Journal
              </button>
            </div>
          </form>
        </div>

        {/* Equity Curve + Journal Table */}
        <div className="space-y-4 xl:col-span-8">
          <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">Cumulative Equity Curve (₹)</h3>
              </div>
              <button onClick={exportCsv} disabled={!trades.length} className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200 hover:border-emerald-500/40 disabled:opacity-40">
                <Download className="h-3.5 w-3.5 text-emerald-400" /> Export CSV
              </button>
            </div>
            {eqSvg ? (
              <svg viewBox={`0 0 ${eqSvg.w} ${eqSvg.h}`} className="h-[115px] w-full rounded-lg border border-slate-800/70 bg-[#080c15]">
                <line x1={16} y1={eqSvg.zeroY} x2={eqSvg.w - 16} y2={eqSvg.zeroY} stroke="#475569" strokeDasharray="4 4" />
                <path d={eqSvg.path} fill="none" stroke={stats.totalPnl >= 0 ? '#10b981' : '#f43f5e'} strokeWidth="2.4" />
              </svg>
            ) : (
              <div className="flex h-[100px] items-center justify-center rounded-lg border border-slate-800/70 bg-[#080c15] text-xs text-slate-500">
                Log at least 1 trade to visualize your cumulative equity curve & drawdown.
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-800/90 bg-[#0c121e] p-4">
            <h3 className="mb-3 text-sm font-semibold text-white">Trade History ({trades.length})</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-2">Date</th>
                    <th className="px-2 py-2">Symbol</th>
                    <th className="px-2 py-2">Side</th>
                    <th className="px-2 py-2 text-right">Entry → Exit</th>
                    <th className="px-2 py-2 text-right">Qty</th>
                    <th className="px-2 py-2 text-right">P&L (₹)</th>
                    <th className="px-2 py-2 text-right">R</th>
                    <th className="px-2 py-2">Setup / Mistake</th>
                    <th className="py-2 pl-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/50">
                  {trades.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-900/50">
                      <td className="py-2 pr-2 font-mono-num text-slate-400">{t.date}</td>
                      <td className="px-2 py-2 font-bold text-slate-100">{t.symbol}</td>
                      <td className={`px-2 py-2 font-semibold ${t.side === 'LONG' ? 'text-emerald-400' : 'text-rose-400'}`}>{t.side}</td>
                      <td className="px-2 py-2 text-right font-mono-num text-slate-300">{t.entry} → {t.exit}</td>
                      <td className="px-2 py-2 text-right font-mono-num text-slate-300">{t.qty}</td>
                      <td className={`px-2 py-2 text-right font-mono-num font-bold ${pnlColor(t.pnl)}`}>{t.pnl >= 0 ? '+' : ''}₹{formatNumber(t.pnl, 0)}</td>
                      <td className={`px-2 py-2 text-right font-mono-num font-semibold ${pnlColor(t.rMultiple)}`}>{t.rMultiple >= 0 ? '+' : ''}{t.rMultiple}R</td>
                      <td className="px-2 py-2 text-[11px]">
                        <span className="text-sky-300">{t.setup}</span>
                        {t.mistake !== 'None' && <span className="ml-1.5 rounded bg-rose-500/15 px-1 text-rose-300">{t.mistake}</span>}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button onClick={() => setTrades((p) => p.filter((x) => x.id !== t.id))} className="text-slate-600 hover:text-rose-400">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!trades.length && (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        No trades logged yet. Add your first trade on the left to track Win Rate, R-Multiple & Risk Limits.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
