"use client";

import React from "react";
import { PracticeArena } from "@/components/PracticeArena";

export default function MultiTimeframePage() {
  return (
    <PracticeArena
      initialMode="mtf"
      initialSymbol="NIFTY50"
      initialTimeframe="15m"
      lockMode
      pageTitle="Multi-Timeframe Analysis"
    />
  );
}
