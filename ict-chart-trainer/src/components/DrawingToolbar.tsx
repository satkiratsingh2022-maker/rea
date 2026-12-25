"use client";

import React, { useState } from "react";
import {
  MousePointer2,
  Square,
  Minus,
  TrendingUp,
  SlidersHorizontal,
  ArrowUpRight,
  Type,
  Undo2,
  Trash2,
  Eye,
  EyeOff,
  Crosshair,
  ChevronRight,
} from "lucide-react";
import type { ICTConceptTag, ToolId } from "@/lib/types";
import { CONCEPT_GROUPS, CONCEPT_MAP, ICT_CONCEPTS } from "@/lib/concepts";

interface DrawingToolbarProps {
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  onUndo: () => void;
  onClear: () => void;
  canUndo: boolean;
  drawingCount: number;
  showReference: boolean;
  onToggleReference: () => void;
  hasReference: boolean;
  highlightedConcepts?: ICTConceptTag[];
}

const GENERIC_TOOLS: { id: ToolId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "cursor", label: "Cursor / Pan (Esc)", icon: MousePointer2 },
  { id: "rect", label: "Rectangle Zone", icon: Square },
  { id: "hline", label: "Horizontal Line", icon: Minus },
  { id: "trendline", label: "Trendline", icon: TrendingUp },
  { id: "fib", label: "Fibonacci (OTE 61.8–78.6%)", icon: SlidersHorizontal },
  { id: "arrow", label: "Arrow", icon: ArrowUpRight },
  { id: "text", label: "Text Note", icon: Type },
];

export function DrawingToolbar({
  activeTool,
  onSelectTool,
  onUndo,
  onClear,
  canUndo,
  drawingCount,
  showReference,
  onToggleReference,
  hasReference,
  highlightedConcepts = [],
}: DrawingToolbarProps) {
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const isConceptActive = activeTool in CONCEPT_MAP;
  const activeConceptDef = isConceptActive
    ? CONCEPT_MAP[activeTool as ICTConceptTag]
    : null;

  return (
    <div className="relative flex flex-col items-center w-12 shrink-0 bg-[#0d121a] border-r border-[#1f293a] py-2 gap-1 select-none z-20">
      {/* Generic drawing tools */}
      {GENERIC_TOOLS.map((t) => {
        const Icon = t.icon;
        const active = activeTool === t.id;
        return (
          <button
            key={t.id}
            onClick={() => {
              onSelectTool(t.id);
              setOpenGroup(null);
            }}
            title={t.label}
            className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors ${
              active
                ? "bg-sky-500 text-slate-950 shadow-sm shadow-sky-500/30"
                : "text-slate-400 hover:text-white hover:bg-[#1a2333]"
            }`}
          >
            <Icon className="w-4 h-4" />
          </button>
        );
      })}

      <div className="w-7 h-px bg-[#222d40] my-1" />

      {/* ICT Concept Palette trigger buttons by group */}
      {CONCEPT_GROUPS.map((grp) => {
        const items = ICT_CONCEPTS.filter((c) => c.group === grp);
        const hasActive = items.some((c) => c.tag === activeTool);
        const hasTarget = items.some((c) => highlightedConcepts.includes(c.tag));
        const shortTag =
          grp === "Structure"
            ? "STR"
            : grp === "Shifts & Delivery"
              ? "MSS"
              : grp === "Liquidity"
                ? "LIQ"
                : grp === "Imbalances (FVG)"
                  ? "FVG"
                  : grp === "PD Arrays (Blocks)"
                    ? "OB"
                    : grp === "Range & Pricing"
                      ? "OTE"
                      : "PDH";
        return (
          <div key={grp} className="relative">
            <button
              onClick={() => setOpenGroup((g) => (g === grp ? null : grp))}
              title={`ICT: ${grp}`}
              className={`w-9 h-7 rounded-md flex items-center justify-center text-[9px] font-bold tracking-tight transition-colors border relative ${
                hasActive
                  ? "bg-amber-500/20 text-amber-300 border-amber-500/60"
                  : openGroup === grp
                    ? "bg-[#1d283b] text-white border-[#344663]"
                    : "text-slate-300 hover:text-white hover:bg-[#172030] border-transparent"
              }`}
            >
              {shortTag}
              {hasTarget && !hasActive && (
                <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-sky-400" />
              )}
            </button>

            {openGroup === grp && (
              <div className="absolute left-11 top-0 w-60 bg-[#121823] border border-[#2a374e] rounded-lg shadow-2xl p-2 space-y-1 z-40">
                <div className="flex items-center justify-between px-1.5 pb-1 border-b border-[#202a3c]">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {grp}
                  </span>
                  <ChevronRight className="w-3 h-3 text-slate-500" />
                </div>
                {items.map((c) => {
                  const selected = activeTool === c.tag;
                  const target = highlightedConcepts.includes(c.tag);
                  return (
                    <button
                      key={c.tag}
                      onClick={() => {
                        onSelectTool(c.tag);
                        setOpenGroup(null);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-md flex items-center justify-between gap-2 transition-colors ${
                        selected
                          ? "bg-sky-500/20 border border-sky-500/40"
                          : "hover:bg-[#1a2333] border border-transparent"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: c.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-100 truncate">
                            {c.label}
                          </div>
                          <div className="text-[9px] text-slate-400 truncate">
                            {c.defaultKind === "rect" ? "Drag zone" : "Click price"}
                          </div>
                        </div>
                      </div>
                      {target && (
                        <span className="text-[9px] px-1 py-0.5 rounded bg-sky-500/20 text-sky-300 shrink-0">
                          Target
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* Active ICT badge */}
      {activeConceptDef && (
        <div
          className="mt-1 w-9 py-0.5 rounded text-center text-[8px] font-bold text-slate-950 truncate px-0.5"
          style={{ backgroundColor: activeConceptDef.color }}
          title={activeConceptDef.toolHint}
        >
          {activeConceptDef.shortLabel}
        </div>
      )}

      <div className="flex-1" />

      {/* Quick actions */}
      <button
        onClick={onUndo}
        disabled={!canUndo}
        title="Undo last drawing"
        className="w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#1a2333] disabled:opacity-30"
      >
        <Undo2 className="w-4 h-4" />
      </button>
      <button
        onClick={onClear}
        disabled={drawingCount === 0}
        title="Clear all drawings"
        className="w-8 h-8 rounded-md flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-[#1a2333] disabled:opacity-30"
      >
        <Trash2 className="w-4 h-4" />
      </button>
      {hasReference && (
        <button
          onClick={onToggleReference}
          title={showReference ? "Hide reference markings" : "Show reference markings"}
          className={`w-8 h-8 rounded-md flex items-center justify-center transition-colors ${
            showReference
              ? "bg-purple-500/20 text-purple-300 border border-purple-500/40"
              : "text-slate-400 hover:text-white hover:bg-[#1a2333]"
          }`}
        >
          {showReference ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>
      )}
      <div title="Coordinate lock active" className="text-emerald-400/70 pt-1">
        <Crosshair className="w-3.5 h-3.5" />
      </div>
    </div>
  );
}
