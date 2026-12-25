import { NextResponse } from "next/server";
import { exerciseStore } from "@/lib/market-data";
import { evaluateAnalysis } from "@/lib/evaluator";
import type { Bias, Drawing, ICTConceptTag, TradeSetup } from "@/lib/types";

async function tryEnhanceWithLLM(prompt: string): Promise<string | null> {
  const openAiKey = process.env.OPENAI_API_KEY;
  if (!openAiKey) return null;
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openAiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.4,
        max_tokens: 420,
        messages: [
          {
            role: "system",
            content:
              "You are a disciplined, objective ICT trading mentor. Review the student's chart analysis stats and give concise, actionable coaching. Explicitly distinguish valid technical process from random trade outcome. Use markdown bullets.",
          },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.choices?.[0]?.message?.content || null;
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const sessionToken = String(body.sessionToken || "");
    const stored = exerciseStore.get(sessionToken);
    if (!stored) {
      return NextResponse.json(
        { error: "Exercise session expired or invalid. Please reload a fresh chart." },
        { status: 404 }
      );
    }

    const userDrawings = (Array.isArray(body.drawings) ? body.drawings : []) as Drawing[];
    const biasSelected = (["bullish", "bearish", "neutral"].includes(body.biasSelected)
      ? body.biasSelected
      : "neutral") as Bias;
    const tradeSetup = body.tradeSetup as TradeSetup | null | undefined;
    const targetConcepts = (Array.isArray(body.targetConcepts)
      ? body.targetConcepts
      : stored.realMeta.targetConcepts) as ICTConceptTag[];

    const report = evaluateAnalysis({
      mode: stored.realMeta.mode,
      symbol: stored.realMeta.symbol,
      displayName: stored.realMeta.displayName,
      exchange: stored.realMeta.exchange,
      timeframe: stored.realMeta.timeframe,
      timezone: stored.realMeta.timezone,
      digits: stored.realMeta.digits,
      session: stored.realMeta.session,
      historicalDate: stored.realMeta.historicalDate,
      timeRangeFull: stored.realMeta.timeRangeFull,
      source: stored.realMeta.source,
      visibleCandles: stored.visibleCandles,
      hiddenCandles: stored.hiddenCandles,
      referenceAnnotations: stored.referenceAnnotations,
      userDrawings,
      targetConcepts,
      biasSelected,
      tradeSetup,
    });

    // Optionally enrich with LLM API if configured
    if (process.env.OPENAI_API_KEY) {
      const llmPrompt = `Instrument: ${stored.realMeta.symbol} (${stored.realMeta.timeframe}, ${stored.realMeta.session})\nScore: ${report.score}/100 (${report.grade})\nCorrect: ${report.correctCount}, Partial: ${report.partialCount}, Incorrect: ${report.incorrectCount}, Missed: ${report.missedCount}\nBias selected: ${biasSelected}, Actual: ${report.biasActual} (${report.futureMovePct}%)\nTrade outcome: ${report.tradeOutcome ? JSON.stringify(report.tradeOutcome) : "None"}\nRule-based debrief:\n${report.mentorFeedback}`;
      const enhanced = await tryEnhanceWithLLM(llmPrompt);
      if (enhanced) {
        report.mentorFeedback = enhanced;
        report.mentorProvider = "llm";
      }
    }

    // Consume session cleanly after evaluation (keep briefly? delete prevents double-submit leaks)
    exerciseStore.delete(sessionToken);

    return NextResponse.json(report);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Evaluation failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
