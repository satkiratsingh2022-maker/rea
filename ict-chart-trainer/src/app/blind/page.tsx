"use client";

import React from "react";
import { PracticeArena } from "@/components/PracticeArena";

export default function BlindSimulatorPage() {
  return (
    <PracticeArena
      initialMode="blind"
      initialSymbol="XAUUSD"
      initialTimeframe="15m"
      lockMode
      pageTitle="Blind Trading Simulator"
    />
  );
}
