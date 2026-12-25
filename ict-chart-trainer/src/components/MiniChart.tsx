"use client";

import React, { useEffect, useRef } from "react";
import { createChart, ColorType, type IChartApi, type Time } from "lightweight-charts";
import type { Candle, ReferenceAnnotation } from "@/lib/types";

interface MiniChartProps {
  candles: Candle[];
  annotations?: ReferenceAnnotation[];
  digits?: number;
  height?: number;
  label?: string;
}

export function MiniChart({
  candles,
  annotations = [],
  digits = 2,
  height = 240,
  label,
}: MiniChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !candles.length) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: "#0b0f16" },
        textColor: "#8b98ae",
        fontSize: 10,
      },
      grid: {
        vertLines: { color: "rgba(38,48,66,0.28)" },
        horzLines: { color: "rgba(38,48,66,0.28)" },
      },
      rightPriceScale: { borderColor: "#1f293a" },
      timeScale: { borderColor: "#1f293a", timeVisible: true },
    });

    const cs = chart.addCandlestickSeries({
      upColor: "#22c55e",
      downColor: "#ef4444",
      wickUpColor: "#22c55e",
      wickDownColor: "#ef4444",
      borderVisible: false,
      priceFormat: {
        type: "price",
        precision: digits,
        minMove: Number((1 / Math.pow(10, digits)).toFixed(digits)),
      },
    });
    cs.setData(
      candles.map((c) => ({
        time: c.t as Time,
        open: c.o,
        high: c.h,
        low: c.l,
        close: c.c,
      }))
    );
    chart.timeScale().fitContent();
    chartRef.current = chart;

    const paint = () => {
      const canvas = canvasRef.current;
      if (!canvas || !containerRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = height;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const ts = chart.timeScale();
      for (const a of annotations) {
        const x1 = ts.timeToCoordinate(a.p1.time as Time);
        const y1 = cs.priceToCoordinate(a.p1.price);
        if (x1 === null || y1 === null) continue;
        if (a.kind === "rect" && a.p2) {
          const x2 = ts.timeToCoordinate(a.p2.time as Time) ?? x1 + 60;
          const y2 = cs.priceToCoordinate(a.p2.price) ?? y1;
          ctx.fillStyle = a.color + "33";
          ctx.strokeStyle = a.color;
          ctx.lineWidth = 1.2;
          ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.max(8, Math.abs(x2 - x1)), Math.max(5, Math.abs(y2 - y1)));
          ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.max(8, Math.abs(x2 - x1)), Math.max(5, Math.abs(y2 - y1)));
          ctx.fillStyle = a.color;
          ctx.font = "bold 9px Inter, system-ui, sans-serif";
          ctx.fillText(a.label, Math.min(x1, x2) + 3, Math.min(y1, y2) + 10);
        } else if (a.kind === "hline") {
          ctx.strokeStyle = a.color;
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(w - 55, y1);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = a.color;
          ctx.font = "bold 9px Inter, system-ui, sans-serif";
          ctx.fillText(a.label, Math.max(4, x1 + 2), y1 - 3);
        } else {
          ctx.fillStyle = a.color;
          ctx.beginPath();
          ctx.arc(x1, y1, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = "bold 9px Inter, system-ui, sans-serif";
          ctx.fillText(a.label, x1 - 10, y1 - 7);
        }
      }
    };

    chart.timeScale().subscribeVisibleLogicalRangeChange(paint);
    requestAnimationFrame(paint);

    const ro = new ResizeObserver(() => {
      if (!containerRef.current) return;
      chart.applyOptions({ width: containerRef.current.clientWidth });
      requestAnimationFrame(paint);
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, annotations, digits, height]);

  return (
    <div className="relative rounded-lg overflow-hidden border border-[#222d40] bg-[#0b0f16]" style={{ height }}>
      {label && (
        <div className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded bg-[#111722]/90 border border-[#2b374e] text-[10px] font-semibold text-sky-300">
          {label}
        </div>
      )}
      <div ref={containerRef} className="w-full h-full" />
      <canvas ref={canvasRef} className="absolute inset-0 z-10 pointer-events-none" />
    </div>
  );
}
