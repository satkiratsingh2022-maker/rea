"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, CheckCircle2, AlertTriangle, ArrowRight } from "lucide-react";
import { CONCEPT_LESSONS, type ConceptLesson } from "@/lib/curriculum";
import { CONCEPT_MAP } from "@/lib/concepts";
import { MiniChart } from "@/components/MiniChart";
import type { Candle, ReferenceAnnotation } from "@/lib/types";

export default function ConceptAcademyPage() {
  const [selected, setSelected] = useState<ConceptLesson>(CONCEPT_LESSONS[0]);
  const [example, setExample] = useState<{
    meta: { symbol: string; exchange: string; timeframe: string; session: string; digits: number; source: string };
    candles: Candle[];
    annotations: ReferenceAnnotation[];
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(
      `/api/example?symbol=${encodeURIComponent(selected.exampleSymbol)}&tf=${encodeURIComponent(
        selected.exampleTimeframe
      )}&tags=${encodeURIComponent(selected.tags.join(","))}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (active && d.candles) setExample(d);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [selected]);

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-screen overflow-hidden">
      {/* Left lesson list */}
      <aside className="w-full lg:w-72 shrink-0 bg-[#0d121a] border-b lg:border-b-0 lg:border-r border-[#1f293a] p-4 space-y-2 overflow-y-auto">
        <div className="flex items-center gap-2 pb-2 border-b border-[#1f293a]">
          <BookOpen className="w-4 h-4 text-sky-400" />
          <h1 className="text-sm font-bold text-white">Concept Academy</h1>
        </div>
        {CONCEPT_LESSONS.map((lesson) => {
          const active = selected.id === lesson.id;
          return (
            <button
              key={lesson.id}
              onClick={() => setSelected(lesson)}
              className={`w-full text-left p-3 rounded-lg border transition-colors ${
                active
                  ? "bg-sky-500/15 border-sky-500/40"
                  : "bg-[#121823] border-[#202a3c] hover:border-[#324360]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold text-sky-300">{lesson.difficulty}</span>
                <span className="text-[9px] font-mono text-slate-500">{lesson.exampleSymbol}</span>
              </div>
              <div className="text-xs font-bold text-white mt-0.5">{lesson.title}</div>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {lesson.tags.map((t) => (
                  <span
                    key={t}
                    className="text-[9px] px-1 py-0.5 rounded bg-[#0a0e15] text-slate-300 border border-[#243044]"
                  >
                    {CONCEPT_MAP[t].shortLabel}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </aside>

      {/* Main lesson detail + real chart example */}
      <main className="flex-1 overflow-y-auto p-5 lg:p-7 space-y-5 max-w-5xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-semibold text-sky-400 uppercase tracking-wider">
              {selected.group} · {selected.difficulty}
            </div>
            <h2 className="text-2xl font-black text-white">{selected.title}</h2>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">{selected.summary}</p>
          </div>
          <Link
            href={`/practice?mode=concept&symbol=${encodeURIComponent(
              selected.exampleSymbol
            )}&tf=${encodeURIComponent(selected.exampleTimeframe)}&concepts=${selected.tags.join(",")}`}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-emerald-500 text-slate-950 text-xs font-bold flex items-center gap-1.5 shrink-0"
          >
            Practice This Concept <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Live Real Chart Example */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="font-semibold text-slate-200">
              Real Historical Chart Example ({selected.exampleSymbol} · {selected.exampleTimeframe})
            </span>
            {example && (
              <span>
                {example.meta.exchange} · {example.meta.session} · {example.annotations.length} auto-detected examples
              </span>
            )}
          </div>
          {loading || !example ? (
            <div className="h-[320px] rounded-lg bg-[#11161f] border border-[#232d3f] flex items-center justify-center text-xs text-slate-400">
              Loading authentic historical chart example...
            </div>
          ) : (
            <MiniChart
              candles={example.candles}
              annotations={example.annotations}
              digits={example.meta.digits}
              height={340}
              label={`${example.meta.symbol} ${example.meta.timeframe} — Real OHLCV`}
            />
          )}
        </div>

        {/* Mechanical Rule */}
        <div className="rounded-xl bg-[#121823] border border-sky-500/25 p-4 space-y-1.5">
          <div className="text-xs font-bold text-sky-300">Mechanical Identification Rule</div>
          <p className="text-xs text-slate-200 leading-relaxed">{selected.mechanicalRule}</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-2">
            <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Step-by-Step Checklist
            </div>
            <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
              {selected.checklist.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-2">
            <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" /> Common Traps to Avoid
            </div>
            <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
              {selected.commonTraps.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
