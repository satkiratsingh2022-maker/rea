import { NextResponse } from "next/server";
import { getInstrument, loadCandles } from "@/lib/market-data";
import { computePriorPeriodLevels, detectICTAnnotations, detectSessionLabel } from "@/lib/ict-engine";
import type { ICTConceptTag, Timeframe } from "@/lib/types";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const symbol = searchParams.get("symbol") || "EURUSD";
  const timeframe = (searchParams.get("tf") || "15m") as Timeframe;
  const tagsRaw = searchParams.get("tags") || "";
  const tags = tagsRaw
    ? (tagsRaw.split(",").filter(Boolean) as ICTConceptTag[])
    : undefined;

  const meta = getInstrument(symbol);
  if (!meta) {
    return NextResponse.json({ error: "Instrument not found" }, { status: 404 });
  }
  const all = loadCandles(symbol, timeframe);
  if (all.length < 40) {
    return NextResponse.json({ error: "Not enough candles" }, { status: 404 });
  }

  // Pick a rich slice of ~90 bars with clear annotations matching tags
  const win = Math.min(90, all.length);
  let chosen = all.slice(all.length - win);
  let bestCount = -1;
  const step = Math.max(20, Math.floor((all.length - win) / 8));
  for (let start = 0; start <= all.length - win; start += step) {
    const slice = all.slice(start, start + win);
    const prior = computePriorPeriodLevels(all, slice[slice.length - 1].t);
    const anns = detectICTAnnotations(slice, meta.digits, prior, tags);
    if (anns.length > bestCount) {
      bestCount = anns.length;
      chosen = slice;
    }
  }

  const cutoffTs = chosen[chosen.length - 1].t;
  const prior = computePriorPeriodLevels(all, cutoffTs);
  const annotations = detectICTAnnotations(chosen, meta.digits, prior, tags);

  return NextResponse.json({
    meta: {
      symbol: meta.symbol,
      displayName: meta.displayName,
      exchange: meta.exchange,
      timeframe,
      timezone: meta.timezone,
      digits: meta.digits,
      source: meta.source,
      session: detectSessionLabel(cutoffTs, meta.timezone),
    },
    candles: chosen,
    annotations,
  });
}
