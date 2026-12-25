"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  createChart,
  ColorType,
  CrosshairMode,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from "lightweight-charts";
import type {
  Candle,
  ChartPoint,
  Drawing,
  DrawingKind,
  ICTConceptTag,
  ReferenceAnnotation,
  ToolId,
  TradeSetup,
} from "@/lib/types";
import { CONCEPT_MAP } from "@/lib/concepts";

interface InteractiveChartProps {
  candles: Candle[];
  digits?: number;
  activeTool: ToolId;
  onToolReset?: () => void;
  drawings: Drawing[];
  onAddDrawing: (d: Drawing) => void;
  onRemoveDrawing?: (id: string) => void;
  referenceAnnotations?: ReferenceAnnotation[];
  showReference?: boolean;
  cutoffTs?: number;
  tradeSetup?: TradeSetup | null;
  height?: number;
  showVolume?: boolean;
}

function toolMeta(tool: ToolId): {
  kind: DrawingKind;
  color: string;
  label: string;
  conceptTag?: ICTConceptTag;
} {
  if (tool in CONCEPT_MAP) {
    const def = CONCEPT_MAP[tool as ICTConceptTag];
    return {
      kind: def.defaultKind,
      color: def.color,
      label: def.shortLabel,
      conceptTag: def.tag,
    };
  }
  switch (tool) {
    case "rect":
      return { kind: "rect", color: "#38bdf8", label: "Zone" };
    case "hline":
      return { kind: "hline", color: "#94a3b8", label: "Level" };
    case "trendline":
      return { kind: "trendline", color: "#38bdf8", label: "Trend" };
    case "fib":
      return { kind: "fib", color: "#f59e0b", label: "Fib OTE" };
    case "arrow":
      return { kind: "arrow", color: "#22c55e", label: "Arrow" };
    case "text":
      return { kind: "text", color: "#e2e8f0", label: "Note" };
    default:
      return { kind: "marker", color: "#38bdf8", label: "" };
  }
}

export function InteractiveChart({
  candles,
  digits = 2,
  activeTool,
  onToolReset,
  drawings,
  onAddDrawing,
  onRemoveDrawing,
  referenceAnnotations = [],
  showReference = false,
  cutoffTs,
  tradeSetup,
  showVolume = true,
}: InteractiveChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const volRef = useRef<ISeriesApi<"Histogram"> | null>(null);
  const prevLenRef = useRef<number>(0);

  const [draft, setDraft] = useState<{ p1: ChartPoint; p2: ChartPoint } | null>(null);
  const [textModal, setTextModal] = useState<{ point: ChartPoint; value: string } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverPrice, setHoverPrice] = useState<string | null>(null);

  // Refs for latest props inside event/paint callbacks
  const candlesRef = useRef(candles);
  candlesRef.current = candles;
  const drawingsRef = useRef(drawings);
  drawingsRef.current = drawings;
  const refAnnsRef = useRef(referenceAnnotations);
  refAnnsRef.current = referenceAnnotations;
  const showRefRef = useRef(showReference);
  showRefRef.current = showReference;
  const cutoffRef = useRef(cutoffTs);
  cutoffRef.current = cutoffTs;
  const setupRef = useRef(tradeSetup);
  setupRef.current = tradeSetup;
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const selectedRef = useRef(selectedId);
  selectedRef.current = selectedId;
  const digitsRef = useRef(digits);
  digitsRef.current = digits;

  // Map a candle Unix timestamp to pixel X (with extrapolation outside loaded range!)
  const timeToX = useCallback((t: number): number | null => {
    const chart = chartRef.current;
    const bars = candlesRef.current;
    if (!chart || !bars.length) return null;
    const ts = chart.timeScale();
    const direct = ts.timeToCoordinate(t as Time);
    if (direct !== null && Number.isFinite(direct)) return direct;

    // Nearest bar + logical bar spacing extrapolation so zones stay locked!
    const last = bars[bars.length - 1];
    const first = bars[0];
    const stepSec = bars.length > 1 ? Math.max(1, (last.t - first.t) / (bars.length - 1)) : 900;
    const xLast = ts.timeToCoordinate(last.t as Time);
    const xPrev = ts.timeToCoordinate(bars[Math.max(0, bars.length - 2)].t as Time);
    if (xLast !== null && xPrev !== null && bars.length > 1) {
      const pxPerBar = Math.max(1, xLast - xPrev);
      if (t > last.t) return xLast + ((t - last.t) / stepSec) * pxPerBar;
      if (t < first.t) {
        const xFirst = ts.timeToCoordinate(first.t as Time);
        if (xFirst !== null) return xFirst - ((first.t - t) / stepSec) * pxPerBar;
      }
    }
    // Nearest existing bar fallback
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < bars.length; i++) {
      const d = Math.abs(bars[i].t - t);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    return ts.timeToCoordinate(bars[bestIdx].t as Time);
  }, []);

  const priceToY = useCallback((p: number): number | null => {
    const s = seriesRef.current;
    if (!s) return null;
    const y = s.priceToCoordinate(p);
    return y !== null && Number.isFinite(y) ? y : null;
  }, []);

  const coordsToPoint = useCallback((x: number, y: number): ChartPoint | null => {
    const chart = chartRef.current;
    const s = seriesRef.current;
    const bars = candlesRef.current;
    if (!chart || !s || !bars.length) return null;
    const p = s.coordinateToPrice(y);
    if (p === null || !Number.isFinite(p)) return null;

    const ts = chart.timeScale();
    const tRaw = ts.coordinateToTime(x);
    if (tRaw !== null && typeof tRaw === "number") {
      return { time: tRaw, price: Number(p.toFixed(digitsRef.current)) };
    }
    // Extrapolate via logical coordinate
    const logical = ts.coordinateToLogical(x);
    if (logical !== null && Number.isFinite(logical)) {
      const lastIdx = bars.length - 1;
      const stepSec =
        bars.length > 1 ? Math.max(60, bars[lastIdx].t - bars[lastIdx - 1].t) : 900;
      const clampedIdx = Math.round(logical);
      if (clampedIdx >= 0 && clampedIdx <= lastIdx) {
        return { time: bars[clampedIdx].t, price: Number(p.toFixed(digitsRef.current)) };
      }
      if (clampedIdx > lastIdx) {
        return {
          time: bars[lastIdx].t + (clampedIdx - lastIdx) * stepSec,
          price: Number(p.toFixed(digitsRef.current)),
        };
      }
      return {
        time: bars[0].t + clampedIdx * stepSec,
        price: Number(p.toFixed(digitsRef.current)),
      };
    }
    return {
      time: bars[bars.length - 1].t,
      price: Number(p.toFixed(digitsRef.current)),
    };
  }, []);

  // Paint overlay canvas
  const paintOverlay = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (w <= 0 || h <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 1. Cutoff divider (visible half-chart boundary)
    const cTs = cutoffRef.current;
    if (cTs) {
      const cx = timeToX(cTs);
      if (cx !== null && cx > 0 && cx < w - 55) {
        ctx.save();
        ctx.strokeStyle = "rgba(245, 158, 11, 0.72)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(cx, 0);
        ctx.lineTo(cx, h - 24);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(245, 158, 11, 0.9)";
        ctx.fillRect(cx - 32, 6, 64, 16);
        ctx.fillStyle = "#0a0d12";
        ctx.font = "bold 9px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("CUTOFF", cx, 17);
        ctx.restore();
      }
    }

    // 2. Trade Setup Overlay (Entry / SL / TP)
    const ts = setupRef.current;
    if (ts && ts.entry > 0 && ts.stopLoss > 0 && ts.takeProfit > 0) {
      const yE = priceToY(ts.entry);
      const ySL = priceToY(ts.stopLoss);
      const yTP = priceToY(ts.takeProfit);
      const bars = candlesRef.current;
      const xStart = bars.length ? Math.max(0, timeToX(bars[Math.max(0, bars.length - 25)].t) ?? 0) : 0;
      const xEnd = w - 68;
      if (yE !== null && ySL !== null && yTP !== null) {
        // Risk box
        ctx.fillStyle = "rgba(239, 68, 68, 0.14)";
        ctx.fillRect(xStart, Math.min(yE, ySL), Math.max(20, xEnd - xStart), Math.abs(ySL - yE));
        // Reward box
        ctx.fillStyle = "rgba(34, 197, 94, 0.14)";
        ctx.fillRect(xStart, Math.min(yE, yTP), Math.max(20, xEnd - xStart), Math.abs(yTP - yE));

        const drawLevel = (y: number, color: string, label: string) => {
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(xStart, y);
          ctx.lineTo(xEnd, y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = color;
          ctx.fillRect(xStart + 4, y - 9, 98, 16);
          ctx.fillStyle = "#0a0d12";
          ctx.font = "bold 9px Inter, system-ui, sans-serif";
          ctx.textAlign = "left";
          ctx.fillText(label, xStart + 8, y + 2.5);
          ctx.restore();
        };
        drawLevel(yE, "#38bdf8", `ENTRY ${ts.entry.toFixed(digitsRef.current)}`);
        drawLevel(ySL, "#ef4444", `SL ${ts.stopLoss.toFixed(digitsRef.current)}`);
        drawLevel(yTP, "#22c55e", `TP ${ts.takeProfit.toFixed(digitsRef.current)} (${ts.rr}R)`);
      }
    }

    // Helper to draw a shape (shared by user drawings and reference annotations)
    const renderItem = (
      kind: DrawingKind,
      color: string,
      label: string,
      p1: ChartPoint,
      p2: ChartPoint | undefined,
      opts: { isRef?: boolean; selected?: boolean; evalStatus?: string; text?: string }
    ) => {
      const x1 = timeToX(p1.time);
      const y1 = priceToY(p1.price);
      if (x1 === null || y1 === null) return;
      const x2 = p2 ? (timeToX(p2.time) ?? x1 + 60) : x1 + 90;
      const y2 = p2 ? (priceToY(p2.price) ?? y1) : y1;

      const strokeCol =
        opts.evalStatus === "correct"
          ? "#22c55e"
          : opts.evalStatus === "partial"
            ? "#f59e0b"
            : opts.evalStatus === "incorrect"
              ? "#ef4444"
              : color;

      ctx.save();
      if (opts.isRef) {
        ctx.setLineDash([4, 3]);
      }

      if (kind === "rect") {
        const left = Math.min(x1, x2);
        const top = Math.min(y1, y2);
        const rw = Math.max(8, Math.abs(x2 - x1));
        const rh = Math.max(6, Math.abs(y2 - y1));
        ctx.fillStyle = hexAlpha(strokeCol, opts.isRef ? 0.14 : 0.22);
        ctx.fillRect(left, top, rw, rh);
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = opts.selected ? 2.5 : 1.5;
        ctx.strokeRect(left, top, rw, rh);
        ctx.setLineDash([]);
        drawTag(ctx, left + 4, top + 12, label, strokeCol, opts.evalStatus, opts.isRef);
      } else if (kind === "hline") {
        const rightEdge = Math.max(x2, w - 70);
        const startX = opts.isRef ? Math.min(x1, x2) : 0;
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = opts.selected ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(Math.max(0, startX), y1);
        ctx.lineTo(rightEdge, y1);
        ctx.stroke();
        ctx.setLineDash([]);
        drawTag(
          ctx,
          Math.max(6, Math.min(x1, rightEdge - 72)),
          y1 - 5,
          `${label} ${p1.price.toFixed(digitsRef.current)}`,
          strokeCol,
          opts.evalStatus,
          opts.isRef
        );
      } else if (kind === "trendline") {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = opts.selected ? 2.5 : 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        drawDot(ctx, x1, y1, strokeCol);
        drawDot(ctx, x2, y2, strokeCol);
      } else if (kind === "arrow") {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        const angle = Math.atan2(y2 - y1, x2 - x1);
        ctx.fillStyle = strokeCol;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - 10 * Math.cos(angle - 0.45), y2 - 10 * Math.sin(angle - 0.45));
        ctx.lineTo(x2 - 10 * Math.cos(angle + 0.45), y2 - 10 * Math.sin(angle + 0.45));
        ctx.closePath();
        ctx.fill();
      } else if (kind === "fib") {
        const levels = [
          { r: 0, label: "0.0", c: "#94a3b8" },
          { r: 0.236, label: "0.236", c: "#64748b" },
          { r: 0.382, label: "0.382", c: "#64748b" },
          { r: 0.5, label: "0.50 EQ", c: "#38bdf8" },
          { r: 0.618, label: "0.618", c: "#f59e0b" },
          { r: 0.705, label: "0.705 OTE", c: "#fbbf24" },
          { r: 0.786, label: "0.786", c: "#f59e0b" },
          { r: 1, label: "1.0", c: "#94a3b8" },
        ];
        const left = Math.min(x1, x2);
        const right = Math.max(Math.max(x1, x2), left + 120);
        // Shade OTE pocket 0.618 - 0.786
        const y618 = y1 + (y2 - y1) * 0.618;
        const y786 = y1 + (y2 - y1) * 0.786;
        ctx.fillStyle = "rgba(245, 158, 11, 0.14)";
        ctx.fillRect(left, Math.min(y618, y786), right - left, Math.abs(y786 - y618));

        for (const lv of levels) {
          const ly = y1 + (y2 - y1) * lv.r;
          const lp = p1.price + (p2 ? p2.price - p1.price : 0) * lv.r;
          ctx.strokeStyle = lv.c;
          ctx.lineWidth = lv.r === 0.5 || lv.r === 0.705 ? 1.5 : 1;
          ctx.setLineDash(lv.r === 0.5 ? [4, 3] : []);
          ctx.beginPath();
          ctx.moveTo(left, ly);
          ctx.lineTo(right, ly);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = lv.c;
          ctx.font = "bold 9px Inter, system-ui, sans-serif";
          ctx.textAlign = "left";
          ctx.fillText(`${lv.label} (${lp.toFixed(digitsRef.current)})`, left + 4, ly - 3);
        }
      } else if (kind === "text") {
        ctx.setLineDash([]);
        drawTag(ctx, x1, y1, opts.text || label || "Note", strokeCol, opts.evalStatus, false);
      } else {
        // Marker (HH, HL, LH, LL, LIQ_SWEEP, INDUCEMENT)
        ctx.setLineDash([]);
        drawDot(ctx, x1, y1, strokeCol, opts.isRef ? 4.5 : 5.5);
        drawTag(ctx, x1 - 14, y1 - 10, label, strokeCol, opts.evalStatus, opts.isRef);
      }

      ctx.restore();
    };

    // 3. Reference annotations (only when revealed & toggled on)
    if (showRefRef.current) {
      for (const r of refAnnsRef.current) {
        renderItem(r.kind, r.color, `REF:${r.label}`, r.p1, r.p2, { isRef: true });
      }
    }

    // 4. User drawings
    for (const d of drawingsRef.current) {
      renderItem(d.kind, d.color, d.label, d.p1, d.p2, {
        selected: selectedRef.current === d.id,
        evalStatus: d.evalStatus,
        text: d.text,
      });
    }

    // 5. Active drag preview
    const dr = draftRef.current;
    if (dr) {
      const m = toolMeta(activeTool);
      renderItem(m.kind, m.color, m.label, dr.p1, dr.p2, {});
    }
  }, [activeTool, priceToY, timeToX]);

  // Create chart once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: "#0b0f16" },
        textColor: "#8b98ae",
        fontFamily: "Inter, system-ui, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(38, 48, 66, 0.35)" },
        horzLines: { color: "rgba(38, 48, 66, 0.35)" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "rgba(148,163,184,0.4)", labelBackgroundColor: "#1f293a" },
        horzLine: { color: "rgba(148,163,184,0.4)", labelBackgroundColor: "#1f293a" },
      },
      rightPriceScale: {
        borderColor: "#1f293a",
        scaleMargins: { top: 0.1, bottom: showVolume ? 0.22 : 0.1 },
      },
      timeScale: {
        borderColor: "#1f293a",
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 18, // Leave breathing room on the right like Half-Chart Trainer!
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
    });

    const candleSeries = chart.addCandlestickSeries({
      upColor: "#22c55e",
      downColor: "#ef4444",
      wickUpColor: "#22c55e",
      wickDownColor: "#ef4444",
      borderVisible: false,
    });

    const volSeries = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "",
      visible: showVolume,
    });
    volSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    chartRef.current = chart;
    seriesRef.current = candleSeries;
    volRef.current = volSeries;

    chart.timeScale().subscribeVisibleLogicalRangeChange(() => paintOverlay());
    chart.subscribeCrosshairMove((param) => {
      if (param.seriesData && candleSeries) {
        const bar = param.seriesData.get(candleSeries) as { close?: number } | undefined;
        if (bar && typeof bar.close === "number") {
          setHoverPrice(bar.close.toFixed(digitsRef.current));
        }
      }
      paintOverlay();
    });

    const ro = new ResizeObserver(() => {
      if (!containerRef.current) return;
      chart.applyOptions({
        width: containerRef.current.clientWidth,
        height: containerRef.current.clientHeight,
      });
      paintOverlay();
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      volRef.current = null;
    };
  }, [paintOverlay, showVolume]);

  // Update candle precision + data smoothly (append-friendly during replay!)
  useEffect(() => {
    const cs = seriesRef.current;
    const vs = volRef.current;
    const chart = chartRef.current;
    if (!cs || !vs || !chart || !candles.length) return;

    cs.applyOptions({
      priceFormat: {
        type: "price",
        precision: digits,
        minMove: Number((1 / Math.pow(10, digits)).toFixed(digits)),
      },
    });

    const cData = candles.map((c) => ({
      time: c.t as Time,
      open: c.o,
      high: c.h,
      low: c.l,
      close: c.c,
    }));
    const vData = candles.map((c) => ({
      time: c.t as Time,
      value: c.v,
      color: c.c >= c.o ? "rgba(34, 197, 94, 0.25)" : "rgba(239, 68, 68, 0.25)",
    }));

    cs.setData(cData);
    vs.setData(vData);

    // Only fitContent on fresh load / big reset (keep zoom intact during candle-by-candle replay!)
    if (prevLenRef.current === 0 || Math.abs(candles.length - prevLenRef.current) > 5) {
      chart.timeScale().fitContent();
    }
    prevLenRef.current = candles.length;

    requestAnimationFrame(() => paintOverlay());
  }, [candles, digits, paintOverlay]);

  // Repaint overlay whenever drawings / reference / trade setup / cutoff change
  useEffect(() => {
    requestAnimationFrame(() => paintOverlay());
  }, [drawings, referenceAnnotations, showReference, cutoffTs, tradeSetup, draft, selectedId, paintOverlay]);

  // Disable chart pan/drag only when actively using a drawing tool
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const isDrawing = activeTool !== "cursor";
    chart.applyOptions({
      handleScroll: { mouseWheel: true, pressedMouseMove: !isDrawing },
    });
  }, [activeTool]);

  // Esc key resets tool back to cursor
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDraft(null);
        setTextModal(null);
        onToolReset?.();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId && onRemoveDrawing) {
        if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
        onRemoveDrawing(selectedId);
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, onRemoveDrawing, onToolReset]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeTool === "cursor") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const pt = coordsToPoint(x, y);
    if (!pt) return;

    const meta = toolMeta(activeTool);

    // One-click tools: marker, hline, text
    if (meta.kind === "marker" || meta.kind === "hline") {
      onAddDrawing({
        id: `d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        tool: activeTool,
        kind: meta.kind,
        conceptTag: meta.conceptTag,
        label: meta.label,
        color: meta.color,
        p1: pt,
      });
      return;
    }
    if (meta.kind === "text") {
      setTextModal({ point: pt, value: "" });
      return;
    }

    // Two-point drag tools: rect, trendline, fib, arrow
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraft({ p1: pt, p2: pt });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draft) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pt = coordsToPoint(e.clientX - rect.left, e.clientY - rect.top);
    if (!pt) return;
    setDraft((prev) => (prev ? { p1: prev.p1, p2: pt } : null));
  };

  const handlePointerUp = () => {
    if (!draft) return;
    const meta = toolMeta(activeTool);
    onAddDrawing({
      id: `d-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tool: activeTool,
      kind: meta.kind,
      conceptTag: meta.conceptTag,
      label: meta.label,
      color: meta.color,
      p1: draft.p1,
      p2: draft.p2,
    });
    setDraft(null);
  };

  const isDrawingMode = activeTool !== "cursor";

  return (
    <div className="relative w-full h-full min-h-[420px] bg-[#0b0f16] select-none overflow-hidden">
      <div ref={containerRef} className="w-full h-full" />

      {/* Synced Canvas Drawing Overlay */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        className={`absolute inset-0 z-10 ${
          isDrawingMode ? "cursor-crosshair pointer-events-auto" : "pointer-events-none"
        }`}
      />

      {/* Active tool hint pill */}
      {isDrawingMode && (
        <div className="absolute top-2.5 left-2.5 z-20 px-2.5 py-1 rounded-md bg-[#111826]/95 border border-sky-500/40 text-[11px] text-sky-200 flex items-center gap-2 shadow-lg">
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: toolMeta(activeTool).color }}
          />
          <span className="font-semibold">{toolMeta(activeTool).label}</span>
          <span className="text-slate-400">
            {activeTool in CONCEPT_MAP
              ? CONCEPT_MAP[activeTool as ICTConceptTag].toolHint
              : "Click or drag on chart · Esc to pan"}
          </span>
          {hoverPrice && (
            <span className="font-mono text-slate-300 border-l border-[#2a364d] pl-2">
              {hoverPrice}
            </span>
          )}
        </div>
      )}

      {/* Text annotation popover */}
      {textModal && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/45">
          <div className="bg-[#121823] border border-[#2f3d56] rounded-lg p-3.5 w-72 shadow-2xl space-y-2.5">
            <div className="text-xs font-semibold text-white">Add Chart Annotation</div>
            <input
              autoFocus
              value={textModal.value}
              onChange={(e) => setTextModal({ ...textModal, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && textModal.value.trim()) {
                  onAddDrawing({
                    id: `d-${Date.now()}`,
                    tool: "text",
                    kind: "text",
                    label: textModal.value.trim(),
                    text: textModal.value.trim(),
                    color: "#e2e8f0",
                    p1: textModal.point,
                  });
                  setTextModal(null);
                }
              }}
              placeholder="e.g. Swept Asian High → Bearish"
              className="w-full px-2.5 py-1.5 rounded bg-[#0a0e15] border border-[#2b374e] text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setTextModal(null)}
                className="px-2.5 py-1 rounded text-xs text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (!textModal.value.trim()) return;
                  onAddDrawing({
                    id: `d-${Date.now()}`,
                    tool: "text",
                    kind: "text",
                    label: textModal.value.trim(),
                    text: textModal.value.trim(),
                    color: "#e2e8f0",
                    p1: textModal.point,
                  });
                  setTextModal(null);
                }}
                className="px-3 py-1 rounded bg-sky-500 text-slate-950 text-xs font-semibold"
              >
                Place
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(56, 189, 248, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawDot(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, r = 4) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#0a0d12";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function drawTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  color: string,
  evalStatus?: string,
  isRef?: boolean
) {
  const prefix =
    evalStatus === "correct"
      ? "✓ "
      : evalStatus === "partial"
        ? "~ "
        : evalStatus === "incorrect"
          ? "✗ "
          : "";
  const full = `${prefix}${text}`;
  ctx.font = "bold 10px Inter, system-ui, sans-serif";
  const tw = ctx.measureText(full).width;
  const bx = Math.max(2, x);
  const by = Math.max(14, y);
  ctx.fillStyle = isRef ? "rgba(17, 22, 31, 0.88)" : color;
  ctx.fillRect(bx, by - 11, tw + 8, 14);
  if (isRef) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by - 11, tw + 8, 14);
  }
  ctx.fillStyle = isRef ? color : "#0a0d12";
  ctx.textAlign = "left";
  ctx.fillText(full, bx + 4, by - 1);
}
