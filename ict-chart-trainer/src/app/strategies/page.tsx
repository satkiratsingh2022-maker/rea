"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Compass,
  Clock,
  CheckCircle2,
  ShieldAlert,
  ArrowRight,
  Crosshair,
  AlertTriangle,
} from "lucide-react";
import { ICT_STRATEGIES, type StrategyGuide } from "@/lib/curriculum";
import { CONCEPT_MAP } from "@/lib/concepts";
import { MiniChart } from "@/components/MiniChart";
import type { Candle, ReferenceAnnotation } from "@/lib/types";

export default function StrategyAcademyPage() {
  const [selected, setSelected] = useState<StrategyGuide>(ICT_STRATEGIES[0]);
  const [example, setExample] = useState<{
    meta: { symbol: string; timeframe: string; digits: number; session: string; exchange: string };
    candles: Candle[];
    annotations: ReferenceAnnotation[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch(
      `/api/example?symbol=${encodeURIComponent(selected.practiceSymbol)}&tf=${encodeURIComponent(
        selected.practiceTimeframe
      )}&tags=${encodeURIComponent(selected.targetConcepts.join(","))}`
    )
      .then((r) => r.json())
      .then((d) => {
        if (active && d.candles) setExample(d);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selected]);

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-screen overflow-hidden">
      {/* Left list of all 10 strategies */}
      <aside className="w-full lg:w-72 shrink-0 bg-[#0d121a] border-b lg:border-b-0 lg:border-r border-[#1f293a] p-4 space-y-2 overflow-y-auto">
        <div className="flex items-center gap-2 pb-2 border-b border-[#1f293a]">
          <Compass className="w-4 h-4 text-amber-400" />
          <h1 className="text-sm font-bold text-white">Strategy Academy (10)</h1>
        </div>
        {ICT_STRATEGIES.map((s) => {
          const active = selected.id === s.id;
          return (
            <button
              key={s.id}
              onClick={() => setSelected(s)}
              className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                active
                  ? "bg-amber-500/15 border-amber-500/40"
                  : "bg-[#121823] border-[#202a3c] hover:border-[#324360]"
              }`}
            >
              <div className="flex items-center justify-between text-[9px] text-slate-400">
                <span className="text-amber-300 font-semibold">{s.difficulty}</span>
                <span className="font-mono">{s.practiceSymbol} · {s.practiceTimeframe}</span>
              </div>
              <div className="text-xs font-bold text-white mt-0.5">{s.name}</div>
              <div className="text-[10px] text-slate-400 line-clamp-1 mt-0.5">{s.tagline}</div>
            </button>
          );
        })}
      </aside>

      {/* Main Strategy Playbook */}
      <main className="flex-1 overflow-y-auto p-5 lg:p-7 space-y-5 max-w-5xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-[10px]">
              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold">
                {selected.difficulty}
              </span>
              <span className="text-slate-400 flex items-center gap-1">
                <Clock className="w-3 h-3 text-sky-400" /> {selected.killZone}
              </span>
            </div>
            <h2 className="text-2xl font-black text-white">{selected.name}</h2>
            <p className="text-sm text-slate-300">{selected.tagline}</p>
          </div>

          <Link
            href={`/practice?mode=trade_setup&symbol=${encodeURIComponent(
              selected.practiceSymbol
            )}&tf=${encodeURIComponent(
              selected.practiceTimeframe
            )}&concepts=${selected.targetConcepts.join(",")}&strategy=${selected.id}`}
            className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 to-sky-500 text-slate-950 text-xs font-bold flex items-center gap-1.5 shrink-0"
          >
            Practice Strategy Setup <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Real Chart Preview */}
        {example && (
          <MiniChart
            candles={example.candles}
            annotations={example.annotations}
            digits={example.meta.digits}
            height={280}
            label={`${example.meta.symbol} ${example.meta.timeframe} — ${selected.name} Key Concepts`}
          />
        )}

        {/* Core Logic */}
        <div className="rounded-xl bg-[#121823] border border-[#232d3f] p-4 space-y-1.5">
          <h3 className="text-xs font-bold text-sky-300">Institutional Logic</h3>
          <p className="text-xs text-slate-200 leading-relaxed">{selected.logic}</p>
          <div className="flex flex-wrap gap-1.5 pt-2">
            {selected.targetConcepts.map((t) => (
              <span
                key={t}
                className="text-[10px] px-2 py-0.5 rounded bg-[#0c1118] border border-[#2a374e] text-slate-200 font-semibold"
              >
                {CONCEPT_MAP[t].shortLabel}
              </span>
            ))}
          </div>
        </div>

        {/* Playbook Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <PlayCard
            title="Entry Conditions"
            icon={Crosshair}
            accent="text-sky-300"
            items={selected.entryConditions}
          />
          <PlayCard
            title="Confirmation Checklist"
            icon={CheckCircle2}
            accent="text-emerald-300"
            items={selected.confirmation}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <TextCard title="Stop-Loss Rule" body={selected.stopLoss} accent="text-red-300 border-red-500/25" />
          <TextCard title="Take-Profit Target" body={selected.takeProfit} accent="text-emerald-300 border-emerald-500/25" />
          <TextCard title="Invalidation" body={selected.invalidation} accent="text-amber-300 border-amber-500/25" />
        </div>

        <div className="rounded-xl bg-[#121823] border border-[#232d3f] p-4 space-y-2">
          <div className="text-xs font-bold text-red-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" /> Common Mistakes
          </div>
          <ul className="list-disc pl-4 space-y-1 text-xs text-slate-300">
            {selected.commonMistakes.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}

function PlayCard({
  title,
  icon: Icon,
  accent,
  items,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  items: string[];
}) {
  return (
    <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-2">
      <div className={`text-xs font-bold flex items-center gap-1.5 ${accent}`}>
        <Icon className="w-4 h-4" /> {title}
      </div>
      <ol className="list-decimal pl-4 space-y-1.5 text-xs text-slate-300 leading-relaxed">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ol>
    </div>
  );
}

function TextCard({ title, body, accent }: { title: string; body: string; accent: string }) {
  return (
    <div className={`rounded-xl bg-[#11161f] border p-4 space-y-1.5 ${accent}`}>
      <div className="text-xs font-bold flex items-center gap-1.5">
        <ShieldAlert className="w-3.5 h-3.5" /> {title}
      </div>
      <p className="text-xs text-slate-300 leading-relaxed">{body}</p>
    </div>
  );
}
