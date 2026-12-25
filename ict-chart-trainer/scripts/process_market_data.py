import csv
import json
import os
from datetime import datetime, timezone, timedelta
from collections import defaultdict

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(BASE, "data", "raw")
OUT = os.path.join(BASE, "data", "market")
os.makedirs(OUT, exist_ok=True)

IST = timezone(timedelta(hours=5, minutes=30))

def parse_iso_utc(s: str) -> int:
    s = s.strip()
    if s.endswith("Z"):
        s = s[:-1] + "+00:00"
    if len(s) == 10:  # YYYY-MM-DD
        dt = datetime.strptime(s, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        return int(dt.timestamp())
    try:
        dt = datetime.fromisoformat(s)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return int(dt.astimezone(timezone.utc).timestamp())
    except ValueError:
        for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%dT%H:%M:%S"):
            try:
                dt = datetime.strptime(s[:19], fmt).replace(tzinfo=timezone.utc)
                return int(dt.timestamp())
            except ValueError:
                continue
        raise

def clean_candles(rows, digits=2):
    by_t = {}
    for t, o, h, l, c, v in rows:
        try:
            o, h, l, c = float(o), float(h), float(l), float(c)
            v = float(v) if v not in (None, "", "NaN") else 0.0
        except (ValueError, TypeError):
            continue
        if o <= 0 or h <= 0 or l <= 0 or c <= 0:
            continue
        hi = max(h, o, c)
        lo = min(l, o, c)
        by_t[int(t)] = {
            "t": int(t),
            "o": round(o, digits),
            "h": round(hi, digits),
            "l": round(lo, digits),
            "c": round(c, digits),
            "v": int(round(max(0.0, v)))
        }
    return [by_t[k] for k in sorted(by_t.keys())]

def resample(candles, interval_sec, tz_offset_sec=0, digits=2):
    """Aggregate OHLCV bars cleanly into fixed buckets aligned to local tz offset."""
    buckets = defaultdict(list)
    for b in candles:
        if interval_sec == 86400:
            dt = datetime.fromtimestamp(b["t"] + tz_offset_sec, tz=timezone.utc)
            day_start = datetime(dt.year, dt.month, dt.day, tzinfo=timezone.utc)
            key = int(day_start.timestamp()) - tz_offset_sec
        else:
            local_t = b["t"] + tz_offset_sec
            key = (local_t // interval_sec) * interval_sec - tz_offset_sec
        buckets[key].append(b)
    out = []
    for key in sorted(buckets.keys()):
        grp = buckets[key]
        out.append({
            "t": key,
            "o": round(grp[0]["o"], digits),
            "h": round(max(x["h"] for x in grp), digits),
            "l": round(min(x["l"] for x in grp), digits),
            "c": round(grp[-1]["c"], digits),
            "v": int(sum(x["v"] for x in grp)),
        })
    return out

def resample_nse_session(candles, minutes, digits=2):
    """NSE market opens at 09:15 IST; bucket intraday bars relative to 09:15 IST."""
    buckets = defaultdict(list)
    for b in candles:
        dt = datetime.fromtimestamp(b["t"], tz=IST)
        if minutes >= 1440:
            key = int(datetime(dt.year, dt.month, dt.day, 0, 0, tzinfo=timezone.utc).timestamp())
        else:
            mins_from_open = (dt.hour * 60 + dt.minute) - (9 * 60 + 15)
            if mins_from_open < 0:
                mins_from_open = 0
            slot = (mins_from_open // minutes) * minutes
            total_min = 9 * 60 + 15 + slot
            bucket_dt = datetime(dt.year, dt.month, dt.day, total_min // 60, total_min % 60, tzinfo=IST)
            key = int(bucket_dt.astimezone(timezone.utc).timestamp())
        buckets[key].append(b)
    out = []
    for key in sorted(buckets.keys()):
        grp = buckets[key]
        out.append({
            "t": key,
            "o": round(grp[0]["o"], digits),
            "h": round(max(x["h"] for x in grp), digits),
            "l": round(min(x["l"] for x in grp), digits),
            "c": round(grp[-1]["c"], digits),
            "v": int(sum(x["v"] for x in grp)),
        })
    return out

def load_std_csv(filename, time_col="datetime", tz_fixed=None, digits=2):
    rows = []
    path = os.path.join(RAW, filename)
    if not os.path.exists(path):
        return []
    with open(path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for r in reader:
            lk = {k.strip().lower(): v for k, v in r.items() if k}
            ts_raw = lk.get(time_col.lower()) or lk.get("epoch") or lk.get("date") or lk.get("timestamp")
            if not ts_raw:
                continue
            if time_col.lower() == "epoch":
                t = int(float(ts_raw))
            elif tz_fixed is not None and len(ts_raw.strip()) >= 19 and "+" not in ts_raw and "Z" not in ts_raw:
                dt = datetime.strptime(ts_raw.strip()[:19].replace("T", " "), "%Y-%m-%d %H:%M:%S").replace(tzinfo=tz_fixed)
                t = int(dt.astimezone(timezone.utc).timestamp())
            else:
                t = parse_iso_utc(ts_raw)
            rows.append((t, lk["open"], lk["high"], lk["low"], lk["close"], lk.get("volume", 0)))
    return clean_candles(rows, digits=digits)

def load_yfinance_multi_csv(filename, digits=2):
    """Parse yfinance multi-header CSV: Price,Close,High,Low,Open,Volume + Ticker row."""
    rows = []
    path = os.path.join(RAW, filename)
    with open(path, newline="", encoding="utf-8") as f:
        r = csv.reader(f)
        header = next(r)
        idx = {h.strip().lower(): i for i, h in enumerate(header)}
        for line in r:
            if not line or not line[0][:4].isdigit():
                continue
            t = parse_iso_utc(line[0])
            rows.append((t, line[idx["open"]], line[idx["high"]], line[idx["low"]], line[idx["close"]], line[idx["volume"]]))
    return clean_candles(rows, digits=digits)

def save_tf(symbol, tf, candles, max_bars=1800):
    if not candles:
        return None
    sliced = candles[-max_bars:]
    sym_dir = os.path.join(OUT, symbol)
    os.makedirs(sym_dir, exist_ok=True)
    path = os.path.join(sym_dir, f"{tf}.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(sliced, f, separators=(",", ":"))
    return {
        "timeframe": tf,
        "bars": len(sliced),
        "start": datetime.fromtimestamp(sliced[0]["t"], tz=timezone.utc).strftime("%Y-%m-%d %H:%M"),
        "end": datetime.fromtimestamp(sliced[-1]["t"], tz=timezone.utc).strftime("%Y-%m-%d %H:%M"),
        "startTs": sliced[0]["t"],
        "endTs": sliced[-1]["t"],
    }

catalog = []

def register(meta, tf_map, max_bars_map=None):
    tf_info = {}
    for tf, candles in tf_map.items():
        cap = (max_bars_map or {}).get(tf, 1800)
        info = save_tf(meta["symbol"], tf, candles, max_bars=cap)
        if info:
            tf_info[tf] = info
    if tf_info:
        entry = {**meta, "timeframes": tf_info}
        catalog.append(entry)
        print(f"Registered {meta['symbol']} ({meta['category']}): {list(tf_info.keys())} | bars={[tf_info[k]['bars'] for k in tf_info]}")

# 1. EURUSD (Forex)
eur_m15 = load_std_csv("EURUSD_m15.csv", digits=5)
eur_m30 = load_std_csv("EURUSD_m30.csv", digits=5)
eur_h1 = load_std_csv("EURUSD_h1.csv", digits=5)
eur_h4 = load_std_csv("EURUSD_h4.csv", digits=5)
eur_d1 = load_std_csv("EURUSD_d1.csv", digits=5)
register({
    "symbol": "EURUSD",
    "displayName": "EUR / USD Spot FX",
    "category": "Forex",
    "exchange": "FX Spot (FTMO MT5)",
    "currency": "USD",
    "timezone": "UTC",
    "digits": 5,
    "pipSize": 0.0001,
    "unitLabel": "pips",
    "source": "Gianniskas/mt5-m1-bars-us500-eurusd-xauusd (FTMO-Server4)",
    "sourceUrl": "https://github.com/Gianniskas/mt5-m1-bars-us500-eurusd-xauusd",
    "license": "Public GitHub dataset (research/backtesting)",
    "volumeNote": "Tick count per bar (spot FX has no centralized exchange volume)",
    "caveat": "Mid-price OHLC ((bid+ask)/2) from MT5 broker feed; spreads are excluded from candles.",
    "sessions": ["Asian", "London", "NY AM", "NY PM"]
}, {"15m": eur_m15, "30m": eur_m30, "1H": eur_h1, "4H": eur_h4, "1D": eur_d1},
{"15m": 2400, "30m": 2000, "1H": 2000, "4H": 1200, "1D": 500})

# 2. XAUUSD (Gold)
xau_m15 = load_std_csv("XAUUSD_m15.csv", digits=2)
xau_m30 = load_std_csv("XAUUSD_m30.csv", digits=2)
xau_h1 = load_std_csv("XAUUSD_h1.csv", digits=2)
xau_h4 = load_std_csv("XAUUSD_h4.csv", digits=2)
xau_d1 = load_std_csv("XAUUSD_d1.csv", digits=2)
register({
    "symbol": "XAUUSD",
    "displayName": "Gold Spot (XAU/USD)",
    "category": "Gold & Indices",
    "exchange": "CFD Spot (FTMO MT5)",
    "currency": "USD",
    "timezone": "UTC",
    "digits": 2,
    "pipSize": 0.1,
    "unitLabel": "pts",
    "source": "Gianniskas/mt5-m1-bars-us500-eurusd-xauusd (FTMO-Server4)",
    "sourceUrl": "https://github.com/Gianniskas/mt5-m1-bars-us500-eurusd-xauusd",
    "license": "Public GitHub dataset (research/backtesting)",
    "volumeNote": "Tick count per bar (broker CFD feed)",
    "caveat": "Mid-price OHLC ((bid+ask)/2). Spot gold prices differ slightly across brokers.",
    "sessions": ["Asian", "London", "NY AM", "NY PM"]
}, {"15m": xau_m15, "30m": xau_m30, "1H": xau_h1, "4H": xau_h4, "1D": xau_d1},
{"15m": 2400, "30m": 2000, "1H": 2000, "4H": 1200, "1D": 500})

# 3. US500.cash (S&P 500 Index)
spx_m15 = load_std_csv("US500_m15.csv", digits=2)
spx_m30 = load_std_csv("US500_m30.csv", digits=2)
spx_h1 = load_std_csv("US500_h1.csv", digits=2)
spx_h4 = load_std_csv("US500_h4.csv", digits=2)
spx_d1 = load_std_csv("US500_d1.csv", digits=2)
register({
    "symbol": "US500",
    "displayName": "S&P 500 Index (US500.cash)",
    "category": "Gold & Indices",
    "exchange": "Index CFD (FTMO MT5)",
    "currency": "USD",
    "timezone": "UTC",
    "digits": 2,
    "pipSize": 1.0,
    "unitLabel": "handles",
    "source": "Gianniskas/mt5-m1-bars-us500-eurusd-xauusd (FTMO-Server4)",
    "sourceUrl": "https://github.com/Gianniskas/mt5-m1-bars-us500-eurusd-xauusd",
    "license": "Public GitHub dataset (research/backtesting)",
    "volumeNote": "Tick count per bar (broker CFD feed)",
    "caveat": "Cash CFD mid-price OHLC tracking S&P 500. Minor basis vs CME ES futures.",
    "sessions": ["Asian", "London", "NY AM", "NY PM"]
}, {"15m": spx_m15, "30m": spx_m30, "1H": spx_h1, "4H": spx_h4, "1D": spx_d1},
{"15m": 2400, "30m": 2000, "1H": 2000, "4H": 1200, "1D": 500})

# 4. NIFTY 50 (NSE India) — real 1m resampled to 5m, 15m, 30m, 1H, 4H + daily
n50_1m = (
    load_std_csv("NIFTY50_1m_2026_10.csv", time_col="Epoch", digits=2)
    + load_std_csv("NIFTY50_1m_2026_11.csv", time_col="Epoch", digits=2)
    + load_std_csv("NIFTY50_1m_2026_12.csv", time_col="Epoch", digits=2)
)
n50_1m = clean_candles([(b["t"], b["o"], b["h"], b["l"], b["c"], b["v"]) for b in n50_1m], digits=2)
n50_d1 = load_yfinance_multi_csv("NIFTY50_daily.csv", digits=2)
register({
    "symbol": "NIFTY50",
    "displayName": "NIFTY 50 Index",
    "category": "Indian Stocks (NSE)",
    "exchange": "NSE",
    "currency": "INR",
    "timezone": "Asia/Kolkata",
    "digits": 2,
    "pipSize": 1.0,
    "unitLabel": "pts",
    "source": "technovusin/nifty50-historical-data (1m) & Yahoo Finance (1D)",
    "sourceUrl": "https://github.com/technovusin/nifty50-historical-data",
    "license": "MIT (repository) / Yahoo Finance personal research use",
    "volumeNote": "Aggregate constituent stock volume (1m); Daily index Yahoo volume may report 0",
    "caveat": "NSE regular session is 09:15–15:30 IST. Intraday candles are resampled from authentic 1m IST bars.",
    "sessions": ["NSE Open", "NSE Mid", "NSE Close"]
}, {
    "1m": n50_1m,
    "5m": resample_nse_session(n50_1m, 5, 2),
    "15m": resample_nse_session(n50_1m, 15, 2),
    "30m": resample_nse_session(n50_1m, 30, 2),
    "1H": resample_nse_session(n50_1m, 60, 2),
    "4H": resample_nse_session(n50_1m, 240, 2),
    "1D": n50_d1,
}, {"1m": 2500, "5m": 2400, "15m": 1500, "30m": 1000, "1H": 700, "4H": 400, "1D": 1000})

# 5. BANKNIFTY (NSE India) — real 1m resampled to all TFs
bn_1m = (
    load_std_csv("BANKNIFTY_1m_2026_11.csv", time_col="Epoch", digits=2)
    + load_std_csv("BANKNIFTY_1m_2026_12.csv", time_col="Epoch", digits=2)
)
bn_1m = clean_candles([(b["t"], b["o"], b["h"], b["l"], b["c"], b["v"]) for b in bn_1m], digits=2)
register({
    "symbol": "BANKNIFTY",
    "displayName": "BANK NIFTY Index",
    "category": "Indian Stocks (NSE)",
    "exchange": "NSE",
    "currency": "INR",
    "timezone": "Asia/Kolkata",
    "digits": 2,
    "pipSize": 1.0,
    "unitLabel": "pts",
    "source": "technovusin/banknifty-historical-data",
    "sourceUrl": "https://github.com/technovusin/banknifty-historical-data",
    "license": "Open GitHub dataset (educational/research use)",
    "volumeNote": "Aggregate constituent volume per bar",
    "caveat": "NSE regular session is 09:15–15:30 IST. Resampled strictly from authentic 1m IST bars.",
    "sessions": ["NSE Open", "NSE Mid", "NSE Close"]
}, {
    "1m": bn_1m,
    "5m": resample_nse_session(bn_1m, 5, 2),
    "15m": resample_nse_session(bn_1m, 15, 2),
    "30m": resample_nse_session(bn_1m, 30, 2),
    "1H": resample_nse_session(bn_1m, 60, 2),
    "4H": resample_nse_session(bn_1m, 240, 2),
    "1D": resample_nse_session(bn_1m, 1440, 2),
}, {"1m": 2500, "5m": 2000, "15m": 1200, "30m": 800, "1H": 600, "4H": 300, "1D": 150})

# 6. RELIANCE.NS (NSE Equity) — Daily + 1m Futures intraday sample
rel_d1 = load_yfinance_multi_csv("RELIANCE_daily.csv", digits=2)
rel_1m = load_std_csv("RELIANCE_FUT_1min_2026-09-15_exp2026-09-29.csv", time_col="timestamp", tz_fixed=IST, digits=2)
register({
    "symbol": "RELIANCE.NS",
    "displayName": "Reliance Industries",
    "category": "Indian Stocks (NSE)",
    "exchange": "NSE",
    "currency": "INR",
    "timezone": "Asia/Kolkata",
    "digits": 2,
    "pipSize": 0.1,
    "unitLabel": "₹",
    "source": "modimanan7777-ops/indian-market-daily-ohlcv-data (1D) & NFO Futures sample (1m)",
    "sourceUrl": "https://github.com/modimanan7777-ops/indian-market-daily-ohlcv-data",
    "license": "Yahoo Finance / public sample (non-commercial education)",
    "volumeNote": "Traded share volume (Daily cash equity) / contract volume (1m futures)",
    "caveat": "1m/5m intraday uses Sep 15, 2026 RELIANCE26SEPFUT sample; Daily covers Dec 2022–Dec 2026 cash equity.",
    "sessions": ["NSE Open", "NSE Mid", "NSE Close"]
}, {
    "1m": rel_1m,
    "5m": resample_nse_session(rel_1m, 5, 2),
    "1D": rel_d1,
}, {"1m": 1000, "5m": 500, "1D": 1000})

# 7. HDFCBANK.NS (NSE Equity) — Daily + 1m Futures intraday sample
hdfc_d1 = load_yfinance_multi_csv("HDFCBANK_daily.csv", digits=2)
hdfc_1m = load_std_csv("HDFCBANK_FUT_1min_2026-09-15_exp2026-09-29.csv", time_col="timestamp", tz_fixed=IST, digits=2)
register({
    "symbol": "HDFCBANK.NS",
    "displayName": "HDFC Bank Ltd.",
    "category": "Indian Stocks (NSE)",
    "exchange": "NSE",
    "currency": "INR",
    "timezone": "Asia/Kolkata",
    "digits": 2,
    "pipSize": 0.1,
    "unitLabel": "₹",
    "source": "modimanan7777-ops/indian-market-daily-ohlcv-data (1D) & NFO Futures sample (1m)",
    "sourceUrl": "https://github.com/modimanan7777-ops/indian-market-daily-ohlcv-data",
    "license": "Yahoo Finance / public sample (non-commercial education)",
    "volumeNote": "Traded share volume (Daily) / contract volume (1m futures)",
    "caveat": "1m/5m intraday uses Sep 15, 2026 HDFCBANK26SEPFUT sample; Daily covers Dec 2022–Dec 2026 cash equity.",
    "sessions": ["NSE Open", "NSE Mid", "NSE Close"]
}, {
    "1m": hdfc_1m,
    "5m": resample_nse_session(hdfc_1m, 5, 2),
    "1D": hdfc_d1,
}, {"1m": 1000, "5m": 500, "1D": 1000})

# 8. AAPL (NASDAQ) — 5m, 15m, 30m, 1H, 4H, 1D
aapl_5m = load_std_csv("AAPL_5m.csv", digits=2)
aapl_15m = load_std_csv("AAPL_15m.csv", digits=2)
aapl_30m = load_std_csv("AAPL_30m.csv", digits=2)
aapl_1h = load_std_csv("AAPL_1h.csv", digits=2)
register({
    "symbol": "AAPL",
    "displayName": "Apple Inc.",
    "category": "US Stocks (NASDAQ/NYSE)",
    "exchange": "NASDAQ",
    "currency": "USD",
    "timezone": "America/New_York",
    "digits": 2,
    "pipSize": 0.01,
    "unitLabel": "$",
    "source": "getdata-finance (AAPL OHLCV MIT sample)",
    "sourceUrl": "https://github.com/getdata-finance/aapl-5m-ohlcv-stocks-historical-data",
    "license": "MIT License (free evaluation sample)",
    "volumeNote": "Reported sample bar volume (UTC timestamps converted to NY session)",
    "caveat": "Regular US equity session (09:30–16:00 ET). 4H and 1D resampled cleanly from 1H bars.",
    "sessions": ["NY AM", "NY PM"]
}, {
    "5m": aapl_5m,
    "15m": aapl_15m,
    "30m": aapl_30m,
    "1H": aapl_1h,
    "4H": resample(aapl_1h, 4 * 3600, tz_offset_sec=-4*3600, digits=2),
    "1D": resample(aapl_1h, 86400, tz_offset_sec=-4*3600, digits=2),
}, {"5m": 2400, "15m": 2000, "30m": 1600, "1H": 1200, "4H": 600, "1D": 500})

# 9. AMD (NASDAQ) — 5m, 15m, 30m, 1H, 4H, 1D
amd_5m = load_std_csv("AMD_5m.csv", digits=2)
amd_15m = load_std_csv("AMD_15m.csv", digits=2)
register({
    "symbol": "AMD",
    "displayName": "Advanced Micro Devices",
    "category": "US Stocks (NASDAQ/NYSE)",
    "exchange": "NASDAQ",
    "currency": "USD",
    "timezone": "America/New_York",
    "digits": 2,
    "pipSize": 0.01,
    "unitLabel": "$",
    "source": "getdata-finance (AMD OHLCV MIT sample)",
    "sourceUrl": "https://github.com/getdata-finance/amd-5m-ohlcv-stocks-historical-data",
    "license": "MIT License (free evaluation sample)",
    "volumeNote": "Reported sample bar volume",
    "caveat": "30m/1H/4H/1D resampled from authentic 15m bars (Mar–Sep 2026).",
    "sessions": ["NY AM", "NY PM"]
}, {
    "5m": amd_5m,
    "15m": amd_15m,
    "30m": resample(amd_15m, 1800, digits=2),
    "1H": resample(amd_15m, 3600, digits=2),
    "4H": resample(amd_15m, 4 * 3600, tz_offset_sec=-4*3600, digits=2),
    "1D": resample(amd_15m, 86400, tz_offset_sec=-4*3600, digits=2),
}, {"5m": 2400, "15m": 2000, "30m": 1400, "1H": 1000, "4H": 500, "1D": 300})

# 10. AMZN (NASDAQ) — 15m, 30m, 1H, 4H, 1D
amzn_15m = load_std_csv("AMZN_15m.csv", digits=2)
amzn_1h = load_std_csv("AMZN_1h.csv", digits=2)
register({
    "symbol": "AMZN",
    "displayName": "Amazon.com Inc.",
    "category": "US Stocks (NASDAQ/NYSE)",
    "exchange": "NASDAQ",
    "currency": "USD",
    "timezone": "America/New_York",
    "digits": 2,
    "pipSize": 0.01,
    "unitLabel": "$",
    "source": "getdata-finance (AMZN OHLCV MIT sample)",
    "sourceUrl": "https://github.com/getdata-finance/amzn-15m-ohlcv-stocks-historical-data",
    "license": "MIT License (free evaluation sample)",
    "volumeNote": "Reported sample bar volume",
    "caveat": "30m/4H/1D resampled cleanly from authentic 15m/1H bars.",
    "sessions": ["NY AM", "NY PM"]
}, {
    "15m": amzn_15m,
    "30m": resample(amzn_15m, 1800, digits=2),
    "1H": amzn_1h,
    "4H": resample(amzn_1h, 4 * 3600, tz_offset_sec=-4*3600, digits=2),
    "1D": resample(amzn_1h, 86400, tz_offset_sec=-4*3600, digits=2),
})

# 11. NVDA (NASDAQ Daily)
nvda_d1 = load_std_csv("hub_NVDA_daily.csv", time_col="Date", digits=2)
register({
    "symbol": "NVDA",
    "displayName": "NVIDIA Corporation",
    "category": "US Stocks (NASDAQ/NYSE)",
    "exchange": "NASDAQ",
    "currency": "USD",
    "timezone": "America/New_York",
    "digits": 2,
    "pipSize": 0.01,
    "unitLabel": "$",
    "source": "kalilurrahman/stock-market-data-hub (split-adjusted daily)",
    "sourceUrl": "https://github.com/kalilurrahman/stock-market-data-hub",
    "license": "Open GitHub dataset (MIT/research)",
    "volumeNote": "Official daily share volume (split-adjusted)",
    "caveat": "Daily historical bars through Aug 2024. Use CSV Upload for newer intraday data.",
    "sessions": ["NY AM", "NY PM"]
}, {"1D": nvda_d1}, {"1D": 1500})

# 12. AUDUSD (Forex)
aud_30m = load_std_csv("AUDUSD_30m.csv", digits=5)
aud_1h = load_std_csv("AUDUSD_1h.csv", digits=5)
register({
    "symbol": "AUDUSD",
    "displayName": "AUD / USD Spot FX",
    "category": "Forex",
    "exchange": "FX Spot (getdata-finance)",
    "currency": "USD",
    "timezone": "UTC",
    "digits": 5,
    "pipSize": 0.0001,
    "unitLabel": "pips",
    "source": "getdata-finance (AUDUSD OHLCV MIT sample)",
    "sourceUrl": "https://github.com/getdata-finance/audusd-30m-ohlcv-forex-historical-data",
    "license": "MIT License (free evaluation sample)",
    "volumeNote": "Tick/quote activity proxy (spot FX)",
    "caveat": "4H and 1D resampled cleanly from authentic 1H UTC bars (Mar–Sep 2026).",
    "sessions": ["Asian", "London", "NY AM", "NY PM"]
}, {
    "30m": aud_30m,
    "1H": aud_1h,
    "4H": resample(aud_1h, 4 * 3600, digits=5),
    "1D": resample(aud_1h, 86400, digits=5),
}, {"30m": 2000, "1H": 1600, "4H": 800, "1D": 300})

# Write catalog.json
with open(os.path.join(OUT, "catalog.json"), "w", encoding="utf-8") as f:
    json.dump(catalog, f, indent=2)

# Print total disk usage
total_bytes = sum(
    os.path.getsize(os.path.join(dp, fn))
    for dp, _, fns in os.walk(OUT)
    for fn in fns
)
print(f"\nDONE! {len(catalog)} instruments saved to data/market/ ({total_bytes / 1024 / 1024:.2f} MB total)")
