import type { Candle, Timeframe } from "./types";

function parseTimestamp(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  if (/^\d{9,13}$/.test(s)) {
    const n = Number(s);
    return n > 1e12 ? Math.floor(n / 1000) : Math.floor(n);
  }
  const normalized = s.includes("T") ? s : s.replace(" ", "T");
  const hasTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(normalized);
  const candidate = /^\d{4}-\d{2}-\d{2}$/.test(normalized)
    ? `${normalized}T00:00:00Z`
    : hasTz
      ? normalized
      : `${normalized}Z`;
  const ms = Date.parse(candidate);
  if (Number.isNaN(ms)) return null;
  return Math.floor(ms / 1000);
}

export function inferTimeframe(candles: Candle[]): Timeframe {
  if (candles.length < 3) return "15m";
  const diffs: number[] = [];
  for (let i = 1; i < Math.min(candles.length, 40); i++) {
    const d = candles[i].t - candles[i - 1].t;
    if (d > 0) diffs.push(d);
  }
  if (!diffs.length) return "15m";
  diffs.sort((a, b) => a - b);
  const med = diffs[Math.floor(diffs.length / 2)];
  if (med <= 90) return "1m";
  if (med <= 450) return "5m";
  if (med <= 1200) return "15m";
  if (med <= 2400) return "30m";
  if (med <= 5400) return "1H";
  if (med <= 21600) return "4H";
  return "1D";
}

export function parseOHLCVCsv(csvText: string): {
  candles: Candle[];
  detectedTimeframe: Timeframe;
  digits: number;
  error?: string;
} {
  const lines = csvText
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 40) {
    return {
      candles: [],
      detectedTimeframe: "15m",
      digits: 2,
      error: "Need at least 40 valid OHLCV rows for half-chart practice.",
    };
  }

  const sep = lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
  const header = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, "").toLowerCase());

  const findCol = (names: string[]) => header.findIndex((h) => names.includes(h));
  let timeIdx = findCol(["epoch", "timestamp", "datetime", "date", "time", "price"]);
  const openIdx = findCol(["open", "o"]);
  const highIdx = findCol(["high", "h"]);
  const lowIdx = findCol(["low", "l"]);
  const closeIdx = findCol(["close", "c", "adj close"]);
  const volIdx = findCol(["volume", "vol", "v"]);

  if (timeIdx === -1) timeIdx = 0;
  if (openIdx === -1 || highIdx === -1 || lowIdx === -1 || closeIdx === -1) {
    return {
      candles: [],
      detectedTimeframe: "15m",
      digits: 2,
      error: "CSV must include Date/Timestamp, Open, High, Low, Close columns.",
    };
  }

  const byT = new Map<number, Candle>();
  let sampleDecimals = 2;

  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(sep).map((p) => p.trim().replace(/^"|"$/g, ""));
    if (parts.length <= Math.max(timeIdx, openIdx, highIdx, lowIdx, closeIdx)) continue;
    const t = parseTimestamp(parts[timeIdx]);
    if (t === null) continue;
    const o = Number(parts[openIdx]);
    const h = Number(parts[highIdx]);
    const l = Number(parts[lowIdx]);
    const c = Number(parts[closeIdx]);
    const v = volIdx >= 0 ? Number(parts[volIdx] || 0) : 0;
    if (!Number.isFinite(o) || !Number.isFinite(h) || !Number.isFinite(l) || !Number.isFinite(c) || o <= 0) {
      continue;
    }
    if (i === 1 && parts[closeIdx].includes(".")) {
      sampleDecimals = Math.min(5, Math.max(2, parts[closeIdx].split(".")[1].length));
    }
    byT.set(t, {
      t,
      o,
      h: Math.max(h, o, c),
      l: Math.min(l, o, c),
      c,
      v: Number.isFinite(v) && v >= 0 ? v : 0,
    });
  }

  const candles = Array.from(byT.values()).sort((a, b) => a.t - b.t);
  if (candles.length < 40) {
    return {
      candles: [],
      detectedTimeframe: "15m",
      digits: 2,
      error: `Only ${candles.length} valid candles parsed; need at least 40.`,
    };
  }

  return {
    candles,
    detectedTimeframe: inferTimeframe(candles),
    digits: sampleDecimals,
  };
}
