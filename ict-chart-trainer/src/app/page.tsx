"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CandlestickChart,
  EyeOff,
  Layers,
  Target,
  Compass,
  Award,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Database,
  CheckCircle2,
  BookOpen,
} from "lucide-react";
import { computeDashboardStats, getAttempts, getMistakes } from "@/lib/storage";
import { CONCEPT_MAP, DIFFICULTY_LEVELS } from "@/lib/concepts";
import type { AttemptRecord, InstrumentMeta, MistakeEntry } from "@/lib/types";

export default function DashboardPage() {
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [mistakes, setMistakes] = useState<MistakeEntry[]>([]);
  const [instruments, setInstruments] = useState<InstrumentMeta[]>([]);

  useEffect(() => {
    setAttempts(getAttempts());
    setMistakes(getMistakes());
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => setInstruments(d.instruments || []))
      .catch(() => {});
  }, []);

  const stats = computeDashboardStats(attempts, mistakes);
  const nextLevel = DIFFICULTY_LEVELS.find((l) => l.level === stats.level.level + 1);
  const xpProgress = nextLevel
    ? Math.min(100, Math.round(((stats.totalXp - stats.level.minXp) / Math.max(1, nextLevel.minXp - stats.level.minXp)) * 100))
    : 100;

  return (
    <div className="flex-1 overflow-y-auto p-5 lg:p-7 space-y-6 max-w-7xl w-full mx-auto">
      {/* Hero Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-[#121a28] via-[#0f1622] to-[#0c121b] border border-[#243249] p-6 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            100% Real Historical OHLCV Data · {instruments.length || 12} Markets · 7 Timeframes
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            ICT Chart Trainer
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Deliberate half-chart practice on genuine NSE, NASDAQ, Spot FX, Gold, and S&amp;P 500
            price action. Mark ICT concepts, hide future candles until submission, replay bar-by-bar,
            and learn from structured automated feedback.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-2">
            <Link
              href="/practice"
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-sky-500 to-emerald-500 text-slate-950 text-xs font-bold flex items-center gap-1.5 hover:brightness-110"
            >
              <CandlestickChart className="w-4 h-4" />
              Launch Half-Chart Practice
            </Link>
            <Link
              href="/blind"
              className="px-4 py-2 rounded-lg bg-[#182233] hover:bg-[#223047] border border-[#2c3c57] text-slate-100 text-xs font-semibold flex items-center gap-1.5"
            >
              <EyeOff className="w-4 h-4 text-purple-400" />
              Blind Simulator
            </Link>
            <Link
              href="/strategies"
              className="px-4 py-2 rounded-lg bg-[#182233] hover:bg-[#223047] border border-[#2c3c57] text-slate-100 text-xs font-semibold flex items-center gap-1.5"
            >
              <Compass className="w-4 h-4 text-amber-400" />
              10 ICT Strategies
            </Link>
          </div>
        </div>

        {/* Difficulty Progression Card */}
        <div className="w-full lg:w-72 rounded-xl bg-[#0b1018] border border-[#233147] p-4 space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-amber-400" /> Current Rank
            </span>
            <span className="text-xs font-mono font-bold text-amber-300">{stats.totalXp} XP</span>
          </div>
          <div>
            <div className="text-sm font-bold text-white">{stats.level.title}</div>
            <div className="text-[11px] text-slate-400">{stats.level.subtitle}</div>
          </div>
          <div className="space-y-1">
            <div className="h-2 rounded-full bg-[#172131] overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{ width: `${xpProgress}%`, backgroundColor: stats.level.color }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>{xpProgress}% to next tier</span>
              <span>{nextLevel ? `${nextLevel.minXp} XP` : "Max Level"}</span>
            </div>
          </div>
        </div>
      </section>

      {/* KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Exercises Completed"
          value={String(stats.totalExercises)}
          sub={stats.totalExercises ? "All stored locally" : "Complete your first chart"}
          icon={CheckCircle2}
          accent="text-sky-400"
        />
        <KpiCard
          label="Overall Accuracy"
          value={stats.totalExercises ? `${stats.avgAccuracy}%` : "—"}
          sub={`Bias accuracy: ${stats.totalExercises ? `${stats.biasAccuracy}%` : "—"}`}
          icon={Target}
          accent="text-emerald-400"
        />
        <KpiCard
          label="Average Planned R:R"
          value={stats.avgPlannedRR ? `1:${stats.avgPlannedRR}R` : "—"}
          sub={stats.avgRealizedRR !== null ? `Realized: ${stats.avgRealizedRR >= 0 ? "+" : ""}${stats.avgRealizedRR}R` : "Log a Trade Setup"}
          icon={TrendingUp}
          accent="text-amber-400"
        />
        <KpiCard
          label="Open Mistakes"
          value={String(stats.openMistakesCount)}
          sub={stats.openMistakesCount ? "Review in Mistake Journal" : "Clean slate"}
          icon={AlertTriangle}
          accent="text-red-400"
        />
      </section>

      {/* 5 Practice Modes Quick Launch */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-white flex items-center gap-2">
          <CandlestickChart className="w-4 h-4 text-sky-400" />
          Five Deliberate Practice Modes
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
          {[
            {
              title: "Concept Practice",
              desc: "Drill specific ICT markings: FVG, OB, MSS, CISD, Liquidity.",
              href: "/practice?mode=concept",
              badge: "Mode 1",
              color: "border-sky-500/30 hover:border-sky-400",
            },
            {
              title: "Complete Analysis",
              desc: "Full structure, liquidity, imbalances & directional bias.",
              href: "/practice?mode=complete",
              badge: "Mode 2",
              color: "border-emerald-500/30 hover:border-emerald-400",
            },
            {
              title: "Trade Setup Challenge",
              desc: "Set Entry, SL, TP & R:R; grade process vs outcome.",
              href: "/practice?mode=trade_setup",
              badge: "Mode 3",
              color: "border-amber-500/30 hover:border-amber-400",
            },
            {
              title: "Multi-Timeframe",
              desc: "Aligned HTF + LTF charts truncated at same cutoff.",
              href: "/mtf",
              badge: "Mode 4",
              color: "border-cyan-500/30 hover:border-cyan-400",
            },
            {
              title: "Blind Simulator",
              desc: "Masked instrument & dates with bar-by-bar reveal.",
              href: "/blind",
              badge: "Mode 5",
              color: "border-purple-500/30 hover:border-purple-400",
            },
          ].map((m) => (
            <Link
              key={m.title}
              href={m.href}
              className={`rounded-xl bg-[#11161f] border ${m.color} p-4 flex flex-col justify-between gap-3 transition-all hover:-translate-y-0.5`}
            >
              <div className="space-y-1.5">
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                  {m.badge}
                </span>
                <div className="text-xs font-bold text-white">{m.title}</div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{m.desc}</p>
              </div>
              <span className="text-[11px] font-semibold text-sky-400 flex items-center gap-1">
                Start <ArrowRight className="w-3 h-3" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Weak Concepts + Market Coverage */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Auto-Recommended Weakness Drills */}
        <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Target className="w-4 h-4 text-amber-400" />
              Recommended Drills (Based on Accuracy)
            </h3>
            <Link href="/analytics" className="text-[10px] text-sky-400 hover:underline">
              Full Analytics →
            </Link>
          </div>

          {stats.weakConcepts.length > 0 ? (
            <div className="space-y-2">
              {stats.weakConcepts.map((tag) => {
                const stat = stats.conceptAccuracy.find((c) => c.tag === tag);
                const def = CONCEPT_MAP[tag];
                return (
                  <div
                    key={tag}
                    className="rounded-lg bg-[#151c27] border border-[#232d3f] p-2.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-semibold text-white">{def?.label ?? tag}</div>
                      <div className="text-[10px] text-red-300">
                        Current accuracy: {stat?.accuracy ?? 0}% ({stat?.total ?? 0} checks)
                      </div>
                    </div>
                    <Link
                      href={`/practice?mode=concept&concepts=${tag}`}
                      className="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-[10px] font-semibold"
                    >
                      Drill Now
                    </Link>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg bg-[#141b26] border border-[#222d40] p-4 space-y-2">
              <p className="text-xs text-slate-300">
                Suggested starter drills using real historical charts:
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "NIFTY50 · FVG & MSS", href: "/practice?symbol=NIFTY50&tf=15m&concepts=FVG_BULL,FVG_BEAR,MSS" },
                  { label: "EURUSD · Sweeps & BSL/SSL", href: "/practice?symbol=EURUSD&tf=15m&concepts=LIQ_SWEEP,BSL,SSL,EQH,EQL" },
                  { label: "XAUUSD · Order Blocks & OTE", href: "/practice?symbol=XAUUSD&tf=30m&concepts=OB_BULL,OB_BEAR,OTE" },
                  { label: "AAPL · BOS & CISD", href: "/practice?symbol=AAPL&tf=15m&concepts=BOS,CISD,HH,HL,LH,LL" },
                ].map((d) => (
                  <Link
                    key={d.label}
                    href={d.href}
                    className="px-2.5 py-1.5 rounded-lg bg-[#0d121a] border border-[#28354c] hover:border-sky-400 text-[11px] font-medium text-sky-300"
                  >
                    {d.label}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bundled Real Markets Overview */}
        <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Database className="w-4 h-4 text-emerald-400" />
              Real Historical Markets Available
            </h3>
            <Link href="/concepts" className="text-[10px] text-sky-400 hover:underline flex items-center gap-1">
              <BookOpen className="w-3 h-3" /> Academy
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {instruments.slice(0, 12).map((inst) => (
              <Link
                key={inst.symbol}
                href={`/practice?symbol=${encodeURIComponent(inst.symbol)}`}
                className="rounded-lg bg-[#151c27] border border-[#232d3f] hover:border-emerald-500/50 p-2 transition-colors"
              >
                <div className="text-xs font-bold text-white truncate">{inst.symbol}</div>
                <div className="text-[10px] text-slate-400 truncate">{inst.exchange}</div>
                <div className="text-[9px] text-sky-400 font-mono mt-0.5 truncate">
                  {Object.keys(inst.timeframes).join(" ")}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Recent Attempts Table */}
      <section className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-purple-400" />
            Recent Practice Sessions
          </h3>
          <Link href="/journal" className="text-[10px] text-sky-400 hover:underline">
            Mistake Journal →
          </Link>
        </div>

        {attempts.length === 0 ? (
          <div className="text-xs text-slate-500 py-6 text-center">
            No sessions recorded yet — launch an exercise to start tracking real progress and recurring weaknesses.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] uppercase text-slate-500 border-b border-[#1f293a]">
                  <th className="py-2 pr-3">Instrument</th>
                  <th className="py-2 pr-3">Mode</th>
                  <th className="py-2 pr-3">TF</th>
                  <th className="py-2 pr-3">Score</th>
                  <th className="py-2 pr-3">Bias</th>
                  <th className="py-2 pr-3">Outcome</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1a2232]">
                {attempts.slice(0, 6).map((a) => (
                  <tr key={a.id} className="text-slate-300">
                    <td className="py-2 pr-3 font-semibold text-white">{a.symbol}</td>
                    <td className="py-2 pr-3 capitalize">{a.mode.replace("_", " ")}</td>
                    <td className="py-2 pr-3 font-mono text-sky-300">{a.timeframe}</td>
                    <td className="py-2 pr-3 font-mono font-bold">
                      <span className={a.score >= 70 ? "text-emerald-400" : a.score >= 50 ? "text-amber-300" : "text-red-400"}>
                        {a.score}/100
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      {a.biasCorrect ? (
                        <span className="text-emerald-400">✓ Hit</span>
                      ) : (
                        <span className="text-red-400">✗ Miss</span>
                      )}
                    </td>
                    <td className="py-2 pr-3 capitalize text-slate-400">
                      {a.tradeOutcome ? `${a.tradeOutcome.replace(/_/g, " ")} (${a.realizedRR ?? 0}R)` : "—"}
                    </td>
                    <td className="py-2 font-mono text-[10px] text-slate-500">
                      {a.createdAt.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  accent,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
}) {
  return (
    <div className="rounded-xl bg-[#11161f] border border-[#232d3f] p-4 space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-slate-400">{label}</span>
        <Icon className={`w-4 h-4 ${accent}`} />
      </div>
      <div className="text-2xl font-black text-white tabular-nums">{value}</div>
      <div className="text-[10px] text-slate-500">{sub}</div>
    </div>
  );
}
