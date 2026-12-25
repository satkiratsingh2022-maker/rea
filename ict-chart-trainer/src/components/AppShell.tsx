"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CandlestickChart,
  BookOpen,
  Compass,
  EyeOff,
  Layers,
  BarChart3,
  NotebookPen,
  Database,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { DataSourcesModal } from "./DataSourcesModal";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/practice", label: "ICT Practice Arena", icon: CandlestickChart },
  { href: "/concepts", label: "Concept Academy", icon: BookOpen },
  { href: "/strategies", label: "Strategy Academy", icon: Compass },
  { href: "/blind", label: "Blind Simulator", icon: EyeOff },
  { href: "/mtf", label: "Multi-Timeframe", icon: Layers },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/journal", label: "Mistake Journal", icon: NotebookPen },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(pathname === "/practice" || pathname === "/blind" || pathname === "/mtf");
  const [dataOpen, setDataOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[#0a0d12] text-[#eef2f7]">
      {/* Sidebar */}
      <aside
        className={`shrink-0 bg-[#0d121a] border-r border-[#1f293a] flex flex-col transition-all duration-150 ${
          collapsed ? "w-14" : "w-56"
        }`}
      >
        <div className="h-12 px-3 flex items-center justify-between border-b border-[#1f293a]">
          {!collapsed && (
            <Link href="/" className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-md bg-gradient-to-br from-sky-500 to-emerald-500 flex items-center justify-center shrink-0">
                <CandlestickChart className="w-4 h-4 text-slate-950 stroke-[2.5]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold tracking-tight text-white truncate">
                  ICT Chart Trainer
                </div>
                <div className="text-[9px] text-sky-400 uppercase tracking-wider truncate">
                  Real OHLCV Lab
                </div>
              </div>
            </Link>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded hover:bg-[#1a2332] text-slate-400 hover:text-white mx-auto"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 py-2.5 px-1.5 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? "bg-sky-500/15 text-sky-300 border border-sky-500/25"
                    : "text-slate-400 hover:text-slate-100 hover:bg-[#161e2b] border border-transparent"
                } ${collapsed ? "justify-center px-0" : ""}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-2 border-t border-[#1f293a] space-y-1.5">
          <button
            onClick={() => setDataOpen(true)}
            title="Market Data & CSV Upload"
            className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium bg-[#141c28] hover:bg-[#1c2637] text-slate-300 border border-[#233046] ${
              collapsed ? "justify-center px-0" : ""
            }`}
          >
            <Database className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            {!collapsed && <span className="truncate">Data &amp; CSV Upload</span>}
          </button>
          {!collapsed && (
            <div className="px-2 py-1 text-[10px] text-slate-500 leading-tight">
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                12 Real Markets · 7 TFs
              </div>
              <div className="mt-0.5">Educational simulator only</div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 flex flex-col">{children}</main>

      <DataSourcesModal open={dataOpen} onClose={() => setDataOpen(false)} />
    </div>
  );
}
