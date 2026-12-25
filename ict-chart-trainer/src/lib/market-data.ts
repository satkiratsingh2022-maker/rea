import fs from "fs";
import path from "path";
import crypto from "crypto";
import type {
  Candle,
  ExercisePayload,
  ICTConceptTag,
  InstrumentMeta,
  PracticeMode,
  Timeframe,
} from "./types";
import { computePriorPeriodLevels, detectICTAnnotations, detectSessionLabel } from "./ict-engine";

const MARKET_DIR = path.join(process.cwd(), "data", "market");

let cachedCatalog: InstrumentMeta[] | null = null;
const candleCache = new Map<string, Candle[]>();

export function getCatalog(): InstrumentMeta[] {
  if (cachedCatalog) return cachedCatalog;
  const p = path.join(MARKET_DIR, "catalog.json");
  if (!fs.existsSync(p)) return [];
  const raw = JSON.parse(fs.readFileSync(p, "utf-8")) as InstrumentMeta[];
  cachedCatalog = raw;
  return raw;
}

export function getInstrument(symbol: string): InstrumentMeta | undefined {
  return getCatalog().find((i) => i.symbol === symbol);
}

export function loadCandles(symbol: string, timeframe: Timeframe): Candle[] {
  const key = `${symbol}:${timeframe}`;
  if (candleCache.has(key)) return candleCache.get(key)!;
  const p = path.join(MARKET_DIR, symbol, `${timeframe}.json`);
  if (!fs.existsSync(p)) return [];
  const bars = JSON.parse(fs.readFileSync(p, "utf-8")) as Candle[];
  candleCache.set(key, bars);
  return bars;
}

function fmtDate(ts: number, timezone: string): string {
  const d = new Date(ts * 1000);
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone === "Asia/Kolkata" ? "Asia/Kolkata" : timezone === "America/New_York" ? "America/New_York" : "UTC",
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 16).replace("T", " ");
  }
}

function fmtDay(ts: number, timezone: string): string {
  const d = new Date(ts * 1000);
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone === "Asia/Kolkata" ? "Asia/Kolkata" : timezone === "America/New_York" ? "America/New_York" : "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
}

/** Pick a deterministic window ending near `targetDate` (YYYY-MM-DD) or random authentic date */
export function buildExercise(opts: {
  symbol: string;
  timeframe: Timeframe;
  mode: PracticeMode;
  targetDate?: string;
  targetConcepts?: ICTConceptTag[];
  strategyId?: string;
  visibleCount?: number;
  hiddenCount?: number;
  blindMasked?: boolean;
  includeMtf?: boolean;
  customCandles?: Candle[];
  customMeta?: InstrumentMeta;
}): {
  payload: ExercisePayload;
  hiddenCandles: Candle[];
  referenceAnnotations: ReturnType<typeof detectICTAnnotations>;
  realMeta: ExercisePayload["meta"];
} {
  const meta = opts.customMeta ?? getInstrument(opts.symbol);
  if (!meta) {
    throw new Error(`Instrument not found: ${opts.symbol}`);
  }
  const allCandles = opts.customCandles ?? loadCandles(meta.symbol, opts.timeframe);
  if (allCandles.length < 40) {
    throw new Error(`Insufficient historical candles for ${meta.symbol} (${opts.timeframe})`);
  }

  const visTarget = Math.min(opts.visibleCount ?? 75, Math.max(30, Math.floor(allCandles.length * 0.55)));
  const hidTarget = Math.min(opts.hiddenCount ?? 65, Math.max(20, Math.floor(allCandles.length * 0.45)));
  const windowSize = Math.min(visTarget + hidTarget, allCandles.length);
  const actualVis = Math.max(30, Math.round(windowSize * 0.52)); // ~50% hidden!
  const actualHid = windowSize - actualVis;

  let startIdx = 0;
  if (opts.targetDate) {
    const targetTs = Math.floor(new Date(opts.targetDate + "T12:00:00Z").getTime() / 1000);
    // Find bar index nearest targetTs and place it at cutoff (actualVis)
    let bestI = actualVis;
    let minD = Infinity;
    for (let i = actualVis; i <= allCandles.length - actualHid; i++) {
      const d = Math.abs(allCandles[i].t - targetTs);
      if (d < minD) {
        minD = d;
        bestI = i;
      }
    }
    startIdx = Math.max(0, Math.min(allCandles.length - windowSize, bestI - actualVis));
  } else {
    const maxStart = Math.max(0, allCandles.length - windowSize);
    startIdx = maxStart > 0 ? Math.floor(Math.random() * maxStart) : 0;
  }

  const slice = allCandles.slice(startIdx, startIdx + windowSize);
  const visibleCandles = slice.slice(0, actualVis);
  const hiddenCandles = slice.slice(actualVis);
  const cutoffTs = visibleCandles[visibleCandles.length - 1].t;
  const session = detectSessionLabel(cutoffTs, meta.timezone);

  const priorLevels = computePriorPeriodLevels(allCandles, cutoffTs);
  const defaultTargets: ICTConceptTag[] =
    opts.targetConcepts && opts.targetConcepts.length > 0
      ? opts.targetConcepts
      : opts.mode === "complete" || opts.mode === "mtf"
        ? ["BOS", "MSS", "BSL", "SSL", "FVG_BULL", "FVG_BEAR", "OB_BULL", "OB_BEAR", "LIQ_SWEEP", "OTE"]
        : ["FVG_BULL", "FVG_BEAR", "OB_BULL", "OB_BEAR", "MSS", "BSL", "SSL", "LIQ_SWEEP"];

  // Detect reference annotations STRICTLY on visibleCandles (causal, zero lookahead)
  const referenceAnnotations = detectICTAnnotations(
    visibleCandles,
    meta.digits,
    priorLevels,
    opts.mode === "concept" ? defaultTargets : undefined
  );

  // Build optional HTF context strictly truncated at cutoffTs (NO future leak across timeframes!)
  let htfContext: ExercisePayload["htfContext"] | undefined;
  if (opts.includeMtf) {
    const order: Timeframe[] = ["1m", "5m", "15m", "30m", "1H", "4H", "1D"];
    const curIdx = order.indexOf(opts.timeframe);
    const higherTFs = order.slice(curIdx + 1).filter((tf) => meta.timeframes[tf]);
    htfContext = higherTFs.slice(0, 2).map((tf) => {
      const htfBars = loadCandles(meta.symbol, tf).filter((c) => c.t <= cutoffTs);
      return { timeframe: tf, candles: htfBars.slice(-90) };
    });
  }

  const exerciseId = `ex-${crypto.randomBytes(5).toString("hex")}`;
  const historicalDate = fmtDay(cutoffTs, meta.timezone);
  const timeRangeVisible = `${fmtDate(visibleCandles[0].t, meta.timezone)} → ${fmtDate(cutoffTs, meta.timezone)}`;
  const timeRangeFull = `${fmtDate(visibleCandles[0].t, meta.timezone)} → ${fmtDate(hiddenCandles[hiddenCandles.length - 1].t, meta.timezone)}`;

  const realMeta: ExercisePayload["meta"] = {
    exerciseId,
    mode: opts.mode,
    symbol: meta.symbol,
    displayName: meta.displayName,
    category: meta.category,
    exchange: meta.exchange,
    currency: meta.currency,
    timeframe: opts.timeframe,
    timezone: meta.timezone,
    digits: meta.digits,
    pipSize: meta.pipSize,
    unitLabel: meta.unitLabel,
    source: meta.source,
    license: meta.license,
    caveat: meta.caveat,
    volumeNote: meta.volumeNote,
    session,
    historicalDate,
    timeRangeVisible,
    timeRangeFull,
    cutoffTs,
    visibleCount: visibleCandles.length,
    hiddenCount: hiddenCandles.length,
    targetConcepts: defaultTargets,
    strategyId: opts.strategyId,
    blindMasked: Boolean(opts.blindMasked),
  };

  // Mask identity for Blind Trading Simulator!
  const clientMeta: ExercisePayload["meta"] = opts.blindMasked
    ? {
        ...realMeta,
        symbol: "BLIND-PAIR",
        displayName: "Masked Historical Instrument",
        exchange: "Hidden until submission",
        source: "Verified historical archive (revealed post-trade)",
        session: "Hidden session",
        historicalDate: "Masked",
        timeRangeVisible: `${visibleCandles.length} visible bars (dates masked)`,
        timeRangeFull: "Revealed after evaluation",
      }
    : realMeta;

  // Store exercise session server-side in memory so hidden candles cannot leak
  const sessionToken = crypto.randomBytes(12).toString("hex");
  exerciseStore.set(sessionToken, {
    realMeta,
    visibleCandles,
    hiddenCandles,
    referenceAnnotations,
    createdAt: Date.now(),
  });
  pruneExerciseStore();

  return {
    payload: {
      meta: clientMeta,
      visibleCandles,
      hiddenCount: hiddenCandles.length,
      htfContext,
      sessionToken,
    },
    hiddenCandles,
    referenceAnnotations,
    realMeta,
  };
}

interface StoredExercise {
  realMeta: ExercisePayload["meta"];
  visibleCandles: Candle[];
  hiddenCandles: Candle[];
  referenceAnnotations: ReturnType<typeof detectICTAnnotations>;
  createdAt: number;
}

const g = globalThis as unknown as { __ictExerciseStore?: Map<string, StoredExercise> };
if (!g.__ictExerciseStore) {
  g.__ictExerciseStore = new Map<string, StoredExercise>();
}
export const exerciseStore = g.__ictExerciseStore;

function pruneExerciseStore() {
  const cutoff = Date.now() - 4 * 60 * 60 * 1000;
  if (exerciseStore.size > 200) {
    for (const [k, v] of exerciseStore.entries()) {
      if (v.createdAt < cutoff) exerciseStore.delete(k);
    }
  }
}

export function getAvailableDates(symbol: string, timeframe: Timeframe): string[] {
  const bars = loadCandles(symbol, timeframe);
  if (!bars.length) return [];
  const days = new Set<string>();
  const minI = Math.min(40, Math.floor(bars.length * 0.25));
  const maxI = Math.max(minI + 1, bars.length - 30);
  for (let i = minI; i < maxI; i++) {
    days.add(new Date(bars[i].t * 1000).toISOString().slice(0, 10));
  }
  return Array.from(days).sort();
}
