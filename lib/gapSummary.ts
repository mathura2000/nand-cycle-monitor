// Gap summary: turns the Momentum gap (demand YoY% minus leading supply YoY%)
// into a plain-English card. Two layers, kept separate on purpose:
//   1. buildGapFacts()   — pure numbers for prior / latest-actual / next-forecast.
//   2. rulesGapSummary() — template text from those facts.
// A future LLM writer can take the same GapFacts object and replace layer 2
// without touching the meter maths.

import { quarterAdd, quarterSortKey, sortQuarters } from './quarter';

export type Zone = 'safe' | 'monitor' | 'act';

export interface GapPoint {
  quarter: string;
  demand: number;      // hyperscaler capex YoY %
  supply: number;      // leading supply YoY %
  gap: number;         // demand - supply, percentage points
  peakGap: number;     // widest gap in the trailing year (this quarter + 3 before)
  peakQuarter: string; // quarter that set peakGap
  narrowing: number;   // % the gap sits below peakGap (0 = at or above the 1-year high)
  position: number;    // 5..95 on the meter strip (zone edges at 33 / 66)
  zone: Zone;
  isForecast: boolean;
  confidence: number | null;
  carriedCapex: string[]; // forecast only: vendors whose capex is carried forward, not guided
}

export interface GapFacts {
  prior: GapPoint | null;
  latest: GapPoint;
  next: GapPoint | null;
  firstQuarter: string;     // first quarter with a gap reading
  isRecordWide: boolean;    // latest actual gap is the widest actual on record
  isRecordNarrow: boolean;
  actThresholdGap: number;  // gap (pts) below which the latest quarter would read "take action"
  safeThresholdGap: number; // gap (pts) above which the latest quarter would read "safe"
  price: PricePoint | null; // latest TrendForce read at or before the latest actual
  equipment: EquipmentFact | null; // NAND tool sales (Lam+AMAT+TEL), commentary only
}

export interface EquipmentFact {
  quarter: string;
  yoyPct: number;   // like-for-like vendors vs the same quarter a year earlier
  totalMusd: number;
}

export interface PricePoint {
  quarter: string;
  qoq: number;      // NAND contract price, % change quarter on quarter
  streak: number;   // consecutive quarters with the same direction, incl. this one
  lag: number;      // quarters behind the latest actual (TrendForce typically 1)
}

export interface GapSummary {
  stateLabel: string;
  headline: string;
  bullets: string[];
  zone: Zone;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

// ── Meter rule (S25, owner-approved 2026-12-05) ─────────────────────────────
// The meter measures fundamentals only: how far the Momentum gap has narrowed
// from its widest point over the trailing year (this quarter + the 3 before,
// actuals and forecasts alike). Fixed cut-offs, so zones no longer move when a
// new all-time record arrives. Cut-offs are judgment calls on one post-AI
// cycle; re-check them each quarter.
export const LOOKBACK_QUARTERS = 4;
export const SAFE_MAX_NARROWING = 10; // % below the 1-year high, inclusive
export const ACT_MIN_NARROWING = 30;  // % below the 1-year high, exclusive

export function zoneFor(narrowing: number): Zone {
  if (narrowing <= SAFE_MAX_NARROWING) return 'safe';
  if (narrowing <= ACT_MIN_NARROWING) return 'monitor';
  return 'act';
}

// Strip position: 0% → 95, 10% → 66, 30% → 33, 60%+ → 5 (piecewise linear).
function positionFor(narrowing: number): number {
  const n = Math.max(0, narrowing);
  if (n <= SAFE_MAX_NARROWING) return Math.round(95 - (n / SAFE_MAX_NARROWING) * 28);
  if (n <= ACT_MIN_NARROWING) return Math.round(66 - ((n - SAFE_MAX_NARROWING) / (ACT_MIN_NARROWING - SAFE_MAX_NARROWING)) * 33);
  return Math.round(Math.max(5, 32 - ((n - ACT_MIN_NARROWING) / 30) * 27));
}

export const ZONE_LABEL: Record<Zone, string> = {
  safe: 'Gap holding or widening · safe',
  monitor: 'Gap narrowing · monitor',
  act: 'Gap narrowing fast · take action',
};

export function confidenceWord(c: number | null): string {
  if (c == null) return 'unrated confidence';
  if (c < 0.5) return 'low confidence';
  if (c < 0.75) return 'moderate confidence';
  return 'high confidence';
}

/**
 * supplyByQuarter / demandByQuarter hold actuals and forecasts merged
 * (the same maps the page already builds for the meter).
 */
export function buildGapFacts(
  supplyByQuarter: Record<string, number | null>,
  demandByQuarter: Record<string, number | null>,
  latestActual: string,
  forecastMeta: Record<string, { confidence: number; carriedCapex?: string[] }>,
  priceByQuarter: Record<string, number | null> = {},
  equipmentByQuarter: Record<string, { totalMusd: number; yoyPct: number | null }> = {},
): GapFacts | null {
  const gaps: Record<string, number> = {};
  for (const q of Object.keys(supplyByQuarter)) {
    const s = supplyByQuarter[q];
    const d = demandByQuarter[q];
    if (s != null && d != null) gaps[q] = d - s;
  }
  const qs = sortQuarters(Object.keys(gaps));
  if (gaps[latestActual] == null || qs.length < 2) return null;

  // Trailing-year high for a quarter: the widest gap among it and the 3 before.
  const peakFor = (q: string) => {
    let peakQ = q;
    for (let k = 1; k < LOOKBACK_QUARTERS; k++) {
      const pq = quarterAdd(q, -k);
      if (gaps[pq] != null && gaps[pq] > gaps[peakQ]) peakQ = pq;
    }
    return { peakQ, peak: gaps[peakQ] };
  };
  // % below the 1-year high. A gap at or under zero (supply growth has matched
  // demand) is fully closed, whatever the peak was.
  const narrowingFor = (gap: number, peak: number) =>
    gap <= 0 || peak <= 0 ? 100 : Math.max(0, (1 - gap / peak) * 100);

  const point = (q: string): GapPoint | null => {
    if (gaps[q] == null) return null;
    const supply = supplyByQuarter[q]!;
    const demand = demandByQuarter[q]!;
    const { peakQ, peak } = peakFor(q);
    const narrowing = narrowingFor(gaps[q], peak);
    const isForecast = !!forecastMeta[q];
    return {
      quarter: q, demand: r1(demand), supply: r1(supply), gap: r1(gaps[q]),
      peakGap: r1(peak), peakQuarter: peakQ, narrowing: r1(narrowing),
      position: positionFor(narrowing), zone: zoneFor(narrowing), isForecast,
      confidence: isForecast ? forecastMeta[q].confidence : null,
      carriedCapex: isForecast ? (forecastMeta[q].carriedCapex ?? []) : [],
    };
  };

  const latestKey = quarterSortKey(latestActual);
  const actualQs = qs.filter(q => !forecastMeta[q] && quarterSortKey(q) <= latestKey);
  const priorQ = actualQs.filter(q => quarterSortKey(q) < latestKey).at(-1) ?? null;
  // Only the quarter immediately after the latest actual, and only if it is a forecast.
  const nextCandidate = quarterAdd(latestActual, 1);
  const nextQ = forecastMeta[nextCandidate] && gaps[nextCandidate] != null ? nextCandidate : null;
  const actualGaps = actualQs.map(q => gaps[q]);
  const latestPeak = peakFor(latestActual).peak;

  return {
    price: latestPrice(priceByQuarter, latestActual),
    equipment: latestEquipment(equipmentByQuarter, latestActual),
    prior: priorQ ? point(priorQ) : null,
    latest: point(latestActual)!,
    next: nextQ ? point(nextQ) : null,
    firstQuarter: qs[0],
    isRecordWide: gaps[latestActual] >= Math.max(...actualGaps),
    isRecordNarrow: gaps[latestActual] <= Math.min(...actualGaps),
    actThresholdGap: r1(latestPeak * (1 - ACT_MIN_NARROWING / 100)),
    safeThresholdGap: r1(latestPeak * (1 - SAFE_MAX_NARROWING / 100)),
  };
}

const ordinal = (n: number) => {
  const words = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
  return words[n] ?? `${n}th`;
};

function latestPrice(prices: Record<string, number | null>, latestActual: string): PricePoint | null {
  const latestKey = quarterSortKey(latestActual);
  const qs = sortQuarters(Object.keys(prices).filter(q => prices[q] != null && quarterSortKey(q) <= latestKey));
  const q = qs.at(-1);
  if (!q) return null;
  const qoq = prices[q]!;
  const sign = Math.sign(qoq);
  let streak = 0;
  for (let i = qs.length - 1; i >= 0 && quarterSortKey(qs[i]) === quarterSortKey(q) - streak && Math.sign(prices[qs[i]]!) === sign; i--) streak++;
  return { quarter: q, qoq: r1(qoq), streak, lag: latestKey - quarterSortKey(q) };
}

// Tool-maker reports land with the chipmakers', so only the latest actual
// quarter (or the one before it) counts; older reads say nothing new.
function latestEquipment(
  eq: Record<string, { totalMusd: number; yoyPct: number | null }>,
  latestActual: string,
): EquipmentFact | null {
  for (const q of [latestActual, quarterAdd(latestActual, -1)]) {
    const e = eq[q];
    if (e && e.yoyPct != null) return { quarter: q, yoyPct: r1(e.yoyPct), totalMusd: e.totalMusd };
  }
  return null;
}

export function rulesGapSummary(f: GapFacts): GapSummary {
  const { latest: L, prior: P } = f;
  const change = P ? L.gap - P.gap : 0;
  const widening = change > 2;
  const narrowing = change < -2;

  // ── Headline: zone (narrowing from the 1-year high) × direction ────────
  const below = `${Math.round(L.narrowing)}% below its 1-year high`;
  let headline: string;
  if (L.zone === 'safe') {
    headline = L.narrowing === 0
      ? (widening
          ? (f.isRecordWide ? 'Demand pulls further ahead of supply, to the widest gap on record'
                            : 'Demand pulls further ahead of supply')
          : 'Demand holding its lead over supply')
      : "Gap has eased slightly from its high, but supply isn't catching up";
  } else if (L.zone === 'monitor') {
    headline = widening ? `Gap is reopening, but still ${below}`
      : narrowing ? `Supply is starting to catch up: the gap is ${below}`
      : `Gap is ${below}`;
  } else {
    // "take action" means the gap has shrunk a lot from its recent high, not that supply has overtaken demand.
    headline = f.isRecordNarrow ? `Supply is closing in: the gap is ${below} and the narrowest on record`
      : widening ? 'Gap has narrowed sharply from its high, though starting to reopen'
      : `Supply is closing in on demand: the gap is ${below}`;
  }

  // Style (owner-approved 2026-12-05): one pithy line per bullet, takeaway
  // first, at most one number, ~8–12 words, no caveats or source notes.
  // To add a bullet, add a rule to SUMMARY_RULES; order there is display order.
  const bullets = SUMMARY_RULES.map(rule => rule(f)).filter((b): b is string => !!b);

  return { stateLabel: ZONE_LABEL[L.zone], headline, bullets, zone: L.zone };
}

export type SummaryRule = (f: GapFacts) => string | null;

// ── 1. Latest hard data: the gap, one number ─────────────────────────────
const latestRule: SummaryRule = ({ latest: L, isRecordWide, isRecordNarrow }) => {
  const g = Math.round(Math.abs(L.gap));
  if (L.gap <= 0) return `Supply is now outgrowing demand, by ${g} points.`;
  if (isRecordWide) return `Demand is outpacing supply by a record ${g} points.`;
  if (isRecordNarrow) return `Demand leads supply by just ${g} points, the narrowest on record.`;
  return `Demand is outpacing supply by ${g} points.`;
};

// ── 2. What moved the gap vs the prior quarter ────────────────────────────
const changeRule: SummaryRule = ({ latest: L, prior: P }) => {
  if (!P) return null;
  const change = L.gap - P.gap;
  if (Math.abs(change) <= 2) return `The gap held steady from ${P.quarter}.`;
  const dDem = L.demand - P.demand;
  const dSup = L.supply - P.supply;
  const driver = Math.abs(dDem) >= Math.abs(dSup)
    ? `hyperscaler spending ${dDem >= 0 ? 'sped up' : 'slowed'}`
    : `chipmakers' supply growth ${dSup >= 0 ? 'picked up' : 'slowed'}`;
  return `The gap ${change > 0 ? 'widened' : 'narrowed'} because ${driver}.`;
};

// ── 3. Price check (TrendForce): does pricing agree with the gap? ─────────
const priceRule: SummaryRule = ({ price: pr, latest: L }) => {
  if (!pr || pr.lag > 2) return null;
  const amt = `${Math.round(Math.abs(pr.qoq))}%`;
  const run = pr.streak >= 2 ? `, ${ordinal(pr.streak)} straight ${pr.qoq > 0 ? 'rise' : 'drop'}` : '';
  let text: string;
  if (Math.abs(pr.qoq) < 2) text = 'Prices are flat, so they neither confirm nor contradict the gap.';
  else if (pr.qoq > 0) text = L.zone === 'act'
    ? `Prices haven't turned yet: contract prices still up ${amt}.`
    : `Prices agree: contract prices up ${amt}${run}.`;
  else text = L.zone === 'safe'
    ? `Prices disagree: contract prices down ${amt}. Worth watching.`
    : `Prices agree: contract prices down ${amt}${run}.`;
  return text;
};

// ── 4. Next quarter forecast vs "take action" ─────────────────────────────
const forecastRule: SummaryRule = ({ latest: L, next: N, actThresholdGap }) => {
  if (!N) {
    if (L.zone === 'act') return null;
    return `No forecast yet; take action if the gap drops below ~${Math.round(actThresholdGap)} points.`;
  }
  const head = `${N.quarter.split(' ')[0]} forecast:`;
  const nChange = N.gap - L.gap;
  if (N.zone === 'act') return `${head} gap narrows into take action.`;
  if (N.narrowing === 0) return `${head} gap widens to a new 1-year high.`;
  const dir = Math.abs(nChange) <= 2 ? 'holds steady'
    : nChange > 0 ? 'widens'
    : Math.abs(nChange) / Math.max(L.gap, 1) < 0.15 ? 'narrows slightly' : 'narrows';
  const status = N.narrowing <= 20 ? 'still well short of take action' : 'getting close to take action';
  return `${head} gap ${dir}, ${status}.`;
};

// -- 5. NAND tool sales: early hint of supply the line can't see yet ---------
// Commentary only (owner decision 2026-12-05): equipment spend is not in the
// supply line because it tracked prices worse in the backtest. Speaks up only
// on a material move (owner, 2026-12-06), in either direction, and points at
// the quarters when those tools turn into wafers. The lag can't be pinned from
// the data, so it is a window: 2 to 4 quarters after the tool sales quarter.
// +/-50% YoY fires in 2023 (down), Q1-Q3 2025 (up) and Q3 2026 (up) and stays
// quiet on the noisier -30% reads of Q4 2025 / Q1 2026.
export const EQUIP_MATERIAL_YOY = 50;  // |% YoY| at or above which tool sales are a material move
export const EQUIP_LAG_MIN = 2;        // quarters from tool sale to new wafer output, earliest
export const EQUIP_LAG_MAX = 4;        // ... latest

export interface EquipmentSignal {
  dir: 'up' | 'down';
  amount: string;   // "doubled", "up 52%", "down 54%"
  window: string;   // "Q1–Q3 2027" or "Q4 2026–Q2 2027"
}

export function equipmentSignal(quarter: string, yoyPct: number | null): EquipmentSignal | null {
  if (yoyPct == null || Math.abs(yoyPct) < EQUIP_MATERIAL_YOY) return null;
  const from = quarterAdd(quarter, EQUIP_LAG_MIN);
  const to = quarterAdd(quarter, EQUIP_LAG_MAX);
  const [fq, fy] = from.split(' ');
  const [tq, ty] = to.split(' ');
  const window = fy === ty ? `${fq}\u2013${tq} ${ty}` : `${from}\u2013${to}`;
  const y = yoyPct;
  const amount = y >= 90 && y < 110 ? 'doubled'
    : y >= 190 && y < 210 ? 'tripled'
    : y > 0 ? `up ${Math.round(y)}%` : `down ${Math.round(-y)}%`;
  return { dir: y > 0 ? 'up' : 'down', amount, window };
}

const equipmentRule: SummaryRule = ({ equipment: e }) => {
  if (!e) return null;
  const sig = equipmentSignal(e.quarter, e.yoyPct);
  if (!sig) return null;
  return sig.dir === 'up'
    ? `Supply warning: NAND tool sales ${sig.amount}; watch for more supply ${sig.window}.`
    : `Supply easing: NAND tool sales ${sig.amount}; less new supply ${sig.window}.`;
};

export const SUMMARY_RULES: SummaryRule[] = [latestRule, changeRule, priceRule, forecastRule, equipmentRule];

