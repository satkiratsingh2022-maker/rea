import type {
  Bias,
  Candle,
  ICTConceptTag,
  ReferenceAnnotation,
} from "./types";
import { CONCEPT_MAP } from "./concepts";

interface SwingPoint {
  index: number;
  time: number;
  price: number;
  type: "high" | "low";
}

function fmt(n: number, digits = 2): string {
  return n.toFixed(digits);
}

function avgRange(candles: Candle[], period = 14): number {
  const slice = candles.slice(Math.max(0, candles.length - period * 2));
  if (!slice.length) return 1;
  let sum = 0;
  for (let i = 0; i < slice.length; i++) {
    const prevC = i > 0 ? slice[i - 1].c : slice[i].o;
    sum += Math.max(
      slice[i].h - slice[i].l,
      Math.abs(slice[i].h - prevC),
      Math.abs(slice[i].l - prevC)
    );
  }
  return Math.max(sum / slice.length, 1e-8);
}

function findSwings(candles: Candle[], lookback = 3): SwingPoint[] {
  const swings: SwingPoint[] = [];
  for (let i = lookback; i < candles.length - lookback; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - lookback; j <= i + lookback; j++) {
      if (j === i) continue;
      if (candles[j].h >= candles[i].h) isHigh = false;
      if (candles[j].l <= candles[i].l) isLow = false;
    }
    if (isHigh) {
      swings.push({ index: i, time: candles[i].t, price: candles[i].h, type: "high" });
    } else if (isLow) {
      swings.push({ index: i, time: candles[i].t, price: candles[i].l, type: "low" });
    }
  }
  return swings;
}

/**
 * Computes deterministic, verifiable ICT reference annotations strictly
 * from the provided REAL OHLCV candles (no fabricated data).
 */
export function detectICTAnnotations(
  candles: Candle[],
  digits = 2,
  priorPeriodLevels?: { pdh?: number; pdl?: number; pwh?: number; pwl?: number },
  filterTags?: ICTConceptTag[]
): ReferenceAnnotation[] {
  if (candles.length < 18) return [];
  const refs: ReferenceAnnotation[] = [];
  const atr = avgRange(candles, 14);
  const firstT = candles[0].t;
  const lastT = candles[candles.length - 1].t;
  const swings = findSwings(candles, candles.length > 90 ? 3 : 2);
  const highs = swings.filter((s) => s.type === "high");
  const lows = swings.filter((s) => s.type === "low");

  const add = (a: Omit<ReferenceAnnotation, "color"> & { color?: string }) => {
    refs.push({ ...a, color: a.color ?? CONCEPT_MAP[a.tag].color });
  };

  // 1. Structure labels: HH, HL, LH, LL
  let prevH: SwingPoint | null = null;
  for (const h of highs) {
    if (prevH) {
      const isHH = h.price > prevH.price;
      const tag: ICTConceptTag = isHH ? "HH" : "LH";
      add({
        id: `ref-${tag}-${h.index}`,
        tag,
        label: isHH ? "HH" : "LH",
        kind: "marker",
        direction: isHH ? "bullish" : "bearish",
        p1: { time: h.time, price: h.price },
        explanation: `${isHH ? "Higher High" : "Lower High"} at ${fmt(h.price, digits)} vs prior swing high ${fmt(prevH.price, digits)}.`,
        importance: "medium",
      });
    }
    prevH = h;
  }

  let prevL: SwingPoint | null = null;
  for (const l of lows) {
    if (prevL) {
      const isHL = l.price > prevL.price;
      const tag: ICTConceptTag = isHL ? "HL" : "LL";
      add({
        id: `ref-${tag}-${l.index}`,
        tag,
        label: isHL ? "HL" : "LL",
        kind: "marker",
        direction: isHL ? "bullish" : "bearish",
        p1: { time: l.time, price: l.price },
        explanation: `${isHL ? "Higher Low" : "Lower Low"} at ${fmt(l.price, digits)} vs prior swing low ${fmt(prevL.price, digits)}.`,
        importance: "medium",
      });
    }
    prevL = l;
  }

  // 2. BOS & MSS
  let trend: Bias = "neutral";
  for (let i = 1; i < swings.length; i++) {
    const s = swings[i];
    if (s.type === "high") {
      // Check first close above this high
      for (let k = s.index + 1; k < candles.length; k++) {
        if (candles[k].c > s.price) {
          const body = Math.abs(candles[k].c - candles[k].o);
          const isReversal = trend === "bearish" && body >= atr * 0.65;
          const tag: ICTConceptTag = isReversal ? "MSS" : "BOS";
          add({
            id: `ref-${tag}-h-${s.index}`,
            tag,
            label: isReversal ? "Bullish MSS" : "Bullish BOS",
            kind: "hline",
            direction: "bullish",
            p1: { time: s.time, price: s.price },
            p2: { time: candles[k].t, price: s.price },
            explanation: `${isReversal ? "Bullish Market Structure Shift" : "Bullish Break of Structure"}: candle closed at ${fmt(candles[k].c, digits)} above prior swing high ${fmt(s.price, digits)}.`,
            importance: isReversal ? "high" : "medium",
          });
          trend = "bullish";
          break;
        }
      }
    } else {
      for (let k = s.index + 1; k < candles.length; k++) {
        if (candles[k].c < s.price) {
          const body = Math.abs(candles[k].c - candles[k].o);
          const isReversal = trend === "bullish" && body >= atr * 0.65;
          const tag: ICTConceptTag = isReversal ? "MSS" : "BOS";
          add({
            id: `ref-${tag}-l-${s.index}`,
            tag,
            label: isReversal ? "Bearish MSS" : "Bearish BOS",
            kind: "hline",
            direction: "bearish",
            p1: { time: s.time, price: s.price },
            p2: { time: candles[k].t, price: s.price },
            explanation: `${isReversal ? "Bearish Market Structure Shift" : "Bearish Break of Structure"}: candle closed at ${fmt(candles[k].c, digits)} below prior swing low ${fmt(s.price, digits)}.`,
            importance: isReversal ? "high" : "medium",
          });
          trend = "bearish";
          break;
        }
      }
    }
  }

  // 3. CISD (Change in State of Delivery) — close through open of consecutive opposing candles
  for (let i = 4; i < candles.length - 1; i++) {
    const c = candles[i];
    const body = Math.abs(c.c - c.o);
    if (body < atr * 0.55) continue;
    // Bullish CISD: consecutive down candles followed by close above first down candle's open
    if (c.c > c.o) {
      let j = i - 1;
      let run = 0;
      while (j >= 0 && candles[j].c < candles[j].o) {
        run++;
        j--;
      }
      if (run >= 2) {
        const refCandle = candles[j + 1];
        if (c.c > refCandle.o && candles[i - 1].c < refCandle.o) {
          add({
            id: `ref-CISD-b-${i}`,
            tag: "CISD",
            label: "Bullish CISD",
            kind: "hline",
            direction: "bullish",
            p1: { time: refCandle.t, price: refCandle.o },
            p2: { time: c.t, price: refCandle.o },
            explanation: `Bullish Change in State of Delivery at ${fmt(refCandle.o, digits)}: body closed above the open of the ${run}-candle down-delivery leg.`,
            importance: "high",
          });
        }
      }
    }
    // Bearish CISD
    if (c.c < c.o) {
      let j = i - 1;
      let run = 0;
      while (j >= 0 && candles[j].c > candles[j].o) {
        run++;
        j--;
      }
      if (run >= 2) {
        const refCandle = candles[j + 1];
        if (c.c < refCandle.o && candles[i - 1].c > refCandle.o) {
          add({
            id: `ref-CISD-s-${i}`,
            tag: "CISD",
            label: "Bearish CISD",
            kind: "hline",
            direction: "bearish",
            p1: { time: refCandle.t, price: refCandle.o },
            p2: { time: c.t, price: refCandle.o },
            explanation: `Bearish Change in State of Delivery at ${fmt(refCandle.o, digits)}: body closed below the open of the ${run}-candle up-delivery leg.`,
            importance: "high",
          });
        }
      }
    }
  }

  // 4. BSL, SSL, EQH, EQL
  const eqTol = atr * 0.22;
  for (let i = 0; i < highs.length; i++) {
    for (let j = i + 1; j < highs.length; j++) {
      if (Math.abs(highs[i].price - highs[j].price) <= eqTol && j - i <= 5) {
        const lvl = (highs[i].price + highs[j].price) / 2;
        add({
          id: `ref-EQH-${highs[i].index}-${highs[j].index}`,
          tag: "EQH",
          label: "EQH",
          kind: "hline",
          direction: "bullish",
          p1: { time: highs[i].time, price: lvl },
          p2: { time: lastT, price: lvl },
          explanation: `Equal Highs near ${fmt(lvl, digits)} (delta ${fmt(Math.abs(highs[i].price - highs[j].price), digits)}) creating pooled buy-side liquidity.`,
          importance: "high",
        });
        break;
      }
    }
  }
  for (let i = 0; i < lows.length; i++) {
    for (let j = i + 1; j < lows.length; j++) {
      if (Math.abs(lows[i].price - lows[j].price) <= eqTol && j - i <= 5) {
        const lvl = (lows[i].price + lows[j].price) / 2;
        add({
          id: `ref-EQL-${lows[i].index}-${lows[j].index}`,
          tag: "EQL",
          label: "EQL",
          kind: "hline",
          direction: "bearish",
          p1: { time: lows[i].time, price: lvl },
          p2: { time: lastT, price: lvl },
          explanation: `Equal Lows near ${fmt(lvl, digits)} (delta ${fmt(Math.abs(lows[i].price - lows[j].price), digits)}) creating pooled sell-side liquidity.`,
          importance: "high",
        });
        break;
      }
    }
  }

  // Prominent BSL (unbroken or recently swept swing highs)
  const sortedHighs = [...highs].sort((a, b) => b.price - a.price).slice(0, 3);
  for (const h of sortedHighs) {
    add({
      id: `ref-BSL-${h.index}`,
      tag: "BSL",
      label: "BSL",
      kind: "hline",
      direction: "bullish",
      p1: { time: h.time, price: h.price },
      p2: { time: lastT, price: h.price },
      explanation: `Buy-Side Liquidity resting above swing high ${fmt(h.price, digits)}.`,
      importance: "high",
    });
  }
  const sortedLows = [...lows].sort((a, b) => a.price - b.price).slice(0, 3);
  for (const l of sortedLows) {
    add({
      id: `ref-SSL-${l.index}`,
      tag: "SSL",
      label: "SSL",
      kind: "hline",
      direction: "bearish",
      p1: { time: l.time, price: l.price },
      p2: { time: lastT, price: l.price },
      explanation: `Sell-Side Liquidity resting below swing low ${fmt(l.price, digits)}.`,
      importance: "high",
    });
  }

  // 5. Liquidity Sweeps / Stop Hunts
  for (const h of highs) {
    for (let k = h.index + 2; k < candles.length; k++) {
      if (candles[k].h > h.price && candles[k].c < h.price) {
        add({
          id: `ref-SWP-h-${h.index}-${k}`,
          tag: "LIQ_SWEEP",
          label: "BSL Sweep",
          kind: "marker",
          direction: "bearish",
          p1: { time: candles[k].t, price: candles[k].h },
          explanation: `Stop hunt / buy-side sweep: wick spiked to ${fmt(candles[k].h, digits)} above ${fmt(h.price, digits)} and closed back below at ${fmt(candles[k].c, digits)}.`,
          importance: "high",
        });
        break;
      }
      if (candles[k].c > h.price) break;
    }
  }
  for (const l of lows) {
    for (let k = l.index + 2; k < candles.length; k++) {
      if (candles[k].l < l.price && candles[k].c > l.price) {
        add({
          id: `ref-SWP-l-${l.index}-${k}`,
          tag: "LIQ_SWEEP",
          label: "SSL Sweep",
          kind: "marker",
          direction: "bullish",
          p1: { time: candles[k].t, price: candles[k].l },
          explanation: `Stop hunt / sell-side sweep: wick dipped to ${fmt(candles[k].l, digits)} below ${fmt(l.price, digits)} and closed back above at ${fmt(candles[k].c, digits)}.`,
          importance: "high",
        });
        break;
      }
      if (candles[k].c < l.price) break;
    }
  }

  // 6. Fair Value Gaps (FVG) & Inversion FVGs (IFVG)
  for (let i = 2; i < candles.length; i++) {
    const c1 = candles[i - 2];
    const c2 = candles[i - 1];
    const c3 = candles[i];

    // Bullish FVG: c1.h < c3.l
    if (c3.l > c1.h && c3.l - c1.h >= atr * 0.22 && c2.c > c2.o) {
      const gapLow = c1.h;
      const gapHigh = c3.l;
      let invertedAt = -1;
      for (let k = i + 1; k < candles.length; k++) {
        if (candles[k].c < gapLow) {
          invertedAt = k;
          break;
        }
      }
      if (invertedAt > i + 1) {
        add({
          id: `ref-IFVG-bear-${i}`,
          tag: "IFVG_BEAR",
          label: "Bearish IFVG",
          kind: "rect",
          direction: "bearish",
          p1: { time: c1.t, price: gapHigh },
          p2: { time: candles[Math.min(candles.length - 1, invertedAt + 4)].t, price: gapLow },
          priceHigh: gapHigh,
          priceLow: gapLow,
          explanation: `Bullish FVG (${fmt(gapLow, digits)}–${fmt(gapHigh, digits)}) violated by close below ${fmt(gapLow, digits)}, flipping into a Bearish Inversion FVG.`,
          importance: "high",
        });
      } else {
        add({
          id: `ref-FVG-bull-${i}`,
          tag: "FVG_BULL",
          label: "Bullish FVG",
          kind: "rect",
          direction: "bullish",
          p1: { time: c1.t, price: gapHigh },
          p2: { time: lastT, price: gapLow },
          priceHigh: gapHigh,
          priceLow: gapLow,
          explanation: `Bullish Fair Value Gap between ${fmt(gapLow, digits)} (candle 1 high) and ${fmt(gapHigh, digits)} (candle 3 low).`,
          importance: "high",
        });
      }
    }

    // Bearish FVG: c1.l > c3.h
    if (c1.l > c3.h && c1.l - c3.h >= atr * 0.22 && c2.c < c2.o) {
      const gapLow = c3.h;
      const gapHigh = c1.l;
      let invertedAt = -1;
      for (let k = i + 1; k < candles.length; k++) {
        if (candles[k].c > gapHigh) {
          invertedAt = k;
          break;
        }
      }
      if (invertedAt > i + 1) {
        add({
          id: `ref-IFVG-bull-${i}`,
          tag: "IFVG_BULL",
          label: "Bullish IFVG",
          kind: "rect",
          direction: "bullish",
          p1: { time: c1.t, price: gapHigh },
          p2: { time: candles[Math.min(candles.length - 1, invertedAt + 4)].t, price: gapLow },
          priceHigh: gapHigh,
          priceLow: gapLow,
          explanation: `Bearish FVG (${fmt(gapLow, digits)}–${fmt(gapHigh, digits)}) reclaimed by close above ${fmt(gapHigh, digits)}, flipping into a Bullish Inversion FVG.`,
          importance: "high",
        });
      } else {
        add({
          id: `ref-FVG-bear-${i}`,
          tag: "FVG_BEAR",
          label: "Bearish FVG",
          kind: "rect",
          direction: "bearish",
          p1: { time: c1.t, price: gapHigh },
          p2: { time: lastT, price: gapLow },
          priceHigh: gapHigh,
          priceLow: gapLow,
          explanation: `Bearish Fair Value Gap between ${fmt(gapLow, digits)} (candle 3 high) and ${fmt(gapHigh, digits)} (candle 1 low).`,
          importance: "high",
        });
      }
    }
  }

  // 7. Displacement legs
  for (let i = 1; i < candles.length - 1; i++) {
    const body = Math.abs(candles[i].c - candles[i].o);
    const full = Math.max(candles[i].h - candles[i].l, 1e-8);
    if (body >= atr * 1.45 && body / full >= 0.68) {
      const bull = candles[i].c > candles[i].o;
      add({
        id: `ref-DISP-${i}`,
        tag: "DISPLACEMENT",
        label: bull ? "Bull Disp." : "Bear Disp.",
        kind: "rect",
        direction: bull ? "bullish" : "bearish",
        p1: { time: candles[Math.max(0, i - 1)].t, price: candles[i].h },
        p2: { time: candles[Math.min(candles.length - 1, i + 1)].t, price: candles[i].l },
        priceHigh: candles[i].h,
        priceLow: candles[i].l,
        explanation: `${bull ? "Bullish" : "Bearish"} displacement candle (${((body / full) * 100).toFixed(0)}% body, ${(body / atr).toFixed(1)}× ATR).`,
        importance: "medium",
      });
    }
  }

  // 8. Order Blocks, Breaker Blocks & Mitigation Blocks
  for (let i = 2; i < candles.length - 3; i++) {
    const c = candles[i];
    const next1 = candles[i + 1];
    const next2 = candles[i + 2];
    const moveUp = next2.c - c.h;
    const moveDown = c.l - next2.c;

    // Bullish OB: down-close candle before strong bullish displacement
    if (c.c < c.o && next1.c > next1.o && moveUp >= atr * 1.1) {
      let broken = false;
      let brokenIdx = -1;
      for (let k = i + 3; k < candles.length; k++) {
        if (candles[k].c < c.l) {
          broken = true;
          brokenIdx = k;
          break;
        }
      }
      if (broken) {
        // Check if there was a liquidity sweep right around i (Breaker vs Mitigation)
        const priorHigh = highs.filter((h) => h.index < i).slice(-1)[0];
        const swept = priorHigh && Math.max(c.h, next1.h, next2.h) > priorHigh.price;
        add({
          id: `ref-${swept ? "BB" : "MB"}-b-${i}`,
          tag: swept ? "BREAKER" : "MITIGATION",
          label: swept ? "Bearish Breaker" : "Mitigation Block",
          kind: "rect",
          direction: "bearish",
          p1: { time: c.t, price: c.h },
          p2: { time: candles[Math.min(candles.length - 1, brokenIdx + 6)].t, price: c.l },
          priceHigh: c.h,
          priceLow: c.l,
          explanation: swept
            ? `Failed Bullish OB (${fmt(c.l, digits)}–${fmt(c.h, digits)}) after liquidity sweep — flipped into Bearish Breaker Block.`
            : `Failed Bullish OB (${fmt(c.l, digits)}–${fmt(c.h, digits)}) without prior sweep — Mitigation Block.`,
          importance: "medium",
        });
      } else {
        add({
          id: `ref-OB-bull-${i}`,
          tag: "OB_BULL",
          label: "Bullish OB",
          kind: "rect",
          direction: "bullish",
          p1: { time: c.t, price: Math.max(c.o, c.c) },
          p2: { time: lastT, price: c.l },
          priceHigh: Math.max(c.o, c.c),
          priceLow: c.l,
          explanation: `Last down-close candle (${fmt(c.l, digits)}–${fmt(Math.max(c.o, c.c), digits)}) prior to energetic bullish displacement.`,
          importance: "high",
        });
      }
    }

    // Bearish OB: up-close candle before strong bearish displacement
    if (c.c > c.o && next1.c < next1.o && moveDown >= atr * 1.1) {
      let broken = false;
      let brokenIdx = -1;
      for (let k = i + 3; k < candles.length; k++) {
        if (candles[k].c > c.h) {
          broken = true;
          brokenIdx = k;
          break;
        }
      }
      if (broken) {
        const priorLow = lows.filter((l) => l.index < i).slice(-1)[0];
        const swept = priorLow && Math.min(c.l, next1.l, next2.l) < priorLow.price;
        add({
          id: `ref-${swept ? "BB" : "MB"}-s-${i}`,
          tag: swept ? "BREAKER" : "MITIGATION",
          label: swept ? "Bullish Breaker" : "Mitigation Block",
          kind: "rect",
          direction: "bullish",
          p1: { time: c.t, price: c.h },
          p2: { time: candles[Math.min(candles.length - 1, brokenIdx + 6)].t, price: c.l },
          priceHigh: c.h,
          priceLow: c.l,
          explanation: swept
            ? `Failed Bearish OB (${fmt(c.l, digits)}–${fmt(c.h, digits)}) after sell-side sweep — flipped into Bullish Breaker Block.`
            : `Failed Bearish OB (${fmt(c.l, digits)}–${fmt(c.h, digits)}) without prior sweep — Mitigation Block.`,
          importance: "medium",
        });
      } else {
        add({
          id: `ref-OB-bear-${i}`,
          tag: "OB_BEAR",
          label: "Bearish OB",
          kind: "rect",
          direction: "bearish",
          p1: { time: c.t, price: c.h },
          p2: { time: lastT, price: Math.min(c.o, c.c) },
          priceHigh: c.h,
          priceLow: Math.min(c.o, c.c),
          explanation: `Last up-close candle (${fmt(Math.min(c.o, c.c), digits)}–${fmt(c.h, digits)}) prior to energetic bearish displacement.`,
          importance: "high",
        });
      }
    }
  }

  // 9. Inducement (minor internal swing right before latest external swing)
  const internalSwings = findSwings(candles, 1);
  const recentInternal = internalSwings.slice(-8, -2);
  if (recentInternal.length >= 2) {
    const idm = recentInternal[recentInternal.length - 1];
    add({
      id: `ref-IDM-${idm.index}`,
      tag: "INDUCEMENT",
      label: "Inducement",
      kind: "marker",
      direction: idm.type === "high" ? "bearish" : "bullish",
      p1: { time: idm.time, price: idm.price },
      explanation: `Minor internal ${idm.type} at ${fmt(idm.price, digits)} acting as inducement liquidity prior to deeper PD array mitigation.`,
      importance: "low",
    });
  }

  // 10. Dealing Range, Premium, Discount & OTE (computed on active leg)
  const rangeStartIdx = Math.max(0, Math.floor(candles.length * 0.25));
  const rangeSlice = candles.slice(rangeStartIdx);
  let rangeHigh = -Infinity;
  let rangeLow = Infinity;
  let rangeHighT = firstT;
  let rangeLowT = firstT;
  for (const b of rangeSlice) {
    if (b.h > rangeHigh) {
      rangeHigh = b.h;
      rangeHighT = b.t;
    }
    if (b.l < rangeLow) {
      rangeLow = b.l;
      rangeLowT = b.t;
    }
  }
  if (rangeHigh > rangeLow) {
    const eq = (rangeHigh + rangeLow) / 2;
    const isBullLeg = rangeLowT < rangeHighT;
    const span = rangeHigh - rangeLow;
    const startT = Math.min(rangeLowT, rangeHighT);

    add({
      id: "ref-DEALING-RANGE",
      tag: "DEALING_RANGE",
      label: "Dealing Range",
      kind: "rect",
      direction: isBullLeg ? "bullish" : "bearish",
      p1: { time: startT, price: rangeHigh },
      p2: { time: lastT, price: rangeLow },
      priceHigh: rangeHigh,
      priceLow: rangeLow,
      explanation: `Active ${isBullLeg ? "bullish" : "bearish"} dealing range ${fmt(rangeLow, digits)}–${fmt(rangeHigh, digits)} (EQ: ${fmt(eq, digits)}).`,
      importance: "high",
    });
    add({
      id: "ref-PREMIUM",
      tag: "PREMIUM",
      label: "Premium (>50%)",
      kind: "rect",
      direction: "bearish",
      p1: { time: startT, price: rangeHigh },
      p2: { time: lastT, price: eq },
      priceHigh: rangeHigh,
      priceLow: eq,
      explanation: `Premium pricing zone above 50% equilibrium (${fmt(eq, digits)}–${fmt(rangeHigh, digits)}). Ideal for bearish PD arrays.`,
      importance: "medium",
    });
    add({
      id: "ref-DISCOUNT",
      tag: "DISCOUNT",
      label: "Discount (<50%)",
      kind: "rect",
      direction: "bullish",
      p1: { time: startT, price: eq },
      p2: { time: lastT, price: rangeLow },
      priceHigh: eq,
      priceLow: rangeLow,
      explanation: `Discount pricing zone below 50% equilibrium (${fmt(rangeLow, digits)}–${fmt(eq, digits)}). Ideal for bullish PD arrays.`,
      importance: "medium",
    });
    const oteHigh = isBullLeg ? rangeHigh - span * 0.618 : rangeLow + span * 0.786;
    const oteLow = isBullLeg ? rangeHigh - span * 0.786 : rangeLow + span * 0.618;
    add({
      id: "ref-OTE",
      tag: "OTE",
      label: "OTE (61.8–78.6%)",
      kind: "rect",
      direction: isBullLeg ? "bullish" : "bearish",
      p1: { time: startT, price: Math.max(oteHigh, oteLow) },
      p2: { time: lastT, price: Math.min(oteHigh, oteLow) },
      priceHigh: Math.max(oteHigh, oteLow),
      priceLow: Math.min(oteHigh, oteLow),
      explanation: `${isBullLeg ? "Bullish" : "Bearish"} Optimal Trade Entry pocket: ${fmt(Math.min(oteHigh, oteLow), digits)}–${fmt(Math.max(oteHigh, oteLow), digits)} (70.5% sweet spot at ${fmt(isBullLeg ? rangeHigh - span * 0.705 : rangeLow + span * 0.705, digits)}).`,
      importance: "high",
    });
  }

  // 11. Period levels: PDH, PDL, PWH, PWL
  if (priorPeriodLevels?.pdh) {
    add({
      id: "ref-PDH",
      tag: "PDH",
      label: "PDH",
      kind: "hline",
      direction: "bullish",
      p1: { time: firstT, price: priorPeriodLevels.pdh },
      p2: { time: lastT, price: priorPeriodLevels.pdh },
      explanation: `Previous Day High (PDH) at ${fmt(priorPeriodLevels.pdh, digits)}.`,
      importance: "high",
    });
  }
  if (priorPeriodLevels?.pdl) {
    add({
      id: "ref-PDL",
      tag: "PDL",
      label: "PDL",
      kind: "hline",
      direction: "bearish",
      p1: { time: firstT, price: priorPeriodLevels.pdl },
      p2: { time: lastT, price: priorPeriodLevels.pdl },
      explanation: `Previous Day Low (PDL) at ${fmt(priorPeriodLevels.pdl, digits)}.`,
      importance: "high",
    });
  }
  if (priorPeriodLevels?.pwh) {
    add({
      id: "ref-PWH",
      tag: "PWH",
      label: "PWH",
      kind: "hline",
      direction: "bullish",
      p1: { time: firstT, price: priorPeriodLevels.pwh },
      p2: { time: lastT, price: priorPeriodLevels.pwh },
      explanation: `Previous Week High (PWH) at ${fmt(priorPeriodLevels.pwh, digits)}.`,
      importance: "medium",
    });
  }
  if (priorPeriodLevels?.pwl) {
    add({
      id: "ref-PWL",
      tag: "PWL",
      label: "PWL",
      kind: "hline",
      direction: "bearish",
      p1: { time: firstT, price: priorPeriodLevels.pwl },
      p2: { time: lastT, price: priorPeriodLevels.pwl },
      explanation: `Previous Week Low (PWL) at ${fmt(priorPeriodLevels.pwl, digits)}.`,
      importance: "medium",
    });
  }

  // Deduplicate / cap per concept so exercises are clean and readable
  const filtered = filterTags && filterTags.length > 0
    ? refs.filter((r) => filterTags.includes(r.tag))
    : refs;

  const byTagCount = new Map<string, number>();
  const kept: ReferenceAnnotation[] = [];
  // Prioritize most recent / high importance annotations
  const prioritized = [...filtered].reverse().sort((a, b) => {
    const rank = { high: 3, medium: 2, low: 1 };
    return rank[b.importance] - rank[a.importance];
  });
  const capPerTag = filterTags && filterTags.length <= 3 ? 4 : 2;
  for (const r of prioritized) {
    const cnt = byTagCount.get(r.tag) ?? 0;
    if (cnt >= capPerTag) continue;
    byTagCount.set(r.tag, cnt + 1);
    kept.push(r);
  }
  return kept.sort((a, b) => a.p1.time - b.p1.time);
}

/** Determine actual directional move from the hidden future candles */
export function evaluateActualBias(
  visibleCandles: Candle[],
  hiddenCandles: Candle[]
): { actualBias: Bias; futureMovePct: number; explanation: string } {
  if (!visibleCandles.length || !hiddenCandles.length) {
    return { actualBias: "neutral", futureMovePct: 0, explanation: "Insufficient future candles." };
  }
  const entry = visibleCandles[visibleCandles.length - 1].c;
  const maxH = Math.max(...hiddenCandles.map((b) => b.h));
  const minL = Math.min(...hiddenCandles.map((b) => b.l));
  const finalC = hiddenCandles[hiddenCandles.length - 1].c;
  const movePct = ((finalC - entry) / entry) * 100;
  const upExcursion = ((maxH - entry) / entry) * 100;
  const downExcursion = ((entry - minL) / entry) * 100;

  // Threshold scales cleanly based on overall volatility
  const atrPct = (avgRange(visibleCandles, 14) / entry) * 100;
  const threshold = Math.max(atrPct * 0.85, 0.08);

  if (movePct >= threshold && upExcursion >= downExcursion * 1.15) {
    return {
      actualBias: "bullish",
      futureMovePct: Number(movePct.toFixed(3)),
      explanation: `Price expanded bullishly by +${movePct.toFixed(2)}% (peak +${upExcursion.toFixed(2)}% vs drawdown -${downExcursion.toFixed(2)}%).`,
    };
  }
  if (movePct <= -threshold && downExcursion >= upExcursion * 1.15) {
    return {
      actualBias: "bearish",
      futureMovePct: Number(movePct.toFixed(3)),
      explanation: `Price expanded bearishly by ${movePct.toFixed(2)}% (drop -${downExcursion.toFixed(2)}% vs spike +${upExcursion.toFixed(2)}%).`,
    };
  }
  return {
    actualBias: "neutral",
    futureMovePct: Number(movePct.toFixed(3)),
    explanation: `Price consolidated/chopped around ${entry.toFixed(2)} (net ${movePct >= 0 ? "+" : ""}${movePct.toFixed(2)}%, range +${upExcursion.toFixed(2)}% / -${downExcursion.toFixed(2)}%).`,
  };
}

/** Detect session name from Unix UTC timestamp and instrument timezone */
export function detectSessionLabel(ts: number, timezone: string): string {
  const date = new Date(ts * 1000);
  if (timezone === "Asia/Kolkata") {
    const istMin = ((date.getUTCHours() * 60 + date.getUTCMinutes()) + 330) % 1440;
    if (istMin < 10 * 60 + 30) return "NSE Opening Range (09:15–10:30 IST)";
    if (istMin < 13 * 60 + 30) return "NSE Mid-Day Consolidation (IST)";
    return "NSE Closing Expansion (13:30–15:30 IST)";
  }
  const utcHour = date.getUTCHours() + date.getUTCMinutes() / 60;
  // Approximate EST/EDT NY Kill Zones
  if (utcHour >= 0 && utcHour < 7) return "Asian Session (00:00–07:00 UTC)";
  if (utcHour >= 7 && utcHour < 11) return "London Kill Zone (07:00–11:00 UTC)";
  if (utcHour >= 12 && utcHour < 15.5) return "NY AM Kill Zone / Silver Bullet";
  if (utcHour >= 15.5 && utcHour < 17) return "NY Lunch / Mid-Day";
  if (utcHour >= 17 && utcHour < 21) return "NY PM Session";
  return "Late NY / Rollover";
}

/** Compute PDH/PDL/PWH/PWL strictly BEFORE cutoffTs (zero future leakage!) */
export function computePriorPeriodLevels(
  allCandles: Candle[],
  cutoffTs: number
): { pdh?: number; pdl?: number; pwh?: number; pwl?: number } {
  const before = allCandles.filter((c) => c.t <= cutoffTs);
  if (before.length < 10) return {};

  const lastDate = new Date(before[before.length - 1].t * 1000);
  const currentDayKey = lastDate.toISOString().slice(0, 10);

  const byDay = new Map<string, Candle[]>();
  for (const b of before) {
    const dk = new Date(b.t * 1000).toISOString().slice(0, 10);
    const arr = byDay.get(dk);
    if (arr) arr.push(b);
    else byDay.set(dk, [b]);
  }
  const days = Array.from(byDay.keys()).sort();
  const prevDayKey = days.filter((d) => d < currentDayKey).slice(-1)[0];

  let pdh: number | undefined;
  let pdl: number | undefined;
  if (prevDayKey) {
    const bars = byDay.get(prevDayKey)!;
    pdh = Math.max(...bars.map((b) => b.h));
    pdl = Math.min(...bars.map((b) => b.l));
  }

  // Previous week (last 5-10 trading days strictly earlier than current week window)
  const sevenDaysAgo = cutoffTs - 7 * 86400;
  const fourteenDaysAgo = cutoffTs - 14 * 86400;
  const prevWeekBars = before.filter((b) => b.t >= fourteenDaysAgo && b.t < sevenDaysAgo);
  let pwh: number | undefined;
  let pwl: number | undefined;
  if (prevWeekBars.length >= 3) {
    pwh = Math.max(...prevWeekBars.map((b) => b.h));
    pwl = Math.min(...prevWeekBars.map((b) => b.l));
  }

  return { pdh, pdl, pwh, pwl };
}
