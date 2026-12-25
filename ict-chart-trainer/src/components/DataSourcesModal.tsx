"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  Database,
  Upload,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Cpu,
  ShieldCheck,
  FileSpreadsheet,
} from "lucide-react";
import type { AssetCategory, InstrumentMeta, Timeframe } from "@/lib/types";
import { parseOHLCVCsv } from "@/lib/csv-parser";
import { getCustomDatasets, saveCustomDataset } from "@/lib/storage";

interface DataSourcesModalProps {
  open: boolean;
  onClose: () => void;
  onCsvLoaded?: (symbol: string, timeframe: Timeframe) => void;
}

export function DataSourcesModal({ open, onClose, onCsvLoaded }: DataSourcesModalProps) {
  const [tab, setTab] = useState<"datasets" | "upload" | "apis">("datasets");
  const [instruments, setInstruments] = useState<InstrumentMeta[]>([]);
  const [caps, setCaps] = useState<{
    llmConfigured: boolean;
    supabaseConfigured: boolean;
    liveMarketApiConfigured: boolean;
    mentorMode: string;
  } | null>(null);

  // CSV upload state
  const [csvText, setCsvText] = useState("");
  const [csvSymbol, setCsvSymbol] = useState("CUSTOM");
  const [csvExchange, setCsvExchange] = useState("CSV Import");
  const [csvCategory, setCsvCategory] = useState<AssetCategory>("US Stocks (NASDAQ/NYSE)");
  const [csvTimezone, setCsvTimezone] = useState("UTC");
  const [csvStatus, setCsvStatus] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [customCount, setCustomCount] = useState(0);

  useEffect(() => {
    if (!open) return;
    fetch("/api/catalog")
      .then((r) => r.json())
      .then((d) => {
        setInstruments(d.instruments || []);
        setCaps(d.capabilities || null);
      })
      .catch(() => {});
    setCustomCount(getCustomDatasets().length);
  }, [open]);

  if (!open) return null;

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    const inferred = file.name.replace(/\.csv$/i, "").replace(/[^a-zA-Z0-9._-]/g, "").toUpperCase().slice(0, 14);
    if (inferred) setCsvSymbol(inferred);
    setCsvStatus(null);
  };

  const handleImportCsv = () => {
    if (!csvText.trim()) {
      setCsvStatus({ type: "err", msg: "Select a CSV file or paste OHLCV rows first." });
      return;
    }
    const parsed = parseOHLCVCsv(csvText);
    if (parsed.error) {
      setCsvStatus({ type: "err", msg: parsed.error });
      return;
    }
    const sym = csvSymbol.trim().toUpperCase() || "CUSTOM";
    const meta: InstrumentMeta = {
      symbol: sym,
      displayName: `${sym} (Uploaded CSV)`,
      category: csvCategory,
      exchange: csvExchange || "User CSV",
      currency: csvCategory.includes("Indian") ? "INR" : "USD",
      timezone: csvTimezone,
      digits: parsed.digits,
      pipSize: parsed.digits >= 4 ? 0.0001 : 0.1,
      unitLabel: parsed.digits >= 4 ? "pips" : "pts",
      source: "User-uploaded historical OHLCV CSV",
      sourceUrl: "",
      license: "User-provided dataset",
      volumeNote: "Source CSV volume column",
      caveat: "Verify timestamps and dividend/split adjustments match your broker.",
      sessions: ["Custom Session"],
      isCustom: true,
      timeframes: {
        [parsed.detectedTimeframe]: {
          timeframe: parsed.detectedTimeframe,
          bars: parsed.candles.length,
          start: new Date(parsed.candles[0].t * 1000).toISOString().slice(0, 16).replace("T", " "),
          end: new Date(parsed.candles[parsed.candles.length - 1].t * 1000).toISOString().slice(0, 16).replace("T", " "),
          startTs: parsed.candles[0].t,
          endTs: parsed.candles[parsed.candles.length - 1].t,
        },
      },
    };
    const next = saveCustomDataset({ meta, timeframe: parsed.detectedTimeframe, candles: parsed.candles });
    setCustomCount(next.length);
    setCsvStatus({
      type: "ok",
      msg: `Imported ${parsed.candles.length} genuine candles for ${sym} (${parsed.detectedTimeframe}). Ready in Practice Arena!`,
    });
    if (onCsvLoaded) {
      onCsvLoaded(sym, parsed.detectedTimeframe);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl max-h-[88vh] bg-[#11161f] border border-[#2b374d] rounded-xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#232d3f] bg-[#0e131b]">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Historical Market Data, CSV Import & API Status
              </h2>
              <p className="text-[11px] text-slate-400">
                100% genuine historical OHLCV datasets — zero synthetic or fabricated candles
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1e2736]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-5 pt-3 border-b border-[#232d3f] bg-[#0f141d]">
          {[
            { id: "datasets", label: `Bundled Datasets (${instruments.length})`, icon: ShieldCheck },
            { id: "upload", label: `CSV Upload (${customCount} saved)`, icon: Upload },
            { id: "apis", label: "Live APIs & Licensing", icon: Cpu },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border-b-2 transition-colors ${
                  active
                    ? "border-sky-400 text-sky-300"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {tab === "datasets" && (
            <div className="space-y-3">
              <div className="text-xs text-slate-300 bg-sky-500/10 border border-sky-500/25 rounded-lg p-3 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                <div>
                  Every bundled instrument contains real archived historical OHLCV data fetched from
                  open research repositories across <strong>NSE India</strong>,{" "}
                  <strong>NASDAQ/NYSE</strong>, <strong>Spot Forex</strong>,{" "}
                  <strong>Gold</strong>, and <strong>S&amp;P 500</strong>.
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {instruments.map((inst) => (
                  <div
                    key={inst.symbol}
                    className="rounded-lg bg-[#151c27] border border-[#232d3f] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-white">{inst.symbol}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#1f293a] text-sky-300 border border-[#2c3a52]">
                            {inst.exchange}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {inst.displayName} · {inst.category} · {inst.timezone}
                        </p>
                      </div>
                      {inst.sourceUrl && (
                        <a
                          href={inst.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-slate-400 hover:text-sky-400"
                          title="View source repository"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {Object.keys(inst.timeframes).map((tf) => (
                        <span
                          key={tf}
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#0d121a] border border-[#232d3f] text-slate-300"
                        >
                          {tf} ({inst.timeframes[tf].bars})
                        </span>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      <span className="text-slate-300 font-medium">Source:</span> {inst.source}
                      <br />
                      <span className="text-slate-300 font-medium">Caveat:</span> {inst.caveat}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === "upload" && (
            <div className="space-y-4">
              <div className="rounded-lg border border-dashed border-[#34445f] bg-[#141b26] p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="w-8 h-8 text-emerald-400 shrink-0" />
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Upload any TradingView, MT5, Yahoo Finance, or NSE CSV export
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Requires Date/Timestamp (ISO or Unix Epoch), Open, High, Low, Close (Volume optional). Minimum 40 bars.
                    </p>
                  </div>
                </div>
                <label className="cursor-pointer shrink-0 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold">
                  Choose CSV File
                  <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-[10px] uppercase text-slate-400 block mb-1">Symbol</label>
                  <input
                    value={csvSymbol}
                    onChange={(e) => setCsvSymbol(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-[#0d121a] border border-[#2a364b] text-xs text-white"
                    placeholder="e.g. TCS.NS"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-slate-400 block mb-1">Exchange</label>
                  <input
                    value={csvExchange}
                    onChange={(e) => setCsvExchange(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-[#0d121a] border border-[#2a364b] text-xs text-white"
                    placeholder="NSE / NASDAQ / FX"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase text-slate-400 block mb-1">Category</label>
                  <select
                    value={csvCategory}
                    onChange={(e) => setCsvCategory(e.target.value as AssetCategory)}
                    className="w-full px-2 py-1.5 rounded bg-[#0d121a] border border-[#2a364b] text-xs text-white"
                  >
                    <option>Indian Stocks (NSE)</option>
                    <option>US Stocks (NASDAQ/NYSE)</option>
                    <option>Forex</option>
                    <option>Gold &amp; Indices</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] uppercase text-slate-400 block mb-1">Timezone</label>
                  <select
                    value={csvTimezone}
                    onChange={(e) => setCsvTimezone(e.target.value)}
                    className="w-full px-2 py-1.5 rounded bg-[#0d121a] border border-[#2a364b] text-xs text-white"
                  >
                    <option value="UTC">UTC</option>
                    <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                    <option value="America/New_York">America/New_York (ET)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[10px] uppercase text-slate-400 block mb-1">
                  CSV Content Preview / Paste
                </label>
                <textarea
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  rows={5}
                  placeholder={`datetime,open,high,low,close,volume\n2026-09-01 09:15:00,24810.5,24835.0,24795.2,24822.4,125000`}
                  className="w-full p-2.5 rounded bg-[#0b0f16] border border-[#2a364b] text-[11px] font-mono text-slate-200"
                />
              </div>

              {csvStatus && (
                <div
                  className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
                    csvStatus.type === "ok"
                      ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-300"
                      : "bg-red-500/10 border border-red-500/30 text-red-300"
                  }`}
                >
                  {csvStatus.type === "ok" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                  )}
                  {csvStatus.msg}
                </div>
              )}

              <button
                onClick={handleImportCsv}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold"
              >
                Validate &amp; Save CSV Dataset
              </button>
            </div>
          )}

          {tab === "apis" && (
            <div className="space-y-4 text-xs text-slate-300">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <StatusCard
                  title="AI Mentor Engine"
                  connected={Boolean(caps?.llmConfigured)}
                  detail={
                    caps?.llmConfigured
                      ? "External LLM API key active via OPENAI_API_KEY."
                      : "Using deterministic ICT rule-based diagnostic mentor. Add OPENAI_API_KEY in .env.local to enable live conversational LLM coaching."
                  }
                />
                <StatusCard
                  title="Historical Market API"
                  connected={Boolean(caps?.liveMarketApiConfigured)}
                  detail={
                    caps?.liveMarketApiConfigured
                      ? "Live market provider key detected."
                      : "Bundled verified datasets + CSV Upload active. Add TWELVE_DATA_API_KEY / POLYGON_API_KEY to fetch live market data on unrestricted hosts."
                  }
                />
                <StatusCard
                  title="Database / Persistence"
                  connected={Boolean(caps?.supabaseConfigured)}
                  detail={
                    caps?.supabaseConfigured
                      ? "Supabase PostgreSQL configured."
                      : "Local-first browser storage active immediately. Connect Supabase using /supabase/schema.sql + env vars for cloud sync."
                  }
                />
              </div>

              <div className="rounded-lg bg-[#151c27] border border-[#232d3f] p-4 space-y-2">
                <h3 className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Data Limitations &amp; Licensing Disclosure
                </h3>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-400 leading-relaxed">
                  <li>
                    <strong>Educational / Research Use Only:</strong> Bundled datasets are strictly for personal backtesting, deliberate ICT practice, and simulation—not redistribution or live trade execution signals.
                  </li>
                  <li>
                    <strong>Mid-Price &amp; Spread Caveat:</strong> Spot FX (EURUSD) and CFD feeds (XAUUSD, US500.cash) use broker mid-price OHLC ((bid+ask)/2). Live fills incur bid/ask spread and slippage.
                  </li>
                  <li>
                    <strong>Volume Semantics:</strong> Spot FX and CFDs report tick counts rather than centralized exchange volume; NIFTY50/BANKNIFTY intraday volume aggregates constituent stock volume.
                  </li>
                  <li>
                    <strong>Exchange Licensing:</strong> Real-time or redistributable NSE, NASDAQ, and NYSE market data requires licensed vendor agreements (e.g., Polygon.io, Twelve Data, Alpha Vantage, TrueData, Kite Connect, or Dhan API).
                  </li>
                  <li>
                    <strong>Not Financial Advice:</strong> This simulator grades chart-reading process and historical pattern recognition. Past price action never guarantees future results.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusCard({
  title,
  connected,
  detail,
}: {
  title: string;
  connected: boolean;
  detail: string;
}) {
  return (
    <div className="rounded-lg bg-[#151c27] border border-[#232d3f] p-3.5 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-white text-xs">{title}</span>
        <span
          className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
            connected
              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
              : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
          }`}
        >
          {connected ? "Connected" : "Local Mode"}
        </span>
      </div>
      <p className="text-[11px] text-slate-400 leading-relaxed">{detail}</p>
    </div>
  );
}
