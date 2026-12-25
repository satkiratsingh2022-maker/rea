"use client";

import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  FastForward,
  RefreshCw,
  Send,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Database,
  TrendingUp,
  TrendingDown,
  Minus,
  Trash2,
  Sparkles,
  ChevronDown,
  Eye,
  EyeOff,
  Target,
  Layers,
  ShieldAlert,
} from "lucide-react";
import type {
  Bias,
  Candle,
  Drawing,
  EvaluationReport,
  ExercisePayload,
  ICTConceptTag,
  InstrumentMeta,
  PracticeMode,
  Timeframe,
  ToolId,
  TradeSetup,
} from "@/lib/types";
import { CONCEPT_MAP, ICT_CONCEPTS } from "@/lib/concepts";
import { InteractiveChart } from "./InteractiveChart";
import { DrawingToolbar } from "./DrawingToolbar";
import { MiniChart } from "./MiniChart";
import { DataSourcesModal } from "./DataSourcesModal";
import {
  appendMistakes,
  getCustomDatasets,
  saveAttempt,
} from "@/lib/storage";

interface PracticeArenaProps {
  initialMode?: PracticeMode;
  initialSymbol?: string;
  initialTimeframe?: Timeframe;
  initialConcepts?: ICTConceptTag[];
  initialStrategyId?: string;
  lockMode?: boolean;
  pageTitle?: string;
}

const MODE_LABELS: Record<PracticeMode, string> = {
  concept: "Concept Practice",
  complete: "Complete Chart Analysis",
  trade_setup: "Trade Setup Challenge",
  mtf: "Multi-Timeframe Analysis",
  blind: "Blind Trading Simulator",
};

const ALL_TFS: Timeframe[] = ["1m", "5m", "15m", "30m", "1H", "4H", "1D"];

export function PracticeArena({
  initialMode = "concept",
  initialSymbol = "EURUSD",
  initialTimeframe = "15m",
  initialConcepts,
  initialStrategyId,
  lockMode = false,
  pageTitle,
}: PracticeArenaProps) {
  const [instruments, setInstruments] = useState<InstrumentMeta[]>([]);
  const [mode, setMode] = useState<PracticeMode>(initialMode);
  const [symbol, setSymbol] = useState(initialSymbol);
  const [timeframe, setTimeframe] = useState<Timeframe>(initialTimeframe);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [targetConcepts, setTargetConcepts] = useState<ICTConceptTag[]>(
    initialConcepts && initialConcepts.length > 0
      ? initialConcepts
      : ["FVG_BULL", "FVG_BEAR", "OB_BULL", "OB_BEAR", "MSS", "BSL", "SSL", "LIQ_SWEEP"]
  );
  const [conceptPickerOpen, setConceptPickerOpen] = useState(false);

  // Active exercise state
  const [exercise, setExercise] = useState<ExercisePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Drawing & analysis state
  const [activeTool, setActiveTool] = useState<ToolId>("cursor");
  const [drawings, setDrawings] = useState<Drawing[]>([]);
  const [biasSelected, setBiasSelected] = useState<Bias>("bullish");

  // Trade setup ticket
  const [tradeDir, setTradeDir] = useState<"long" | "short">("long");
  const [entryStr, setEntryStr] = useState("");
  const [slStr, setSlStr] = useState("");
  const [tpStr, setTpStr] = useState("");
  const [rationale, setRationale] = useState("");
  const [useTradeTicket, setUseTradeTicket] = useState(
    initialMode === "trade_setup" || initialMode === "blind" || initialMode === "mtf"
  );

  // Evaluation & reveal / replay state
  const [submitting, setSubmitting] = useState(false);
  const [report, setReport] = useState<EvaluationReport | null>(null);
  const [showReference, setShowReference] = useState(true);
  const [revealedCount, setRevealedCount] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [replaySpeedMs, setReplaySpeedMs] = useState(450);
  const [rightTab, setRightTab] = useState<"task" | "drawings" | "report">("task");
  const [dataModalOpen, setDataModalOpen] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Fetch catalog + custom CSV datasets
  const refreshCatalog = useCallback(async () => {
    try {
      const res = await fetch("/api/catalog");
      const data = await res.json();
      const base: InstrumentMeta[] = data.instruments || [];
      const custom = getCustomDatasets().map((d) => d.meta);
      setInstruments([...custom, ...base]);
    } catch {
      setInstruments(getCustomDatasets().map((d) => d.meta));
    }
  }, []);

  useEffect(() => {
    refreshCatalog();
  }, [refreshCatalog]);

  const activeInstrument = useMemo(
    () => instruments.find((i) => i.symbol === symbol),
    [instruments, symbol]
  );

  const supportedTFs = useMemo(() => {
    if (!activeInstrument) return ALL_TFS;
    return ALL_TFS.filter((tf) => Boolean(activeInstrument.timeframes[tf]));
  }, [activeInstrument]);

  // Adjust timeframe if selected symbol doesn't support it
  useEffect(() => {
    if (activeInstrument && !activeInstrument.timeframes[timeframe]) {
      const first = supportedTFs[0];
      if (first) setTimeframe(first);
    }
  }, [activeInstrument, timeframe, supportedTFs]);

  // Load available historical dates for picker
  useEffect(() => {
    if (!symbol || activeInstrument?.isCustom) {
      setAvailableDates([]);
      return;
    }
    fetch(`/api/catalog?datesFor=${encodeURIComponent(symbol)}&tf=${encodeURIComponent(timeframe)}`)
      .then((r) => r.json())
      .then((d) => setAvailableDates(d.dates || []))
      .catch(() => setAvailableDates([]));
  }, [symbol, timeframe, activeInstrument?.isCustom]);

  // Load fresh half-chart exercise
  const loadExercise = useCallback(
    async (overrides?: {
      symbol?: string;
      timeframe?: Timeframe;
      mode?: PracticeMode;
      date?: string;
      concepts?: ICTConceptTag[];
    }) => {
      const sym = overrides?.symbol ?? symbol;
      const tf = overrides?.timeframe ?? timeframe;
      const md = overrides?.mode ?? mode;
      const dt = overrides?.date !== undefined ? overrides.date : selectedDate;
      const concepts = overrides?.concepts ?? targetConcepts;

      setLoading(true);
      setLoadError(null);
      setReport(null);
      setDrawings([]);
      setRevealedCount(0);
      setIsPlaying(false);
      setRightTab("task");
      setActiveTool("cursor");

      try {
        const customDs = getCustomDatasets().find(
          (x) => x.meta.symbol === sym && x.timeframe === tf
        );
        const res = await fetch("/api/exercise", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            symbol: sym,
            timeframe: tf,
            mode: md,
            targetDate: dt || undefined,
            targetConcepts: concepts,
            strategyId: initialStrategyId,
            includeMtf: md === "mtf",
            blindMasked: md === "blind",
            customCandles: customDs?.candles,
            customMeta: customDs?.meta,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load exercise");

        setExercise(data);
        const last = data.visibleCandles[data.visibleCandles.length - 1];
        const digits = data.meta.digits ?? 2;
        const range = Math.max(
          Math.max(...data.visibleCandles.map((c: Candle) => c.h)) -
            Math.min(...data.visibleCandles.map((c: Candle) => c.l)),
          last.c * 0.004
        );
        setEntryStr(last.c.toFixed(digits));
        setSlStr((last.c - range * 0.14).toFixed(digits));
        setTpStr((last.c + range * 0.32).toFixed(digits));
        setTradeDir("long");
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Failed to load historical chart");
      } finally {
        setLoading(false);
      }
    },
    [symbol, timeframe, mode, selectedDate, targetConcepts, initialStrategyId]
  );

  // Initial load on mount
  useEffect(() => {
    if (instruments.length > 0 && !exercise && !loading) {
      loadExercise();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instruments.length]);

  // Keep trade ticket toggled appropriately when mode switches
  useEffect(() => {
    if (mode === "trade_setup" || mode === "blind" || mode === "mtf") {
      setUseTradeTicket(true);
    }
  }, [mode]);

  // Candle-by-candle replay interval
  useEffect(() => {
    if (!isPlaying || !report) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setRevealedCount((prev) => {
        if (prev >= report.hiddenCandles.length) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, replaySpeedMs);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, replaySpeedMs, report]);

  // Compute live trade setup object + R:R
  const parsedTradeSetup: TradeSetup | null = useMemo(() => {
    if (!useTradeTicket) return null;
    const e = Number(entryStr);
    const s = Number(slStr);
    const t = Number(tpStr);
    if (!Number.isFinite(e) || !Number.isFinite(s) || !Number.isFinite(t) || e <= 0) return null;
    const risk = Math.abs(e - s);
    const reward = Math.abs(t - e);
    if (risk <= 0) return null;
    return {
      direction: tradeDir,
      entry: e,
      stopLoss: s,
      takeProfit: t,
      rr: Number((reward / risk).toFixed(2)),
      rationale,
    };
  }, [useTradeTicket, entryStr, slStr, tpStr, tradeDir, rationale]);

  const displayedCandles: Candle[] = useMemo(() => {
    if (!exercise) return [];
    if (!report || revealedCount === 0) return exercise.visibleCandles;
    return [...exercise.visibleCandles, ...report.hiddenCandles.slice(0, revealedCount)];
  }, [exercise, report, revealedCount]);

  // Auto-switch SL/TP polarity when direction flips
  const flipDirection = (dir: "long" | "short") => {
    setTradeDir(dir);
    if (!exercise) return;
    const last = exercise.visibleCandles[exercise.visibleCandles.length - 1];
    const digits = exercise.meta.digits;
    const e = Number(entryStr) || last.c;
    const d = Math.abs(e - (Number(slStr) || last.c * 0.99));
    const tpD = Math.abs((Number(tpStr) || last.c * 1.02) - e);
    if (dir === "long") {
      setSlStr((e - Math.max(d, last.c * 0.002)).toFixed(digits));
      setTpStr((e + Math.max(tpD, last.c * 0.005)).toFixed(digits));
    } else {
      setSlStr((e + Math.max(d, last.c * 0.002)).toFixed(digits));
      setTpStr((e - Math.max(tpD, last.c * 0.005)).toFixed(digits));
    }
  };

  // Submit analysis for automated evaluation + reveal future candles!
  const handleSubmit = async () => {
    if (!exercise || report || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionToken: exercise.sessionToken,
          drawings,
          biasSelected,
          tradeSetup: parsedTradeSetup,
          targetConcepts,
        }),
      });
      const evalData: EvaluationReport = await res.json();
      if (!res.ok) throw new Error((evalData as unknown as { error?: string }).error || "Evaluation error");

      setReport(evalData);
      setShowReference(true);
      setRightTab("report");
      // Immediately color user drawings with their evaluation status!
      setDrawings((prev) =>
        prev.map((d) => {
          const m = evalData.matches.find((x) => x.drawingId === d.id);
          return m ? { ...d, evalStatus: m.status } : d;
        })
      );
      // Reveal first 5 candles or jump into replay ready state
      setRevealedCount(Math.min(evalData.hiddenCandles.length, 1));
      setIsPlaying(true);

      // Build per-concept stats for analytics
      const conceptStats: Record<string, { correct: number; total: number }> = {};
      for (const m of evalData.matches) {
        const cur = conceptStats[m.tag] ?? { correct: 0, total: 0 };
        cur.total += 1;
        if (m.status === "correct") cur.correct += 1;
        else if (m.status === "partial") cur.correct += 0.5;
        conceptStats[m.tag] = cur;
      }

      saveAttempt({
        id: evalData.attemptId,
        createdAt: new Date().toISOString(),
        exerciseId: exercise.meta.exerciseId,
        mode: exercise.meta.mode,
        symbol: evalData.revealedMeta.symbol,
        timeframe: exercise.meta.timeframe,
        session: evalData.revealedMeta.session,
        strategyId: initialStrategyId,
        targetConcepts,
        score: evalData.score,
        conceptAccuracy: evalData.breakdown.conceptScore,
        biasCorrect: evalData.biasSelected === evalData.biasActual,
        plannedRR: evalData.tradeOutcome?.plannedRR,
        realizedRR: evalData.tradeOutcome?.realizedRR,
        tradeOutcome: evalData.tradeOutcome?.outcome,
        technicalProcessScore: evalData.tradeOutcome?.technicalProcessScore,
        conceptStats,
        xpEarned: evalData.xpEarned,
      });

      appendMistakes(evalData.mistakes);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to evaluate analysis");
    } finally {
      setSubmitting(false);
    }
  };

  const toggleTargetConcept = (tag: ICTConceptTag) => {
    setTargetConcepts((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const meta = exercise?.meta;
  const displayMeta = report ? report.revealedMeta : meta;

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-[#0a0d12]">
      {/* Top Bar: Controls + Full Market Provenance */}
      <header className="shrink-0 bg-[#0d121a] border-b border-[#1f293a] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {pageTitle && (
            <span className="text-xs font-bold text-white pr-2 border-r border-[#243044]">
              {pageTitle}
            </span>
          )}

          {/* Mode Selector */}
          {!lockMode && (
            <select
              value={mode}
              onChange={(e) => {
                const nm = e.target.value as PracticeMode;
                setMode(nm);
                loadExercise({ mode: nm });
              }}
              className="px-2.5 py-1 rounded-md bg-[#141c28] border border-[#27344a] text-xs font-semibold text-sky-300"
            >
              <option value="concept">Concept Practice</option>
              <option value="complete">Complete Chart Analysis</option>
              <option value="trade_setup">Trade Setup Challenge</option>
              <option value="mtf">Multi-Timeframe Analysis</option>
              <option value="blind">Blind Trading Simulator</option>
            </select>
          )}
          {lockMode && (
            <span className="px-2 py-1 rounded-md bg-purple-500/15 border border-purple-500/35 text-[11px] font-semibold text-purple-300">
              {MODE_LABELS[mode]}
            </span>
          )}

          {/* Instrument Selector (hidden identity label in blind mode pre-submit) */}
          {!(mode === "blind" && !report) && (
            <select
              value={symbol}
              onChange={(e) => {
                const ns = e.target.value;
                setSymbol(ns);
                setSelectedDate("");
                const inst = instruments.find((x) => x.symbol === ns);
                const nextTf = inst?.timeframes[timeframe]
                  ? timeframe
                  : (Object.keys(inst?.timeframes || {})[0] as Timeframe) || "15m";
                setTimeframe(nextTf);
                loadExercise({ symbol: ns, timeframe: nextTf, date: "" });
              }}
              className="px-2.5 py-1 rounded-md bg-[#141c28] border border-[#27344a] text-xs font-semibold text-white"
            >
              {["Indian Stocks (NSE)", "US Stocks (NASDAQ/NYSE)", "Forex", "Gold & Indices"].map(
                (cat) => {
                  const group = instruments.filter((i) => i.category === cat);
                  if (!group.length) return null;
                  return (
                    <optgroup key={cat} label={cat}>
                      {group.map((i) => (
                        <option key={i.symbol} value={i.symbol}>
                          {i.symbol} · {i.exchange}
                        </option>
                      ))}
                    </optgroup>
                  );
                }
              )}
            </select>
          )}

          {/* Timeframe Selector */}
          <div className="flex items-center bg-[#0a0e15] rounded-md border border-[#243044] p-0.5">
            {supportedTFs.map((tf) => (
              <button
                key={tf}
                onClick={() => {
                  setTimeframe(tf);
                  loadExercise({ timeframe: tf });
                }}
                className={`px-2 py-0.5 rounded text-[11px] font-mono font-medium transition-colors ${
                  timeframe === tf
                    ? "bg-sky-500 text-slate-950 font-bold"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Historical Date Picker */}
          {!(mode === "blind" && !report) && availableDates.length > 0 && (
            <select
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                loadExercise({ date: e.target.value });
              }}
              title="Jump to a specific real historical date"
              className="px-2 py-1 rounded-md bg-[#141c28] border border-[#27344a] text-[11px] text-slate-200 font-mono"
            >
              <option value="">Random Historical Date</option>
              {availableDates.slice(-45).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setDataModalOpen(true)}
            className="tv-btn px-2.5 py-1 bg-[#141c28] hover:bg-[#1d283b] border border-[#27344a] text-slate-300"
          >
            <Database className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">CSV / Data</span>
          </button>
          <button
            onClick={() => loadExercise({ date: "" })}
            disabled={loading}
            className="tv-btn px-3 py-1 bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/40 text-sky-300"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            New Chart
          </button>
        </div>
      </header>

      {/* Provenance Strip — Mandatory Real Historical Metadata */}
      {meta && (
        <div className="shrink-0 bg-[#0b1017] border-b border-[#1b2434] px-3 py-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-400">
          <span className="text-slate-200 font-semibold">
            {displayMeta?.symbol} · {displayMeta?.exchange}
          </span>
          <span>
            Date: <strong className="text-slate-200 font-mono">{displayMeta?.historicalDate}</strong>
          </span>
          <span>
            TF: <strong className="text-sky-300 font-mono">{meta.timeframe}</strong>
          </span>
          <span>
            Session: <strong className="text-amber-300">{displayMeta?.session}</strong>
          </span>
          <span>
            TZ: <strong className="text-slate-300">{meta.blindMasked && !report ? "Masked" : meta.timezone}</strong>
          </span>
          <span className="hidden lg:inline truncate max-w-[260px]" title={displayMeta?.source}>
            Source: <span className="text-emerald-400">{displayMeta?.source}</span>
          </span>
          <span className="ml-auto flex items-center gap-1 font-medium">
            {report ? (
              <span className="text-emerald-400 flex items-center gap-1">
                <Unlock className="w-3 h-3" /> Revealed {revealedCount}/{report.hiddenCandles.length} bars
              </span>
            ) : (
              <span className="text-amber-300 flex items-center gap-1">
                <Lock className="w-3 h-3" /> {exercise.hiddenCount} future candles locked
              </span>
            )}
          </span>
        </div>
      )}

      {/* Main Split Workspace: Left Tools | Center Chart | Right Instructions/Mentor */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <DrawingToolbar
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          onUndo={() => setDrawings((d) => d.slice(0, -1))}
          onClear={() => setDrawings([])}
          canUndo={drawings.length > 0}
          drawingCount={drawings.length}
          showReference={showReference}
          onToggleReference={() => setShowReference((v) => !v)}
          hasReference={Boolean(report)}
          highlightedConcepts={targetConcepts}
        />

        {/* Center Chart Column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Optional Multi-Timeframe HTF Synchronized Panes */}
          {mode === "mtf" && exercise?.htfContext && exercise.htfContext.length > 0 && (
            <div className="shrink-0 grid grid-cols-1 md:grid-cols-2 gap-2 p-2 bg-[#0a0e15] border-b border-[#1f293a]">
              {exercise.htfContext.map((ctx) => (
                <MiniChart
                  key={ctx.timeframe}
                  candles={ctx.candles}
                  digits={meta?.digits ?? 2}
                  height={165}
                  label={`HTF ${ctx.timeframe} Context (locked @ cutoff)`}
                />
              ))}
            </div>
          )}

          {/* Primary Interactive Chart */}
          <div className="flex-1 relative min-h-[300px]">
            {loading && (
              <div className="absolute inset-0 z-30 bg-[#0a0d12]/80 flex items-center justify-center text-xs text-slate-300 gap-2">
                <RefreshCw className="w-4 h-4 animate-spin text-sky-400" />
                Loading real historical candles &amp; locking future bars...
              </div>
            )}
            {loadError && (
              <div className="absolute inset-0 z-30 bg-[#0a0d12] flex flex-col items-center justify-center p-6 text-center gap-3">
                <ShieldAlert className="w-8 h-8 text-red-400" />
                <p className="text-sm text-red-300 max-w-md">{loadError}</p>
                <button
                  onClick={() => loadExercise({ date: "" })}
                  className="px-4 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold"
                >
                  Retry Load
                </button>
              </div>
            )}
            {exercise && (
              <InteractiveChart
                candles={displayedCandles}
                digits={meta?.digits ?? 2}
                activeTool={activeTool}
                onToolReset={() => setActiveTool("cursor")}
                drawings={drawings}
                onAddDrawing={(d) => setDrawings((prev) => [...prev, d])}
                onRemoveDrawing={(id) => setDrawings((prev) => prev.filter((x) => x.id !== id))}
                referenceAnnotations={report?.referenceAnnotations ?? []}
                showReference={Boolean(report) && showReference}
                cutoffTs={meta?.cutoffTs}
                tradeSetup={parsedTradeSetup}
              />
            )}
          </div>

          {/* Bottom Candle-by-Candle Replay Bar */}
          <div className="shrink-0 h-11 bg-[#0d121a] border-t border-[#1f293a] px-3 flex items-center justify-between gap-3">
            {!report ? (
              <div className="flex items-center gap-2 text-[11px] text-slate-400 w-full">
                <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>
                  <strong className="text-amber-300">Half-Chart Locked:</strong>{" "}
                  {exercise?.hiddenCount ?? 0} real future candles remain sealed on the server until you submit your analysis.
                </span>
                <span className="ml-auto hidden sm:inline font-mono text-[10px] text-slate-500">
                  {meta?.timeRangeVisible}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 w-full">
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setRevealedCount(0);
                  }}
                  title="Reset replay to cutoff"
                  className="p-1.5 rounded hover:bg-[#1a2436] text-slate-300"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setRevealedCount((c) => Math.max(0, c - 1));
                  }}
                  className="px-2 py-1 rounded bg-[#141c28] hover:bg-[#1e293d] text-[10px] text-slate-300"
                >
                  -1 Bar
                </button>
                <button
                  onClick={() => {
                    if (revealedCount >= report.hiddenCandles.length) setRevealedCount(0);
                    setIsPlaying((p) => !p);
                  }}
                  className="px-3 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center gap-1"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isPlaying ? "Pause" : "Replay"}
                </button>
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setRevealedCount((c) => Math.min(report.hiddenCandles.length, c + 1));
                  }}
                  className="px-2 py-1 rounded bg-[#141c28] hover:bg-[#1e293d] text-[10px] text-slate-300 flex items-center gap-1"
                >
                  +1 Bar <SkipForward className="w-3 h-3" />
                </button>
                <button
                  onClick={() => {
                    setIsPlaying(false);
                    setRevealedCount(report.hiddenCandles.length);
                  }}
                  className="px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[10px] text-emerald-300 flex items-center gap-1"
                >
                  <FastForward className="w-3 h-3" /> Reveal All
                </button>

                <input
                  type="range"
                  min={0}
                  max={report.hiddenCandles.length}
                  value={revealedCount}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setRevealedCount(Number(e.target.value));
                  }}
                  className="flex-1 max-w-xs accent-sky-400"
                />

                <span className="text-[10px] font-mono text-slate-400">
                  {revealedCount}/{report.hiddenCandles.length}
                </span>

                <select
                  value={replaySpeedMs}
                  onChange={(e) => setReplaySpeedMs(Number(e.target.value))}
                  className="px-1.5 py-0.5 rounded bg-[#141c28] border border-[#243044] text-[10px] text-slate-300"
                >
                  <option value={900}>0.5×</option>
                  <option value={450}>1×</option>
                  <option value={200}>2×</option>
                  <option value={80}>5×</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Right Panel: Instructions, Bias, Trade Setup Ticket & Evaluation/Mentor */}
        <aside className="w-80 xl:w-[350px] shrink-0 bg-[#0d121a] border-l border-[#1f293a] flex flex-col min-h-0">
          {/* Panel Tabs */}
          <div className="flex border-b border-[#1f293a] bg-[#0b1017]">
            {[
              { id: "task", label: "Exercise" },
              { id: "drawings", label: `Drawings (${drawings.length})` },
              { id: "report", label: report ? `Score ${report.score}` : "Report" },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setRightTab(t.id as typeof rightTab)}
                className={`flex-1 py-2 text-[11px] font-semibold border-b-2 transition-colors ${
                  rightTab === t.id
                    ? "border-sky-400 text-sky-300"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
            {rightTab === "task" && (
              <>
                {/* Instructions */}
                <div className="rounded-lg bg-[#121823] border border-[#232d3f] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-white flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-sky-400" />
                      {MODE_LABELS[mode]}
                    </span>
                    {mode === "concept" && (
                      <button
                        onClick={() => setConceptPickerOpen((v) => !v)}
                        className="text-[10px] text-sky-400 hover:underline flex items-center gap-0.5"
                      >
                        Edit <ChevronDown className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {mode === "concept" &&
                      "Use the left ICT drawing toolbar to mark the target concepts on the visible half-chart, select your directional bias, and submit."}
                    {mode === "complete" &&
                      "Independently map market structure (HH/HL/LH/LL, BOS/MSS), liquidity pools/sweeps, FVGs, Order Blocks, and OTE, then declare your bias."}
                    {mode === "trade_setup" &&
                      "Read the visible structure & PD arrays, configure your Entry, Stop-Loss, and Take-Profit below, then evaluate both technical process and realized outcome."}
                    {mode === "mtf" &&
                      "Synthesize the locked higher-timeframe panes above with the execution chart below. Both are truncated at the exact same cutoff timestamp."}
                    {mode === "blind" &&
                      "Instrument, exchange, and dates are hidden. Read pure price action, place your trade setup, and reveal real market identity + candles after submit."}
                  </p>

                  {/* Target concept chips */}
                  <div className="flex flex-wrap gap-1 pt-1">
                    {targetConcepts.map((tag) => {
                      const def = CONCEPT_MAP[tag];
                      return (
                        <button
                          key={tag}
                          onClick={() => setActiveTool(tag)}
                          title={`Click to activate ${def.label} tool`}
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold border transition-all ${
                            activeTool === tag
                              ? "ring-2 ring-white/50 text-slate-950"
                              : "bg-[#0d121a] text-slate-200 border-[#2b374d] hover:border-sky-400"
                          }`}
                          style={
                            activeTool === tag ? { backgroundColor: def.color, borderColor: def.color } : undefined
                          }
                        >
                          {def.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  {conceptPickerOpen && (
                    <div className="pt-2 border-t border-[#222d40] flex flex-wrap gap-1 max-h-36 overflow-y-auto">
                      {ICT_CONCEPTS.map((c) => {
                        const on = targetConcepts.includes(c.tag);
                        return (
                          <button
                            key={c.tag}
                            onClick={() => toggleTargetConcept(c.tag)}
                            className={`text-[9px] px-1.5 py-0.5 rounded border ${
                              on
                                ? "bg-sky-500/20 text-sky-300 border-sky-500/50"
                                : "bg-[#0a0e15] text-slate-500 border-[#1e2736]"
                            }`}
                          >
                            {c.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Directional Bias */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Directional Bias (Next Leg)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "bullish", label: "Bullish", icon: TrendingUp, col: "emerald" },
                        { id: "neutral", label: "Range", icon: Minus, col: "slate" },
                        { id: "bearish", label: "Bearish", icon: TrendingDown, col: "red" },
                      ] as const
                    ).map((b) => {
                      const Icon = b.icon;
                      const active = biasSelected === b.id;
                      const cls = active
                        ? b.col === "emerald"
                          ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                          : b.col === "red"
                            ? "bg-red-500/20 border-red-500 text-red-300"
                            : "bg-slate-500/20 border-slate-400 text-white"
                        : "bg-[#121823] border-[#232d3f] text-slate-400 hover:text-white";
                      return (
                        <button
                          key={b.id}
                          onClick={() => setBiasSelected(b.id)}
                          disabled={Boolean(report)}
                          className={`py-2 rounded-lg border text-[11px] font-semibold flex flex-col items-center gap-0.5 transition-colors ${cls}`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          {b.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Trade Setup Ticket */}
                <div className="rounded-lg bg-[#121823] border border-[#232d3f] p-3 space-y-2.5">
                  <label className="flex items-center justify-between text-[11px] font-semibold text-white cursor-pointer">
                    <span className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-amber-400" />
                      Trade Setup Ticket
                    </span>
                    <input
                      type="checkbox"
                      checked={useTradeTicket}
                      onChange={(e) => setUseTradeTicket(e.target.checked)}
                      disabled={Boolean(report)}
                      className="accent-sky-400"
                    />
                  </label>

                  {useTradeTicket && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          onClick={() => flipDirection("long")}
                          disabled={Boolean(report)}
                          className={`py-1.5 rounded text-[11px] font-bold border ${
                            tradeDir === "long"
                              ? "bg-emerald-500/20 border-emerald-500 text-emerald-300"
                              : "bg-[#0d121a] border-[#243044] text-slate-400"
                          }`}
                        >
                          LONG (Buy)
                        </button>
                        <button
                          onClick={() => flipDirection("short")}
                          disabled={Boolean(report)}
                          className={`py-1.5 rounded text-[11px] font-bold border ${
                            tradeDir === "short"
                              ? "bg-red-500/20 border-red-500 text-red-300"
                              : "bg-[#0d121a] border-[#243044] text-slate-400"
                          }`}
                        >
                          SHORT (Sell)
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5">
                        <div>
                          <span className="text-[9px] text-sky-400 block mb-0.5">ENTRY</span>
                          <input
                            type="number"
                            step="any"
                            value={entryStr}
                            onChange={(e) => setEntryStr(e.target.value)}
                            disabled={Boolean(report)}
                            className="w-full px-1.5 py-1 rounded bg-[#0a0e15] border border-[#2a364d] text-[11px] font-mono text-white"
                          />
                        </div>
                        <div>
                          <span className="text-[9px] text-red-400 block mb-0.5">STOP LOSS</span>
                          <input
                            type="number"
                            step="any"
                            value={slStr}
                            onChange={(e) => setSlStr(e.target.value)}
                            disabled={Boolean(report)}
                            className="w-full px-1.5 py-1 rounded bg-[#0a0e15] border border-[#2a364d] text-[11px] font-mono text-white"
                          />
                        </div>
                        <div>
                          <span className="text-[9px] text-emerald-400 block mb-0.5">TAKE PROFIT</span>
                          <input
                            type="number"
                            step="any"
                            value={tpStr}
                            onChange={(e) => setTpStr(e.target.value)}
                            disabled={Boolean(report)}
                            className="w-full px-1.5 py-1 rounded bg-[#0a0e15] border border-[#2a364d] text-[11px] font-mono text-white"
                          />
                        </div>
                      </div>

                      {parsedTradeSetup && (
                        <div className="flex items-center justify-between px-2 py-1 rounded bg-[#0b1018] border border-[#1f293a] text-[10px]">
                          <span className="text-slate-400">Planned Risk : Reward</span>
                          <span
                            className={`font-mono font-bold ${
                              parsedTradeSetup.rr >= 2 ? "text-emerald-400" : parsedTradeSetup.rr >= 1.5 ? "text-amber-300" : "text-red-400"
                            }`}
                          >
                            1 : {parsedTradeSetup.rr}R
                          </span>
                        </div>
                      )}

                      <input
                        value={rationale}
                        onChange={(e) => setRationale(e.target.value)}
                        disabled={Boolean(report)}
                        placeholder="Trade thesis (optional)..."
                        className="w-full px-2 py-1 rounded bg-[#0a0e15] border border-[#243044] text-[11px] text-slate-200"
                      />
                    </div>
                  )}
                </div>

                {/* Data caveat micro notice */}
                {meta && !meta.blindMasked && (
                  <p className="text-[10px] text-slate-500 leading-relaxed">
                    {meta.caveat}
                  </p>
                )}
              </>
            )}

            {rightTab === "drawings" && (
              <div className="space-y-2">
                {drawings.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-8">
                    No markings yet. Pick an ICT concept tool on the left toolbar and click/drag on the chart.
                  </p>
                ) : (
                  drawings.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-lg bg-[#121823] border border-[#232d3f] p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: d.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-white truncate">
                            {d.label}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {d.p1.price.toFixed(meta?.digits ?? 2)}
                            {d.p2 ? ` → ${d.p2.price.toFixed(meta?.digits ?? 2)}` : ""}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {d.evalStatus && (
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                              d.evalStatus === "correct"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : d.evalStatus === "partial"
                                  ? "bg-amber-500/20 text-amber-300"
                                  : "bg-red-500/20 text-red-300"
                            }`}
                          >
                            {d.evalStatus}
                          </span>
                        )}
                        {!report && (
                          <button
                            onClick={() => setDrawings((prev) => prev.filter((x) => x.id !== d.id))}
                            className="p-1 text-slate-500 hover:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {rightTab === "report" && (
              <>
                {!report ? (
                  <p className="text-xs text-slate-500 text-center py-8">
                    Submit your chart markings and bias to unlock scoring, reference overlay, future candle reveal, and mentor coaching.
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    {/* Score Hero */}
                    <div className="rounded-xl bg-gradient-to-br from-[#162030] to-[#101622] border border-[#2b3b55] p-3.5 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">
                          Analysis Score
                        </div>
                        <div className="text-3xl font-black text-white tabular-nums">
                          {report.score}
                          <span className="text-sm font-medium text-slate-400">/100</span>
                        </div>
                        <div className="text-[10px] text-emerald-400 font-semibold">
                          +{report.xpEarned} XP earned · {report.revealedMeta.symbol}
                        </div>
                      </div>
                      <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-center text-xl font-black text-sky-300">
                        {report.grade}
                      </div>
                    </div>

                    {/* Score breakdown bars */}
                    <div className="space-y-2 rounded-lg bg-[#121823] border border-[#232d3f] p-3">
                      <MetricBar label="Concept Accuracy" value={report.breakdown.conceptScore} color="bg-sky-400" />
                      <MetricBar label="Zone Precision (IoU)" value={report.breakdown.zoneAccuracyScore} color="bg-purple-400" />
                      <MetricBar label="Directional Bias" value={report.breakdown.biasScore} color="bg-emerald-400" />
                      <MetricBar label="Technical Process" value={report.breakdown.tradeSetupScore} color="bg-amber-400" />
                    </div>

                    {/* Toggle reference markings */}
                    <button
                      onClick={() => setShowReference((v) => !v)}
                      className="w-full py-1.5 rounded-lg bg-[#161f2e] hover:bg-[#1f2c42] border border-[#2b3a54] text-[11px] font-medium text-purple-300 flex items-center justify-center gap-1.5"
                    >
                      {showReference ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showReference ? "Hide Reference Annotations" : "Show Reference Annotations"}
                    </button>

                    {/* Trade outcome vs process card */}
                    {report.tradeOutcome && (
                      <div className="rounded-lg bg-[#121823] border border-[#263248] p-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-white">
                            Trade Outcome vs Process
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                              report.tradeOutcome.outcome === "win"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : report.tradeOutcome.outcome === "loss"
                                  ? "bg-red-500/20 text-red-300"
                                  : "bg-slate-500/20 text-slate-300"
                            }`}
                          >
                            {report.tradeOutcome.outcome.replace(/_/g, " ")} ({report.tradeOutcome.realizedRR >= 0 ? "+" : ""}
                            {report.tradeOutcome.realizedRR}R)
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {report.tradeOutcome.processVerdict}
                        </p>
                      </div>
                    )}

                    {/* Mentor Feedback */}
                    <div className="rounded-lg bg-[#101827] border border-sky-500/25 p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          {report.mentorProvider === "llm" ? "AI Mentor (LLM)" : "ICT Mentor Debrief"}
                        </span>
                        <span className="text-[9px] text-slate-500">
                          {report.mentorProvider === "llm" ? "Live LLM" : "Rule-Based"}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 whitespace-pre-line leading-relaxed">
                        {report.mentorFeedback.replace(/\*\*/g, "")}
                      </div>
                    </div>

                    {/* Concept-by-concept results */}
                    <div className="space-y-1.5">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Detailed Check ({report.correctCount}✓ · {report.partialCount}~ · {report.incorrectCount}✗ · {report.missedCount} missed)
                      </div>
                      {report.matches.map((m, idx) => (
                        <div
                          key={`${m.tag}-${idx}`}
                          className="rounded-md bg-[#121823] border border-[#202a3c] p-2 flex items-start gap-2"
                        >
                          {m.status === "correct" && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          )}
                          {m.status === "partial" && (
                            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                          )}
                          {m.status === "incorrect" && (
                            <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                          )}
                          {m.status === "missed" && (
                            <Eye className="w-3.5 h-3.5 text-purple-400 shrink-0 mt-0.5" />
                          )}
                          <div className="text-[10px] leading-relaxed">
                            <span className="font-semibold text-slate-100">{m.label}: </span>
                            <span className="text-slate-400">{m.note}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer Submit / Next Action */}
          <div className="shrink-0 p-3 border-t border-[#1f293a] bg-[#0b1017]">
            {!report ? (
              <button
                onClick={handleSubmit}
                disabled={submitting || !exercise || loading}
                className="w-full py-2.5 rounded-lg bg-gradient-to-r from-sky-500 to-emerald-500 hover:brightness-110 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-sky-500/15 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? "Evaluating Analysis..." : "Submit Analysis & Reveal Future"}
              </button>
            ) : (
              <button
                onClick={() => loadExercise({ date: "" })}
                className="w-full py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Practice Next Historical Chart
              </button>
            )}
          </div>
        </aside>
      </div>

      <DataSourcesModal
        open={dataModalOpen}
        onClose={() => setDataModalOpen(false)}
        onCsvLoaded={async (sym, tf) => {
          await refreshCatalog();
          setSymbol(sym);
          setTimeframe(tf);
          setDataModalOpen(false);
          loadExercise({ symbol: sym, timeframe: tf, date: "" });
        }}
      />
    </div>
  );
}

function MetricBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px]">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono font-bold text-slate-100">{value}%</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-[#0a0e15] overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
    </div>
  );
}
