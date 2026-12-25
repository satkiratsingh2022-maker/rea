"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { BarChart3, Award, Target, AlertTriangle, Trash2 } from "lucide-react";
import {
  clearAllProgress,
  computeDashboardStats,
  getAttempts,
  getMistakes,
} from "@/lib/storage";
import { CONCEPT_MAP, DIFFICULTY_LEVELS } from "@/lib/concepts";
import type { AttemptRecord, MistakeEntry } from "@/lib/types";

export default function AnalyticsPage() {
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [mistakes, setMistakes] = useState<MistakeEntry[]>([]);

  useEffect(() => {
    setAttempts(getAttempts());
    setMistakes(getMistakes());
  }, []);

  const stats = computeDashboardStats(attempts, mistakes);

  const handleReset = () => {
    if (!confirm("Clear all local practice history and mistake journal entries?")) return;
    clearAllProgress();
    setAttempts([]);
    setMistakes([]);
  };

  return (
    <div className="flex-1 overflow-y-auto p-5 lg:p-7 space-y-6 max-w-7xl w-full mx-auto">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-sky-400" />
            Performance Analytics
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Honest telemetry derived strictly from your completed exercises (no synthetic benchmarks)
          </p>
        </div>
        {attempts.length > 0 && (
          <button
            onClick={handleReset}
            className="px-3 py-1.5 rounded-lg bg-[#151c27] hover:bg-red-500/15 border border-[#253146] hover:border-red-500/40 text-[11px] text-slate-300 hover:text-red-300 flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" /> Reset Data
          </button>
        )}
      </header>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <StatBox label="Completed" value={String(stats.totalExercises)} />
        <StatBox label="Avg Score" value={stats.totalExercises ? `${stats.avgAccuracy}%` : "—"} accent="text-sky-400" />
        <StatBox label="Bias Hit Rate" value={stats.totalExercises ? `${stats.biasAccuracy}%` : "—"} accent="text-emerald-400" />
        <StatBox label="Avg Planned R:R" value={stats.avgPlannedRR ? `1:${stats.avgPlannedRR}R` : "—"} accent="text-amber-300" />
        <StatBox label="Total XP" value={String(stats.totalXp)} accent="text-purple-400" />
      </div>

      {/* 5 Difficulty Levels Progression */}
      <section className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-3">
        <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
          <Award className="w-4 h-4 text-amber-400" />
          Five Difficulty Levels (Performance-Based Progression)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
          {DIFFICULTY_LEVELS.map((lvl) => {
            const current = lvl.level === stats.level.level;
            const unlocked = lvl.level <= stats.level.level;
            return (
              <div
                key={lvl.level}
                className={`rounded-lg p-3 border space-y-1 ${
                  current
                    ? "bg-sky-500/10 border-sky-400"
                    : unlocked
                      ? "bg-[#151c27] border-emerald-500/35"
                      : "bg-[#0d121a] border-[#1f293a] opacity-60"
                }`}
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold" style={{ color: lvl.color }}>
                    L{lvl.level}
                  </span>
                  <span className="text-[9px] text-slate-400">
                    {current ? "ACTIVE" : unlocked ? "UNLOCKED" : `${lvl.minXp} XP`}
                  </span>
                </div>
                <div className="text-xs font-bold text-white">{lvl.subtitle}</div>
                <p className="text-[10px] text-slate-400 leading-snug">{lvl.unlocks}</p>
                <div className="text-[9px] text-slate-500 pt-1">
                  Req: {lvl.minExercises} ex · {lvl.minAccuracy}% acc
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {attempts.length === 0 ? (
        <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-10 text-center space-y-3">
          <Target className="w-8 h-8 text-slate-600 mx-auto" />
          <div className="text-sm font-semibold text-white">No practice data yet</div>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Complete exercises in the ICT Practice Arena, Blind Simulator, or Multi-Timeframe Analysis to generate accuracy curves, concept breakdowns, and strategy stats.
          </p>
          <Link
            href="/practice"
            className="inline-flex px-4 py-2 rounded-lg bg-sky-500 text-slate-950 text-xs font-bold"
          >
            Start First Exercise
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Improvement Over Time */}
          <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-3">
            <h3 className="text-xs font-bold text-white">Score Improvement Over Time</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={stats.timeline}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e2736" />
                  <XAxis dataKey="idx" stroke="#64748b" fontSize={10} />
                  <YAxis domain={[0, 100]} stroke="#64748b" fontSize={10} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0e131b",
                      border: "1px solid #2b384e",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                  />
                  <Line type="monotone" dataKey="score" stroke="#38bdf8" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Concept-Wise Accuracy */}
          <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-3">
            <h3 className="text-xs font-bold text-white">Concept-Wise Accuracy (%)</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.conceptAccuracy.slice(0, 10).map((c) => ({
                    name: CONCEPT_MAP[c.tag]?.shortLabel || c.tag,
                    accuracy: c.accuracy,
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e2736" />
                  <XAxis dataKey="name" stroke="#64748b" fontSize={10} />
                  <YAxis domain={[0, 100]} stroke="#64748b" fontSize={10} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0e131b",
                      border: "1px solid #2b384e",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                  />
                  <Bar dataKey="accuracy" fill="#22c55e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Strategy / Mode Performance */}
          <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-3">
            <h3 className="text-xs font-bold text-white">Strategy &amp; Mode Performance</h3>
            <div className="space-y-2">
              {stats.strategyPerf.map((s) => (
                <div
                  key={s.id}
                  className="rounded-lg bg-[#151c27] border border-[#232d3f] p-2.5 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-white capitalize">{s.id.replace(/[_-]/g, " ")}</div>
                    <div className="text-[10px] text-slate-400">{s.exercises} exercises</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-sky-300 font-bold">{s.avgScore}/100</div>
                    <div className="text-[10px] text-slate-400">
                      Win rate: {s.winRate !== null ? `${s.winRate}%` : "N/A"}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recurring Mistake Categories */}
          <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-3">
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              Recurring Mistakes
            </h3>
            {stats.recurringMistakes.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No unresolved recurring mistakes logged.</p>
            ) : (
              <div className="space-y-2">
                {stats.recurringMistakes.map((m) => (
                  <div
                    key={m.category}
                    className="rounded-lg bg-[#151c27] border border-[#232d3f] p-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="capitalize text-slate-200">{m.category.replace(/_/g, " ")}</span>
                    <span className="px-2 py-0.5 rounded bg-red-500/15 text-red-300 font-mono text-[10px] font-bold">
                      {m.count}×
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatBox({ label, value, accent = "text-white" }: { label: string; value: string; accent?: string }) {
  return (
    <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-3.5">
      <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
      <div className={`text-2xl font-black tabular-nums mt-0.5 ${accent}`}>{value}</div>
    </div>
  );
}
