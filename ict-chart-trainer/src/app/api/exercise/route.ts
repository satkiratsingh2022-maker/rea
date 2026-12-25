import { NextResponse } from "next/server";
import { buildExercise } from "@/lib/market-data";
import type { Candle, ICTConceptTag, InstrumentMeta, PracticeMode, Timeframe } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const symbol = String(body.symbol || "EURUSD");
    const timeframe = String(body.timeframe || "15m") as Timeframe;
    const mode = String(body.mode || "concept") as PracticeMode;
    const targetDate = body.targetDate ? String(body.targetDate) : undefined;
    const targetConcepts = Array.isArray(body.targetConcepts)
      ? (body.targetConcepts as ICTConceptTag[])
      : undefined;
    const strategyId = body.strategyId ? String(body.strategyId) : undefined;
    const blindMasked = mode === "blind" ? true : Boolean(body.blindMasked);
    const includeMtf = mode === "mtf" || Boolean(body.includeMtf);
    const customCandles = Array.isArray(body.customCandles)
      ? (body.customCandles as Candle[])
      : undefined;
    const customMeta = body.customMeta as InstrumentMeta | undefined;

    const { payload } = buildExercise({
      symbol,
      timeframe,
      mode,
      targetDate,
      targetConcepts,
      strategyId,
      blindMasked,
      includeMtf,
      visibleCount: body.visibleCount ? Number(body.visibleCount) : undefined,
      hiddenCount: body.hiddenCount ? Number(body.hiddenCount) : undefined,
      customCandles,
      customMeta,
    });

    return NextResponse.json(payload);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load exercise";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
