import type {
  Bias,
  Candle,
  ConceptMatchResult,
  Drawing,
  EvaluationReport,
  ICTConceptTag,
  MistakeEntry,
  PracticeMode,
  ReferenceAnnotation,
  Timeframe,
  TradeOutcomeEvaluation,
  TradeSetup,
} from "./types";
import { CONCEPT_MAP } from "./concepts";
import { evaluateActualBias } from "./ict-engine";

function uuidShort(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function barIndexOf(candles: Candle[], ts: number): number {
  let best = 0;
  let minD = Infinity;
  for (let i = 0; i < candles.length; i++) {
    const d = Math.abs(candles[i].t - ts);
    if (d < minD) {
      minD = d;
      best = i;
    }
  }
  return best;
}

function zoneIoU1D(aLow: number, aHigh: number, bLow: number, bHigh: number): number {
  const al = Math.min(aLow, aHigh);
  const ah = Math.max(aLow, aHigh);
  const bl = Math.min(bLow, bHigh);
  const bh = Math.max(bLow, bHigh);
  const inter = Math.max(0, Math.min(ah, bh) - Math.max(al, bl));
  const union = Math.max(ah, bh) - Math.min(al, bl);
  if (union <= 0) return 0;
  return inter / union;
}

function priceRangeOf(candles: Candle[]): number {
  let hi = -Infinity;
  let lo = Infinity;
  for (const c of candles) {
    if (c.h > hi) hi = c.h;
    if (c.l < lo) lo = c.l;
  }
  return Math.max(hi - lo, 1e-8);
}

export function evaluateTradeSetup(
  setup: TradeSetup,
  visibleCandles: Candle[],
  hiddenCandles: Candle[],
  refs: ReferenceAnnotation[],
  actualBias: Bias,
  biasSelected: Bias,
  digits: number
): TradeOutcomeEvaluation {
  const lastPrice = visibleCandles[visibleCandles.length - 1].c;
  const risk = Math.abs(setup.entry - setup.stopLoss);
  const reward = Math.abs(setup.takeProfit - setup.entry);
  const plannedRR = risk > 0 ? Number((reward / risk).toFixed(2)) : 0;

  // Evaluate technical quality independently of outcome!
  const alignedWithBias =
    (setup.direction === "long" && biasSelected === "bullish") ||
    (setup.direction === "short" && biasSelected === "bearish");

  const range = priceRangeOf(visibleCandles);
  const entryTolerance = range * 0.08;
  const relevantZones = refs.filter((r) =>
    ["FVG_BULL", "FVG_BEAR", "IFVG_BULL", "IFVG_BEAR", "OB_BULL", "OB_BEAR", "BREAKER", "MITIGATION", "OTE"].includes(r.tag)
  );
  const entryNearZone = relevantZones.some((z) => {
    const lo = z.priceLow ?? Math.min(z.p1.price, z.p2?.price ?? z.p1.price);
    const hi = z.priceHigh ?? Math.max(z.p1.price, z.p2?.price ?? z.p1.price);
    return setup.entry >= lo - entryTolerance && setup.entry <= hi + entryTolerance;
  });

  // Check if stop-loss is sensibly placed behind a swing / zone edge
  const recentLows = visibleCandles.slice(-25).map((c) => c.l);
  const recentHighs = visibleCandles.slice(-25).map((c) => c.h);
  const swingLow = Math.min(...recentLows);
  const swingHigh = Math.max(...recentHighs);
  const slBehindStructure =
    setup.direction === "long"
      ? setup.stopLoss < setup.entry && setup.stopLoss <= swingLow + range * 0.18
      : setup.stopLoss > setup.entry && setup.stopLoss >= swingHigh - range * 0.18;

  const goodRR = plannedRR >= 1.8 && plannedRR <= 8.0;

  let techScore = 25;
  if (alignedWithBias) techScore += 20;
  if (entryNearZone) techScore += 25;
  if (slBehindStructure) techScore += 15;
  if (goodRR) techScore += 15;
  techScore = Math.min(100, techScore);

  // Walk hidden candles strictly forward to simulate exact trigger & fill
  const isLong = setup.direction === "long";
  const alreadyAtMarket = Math.abs(setup.entry - lastPrice) <= range * 0.01;
  let triggered = alreadyAtMarket;
  let outcome: TradeOutcomeEvaluation["outcome"] = triggered ? "open_at_end" : "untriggered";
  let realizedRR = 0;
  let maxFav = setup.entry;
  let maxAdv = setup.entry;
  let hitBarIndex: number | undefined;

  for (let i = 0; i < hiddenCandles.length; i++) {
    const b = hiddenCandles[i];
    if (!triggered) {
      if (b.l <= setup.entry && b.h >= setup.entry) {
        triggered = true;
        outcome = "open_at_end";
      } else {
        continue;
      }
    }
    if (isLong) {
      maxFav = Math.max(maxFav, b.h);
      maxAdv = Math.min(maxAdv, b.l);
      // Conservative fill: check SL first if both touched inside same candle
      if (b.l <= setup.stopLoss) {
        outcome = "loss";
        realizedRR = -1;
        hitBarIndex = i;
        break;
      }
      if (b.h >= setup.takeProfit) {
        outcome = "win";
        realizedRR = plannedRR;
        hitBarIndex = i;
        break;
      }
    } else {
      maxFav = Math.min(maxFav, b.l);
      maxAdv = Math.max(maxAdv, b.h);
      if (b.h >= setup.stopLoss) {
        outcome = "loss";
        realizedRR = -1;
        hitBarIndex = i;
        break;
      }
      if (b.l <= setup.takeProfit) {
        outcome = "win";
        realizedRR = plannedRR;
        hitBarIndex = i;
        break;
      }
    }
  }

  if (outcome === "open_at_end" && hiddenCandles.length > 0 && risk > 0) {
    const finalC = hiddenCandles[hiddenCandles.length - 1].c;
    const rawR = isLong ? (finalC - setup.entry) / risk : (setup.entry - finalC) / risk;
    realizedRR = Number(rawR.toFixed(2));
  }

  // Explicitly distinguish technical analysis quality vs trade outcome!
  let processVerdict = "";
  if (outcome === "loss" && techScore >= 70) {
    processVerdict = `Valid Execution, Unfavorable Variance: Your technical process scored ${techScore}/100 (bias aligned, zone-backed entry, structural SL, ${plannedRR}R). A stop-out on a high-quality setup is normal probability—do NOT change your rules based on one loss.`;
  } else if (outcome === "win" && techScore < 55) {
    processVerdict = `Lucky Outcome, Weak Process: Although TP hit (+${realizedRR}R), your technical process only scored ${techScore}/100. Avoid reinforcing habits like ${!entryNearZone ? "chasing entries away from PD arrays" : "counter-bias risk"} just because one trade won.`;
  } else if (outcome === "win") {
    processVerdict = `A+ Process & Execution: Strong rule-based setup (${techScore}/100) rewarded with +${realizedRR}R as actual price (${actualBias}) respected your structure and target.`;
  } else if (outcome === "untriggered") {
    processVerdict = `Pending Order Never Triggered: Price moved away without mitigating your limit entry at ${setup.entry.toFixed(digits)}. Process score: ${techScore}/100.`;
  } else if (outcome === "open_at_end") {
    processVerdict = `Trade Still Open at Replay End (${realizedRR >= 0 ? "+" : ""}${realizedRR}R unrealized). Technical process scored ${techScore}/100.`;
  } else {
    processVerdict = `Process Needs Refinement (${techScore}/100) and SL was reached (-1R). Review entry precision and structural invalidation below.`;
  }

  return {
    submitted: true,
    direction: setup.direction,
    entry: setup.entry,
    stopLoss: setup.stopLoss,
    takeProfit: setup.takeProfit,
    plannedRR,
    triggered,
    outcome,
    realizedRR,
    maxFavorablePrice: Number(maxFav.toFixed(digits)),
    maxAdversePrice: Number(maxAdv.toFixed(digits)),
    hitBarIndex,
    technicalProcessScore: techScore,
    alignedWithBias,
    entryNearZone,
    slBehindStructure,
    processVerdict,
  };
}

export function evaluateAnalysis(params: {
  mode: PracticeMode;
  symbol: string;
  displayName: string;
  exchange: string;
  timeframe: Timeframe;
  timezone: string;
  digits: number;
  session: string;
  historicalDate: string;
  timeRangeFull: string;
  source: string;
  visibleCandles: Candle[];
  hiddenCandles: Candle[];
  referenceAnnotations: ReferenceAnnotation[];
  userDrawings: Drawing[];
  targetConcepts: ICTConceptTag[];
  biasSelected: Bias;
  tradeSetup?: TradeSetup | null;
}): EvaluationReport {
  const {
    mode,
    symbol,
    displayName,
    exchange,
    timeframe,
    digits,
    session,
    historicalDate,
    timeRangeFull,
    source,
    visibleCandles,
    hiddenCandles,
    referenceAnnotations,
    userDrawings,
    targetConcepts,
    biasSelected,
    tradeSetup,
  } = params;

  const attemptId = uuidShort("att");
  const nowIso = new Date().toISOString();
  const range = priceRangeOf(visibleCandles);
  const priceTolPct = Math.max((range / visibleCandles[visibleCandles.length - 1].c) * 100 * 0.14, 0.08);
  const barTol = Math.max(4, Math.floor(visibleCandles.length * 0.08));

  // Filter ICT-tagged drawings created by the user
  const taggedUserDrawings = userDrawings.filter((d) => Boolean(d.conceptTag));
  // Reference set focuses on targetConcepts if provided
  const activeRefs =
    targetConcepts.length > 0
      ? referenceAnnotations.filter((r) => targetConcepts.includes(r.tag))
      : referenceAnnotations;

  const matchedRefIds = new Set<string>();
  const matches: ConceptMatchResult[] = [];
  const zoneIoUs: number[] = [];

  for (const d of taggedUserDrawings) {
    const tag = d.conceptTag!;
    const candidates = activeRefs.filter((r) => r.tag === tag && !matchedRefIds.has(r.id));
    if (candidates.length === 0) {
      matches.push({
        tag,
        label: CONCEPT_MAP[tag].label,
        status: "incorrect",
        drawingId: d.id,
        note: `No matching ${CONCEPT_MAP[tag].shortLabel} reference detected at that price/time zone.`,
      });
      continue;
    }

    const userIsZone = d.kind === "rect" && d.p2;
    const uLow = Math.min(d.p1.price, d.p2?.price ?? d.p1.price);
    const uHigh = Math.max(d.p1.price, d.p2?.price ?? d.p1.price);
    const uBar = barIndexOf(visibleCandles, d.p1.time);

    let bestRef: ReferenceAnnotation | null = null;
    let bestScore = -1;
    let bestIoU: number | undefined;
    let bestPriceErrPct = 999;
    let bestBarErr = 999;

    for (const r of candidates) {
      const refIsZone = r.kind === "rect" && r.priceLow !== undefined && r.priceHigh !== undefined;
      if (refIsZone && userIsZone) {
        const iou = zoneIoU1D(uLow, uHigh, r.priceLow!, r.priceHigh!);
        if (iou > bestScore) {
          bestScore = iou;
          bestRef = r;
          bestIoU = iou;
          bestPriceErrPct = (Math.abs(((uLow + uHigh) - (r.priceLow! + r.priceHigh!)) / 2) / r.p1.price) * 100;
          bestBarErr = Math.abs(uBar - barIndexOf(visibleCandles, r.p1.time));
        }
      } else {
        const pErrPct = (Math.abs(d.p1.price - r.p1.price) / Math.max(r.p1.price, 1e-8)) * 100;
        const bErr = Math.abs(uBar - barIndexOf(visibleCandles, r.p1.time));
        const prox = 1 - Math.min(1, pErrPct / (priceTolPct * 2.5)) * 0.75 - Math.min(1, bErr / (barTol * 3)) * 0.25;
        if (prox > bestScore) {
          bestScore = prox;
          bestRef = r;
          bestPriceErrPct = pErrPct;
          bestBarErr = bErr;
        }
      }
    }

    if (bestRef && bestIoU !== undefined) {
      zoneIoUs.push(bestIoU);
      if (bestIoU >= 0.42) {
        matchedRefIds.add(bestRef.id);
        matches.push({
          tag,
          label: CONCEPT_MAP[tag].label,
          status: "correct",
          drawingId: d.id,
          refId: bestRef.id,
          zoneIoU: Number((bestIoU * 100).toFixed(1)),
          priceErrorPct: Number(bestPriceErrPct.toFixed(3)),
          note: `Accurate ${CONCEPT_MAP[tag].shortLabel} zone (${(bestIoU * 100).toFixed(0)}% price overlap). ${bestRef.explanation}`,
        });
      } else if (bestIoU >= 0.16) {
        matchedRefIds.add(bestRef.id);
        matches.push({
          tag,
          label: CONCEPT_MAP[tag].label,
          status: "partial",
          drawingId: d.id,
          refId: bestRef.id,
          zoneIoU: Number((bestIoU * 100).toFixed(1)),
          priceErrorPct: Number(bestPriceErrPct.toFixed(3)),
          note: `Right area, imprecise boundaries (${(bestIoU * 100).toFixed(0)}% overlap). Refine to exact wick/body boundaries: ${bestRef.explanation}`,
        });
      } else {
        matches.push({
          tag,
          label: CONCEPT_MAP[tag].label,
          status: "incorrect",
          drawingId: d.id,
          refId: bestRef.id,
          zoneIoU: Number((bestIoU * 100).toFixed(1)),
          note: `${CONCEPT_MAP[tag].shortLabel} box missed target zone (only ${(bestIoU * 100).toFixed(0)}% overlap).`,
        });
      }
    } else if (bestRef) {
      const priceOk = bestPriceErrPct <= priceTolPct;
      const barOk = bestRef.kind === "hline" ? true : bestBarErr <= barTol;
      if (priceOk && barOk) {
        matchedRefIds.add(bestRef.id);
        matches.push({
          tag,
          label: CONCEPT_MAP[tag].label,
          status: "correct",
          drawingId: d.id,
          refId: bestRef.id,
          priceErrorPct: Number(bestPriceErrPct.toFixed(3)),
          barError: bestBarErr,
          note: `Spot-on ${CONCEPT_MAP[tag].shortLabel} (±${bestPriceErrPct.toFixed(2)}%). ${bestRef.explanation}`,
        });
      } else if (bestPriceErrPct <= priceTolPct * 2.1) {
        matchedRefIds.add(bestRef.id);
        matches.push({
          tag,
          label: CONCEPT_MAP[tag].label,
          status: "partial",
          drawingId: d.id,
          refId: bestRef.id,
          priceErrorPct: Number(bestPriceErrPct.toFixed(3)),
          barError: bestBarErr,
          note: `Close to ${CONCEPT_MAP[tag].shortLabel} (off by ${bestPriceErrPct.toFixed(2)}% / ${bestBarErr} bars). ${bestRef.explanation}`,
        });
      } else {
        matches.push({
          tag,
          label: CONCEPT_MAP[tag].label,
          status: "incorrect",
          drawingId: d.id,
          note: `${CONCEPT_MAP[tag].shortLabel} marked far from the validated reference level (${bestPriceErrPct.toFixed(2)}% away).`,
        });
      }
    }
  }

  // Missed reference annotations (prioritize high-importance up to 8 so list stays actionable)
  const missedRefs = activeRefs.filter((r) => !matchedRefIds.has(r.id)).slice(0, 8);
  for (const r of missedRefs) {
    matches.push({
      tag: r.tag,
      label: CONCEPT_MAP[r.tag].label,
      status: "missed",
      refId: r.id,
      note: `Missed: ${r.explanation}`,
    });
  }

  const correctCount = matches.filter((m) => m.status === "correct").length;
  const partialCount = matches.filter((m) => m.status === "partial").length;
  const incorrectCount = matches.filter((m) => m.status === "incorrect").length;
  const missedCount = matches.filter((m) => m.status === "missed").length;

  const avgZoneIoU = zoneIoUs.length
    ? Number(((zoneIoUs.reduce((a, b) => a + b, 0) / zoneIoUs.length) * 100).toFixed(1))
    : null;

  // Evaluate directional bias strictly from hidden candles
  const { actualBias, futureMovePct, explanation: biasExplanation } = evaluateActualBias(
    visibleCandles,
    hiddenCandles
  );

  // Score breakdown (0-100)
  const denom = Math.max(1, correctCount + partialCount + incorrectCount + Math.min(missedCount, 6));
  const rawConcept = ((correctCount * 1 + partialCount * 0.55) / denom) * 100;
  const conceptScore = taggedUserDrawings.length === 0 ? 0 : Math.round(Math.min(100, rawConcept));

  const zoneAccuracyScore = avgZoneIoU !== null ? Math.round(Math.min(100, avgZoneIoU * 1.15)) : Math.round(conceptScore * 0.9);

  const biasScore =
    biasSelected === actualBias
      ? 100
      : biasSelected === "neutral" || actualBias === "neutral"
        ? 50
        : 0;

  const tradeOutcome =
    tradeSetup && tradeSetup.entry > 0
      ? evaluateTradeSetup(
          tradeSetup,
          visibleCandles,
          hiddenCandles,
          referenceAnnotations,
          actualBias,
          biasSelected,
          digits
        )
      : null;

  // IMPORTANT: Trade score uses technicalProcessScore (NOT just win/loss!)
  const tradeSetupScore = tradeOutcome ? tradeOutcome.technicalProcessScore : biasScore;

  // Mode-aware weighting
  let score = 0;
  if (mode === "concept") {
    score = Math.round(conceptScore * 0.65 + zoneAccuracyScore * 0.25 + biasScore * 0.1);
  } else if (mode === "trade_setup" || mode === "blind") {
    score = Math.round(conceptScore * 0.25 + zoneAccuracyScore * 0.15 + biasScore * 0.2 + tradeSetupScore * 0.4);
  } else {
    score = Math.round(conceptScore * 0.4 + zoneAccuracyScore * 0.2 + biasScore * 0.2 + tradeSetupScore * 0.2);
  }
  score = Math.max(0, Math.min(100, score));

  const grade: EvaluationReport["grade"] =
    score >= 90 ? "A+" : score >= 80 ? "A" : score >= 70 ? "B" : score >= 58 ? "C" : score >= 45 ? "D" : "F";

  // Build Mistake Journal entries
  const mistakes: MistakeEntry[] = [];
  if (biasSelected !== actualBias && actualBias !== "neutral") {
    mistakes.push({
      id: uuidShort("msk"),
      attemptId,
      createdAt: nowIso,
      symbol,
      timeframe,
      mode,
      concept: "BIAS",
      category: "wrong_bias",
      severity: "high",
      summary: `Selected ${biasSelected.toUpperCase()} bias before ${actualBias.toUpperCase()} move (${futureMovePct > 0 ? "+" : ""}${futureMovePct.toFixed(2)}%).`,
      lesson: "Always anchor directional bias to higher-timeframe liquidity draws (PDH/PDL, BSL/SSL) and confirmed MSS/CISD displacement before forming a narrative.",
      resolved: false,
    });
  }

  for (const m of matches.filter((x) => x.status === "incorrect").slice(0, 3)) {
    mistakes.push({
      id: uuidShort("msk"),
      attemptId,
      createdAt: nowIso,
      symbol,
      timeframe,
      mode,
      concept: m.tag,
      category: "false_positive",
      severity: "medium",
      summary: `False positive on ${CONCEPT_MAP[m.tag].shortLabel}: ${m.note}`,
      lesson: CONCEPT_MAP[m.tag].toolHint,
      resolved: false,
    });
  }

  for (const m of matches.filter((x) => x.status === "partial").slice(0, 2)) {
    mistakes.push({
      id: uuidShort("msk"),
      attemptId,
      createdAt: nowIso,
      symbol,
      timeframe,
      mode,
      concept: m.tag,
      category: "zone_inaccuracy",
      severity: "low",
      summary: `Imprecise ${CONCEPT_MAP[m.tag].shortLabel} boundary (${m.zoneIoU !== undefined ? `${m.zoneIoU}% overlap` : `±${m.priceErrorPct}%`}).`,
      lesson: "Snap drawings precisely to candle wicks (FVGs use C1 high/low to C3 low/high) and bodies (Order Blocks / CISD).",
      resolved: false,
    });
  }

  for (const m of matches.filter((x) => x.status === "missed").slice(0, 3)) {
    mistakes.push({
      id: uuidShort("msk"),
      attemptId,
      createdAt: nowIso,
      symbol,
      timeframe,
      mode,
      concept: m.tag,
      category: "missed_concept",
      severity: "medium",
      summary: `Missed ${CONCEPT_MAP[m.tag].label} on ${symbol} (${timeframe}).`,
      lesson: m.note.replace(/^Missed:\s*/, ""),
      resolved: false,
    });
  }

  if (tradeOutcome) {
    if (tradeOutcome.plannedRR < 1.8) {
      mistakes.push({
        id: uuidShort("msk"),
        attemptId,
        createdAt: nowIso,
        symbol,
        timeframe,
        mode,
        concept: "RISK_REWARD",
        category: "poor_rr",
        severity: "medium",
        summary: `Planned R:R (${tradeOutcome.plannedRR}R) is below institutional 1.8R–2.0R threshold.`,
        lesson: "Demand tighter stop placement behind structure or target external liquidity pools (PDH/PDL, EQH/EQL) so reward justifies risk.",
        resolved: false,
      });
    }
    if (!tradeOutcome.entryNearZone) {
      mistakes.push({
        id: uuidShort("msk"),
        attemptId,
        createdAt: nowIso,
        symbol,
        timeframe,
        mode,
        concept: "ENTRY",
        category: "premature_entry",
        severity: "high",
        summary: `Entry at ${tradeOutcome.entry.toFixed(digits)} was placed away from any validated FVG, OB, Breaker, or OTE pocket.`,
        lesson: "Wait for price to retrace into Discount (longs) or Premium (shorts) inside a clear PD Array instead of chasing displacement.",
        resolved: false,
      });
    }
    if (tradeOutcome.outcome === "loss" && tradeOutcome.technicalProcessScore >= 70) {
      mistakes.push({
        id: uuidShort("msk"),
        attemptId,
        createdAt: nowIso,
        symbol,
        timeframe,
        mode,
        concept: "ENTRY",
        category: "valid_loss_good_process",
        severity: "low",
        summary: `Good Process Loss: Setup scored ${tradeOutcome.technicalProcessScore}/100 technically, stopped out at -1R.`,
        lesson: "Healthy trading includes losing high-quality setups. Journal it separately from technical mistakes to preserve discipline.",
        resolved: true,
      });
    }
  }

  // Recommend concepts where user struggled
  const recSet = new Set<ICTConceptTag>();
  for (const m of matches) {
    if (m.status === "missed" || m.status === "incorrect" || m.status === "partial") {
      recSet.add(m.tag);
    }
  }
  const recommendedConcepts = Array.from(recSet).slice(0, 4);

  const xpEarned = Math.round(25 + score * 1.15 + (taggedUserDrawings.length > 0 ? 15 : 0));

  const mentorFeedback = buildRuleBasedMentorFeedback({
    symbol,
    timeframe,
    session,
    score,
    grade,
    correctCount,
    partialCount,
    incorrectCount,
    missedCount,
    avgZoneIoU,
    biasSelected,
    actualBias,
    biasExplanation,
    tradeOutcome,
    recommendedConcepts,
    missedSample: matches.filter((m) => m.status === "missed").slice(0, 2),
  });

  return {
    attemptId,
    score,
    grade,
    breakdown: {
      conceptScore,
      zoneAccuracyScore,
      biasScore,
      tradeSetupScore,
    },
    biasSelected,
    biasActual: actualBias,
    futureMovePct,
    biasExplanation,
    matches,
    correctCount,
    partialCount,
    incorrectCount,
    missedCount,
    avgZoneIoU,
    referenceAnnotations: activeRefs,
    hiddenCandles,
    revealedMeta: {
      symbol,
      displayName,
      exchange,
      historicalDate,
      timeRangeFull,
      session,
      source,
    },
    tradeOutcome,
    mistakes,
    mentorFeedback,
    mentorProvider: "rule_based",
    recommendedConcepts,
    xpEarned,
  };
}

function buildRuleBasedMentorFeedback(ctx: {
  symbol: string;
  timeframe: Timeframe;
  session: string;
  score: number;
  grade: string;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  missedCount: number;
  avgZoneIoU: number | null;
  biasSelected: Bias;
  actualBias: Bias;
  biasExplanation: string;
  tradeOutcome: TradeOutcomeEvaluation | null;
  recommendedConcepts: ICTConceptTag[];
  missedSample: ConceptMatchResult[];
}): string {
  const lines: string[] = [];
  lines.push(
    `**Session Debrief (${ctx.symbol} · ${ctx.timeframe} · ${ctx.session}) — Score ${ctx.score}/100 (${ctx.grade})**`
  );
  lines.push(
    `You landed **${ctx.correctCount} accurate**, **${ctx.partialCount} partial**, **${ctx.incorrectCount} false positive**, and **${ctx.missedCount} missed** reference annotations${ctx.avgZoneIoU !== null ? ` with an average zone overlap of **${ctx.avgZoneIoU}%**` : ""}.`
  );

  lines.push(
    `**Directional Narrative:** You read **${ctx.biasSelected.toUpperCase()}** while realized price action delivered **${ctx.actualBias.toUpperCase()}**. ${ctx.biasExplanation}`
  );

  if (ctx.missedSample.length > 0) {
    lines.push(
      `**Key Blind Spots:**\n${ctx.missedSample
        .map((m) => `- **${m.label}**: ${m.note.replace(/^Missed:\s*/, "")}`)
        .join("\n")}`
    );
  }

  if (ctx.tradeOutcome) {
    lines.push(
      `**Execution & Outcome (Technical Process: ${ctx.tradeOutcome.technicalProcessScore}/100):** ${ctx.tradeOutcome.processVerdict}`
    );
  }

  if (ctx.recommendedConcepts.length > 0) {
    const names = ctx.recommendedConcepts.map((t) => CONCEPT_MAP[t].shortLabel).join(", ");
    lines.push(
      `**Next Recommended Drill:** Run a focused Concept Practice session targeting **${names}** on a fresh historical slice to sharpen recognition before moving up a difficulty tier.`
    );
  } else {
    lines.push(
      `**Next Recommended Drill:** Clean read! Step up to **Multi-Timeframe Analysis** or **Blind Trading Simulator** to pressure-test this consistency without hints.`
    );
  }

  return lines.join("\n\n");
}
