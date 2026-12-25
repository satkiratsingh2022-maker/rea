"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PracticeArena } from "@/components/PracticeArena";
import type { ICTConceptTag, PracticeMode, Timeframe } from "@/lib/types";

function PracticeInner() {
  const sp = useSearchParams();
  const mode = (sp.get("mode") || "concept") as PracticeMode;
  const symbol = sp.get("symbol") || "EURUSD";
  const tf = (sp.get("tf") || "15m") as Timeframe;
  const conceptsRaw = sp.get("concepts") || "";
  const concepts = conceptsRaw
    ? (conceptsRaw.split(",").filter(Boolean) as ICTConceptTag[])
    : undefined;
  const strategyId = sp.get("strategy") || undefined;

  return (
    <PracticeArena
      initialMode={mode}
      initialSymbol={symbol}
      initialTimeframe={tf}
      initialConcepts={concepts}
      initialStrategyId={strategyId}
      pageTitle="ICT Practice Arena"
    />
  );
}

export default function PracticePage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-400">Loading Practice Arena...</div>}>
      <PracticeInner />
    </Suspense>
  );
}
