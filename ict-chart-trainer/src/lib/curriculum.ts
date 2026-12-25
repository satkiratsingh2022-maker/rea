import type { ICTConceptTag, Timeframe } from "./types";

export interface ConceptLesson {
  id: string;
  title: string;
  group: string;
  tags: ICTConceptTag[];
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  summary: string;
  mechanicalRule: string;
  checklist: string[];
  commonTraps: string[];
  exampleSymbol: string;
  exampleTimeframe: Timeframe;
}

export const CONCEPT_LESSONS: ConceptLesson[] = [
  {
    id: "market-structure",
    title: "Market Structure: HH, HL, LH, LL",
    group: "Market Structure",
    tags: ["HH", "HL", "LH", "LL"],
    difficulty: "Beginner",
    summary:
      "Swing highs and lows map institutional order flow. Bullish order flow prints Higher Highs and Higher Lows; bearish order flow prints Lower Highs and Lower Lows.",
    mechanicalRule:
      "Confirm a swing high when a candle's high strictly exceeds N candles to its left and right (typically N=2–3). Compare consecutive swing highs for HH/LH and consecutive swing lows for HL/LL.",
    checklist: [
      "Identify the most recent clear swing high and swing low before predicting direction.",
      "Require body closes—not just wick pokes—to treat a trend leg as strongly defended.",
      "Label internal (minor) vs external (major) structure separately so pullbacks don't fool you.",
    ],
    commonTraps: [
      "Confusing a single inside-bar pullback with a trend reversal.",
      "Ignoring the higher timeframe swing range when labeling LTF highs/lows.",
    ],
    exampleSymbol: "EURUSD",
    exampleTimeframe: "1H",
  },
  {
    id: "bos-mss-cisd",
    title: "Shifts & Delivery: BOS, MSS & CISD",
    group: "Shifts & Delivery",
    tags: ["BOS", "MSS", "CISD"],
    difficulty: "Beginner",
    summary:
      "BOS confirms continuation with the trend; MSS marks a reversal break backed by energetic displacement; CISD spots the earliest algorithmic flip through the open of the opposing candle leg.",
    mechanicalRule:
      "BOS: body close past a trend-aligned swing. MSS: body close past an opposing protected swing with a wide displacement candle (usually leaving an FVG). CISD: body close across the opening price of 2+ consecutive opposing delivery candles.",
    checklist: [
      "Check whether liquidity was swept BEFORE the MSS or CISD printed.",
      "Demand real candle-body displacement—weak wick pokes are liquidity grabs, not shifts.",
      "Use CISD for early refinement and MSS for structural confirmation.",
    ],
    commonTraps: [
      "Calling every tiny intrabar break an MSS without displacement or a liquidity sweep.",
      "Drawing CISD across wicks instead of the opening price of the opposing delivery series.",
    ],
    exampleSymbol: "XAUUSD",
    exampleTimeframe: "15m",
  },
  {
    id: "liquidity-pools",
    title: "Liquidity: BSL, SSL, EQH & EQL",
    group: "Liquidity",
    tags: ["BSL", "SSL", "EQH", "EQL"],
    difficulty: "Beginner",
    summary:
      "Price moves between liquidity pools (buy stops above highs, sell stops below lows) and imbalances. Relatively equal highs/lows act like magnets because retail breakout and stop orders cluster there.",
    mechanicalRule:
      "Mark clear swing highs (BSL) and swing lows (SSL). Highlight EQH/EQL whenever two or more swing extremes form within ~0.2 ATR of each other.",
    checklist: [
      "Always mark the nearest unswept external BSL and SSL before planning entries.",
      "Identify 'smooth' equal highs/lows as likely engineered targets rather than strong support/resistance.",
      "Link liquidity pools directly to your directional Draw on Liquidity (DOL).",
    ],
    commonTraps: [
      "Shorting right below clean EQH expecting 'double top resistance' to hold.",
      "Placing stop-losses directly at an obvious swing low/high where SSL/BSL rests.",
    ],
    exampleSymbol: "US500",
    exampleTimeframe: "15m",
  },
  {
    id: "sweeps-inducement",
    title: "Liquidity Sweeps, Stop Hunts & Inducement",
    group: "Liquidity",
    tags: ["LIQ_SWEEP", "INDUCEMENT"],
    difficulty: "Intermediate",
    summary:
      "Algorithms frequently raid resting stops above a high or below a low with a sharp wick and immediately close back inside the range—fueling the real move in the opposite direction.",
    mechanicalRule:
      "Valid Sweep: wick strictly breaches a prior high/low (or PDH/PDL) while the candle closes back inside the old range. Inducement is a minor internal swing swept right before tapping a deeper HTF PD array.",
    checklist: [
      "Wait for the candle close back inside the level before assuming a sweep succeeded.",
      "Pair sweeps with a Kill Zone or key period level (PDH, PDL, Asian High/Low).",
      "Look for displacement + FVG/MSS right after the sweep to confirm reversal.",
    ],
    commonTraps: [
      "Shorting immediately on the breakout wick without waiting for rejection/displacement.",
      "Entering the first internal FVG before inducement liquidity above/below it is cleared.",
    ],
    exampleSymbol: "NIFTY50",
    exampleTimeframe: "15m",
  },
  {
    id: "fvg-ifvg",
    title: "Imbalances: Bullish/Bearish FVG & Inversion FVG",
    group: "Imbalances (FVG)",
    tags: ["FVG_BULL", "FVG_BEAR", "IFVG_BULL", "IFVG_BEAR"],
    difficulty: "Beginner",
    summary:
      "A Fair Value Gap is a 3-candle price inefficiency left behind during institutional displacement. When price closes decisively through an FVG, it inverts polarity into an Inversion FVG (IFVG).",
    mechanicalRule:
      "Bullish FVG: Candle 1 High < Candle 3 Low. Bearish FVG: Candle 1 Low > Candle 3 High. Consequent Encroachment (CE) is the exact 50% midpoint. IFVG triggers when a candle closes completely through the far edge of the original FVG.",
    checklist: [
      "Anchor rectangles precisely to C1 high/low and C3 low/high—never include C2's full wick.",
      "Prioritize FVGs created during displacement after a liquidity sweep.",
      "Treat closed-through FVGs as potential IFVG support/resistance flips.",
    ],
    commonTraps: [
      "Trading tiny low-momentum FVGs during mid-day consolidation/lunch chop.",
      "Entering every FVG counter to higher-timeframe directional bias.",
    ],
    exampleSymbol: "AAPL",
    exampleTimeframe: "15m",
  },
  {
    id: "order-breaker-mitigation",
    title: "PD Arrays: Order Blocks, Breakers & Mitigation Blocks",
    group: "PD Arrays",
    tags: ["OB_BULL", "OB_BEAR", "BREAKER", "MITIGATION"],
    difficulty: "Intermediate",
    summary:
      "Order Blocks represent the last opposing delivery candles prior to displacement. If an OB fails after a liquidity sweep and MSS, it becomes a high-probability Breaker Block; if it fails without a sweep, it's a Mitigation Block.",
    mechanicalRule:
      "Bullish OB: last down-close candle before a bullish displacement leg leaving an FVG/MSS. Use the candle body open or 50% mean threshold as precision reference. Breaker requires prior sweep + failed OB + MSS.",
    checklist: [
      "Validate every Order Block by confirming displacement followed immediately after it.",
      "Look for Unicorn setups where a Breaker Block overlaps cleanly with an FVG.",
      "Respect invalidation: a decisive body close through the OB cancels its edge.",
    ],
    commonTraps: [
      "Marking every red/green candle as an Order Block without displacement or structure break.",
      "Confusing a Mitigation Block (no sweep) with a Breaker Block (sweep occurred).",
    ],
    exampleSymbol: "EURUSD",
    exampleTimeframe: "30m",
  },
  {
    id: "dealing-range-ote",
    title: "Dealing Range, Premium/Discount & OTE",
    group: "Range & Pricing",
    tags: ["DEALING_RANGE", "PREMIUM", "DISCOUNT", "OTE"],
    difficulty: "Intermediate",
    summary:
      "Smart money buys in Discount (<50% of the active dealing range) and sells in Premium (>50%). Optimal Trade Entry (OTE) refines entries inside the 61.8%–78.6% Fibonacci pocket (70.5% sweet spot).",
    mechanicalRule:
      "Anchor your Fibonacci from the confirmed dealing-range low to high (bullish) or high to low (bearish). Above 50% = Premium; below 50% = Discount; 61.8%–78.6% retracement = OTE zone.",
    checklist: [
      "Confirm the dealing range is framed by real swing liquidity and displacement.",
      "Avoid taking longs in Premium or shorts in Discount unless executing a runaway trend continuation model.",
      "Seek OTE confluence overlapping an FVG or Order Block for tight invalidation.",
    ],
    commonTraps: [
      "Dragging Fibonacci across random chop instead of a clean impulse leg.",
      "Entering blindly at 70.5% without waiting for LTF MSS/CISD reaction.",
    ],
    exampleSymbol: "BANKNIFTY",
    exampleTimeframe: "15m",
  },
  {
    id: "displacement-key-levels",
    title: "Displacement & Period Levels: PDH, PDL, PWH, PWL",
    group: "Key Levels",
    tags: ["DISPLACEMENT", "PDH", "PDL", "PWH", "PWL"],
    difficulty: "Beginner",
    summary:
      "Previous Day/Week Highs and Lows are universal institutional liquidity benchmarks. Displacement tells you when large participants are actually committing size to target or reject those levels.",
    mechanicalRule:
      "Compute PDH/PDL strictly from the completed prior trading session and PWH/PWL from the prior week. Displacement candles typically have body >= 1.4× ATR and body/range >= 65%.",
    checklist: [
      "Plot PDH/PDL and PWH/PWL before every session opens.",
      "Watch how price behaves on the first tap of PDH/PDL—rejection wick = sweep; energetic body close = continuation.",
      "Use NSE session boundaries (09:15–15:30 IST) for Indian equities and NY/UTC days for FX/US.",
    ],
    commonTraps: [
      "Forgetting timezone offsets when computing PDH/PDL on 24h FX/CFD feeds.",
      "Fighting strong displacement that closes decisively through PDH/PDL.",
    ],
    exampleSymbol: "NIFTY50",
    exampleTimeframe: "30m",
  },
];

export interface StrategyGuide {
  id: string;
  name: string;
  tagline: string;
  difficulty: "Beginner" | "Intermediate" | "Advanced";
  bestMarkets: string[];
  timeframes: Timeframe[];
  killZone: string;
  logic: string;
  entryConditions: string[];
  confirmation: string[];
  stopLoss: string;
  takeProfit: string;
  invalidation: string;
  commonMistakes: string[];
  targetConcepts: ICTConceptTag[];
  practiceSymbol: string;
  practiceTimeframe: Timeframe;
}

export const ICT_STRATEGIES: StrategyGuide[] = [
  {
    id: "silver-bullet",
    name: "ICT Silver Bullet",
    tagline: "Time-based 60-minute algorithmic FVG continuation/reversal model.",
    difficulty: "Beginner",
    bestMarkets: ["US500", "EURUSD", "XAUUSD", "NIFTY50"],
    timeframes: ["1m", "5m", "15m"],
    killZone: "10:00–11:00 AM ET / 03:00–04:00 AM ET (London) / 02:00–03:00 PM ET",
    logic:
      "Inside specific 60-minute algorithmic windows, price reliably draws from a recently swept liquidity pool to an opposing liquidity pool, leaving a clean Fair Value Gap for low-risk entry.",
    entryConditions: [
      "Wait strictly inside the 60-minute Silver Bullet window.",
      "Observe a liquidity sweep (BSL/SSL, Asian High/Low, or session swing).",
      "Spot displacement creating a clean 3-candle FVG toward the opposing DOL.",
      "Place limit entry at the FVG edge (or 50% CE) inside Discount/Premium.",
    ],
    confirmation: [
      "Energetic displacement candle with body > 65% of range leaving an FVG.",
      "Clear opposing liquidity pool offering minimum 2R target.",
      "Aligned with 15m/1H draw on liquidity.",
    ],
    stopLoss: "Beyond Candle 1 of the FVG or the swing extreme that preceded the displacement.",
    takeProfit: "Nearest clean opposing liquidity pool (BSL/SSL, EQH/EQL, PDH/PDL) or minimum 2R–3R.",
    invalidation: "Candle body closes decisively past the FVG's origin or outside the Silver Bullet hour with no fill.",
    commonMistakes: [
      "Forcing trades outside the designated 60-minute time window.",
      "Entering micro FVGs without an identifiable draw on liquidity.",
      "Moving stop-loss wider after entry when price prints an adverse wick.",
    ],
    targetConcepts: ["LIQ_SWEEP", "FVG_BULL", "FVG_BEAR", "BSL", "SSL"],
    practiceSymbol: "US500",
    practiceTimeframe: "15m",
  },
  {
    id: "2022-mentorship",
    name: "ICT 2022 Mentorship Model",
    tagline: "The classic Sweep → MSS + Displacement → FVG pullback blueprint.",
    difficulty: "Beginner",
    bestMarkets: ["US500", "EURUSD", "XAUUSD", "AAPL", "NIFTY50"],
    timeframes: ["1m", "5m", "15m"],
    killZone: "London Open & NY AM Kill Zones (NSE Open for India)",
    logic:
      "The foundational ICT reversal sequence: wait for smart money to sweep external/internal liquidity, break structure sharply with displacement, then enter the retracement into the FVG left behind.",
    entryConditions: [
      "Identify a clear BSL (for shorts) or SSL (for longs) pool.",
      "Wait for price to raid/sweep that liquidity.",
      "Confirm an energetic Market Structure Shift (MSS) in the opposite direction.",
      "Enter on the pullback into the FVG formed inside the displacement leg.",
    ],
    confirmation: [
      "Liquidity sweep visibly rejected with wick.",
      "Displacement leg broke a real swing high/low leaving an imbalance.",
      "Entry FVG resides in Premium (for shorts) or Discount (for longs).",
    ],
    stopLoss: "1–3 ticks/pips beyond the swing high/low formed during the sweep or origin OB.",
    takeProfit: "Opposing range extreme, internal EQH/EQL, or 2R–3R partial + runner.",
    invalidation: "Price closes completely beyond the MSS displacement origin or invalidates the FVG.",
    commonMistakes: [
      "Entering before the MSS body close confirms the reversal.",
      "Chasing the displacement candle instead of waiting for FVG mitigation.",
      "Using the model against a raging HTF trend without HTF PD array reaction.",
    ],
    targetConcepts: ["LIQ_SWEEP", "MSS", "DISPLACEMENT", "FVG_BULL", "FVG_BEAR"],
    practiceSymbol: "EURUSD",
    practiceTimeframe: "15m",
  },
  {
    id: "judas-swing",
    name: "Judas Swing",
    tagline: "Engineered false opening-range move designed to trap breakout traders.",
    difficulty: "Intermediate",
    bestMarkets: ["EURUSD", "XAUUSD", "US500", "NIFTY50", "BANKNIFTY"],
    timeframes: ["5m", "15m", "30m"],
    killZone: "Midnight–05:00 AM ET / NY 09:30 AM open / NSE 09:15–09:45 IST",
    logic:
      "Early in the session, algorithms drive price artificially opposite to the intended true daily direction to run stops (often Asian/Midnight Open or PDH/PDL) before aggressively reversing.",
    entryConditions: [
      "Mark session open price (Midnight NY / 09:30 ET / 09:15 IST).",
      "Wait for an aggressive early push above open (bearish bias) or below open (bullish bias).",
      "Confirm sweep of a key pool (Asian High/Low or PDH/PDL).",
      "Enter after CISD/MSS + FVG/OB reaction back toward true daily bias.",
    ],
    confirmation: [
      "HTF bias contradicts the initial opening spike.",
      "Sharp rejection wick followed by strong opposing body close (CISD).",
    ],
    stopLoss: "Beyond the Judas Swing extreme wick.",
    takeProfit: "Session open first partial, then opposing Asian/prior-day liquidity pool.",
    invalidation: "Acceptance and continuation holding outside the swept level for multiple closes.",
    commonMistakes: [
      "Trying to catch the exact tip before CISD/MSS confirmation prints.",
      "Trading Judas swings on trend-day breakouts aligned with HTF news catalysts.",
    ],
    targetConcepts: ["LIQ_SWEEP", "CISD", "MSS", "PDH", "PDL"],
    practiceSymbol: "NIFTY50",
    practiceTimeframe: "5m",
  },
  {
    id: "unicorn-model",
    name: "ICT Unicorn Model",
    tagline: "High-confluence overlap of a Breaker Block and a Fair Value Gap.",
    difficulty: "Intermediate",
    bestMarkets: ["XAUUSD", "US500", "EURUSD", "AMD"],
    timeframes: ["5m", "15m", "1H"],
    killZone: "London & NY AM Kill Zones",
    logic:
      "When a stop-hunt causes an old Order Block to fail and flip into a Breaker Block—and the displacement breaking through it simultaneously prints a Fair Value Gap directly overlapping that Breaker—both institutional trapped-order mitigation and imbalance fill converge.",
    entryConditions: [
      "Locate a failed swing that swept liquidity (High–Low–Higher High for bearish Unicorn).",
      "Confirm MSS breaking the middle swing with displacement.",
      "Verify the FVG created in the MSS leg overlaps directly with the broken OB (Breaker Block).",
      "Enter inside the exact overlapping Unicorn pocket.",
    ],
    confirmation: [
      "Strict overlap between Breaker Block range and active FVG.",
      "Preceding liquidity sweep confirmed (distinguishing Breaker from Mitigation).",
    ],
    stopLoss: "Just beyond the Breaker Block boundary or the failed swing extreme.",
    takeProfit: "External liquidity target or opposite side of the dealing range (2.5R–4R).",
    invalidation: "Body close cleanly back through the far side of both the Breaker and overlapping FVG.",
    commonMistakes: [
      "Labeling a Mitigation Block (no sweep) as a Unicorn.",
      "Entering when the FVG and Breaker don't actually overlap in price.",
    ],
    targetConcepts: ["BREAKER", "FVG_BULL", "FVG_BEAR", "MSS", "LIQ_SWEEP"],
    practiceSymbol: "XAUUSD",
    practiceTimeframe: "15m",
  },
  {
    id: "power-of-three",
    name: "Power of Three (AMD)",
    tagline: "Accumulation → Manipulation → Distribution cycle inside every candle/session.",
    difficulty: "Intermediate",
    bestMarkets: ["EURUSD", "XAUUSD", "US500", "NIFTY50"],
    timeframes: ["15m", "30m", "1H", "4H"],
    killZone: "Asian (A) → London (M) → NY AM (D)",
    logic:
      "Daily and session candles follow a repeating script: orders accumulate in a tight range, manipulate false direction below/above open to build liquidity, then distribute aggressively toward the true higher-timeframe target.",
    entryConditions: [
      "Define the Accumulation range (e.g. Asian session or pre-open box).",
      "Mark the True Day / Session Open price.",
      "Wait for Manipulation leg to sweep one side of the range into an HTF PD array.",
      "Enter the Distribution leg after LTF displacement/FVG shift away from the manipulation wick.",
    ],
    confirmation: [
      "Clear tight range preceding the breakout wick.",
      "HTF narrative agrees with the Distribution direction.",
    ],
    stopLoss: "Just beyond the manipulation phase extreme.",
    takeProfit: "Opposing range extreme plus standard deviation expansion (1.5×–2.5× range).",
    invalidation: "Price rotates back across the open and breaks the manipulation low/high.",
    commonMistakes: [
      "Trading breakouts during the Accumulation range and getting chopped out.",
      "Buying above the daily open when bullish (poor value vs buying discount manipulation).",
    ],
    targetConcepts: ["DEALING_RANGE", "LIQ_SWEEP", "DISPLACEMENT", "BSL", "SSL"],
    practiceSymbol: "EURUSD",
    practiceTimeframe: "30m",
  },
  {
    id: "ote-strategy",
    name: "OTE Strategy (61.8%–78.6%)",
    tagline: "Precision pullback entries at the 70.5% Optimal Trade Entry sweet spot.",
    difficulty: "Beginner",
    bestMarkets: ["EURUSD", "AUDUSD", "AAPL", "XAUUSD", "BANKNIFTY"],
    timeframes: ["15m", "30m", "1H", "4H"],
    killZone: "NY AM & London Kill Zones",
    logic:
      "After an energetic BOS or MSS impulse leg establishes a new dealing range, institutions frequently re-accumulate/distribute deep inside Discount/Premium between the 61.8% and 78.6% Fibonacci retracements.",
    entryConditions: [
      "Identify a clean impulse leg that broke structure (BOS/MSS).",
      "Pull Fibonacci strictly from swing origin to impulse extreme.",
      "Wait for retracement into 61.8%–78.6% (70.5% ideal sweet spot).",
      "Verify overlap with an Order Block or FVG inside that pocket.",
    ],
    confirmation: [
      "LTF rejection wick or CISD inside the 61.8%–78.6% zone.",
      "Momentum slows into the retracement (smaller candles, overlapping wicks).",
    ],
    stopLoss: "Beyond the 100% swing origin (or 88.6% tighter structural stop).",
    takeProfit: "0% swing extreme (TP1), then -0.27 and -0.62 Fibonacci extensions.",
    invalidation: "Candle body closes past the 100% anchor swing origin.",
    commonMistakes: [
      "Pulling Fib on weak overlapping chop rather than a true displacement leg.",
      "Ignoring whether price already tapped an opposing HTF liquidity pool.",
    ],
    targetConcepts: ["OTE", "DEALING_RANGE", "PREMIUM", "DISCOUNT", "BOS"],
    practiceSymbol: "AAPL",
    practiceTimeframe: "30m",
  },
  {
    id: "liquidity-sweep",
    name: "Liquidity Sweep Strategy",
    tagline: "Fade engineered stop-runs of major highs/lows back into fair value.",
    difficulty: "Intermediate",
    bestMarkets: ["XAUUSD", "EURUSD", "NIFTY50", "BANKNIFTY", "US500"],
    timeframes: ["5m", "15m", "1H"],
    killZone: "Any active high-volume Kill Zone",
    logic:
      "Breakout stops above EQH/PDH or below EQL/PDL provide the exact counterparty liquidity smart money needs to fill large positions before reversing.",
    entryConditions: [
      "Pre-mark obvious external levels: PDH, PDL, PWH, PWL, EQH, EQL.",
      "Wait for price to spike strictly beyond the level.",
      "Require the sweep candle (or next 1–2 bars) to close firmly back inside.",
      "Enter on the retest of the resulting FVG/OB/CISD.",
    ],
    confirmation: [
      "High relative volume or long rejection wick at the sweep.",
      "Subsequent displacement candle closes past the nearest internal swing.",
    ],
    stopLoss: "Just beyond the sweep wick extreme plus spread buffer.",
    takeProfit: "Range equilibrium (50%) first target, opposing external liquidity final target.",
    invalidation: "Strong body close & retest holding cleanly beyond the swept level.",
    commonMistakes: [
      "Assuming EVERY breakout is a fakeout without waiting for the close back inside.",
      "Tight stop-losses placed inside the sweep wick zone.",
    ],
    targetConcepts: ["LIQ_SWEEP", "EQH", "EQL", "PDH", "PDL", "BSL", "SSL"],
    practiceSymbol: "XAUUSD",
    practiceTimeframe: "30m",
  },
  {
    id: "breaker-block-strategy",
    name: "Breaker Block Strategy",
    tagline: "Capitalize on trapped institutional/retail orders at failed Order Blocks.",
    difficulty: "Advanced",
    bestMarkets: ["US500", "EURUSD", "XAUUSD", "AMD", "RELIANCE.NS"],
    timeframes: ["15m", "30m", "1H", "4H"],
    killZone: "London & NY AM Kill Zones",
    logic:
      "When price sweeps liquidity and violently slices through a previously defended Order Block, traders trapped inside that OB look to exit at breakeven when price returns—creating strong reactive flow in the new direction.",
    entryConditions: [
      "Spot a classic High-Low-Higher High (bearish) or Low-High-Lower Low (bullish) sweep sequence.",
      "Identify the failed OB between the initial swing and the failed swing.",
      "Confirm an MSS body close breaking completely through that OB.",
      "Enter on the first pullback back to the Breaker Block edge.",
    ],
    confirmation: [
      "Clear stop-run preceded the OB failure (separating Breaker from Mitigation).",
      "Aligned with Discount (bullish) or Premium (bearish) or overlapping FVG.",
    ],
    stopLoss: "Beyond the far side of the Breaker Block or the failed swing wick.",
    takeProfit: "Next external liquidity pool or opposing HTF imbalance (2R–4R).",
    invalidation: "Multiple candle closes reclaim the far boundary of the Breaker Block.",
    commonMistakes: [
      "Trading weak Breakers that broke without energetic displacement.",
      "Forgetting to confirm an actual liquidity sweep occurred prior to failure.",
    ],
    targetConcepts: ["BREAKER", "OB_BULL", "OB_BEAR", "MSS", "LIQ_SWEEP"],
    practiceSymbol: "AMD",
    practiceTimeframe: "15m",
  },
  {
    id: "kill-zones",
    name: "ICT Kill Zones Framework",
    tagline: "Align execution strictly with peak algorithmic volume windows.",
    difficulty: "Beginner",
    bestMarkets: ["EURUSD", "AUDUSD", "XAUUSD", "US500", "NIFTY50"],
    timeframes: ["5m", "15m", "30m"],
    killZone: "Asian, London (02–05 ET), NY AM (07–10 ET), NY PM (13:30–16 ET), NSE Open (09:15–11 IST)",
    logic:
      "Not every hour of the day offers clean algorithmic delivery. Kill Zones concentrate institutional order flow, expanding ranges cleanly and honoring PD arrays while avoiding dead-zone chop.",
    entryConditions: [
      "Confirm current candle timestamp sits strictly inside your market's active Kill Zone.",
      "Review prior session highs/lows (e.g. Asian H/L heading into London; London H/L heading into NY).",
      "Execute your preferred core model (2022 Model, Silver Bullet, OTE) inside the window.",
    ],
    confirmation: [
      "Visible expansion in candle ranges/volume vs prior dead session.",
      "Clear Draw on Liquidity remaining reachable within the session.",
    ],
    stopLoss: "Structure-based stop aligned with the Kill Zone's entry PD array.",
    takeProfit: "Prior session extreme or Daily ADR projection.",
    invalidation: "Session closes without filling entry or news event blows out volatility.",
    commonMistakes: [
      "Overtrading during NY Lunch (12:00–13:30 ET) or NSE mid-day lull.",
      "Ignoring DST timezone shifts between UTC, ET, and IST.",
    ],
    targetConcepts: ["PDH", "PDL", "BSL", "SSL", "DISPLACEMENT"],
    practiceSymbol: "AUDUSD",
    practiceTimeframe: "30m",
  },
  {
    id: "asian-range-liquidity",
    name: "Asian Range Liquidity Strategy",
    tagline: "Trade London/NY sweeps of the overnight Asian consolidation box.",
    difficulty: "Intermediate",
    bestMarkets: ["EURUSD", "AUDUSD", "XAUUSD"],
    timeframes: ["15m", "30m", "1H"],
    killZone: "London Open (07:00–10:30 UTC) & Early NY AM",
    logic:
      "When Asia builds a tight, clean consolidation range (typically 00:00–06:00 UTC), buy stops accumulate above Asian High and sell stops below Asian Low. London frequently engineers a sweep of one side before launching the true daily trend.",
    entryConditions: [
      "Draw the exact Asian session High and Low (00:00–06:00 UTC).",
      "Confirm the range is relatively compact (not already over-extended).",
      "Wait for London open to raid either Asian High (for shorts) or Asian Low (for longs).",
      "Execute on LTF MSS/CISD + FVG pullback targeting the opposite side of the box.",
    ],
    confirmation: [
      "HTF bias supports reversing back inside the Asian box.",
      "Decisive wick rejection leaving stops stranded outside the range.",
    ],
    stopLoss: "Beyond the London sweep wick extreme.",
    takeProfit: "50% Asian equilibrium (TP1) and opposing Asian boundary / PDH/PDL (TP2).",
    invalidation: "London breaks out cleanly with sustained displacement and fails to re-enter the range.",
    commonMistakes: [
      "Fading an Asian range sweep during a massive macro trend day or central bank release.",
      "Trading huge, volatile Asian sessions that already exhausted half the ADR.",
    ],
    targetConcepts: ["DEALING_RANGE", "LIQ_SWEEP", "EQH", "EQL", "MSS", "FVG_BULL", "FVG_BEAR"],
    practiceSymbol: "EURUSD",
    practiceTimeframe: "15m",
  },
];
