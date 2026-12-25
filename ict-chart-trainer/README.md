# ICT Chart Trainer — Real Historical Trading Practice Simulator

A TradingView-inspired interactive web app for mastering **Inner Circle Trader (ICT)** concepts through **half-chart practice on real historical market data**.

## Run Locally (No Arena.ai Needed)

### Prerequisites
- **Node.js 20 or 22** (download from [nodejs.org](https://nodejs.org/))
- **Git** (optional — you can also download the ZIP from GitHub)

### 1. Get the App on Your Computer
```bash
git clone -b arena/57bf6cd1-rea https://github.com/satkiratsingh2022-maker/rea.git
cd rea/ict-chart-trainer
```
*(You can also copy just the `ict-chart-trainer/` folder anywhere on your computer — it is completely self-contained.)*

### 2. Start the App
**One-command launcher (recommended):**
- **Windows:** Double-click `start-local.bat` (installs dependencies & builds on first run, then opens `http://localhost:3000`).
- **macOS / Linux:**
  ```bash
  chmod +x start-local.sh
  ./start-local.sh
  ```

**Or manually:**
```bash
npm install
npm run build
npm run start
```
Then open **[http://localhost:3000](http://localhost:3000)** and bookmark it.

> **Updating after code changes:** Delete the `.next` folder (or run `npm run build` again) before restarting with `npm run start`.

### Where Your Progress Is Saved
- Out of the box, your completed exercises, XP/level, Analytics, Mistake Journal, and uploaded CSVs are saved locally in your browser's `localStorage` for `http://localhost:3000`.
- Always open the app using the same URL (`http://localhost:3000`) and avoid clearing site data if you want to keep your local history.
- For cross-device cloud sync, copy `.env.example` to `.env.local` and connect a free Supabase project using `supabase/schema.sql`.

---

## Features

1. **Half-Chart Practice Arena** (`/practice`) — Loads genuine historical OHLCV candles with ~50% of future candles **locked server-side** until you submit your analysis, then reveals them with candle-by-candle replay (`-1 Bar`, `Play/Pause`, `+1 Bar`, `Reveal All`, speed `0.5×–5×`).
2. **Full ICT Drawing & Marking Suite** — Locked to true `(time, price)` coordinates across pan, zoom, resize, and replay:
   - Generic: Rectangle, Horizontal Line, Trendline, Fibonacci (0.5 EQ / 0.618 / 0.705 OTE / 0.786), Arrow, Text Annotation.
   - All 30 ICT tags: `HH`, `HL`, `LH`, `LL`, `BOS`, `MSS`, `CISD`, `BSL`, `SSL`, `EQH`, `EQL`, `LIQ_SWEEP`, `FVG_BULL`, `FVG_BEAR`, `IFVG_BULL`, `IFVG_BEAR`, `OB_BULL`, `OB_BEAR`, `BREAKER`, `MITIGATION`, `PREMIUM`, `DISCOUNT`, `OTE`, `DEALING_RANGE`, `DISPLACEMENT`, `INDUCEMENT`, `PDH`, `PDL`, `PWH`, `PWL`.
3. **12 Genuine Historical Markets Across All 7 Timeframes (`1m`, `5m`, `15m`, `30m`, `1H`, `4H`, `1D`)**:
   - **NSE India**: `NIFTY50`, `BANKNIFTY`, `RELIANCE.NS`, `HDFCBANK.NS`
   - **US Stocks (NASDAQ)**: `AAPL`, `AMD`, `AMZN`, `NVDA`
   - **Forex**: `EURUSD`, `AUDUSD`
   - **Gold & Indices**: `XAUUSD`, `US500`
   - Plus **CSV Upload** supporting TradingView, MT5, Yahoo Finance, and NSE exports.
4. **5 Practice Modes**: Concept Practice, Complete Chart Analysis, Trade Setup Challenge, Multi-Timeframe Analysis (`/mtf`), and Blind Trading Simulator (`/blind` — masks instrument, exchange, and dates until post-trade reveal).
5. **Automated Evaluation & Mentor Engine**: Scores out of 100 using spatial/temporal tolerance and zone IoU overlap; separates **Technical Process Quality** from **Trade Outcome** (so high-process losses are NOT mislabeled as bad analysis). Optionally connects to OpenAI LLM API when `OPENAI_API_KEY` is configured.
6. **Concept Academy** (`/concepts`) & **Strategy Academy** (`/strategies` — all 10 strategies with live real-chart examples).
7. **Performance Analytics** (`/analytics`) & **Mistake Journal** (`/journal`) with 5-level performance-based progression (`Beginner` → `Professional Simulation`).

## Optional API Configuration (`.env.local`)

Copy `.env.example` to `.env.local` to enable optional integrations:
- `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Cloud persistence via `supabase/schema.sql`.
- `OPENAI_API_KEY` (and optional `OPENAI_MODEL`) — Live LLM mentor coaching (defaults to built-in rule-based ICT mentor).
- `TWELVE_DATA_API_KEY` — Live external historical market API fetching.

## Data Sources & Licensing Notice

- `EURUSD`, `XAUUSD`, `US500`: `Gianniskas/mt5-m1-bars-us500-eurusd-xauusd` (FTMO-Server4 MT5 mid-price OHLC, tick volume).
- `NIFTY50`, `BANKNIFTY` intraday: `technovusin/nifty50-historical-data` & `technovusin/banknifty-historical-data` (IST, constituent aggregate volume).
- `NIFTY50`, `RELIANCE.NS`, `HDFCBANK.NS` daily: `modimanan7777-ops/indian-market-daily-ohlcv-data` (Yahoo Finance export).
- `AAPL`, `AMD`, `AMZN`, `AUDUSD`: `getdata-finance` MIT-licensed sample CSV repositories.
- `NVDA` daily: `kalilurrahman/stock-market-data-hub`.

Educational and personal backtesting simulator only. Not financial advice.
