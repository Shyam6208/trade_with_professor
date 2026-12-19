# ArthaPulse — Next.js Live Indian Market & Macro Trading Terminal

A genuine, live-data Indian stock market, derivatives, and global macro analysis workstation built with **Next.js (App Router, TypeScript)**, **Tailwind CSS**, and **TradingView Lightweight Charts**.

## Live Data Sources (Zero Mock Data)
- **NSE India**: Live Capital Market status, **GIFT Nifty**, India Market Cap, USDINR Currency Futures, **FII/FPI & DII daily institutional flows**, market-wide Advance/Decline breadth, broad & sectoral indices, Top Gainers/Losers, Most Active by Value, **F&O OI Spurts**, **Option Chain v3**, and **5-level Equity Order Book / Delivery %**.
- **Yahoo Finance**: Live quotes, sparklines, symbol search, and multi-timeframe OHLCV candles (`5m`, `15m`, `1H`, `1D`, `1W`) for Indian stocks (`.NS`/`.BO`), Indian benchmarks, US/Asian/European markets, Forex (`USD/INR`, `DXY`), Commodities (`Brent Crude`, `WTI`, `Gold`, `Silver`, `Copper`, `Natural Gas`), Sovereign Yields (`US 10Y`, `5Y`, `30Y`), and Bitcoin.
- **Indian Financial RSS Wires**: Live aggregated news from Economic Times Markets, LiveMint Markets, Business Standard, Moneycontrol, and NDTV Profit.

## Run Locally
```powershell
pnpm dev
```
Or production build & start:
```powershell
pnpm build
pnpm start
```
Then open `http://localhost:3000`.
