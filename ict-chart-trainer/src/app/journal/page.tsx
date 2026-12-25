"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  NotebookPen,
  Search,
  CheckCircle2,
  Trash2,
  Target,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import {
  deleteMistake,
  getMistakes,
  toggleMistakeResolved,
} from "@/lib/storage";
import { CONCEPT_MAP } from "@/lib/concepts";
import type { ICTConceptTag, MistakeEntry } from "@/lib/types";

export default function MistakeJournalPage() {
  const [entries, setEntries] = useState<MistakeEntry[]>([]);
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "resolved">("all");

  useEffect(() => {
    setEntries(getMistakes());
  }, []);

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (catFilter !== "all" && e.category !== catFilter) return false;
      if (statusFilter === "open" && e.resolved) return false;
      if (statusFilter === "resolved" && !e.resolved) return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          e.summary.toLowerCase().includes(q) ||
          e.symbol.toLowerCase().includes(q) ||
          String(e.concept).toLowerCase().includes(q) ||
          e.lesson.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [entries, catFilter, statusFilter, query]);

  const goodProcessLosses = entries.filter((e) => e.category === "valid_loss_good_process").length;

  return (
    <div className="flex-1 overflow-y-auto p-5 lg:p-7 space-y-5 max-w-6xl w-full mx-auto">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            <NotebookPen className="w-5 h-5 text-purple-400" />
            Personal Mistake Journal
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Track recurring blind spots separately from valid high-process stop-outs ({goodProcessLosses} good-process losses logged)
          </p>
        </div>
        <Link
          href="/practice"
          className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold"
        >
          Practice Arena
        </Link>
      </header>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 bg-[#11161f] border border-[#232d3f] rounded-xl p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search concept, symbol, or lesson..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0b0f16] border border-[#243044] text-xs text-white"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg bg-[#0b0f16] border border-[#243044] text-xs text-slate-200"
        >
          <option value="all">All Categories</option>
          <option value="missed_concept">Missed Concept</option>
          <option value="false_positive">False Positive</option>
          <option value="zone_inaccuracy">Zone Inaccuracy</option>
          <option value="wrong_bias">Wrong Bias</option>
          <option value="poor_rr">Poor R:R</option>
          <option value="premature_entry">Premature Entry</option>
          <option value="valid_loss_good_process">Valid Loss (Good Process)</option>
        </select>
        <div className="flex rounded-lg bg-[#0b0f16] border border-[#243044] p-0.5 text-[11px]">
          {(["all", "open", "resolved"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-2.5 py-1 rounded capitalize ${
                statusFilter === s ? "bg-sky-500 text-slate-950 font-bold" : "text-slate-400"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* Journal List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-10 text-center space-y-2">
          <NotebookPen className="w-8 h-8 text-slate-600 mx-auto" />
          <p className="text-sm font-semibold text-white">No journal entries match</p>
          <p className="text-xs text-slate-400">
            Mistakes and valid-process losses are captured automatically every time you submit a chart exercise.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((m) => {
            const isGoodLoss = m.category === "valid_loss_good_process";
            const isConceptTag = m.concept in CONCEPT_MAP;
            return (
              <div
                key={m.id}
                className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                  isGoodLoss
                    ? "bg-emerald-500/5 border-emerald-500/25"
                    : m.resolved
                      ? "bg-[#0e131b] border-[#1f293a] opacity-65"
                      : "bg-[#11161f] border-[#263248]"
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[10px]">
                    {isGoodLoss ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Good Process Loss
                      </span>
                    ) : (
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase flex items-center gap-1 ${
                          m.severity === "high"
                            ? "bg-red-500/15 text-red-300"
                            : m.severity === "medium"
                              ? "bg-amber-500/15 text-amber-300"
                              : "bg-sky-500/15 text-sky-300"
                        }`}
                      >
                        <AlertTriangle className="w-3 h-3" />
                        {m.category.replace(/_/g, " ")}
                      </span>
                    )}
                    <span className="font-mono font-bold text-white">{m.symbol}</span>
                    <span className="font-mono text-sky-300">{m.timeframe}</span>
                    <span className="text-slate-500">{m.createdAt.slice(0, 10)}</span>
                  </div>
                  <div className="text-xs font-semibold text-slate-100">{m.summary}</div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    <span className="text-sky-300 font-medium">Lesson: </span>
                    {m.lesson}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isConceptTag && !isGoodLoss && (
                    <Link
                      href={`/practice?mode=concept&symbol=${encodeURIComponent(
                        m.symbol
                      )}&tf=${encodeURIComponent(m.timeframe)}&concepts=${m.concept as ICTConceptTag}`}
                      className="px-2.5 py-1 rounded-md bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-300 text-[10px] font-semibold flex items-center gap-1"
                    >
                      <Target className="w-3 h-3" /> Drill
                    </Link>
                  )}
                  <button
                    onClick={() => setEntries(toggleMistakeResolved(m.id))}
                    title={m.resolved ? "Reopen" : "Mark resolved"}
                    className={`p-1.5 rounded-md border ${
                      m.resolved
                        ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                        : "bg-[#151c27] border-[#253146] text-slate-400 hover:text-emerald-300"
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setEntries(deleteMistake(m.id))}
                    title="Delete entry"
                    className="p-1.5 rounded-md bg-[#151c27] border border-[#253146] text-slate-400 hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
