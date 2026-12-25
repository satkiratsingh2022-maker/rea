import type {
  AttemptRecord,
  Candle,
  ICTConceptTag,
  InstrumentMeta,
  MistakeEntry,
  Timeframe,
} from "./types";
import { computeDifficultyLevel } from "./concepts";

const ATTEMPTS_KEY = "ict_trainer_attempts_v1";
const MISTAKES_KEY = "ict_trainer_mistakes_v1";
const CUSTOM_DATA_KEY = "ict_trainer_custom_csv_v1";

export interface CustomDataset {
  meta: InstrumentMeta;
  timeframe: Timeframe;
  candles: Candle[];
}

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function getAttempts(): AttemptRecord[] {
  return safeRead<AttemptRecord[]>(ATTEMPTS_KEY, []);
}

export function saveAttempt(attempt: AttemptRecord): AttemptRecord[] {
  const list = [attempt, ...getAttempts()].slice(0, 250);
  safeWrite(ATTEMPTS_KEY, list);
  return list;
}

export function getMistakes(): MistakeEntry[] {
  return safeRead<MistakeEntry[]>(MISTAKES_KEY, []);
}

export function appendMistakes(entries: MistakeEntry[]): MistakeEntry[] {
  if (!entries.length) return getMistakes();
  const list = [...entries, ...getMistakes()].slice(0, 500);
  safeWrite(MISTAKES_KEY, list);
  return list;
}

export function toggleMistakeResolved(id: string): MistakeEntry[] {
  const list = getMistakes().map((m) =>
    m.id === id ? { ...m, resolved: !m.resolved } : m
  );
  safeWrite(MISTAKES_KEY, list);
  return list;
}

export function deleteMistake(id: string): MistakeEntry[] {
  const list = getMistakes().filter((m) => m.id !== id);
  safeWrite(MISTAKES_KEY, list);
  return list;
}

export function getCustomDatasets(): CustomDataset[] {
  return safeRead<CustomDataset[]>(CUSTOM_DATA_KEY, []);
}

export function saveCustomDataset(ds: CustomDataset): CustomDataset[] {
  const existing = getCustomDatasets().filter(
    (x) => !(x.meta.symbol === ds.meta.symbol && x.timeframe === ds.timeframe)
  );
  const next = [ds, ...existing].slice(0, 12);
  safeWrite(CUSTOM_DATA_KEY, next);
  return next;
}

export function clearAllProgress(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ATTEMPTS_KEY);
  localStorage.removeItem(MISTAKES_KEY);
}

export function computeDashboardStats(attempts: AttemptRecord[], mistakes: MistakeEntry[]) {
  const totalExercises = attempts.length;
  const avgAccuracy = totalExercises
    ? Math.round(attempts.reduce((s, a) => s + a.score, 0) / totalExercises)
    : 0;
  const totalXp = attempts.reduce((s, a) => s + (a.xpEarned || 0), 0);
  const level = computeDifficultyLevel(totalXp, avgAccuracy, totalExercises);

  // Concept-wise accuracy
  const cMap = new Map<string, { correct: number; total: number }>();
  for (const a of attempts) {
    for (const [tag, stat] of Object.entries(a.conceptStats || {})) {
      const prev = cMap.get(tag) ?? { correct: 0, total: 0 };
      cMap.set(tag, {
        correct: prev.correct + stat.correct,
        total: prev.total + stat.total,
      });
    }
  }
  const conceptAccuracy = Array.from(cMap.entries())
    .map(([tag, s]) => ({
      tag: tag as ICTConceptTag,
      correct: s.correct,
      total: s.total,
      accuracy: s.total ? Math.round((s.correct / s.total) * 100) : 0,
    }))
    .sort((a, b) => a.accuracy - b.accuracy);

  // Average R:R
  const rrList = attempts.filter((a) => typeof a.plannedRR === "number" && a.plannedRR > 0);
  const avgPlannedRR = rrList.length
    ? Number((rrList.reduce((s, a) => s + (a.plannedRR ?? 0), 0) / rrList.length).toFixed(2))
    : null;
  const realizedList = attempts.filter((a) => typeof a.realizedRR === "number");
  const avgRealizedRR = realizedList.length
    ? Number((realizedList.reduce((s, a) => s + (a.realizedRR ?? 0), 0) / realizedList.length).toFixed(2))
    : null;

  // Strategy performance
  const sMap = new Map<string, { count: number; totalScore: number; wins: number; trades: number }>();
  for (const a of attempts) {
    const key = a.strategyId || a.mode;
    const prev = sMap.get(key) ?? { count: 0, totalScore: 0, wins: 0, trades: 0 };
    prev.count += 1;
    prev.totalScore += a.score;
    if (a.tradeOutcome === "win" || a.tradeOutcome === "loss") {
      prev.trades += 1;
      if (a.tradeOutcome === "win") prev.wins += 1;
    }
    sMap.set(key, prev);
  }
  const strategyPerf = Array.from(sMap.entries()).map(([id, s]) => ({
    id,
    exercises: s.count,
    avgScore: Math.round(s.totalScore / s.count),
    winRate: s.trades ? Math.round((s.wins / s.trades) * 100) : null,
  }));

  // Recurring mistakes
  const mMap = new Map<string, number>();
  for (const m of mistakes) {
    if (m.category === "valid_loss_good_process" || m.resolved) continue;
    mMap.set(m.category, (mMap.get(m.category) ?? 0) + 1);
  }
  const recurringMistakes = Array.from(mMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  // Improvement over time (chronological)
  const timeline = [...attempts]
    .reverse()
    .map((a, idx) => ({
      idx: idx + 1,
      date: a.createdAt.slice(5, 10),
      score: a.score,
      biasCorrect: a.biasCorrect ? 100 : 0,
      symbol: a.symbol,
    }));

  // Weakest concepts for auto-recommendations
  const weakConcepts = conceptAccuracy
    .filter((c) => c.total >= 1 && c.accuracy < 75)
    .slice(0, 4)
    .map((c) => c.tag);

  const biasAccuracy = totalExercises
    ? Math.round((attempts.filter((a) => a.biasCorrect).length / totalExercises) * 100)
    : 0;

  return {
    totalExercises,
    avgAccuracy,
    biasAccuracy,
    totalXp,
    level,
    conceptAccuracy,
    avgPlannedRR,
    avgRealizedRR,
    strategyPerf,
    recurringMistakes,
    timeline,
    weakConcepts,
    openMistakesCount: mistakes.filter((m) => !m.resolved && m.category !== "valid_loss_good_process").length,
  };
}
