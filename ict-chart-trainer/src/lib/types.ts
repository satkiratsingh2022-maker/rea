export type Timeframe = "1m" | "5m" | "15m" | "30m" | "1H" | "4H" | "1D";

export type AssetCategory =
  | "Indian Stocks (NSE)"
  | "US Stocks (NASDAQ/NYSE)"
  | "Forex"
  | "Gold & Indices";

export type PracticeMode =
  | "concept"
  | "complete"
  | "trade_setup"
  | "mtf"
  | "blind";

export type Bias = "bullish" | "bearish" | "neutral";

export interface Candle {
  t: number; // Unix timestamp in seconds (UTC)
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface TimeframeMeta {
  timeframe: Timeframe;
  bars: number;
  start: string;
  end: string;
  startTs: number;
  endTs: number;
}

export interface InstrumentMeta {
  symbol: string;
  displayName: string;
  category: AssetCategory;
  exchange: string;
  currency: string;
  timezone: string;
  digits: number;
  pipSize: number;
  unitLabel: string;
  source: string;
  sourceUrl: string;
  license: string;
  volumeNote: string;
  caveat: string;
  sessions: string[];
  timeframes: Record<string, TimeframeMeta>;
  isCustom?: boolean;
}

export type ICTConceptTag =
  | "HH"
  | "HL"
  | "LH"
  | "LL"
  | "BOS"
  | "MSS"
  | "CISD"
  | "BSL"
  | "SSL"
  | "EQH"
  | "EQL"
  | "LIQ_SWEEP"
  | "FVG_BULL"
  | "FVG_BEAR"
  | "IFVG_BULL"
  | "IFVG_BEAR"
  | "OB_BULL"
  | "OB_BEAR"
  | "BREAKER"
  | "MITIGATION"
  | "PREMIUM"
  | "DISCOUNT"
  | "OTE"
  | "DEALING_RANGE"
  | "DISPLACEMENT"
  | "INDUCEMENT"
  | "PDH"
  | "PDL"
  | "PWH"
  | "PWL";

export type DrawingKind =
  | "marker"
  | "rect"
  | "hline"
  | "trendline"
  | "fib"
  | "arrow"
  | "text";

export type ToolId =
  | "cursor"
  | "rect"
  | "hline"
  | "trendline"
  | "fib"
  | "arrow"
  | "text"
  | ICTConceptTag;

export interface ChartPoint {
  time: number; // Unix seconds (exact candle t)
  price: number;
}

export interface Drawing {
  id: string;
  tool: ToolId;
  kind: DrawingKind;
  conceptTag?: ICTConceptTag;
  label: string;
  color: string;
  p1: ChartPoint;
  p2?: ChartPoint;
  text?: string;
  isReference?: boolean;
  evalStatus?: "correct" | "partial" | "incorrect" | "missed";
}

export interface ReferenceAnnotation {
  id: string;
  tag: ICTConceptTag;
  label: string;
  kind: DrawingKind;
  direction?: Bias;
  p1: ChartPoint;
  p2?: ChartPoint;
  priceHigh?: number;
  priceLow?: number;
  explanation: string;
  importance: "high" | "medium" | "low";
  color: string;
}

export interface TradeSetup {
  direction: "long" | "short";
  entry: number;
  stopLoss: number;
  takeProfit: number;
  rr: number;
  riskPercent?: number;
  rationale?: string;
}

export interface ExerciseMetadata {
  exerciseId: string;
  mode: PracticeMode;
  symbol: string;
  displayName: string;
  category: AssetCategory;
  exchange: string;
  currency: string;
  timeframe: Timeframe;
  timezone: string;
  digits: number;
  pipSize: number;
  unitLabel: string;
  source: string;
  license: string;
  caveat: string;
  volumeNote: string;
  session: string;
  historicalDate: string;
  timeRangeVisible: string;
  timeRangeFull: string;
  cutoffTs: number;
  visibleCount: number;
  hiddenCount: number;
  targetConcepts: ICTConceptTag[];
  strategyId?: string;
  blindMasked?: boolean;
}

export interface ExercisePayload {
  meta: ExerciseMetadata;
  visibleCandles: Candle[];
  /** Hidden candle count only — actual candles NEVER sent until submission/replay! */
  hiddenCount: number;
  /** Optional HTF context candles strictly truncated at cutoffTs */
  htfContext?: { timeframe: Timeframe; candles: Candle[] }[];
  sessionToken: string;
}

export interface ConceptMatchResult {
  tag: ICTConceptTag;
  label: string;
  status: "correct" | "partial" | "incorrect" | "missed";
  drawingId?: string;
  refId?: string;
  zoneIoU?: number;
  priceErrorPct?: number;
  barError?: number;
  note: string;
}

export interface TradeOutcomeEvaluation {
  submitted: boolean;
  direction: "long" | "short";
  entry: number;
  stopLoss: number;
  takeProfit: number;
  plannedRR: number;
  triggered: boolean;
  outcome: "win" | "loss" | "breakeven" | "untriggered" | "open_at_end";
  realizedRR: number;
  maxFavorablePrice: number;
  maxAdversePrice: number;
  hitBarIndex?: number;
  technicalProcessScore: number; // 0-100 independent of outcome!
  alignedWithBias: boolean;
  entryNearZone: boolean;
  slBehindStructure: boolean;
  processVerdict: string;
}

export type MistakeCategory =
  | "missed_concept"
  | "false_positive"
  | "zone_inaccuracy"
  | "wrong_bias"
  | "poor_rr"
  | "premature_entry"
  | "counter_structure"
  | "valid_loss_good_process";

export interface MistakeEntry {
  id: string;
  attemptId: string;
  createdAt: string;
  symbol: string;
  timeframe: Timeframe;
  mode: PracticeMode;
  concept: ICTConceptTag | "BIAS" | "RISK_REWARD" | "ENTRY";
  category: MistakeCategory;
  severity: "low" | "medium" | "high";
  summary: string;
  lesson: string;
  resolved: boolean;
}

export interface EvaluationReport {
  attemptId: string;
  score: number;
  grade: "A+" | "A" | "B" | "C" | "D" | "F";
  breakdown: {
    conceptScore: number;
    zoneAccuracyScore: number;
    biasScore: number;
    tradeSetupScore: number;
  };
  biasSelected: Bias;
  biasActual: Bias;
  futureMovePct: number;
  biasExplanation: string;
  matches: ConceptMatchResult[];
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  missedCount: number;
  avgZoneIoU: number | null;
  referenceAnnotations: ReferenceAnnotation[];
  hiddenCandles: Candle[];
  revealedMeta: {
    symbol: string;
    displayName: string;
    exchange: string;
    historicalDate: string;
    timeRangeFull: string;
    session: string;
    source: string;
  };
  tradeOutcome: TradeOutcomeEvaluation | null;
  mistakes: MistakeEntry[];
  mentorFeedback: string;
  mentorProvider: "llm" | "rule_based";
  recommendedConcepts: ICTConceptTag[];
  xpEarned: number;
}

export interface AttemptRecord {
  id: string;
  createdAt: string;
  exerciseId: string;
  mode: PracticeMode;
  symbol: string;
  timeframe: Timeframe;
  session: string;
  strategyId?: string;
  targetConcepts: ICTConceptTag[];
  score: number;
  conceptAccuracy: number;
  biasCorrect: boolean;
  plannedRR?: number;
  realizedRR?: number;
  tradeOutcome?: "win" | "loss" | "breakeven" | "untriggered" | "open_at_end";
  technicalProcessScore?: number;
  conceptStats: Record<string, { correct: number; total: number }>;
  xpEarned: number;
}

export interface DifficultyLevel {
  level: 1 | 2 | 3 | 4 | 5;
  title: string;
  subtitle: string;
  minXp: number;
  minAccuracy: number;
  minExercises: number;
  color: string;
  unlocks: string;
}

export interface ConceptDefinition {
  tag: ICTConceptTag;
  label: string;
  shortLabel: string;
  group:
    | "Structure"
    | "Shifts & Delivery"
    | "Liquidity"
    | "Imbalances (FVG)"
    | "PD Arrays (Blocks)"
    | "Range & Pricing"
    | "Key Levels";
  defaultKind: DrawingKind;
  color: string;
  description: string;
  toolHint: string;
}
