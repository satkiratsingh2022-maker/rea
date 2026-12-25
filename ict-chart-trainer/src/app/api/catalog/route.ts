import { NextResponse } from "next/server";
import { getAvailableDates, getCatalog } from "@/lib/market-data";
import type { Timeframe } from "@/lib/types";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const datesSymbol = searchParams.get("datesFor");
  const datesTf = (searchParams.get("tf") || "15m") as Timeframe;

  if (datesSymbol) {
    const dates = getAvailableDates(datesSymbol, datesTf);
    return NextResponse.json({ symbol: datesSymbol, timeframe: datesTf, dates });
  }

  const instruments = getCatalog();
  const llmConfigured = Boolean(
    process.env.OPENAI_API_KEY || process.env.ANTHROPIC_API_KEY || process.env.GEMINI_API_KEY
  );
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
  const liveMarketApiConfigured = Boolean(
    process.env.TWELVE_DATA_API_KEY || process.env.ALPHA_VANTAGE_API_KEY || process.env.POLYGON_API_KEY
  );

  return NextResponse.json({
    instruments,
    capabilities: {
      llmConfigured,
      supabaseConfigured,
      liveMarketApiConfigured,
      mentorMode: llmConfigured ? "LLM API Connected" : "Rule-Based Diagnostic Mentor (local)",
    },
  });
}
