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
const pts = (v: number) => `${Math.round(Math.abs(v))} points`;
const pct = (v: number) => `${v >= 0 ? '+' : ''}${Math.round(v)}%`;
// "grew 105%" / "fell 5%" / "was flat"
const grew = (v: number) => Math.round(v) === 0 ? 'was flat' : v > 0 ? `grew ${Math.round(v)}%` : `fell ${Math.round(-v)}%`;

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

const VENDOR_NAMES: Record<string, string> = { HXSCL: 'SK Hynix', MU: 'Micron', SNDK: 'SanDisk', SSNLF: 'Samsung' };
const listWords = (xs: string[]) =>
  xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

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

export function rulesGapSummary(f: GapFacts): GapSummary {
  const { latest: L, prior: P, next: N } = f;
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

  const bullets: string[] = [];

  // ── 1. Latest hard data ─────────────────────────────────────────────────
  const record = f.isRecordWide ? `, the widest since tracking began in ${f.firstQuarter}`
    : f.isRecordNarrow ? `, the narrowest since tracking began in ${f.firstQuarter}` : '';
  bullets.push(
    `In ${L.quarter} (latest reported), hyperscaler spending ${grew(L.demand)} year on year and chipmakers' leading supply ${grew(L.supply)}: a gap of ${pts(L.gap)}${record}.`,
  );

  // ── 2. What changed vs prior quarter, and which side drove it ───────────
  if (P) {
    const dDem = L.demand - P.demand;
    const dSup = L.supply - P.supply;
    const demandDrove = Math.abs(dDem) >= Math.abs(dSup);
    const driver = demandDrove
      ? `demand ${dDem >= 0 ? 'sped up' : 'slowed'} (${pct(P.demand)} to ${pct(L.demand)})`
      : `supply ${dSup >= 0 ? 'sped up' : 'slowed'} (${pct(P.supply)} to ${pct(L.supply)})`;
    const otherDelta = demandDrove ? dSup : dDem;
    const otherSide = demandDrove ? 'supply growth' : 'demand growth';
    const other = Math.abs(otherDelta) < 2 ? `${otherSide} barely moved`
      : `${otherSide} ${otherDelta > 0 ? 'picked up' : 'slowed'} by ${pts(otherDelta)}`;
    if (Math.abs(change) <= 2) {
      const both = Math.abs(dDem) < 2 && Math.abs(dSup) < 2 ? 'neither side moved much'
        : dDem > 0 && dSup > 0 ? 'demand and supply both sped up by about the same amount'
        : dDem < 0 && dSup < 0 ? 'demand and supply both slowed by about the same amount'
        : 'small moves on each side cancelled out';
      bullets.push(`The gap held about steady from ${P.quarter}, because ${both}.`);
    } else {
      const dir = change > 0 ? `widened by ${pts(change)}` : `narrowed by ${pts(change)}`;
      bullets.push(`The gap ${dir} from ${P.quarter}. Mostly that's because ${driver}, while ${other}.`);
    }
  }

  // ── 3. Price check (TrendForce): does pricing agree with the gap? ───────
  const pr = f.price;
  if (pr && pr.lag <= 2) {
    const when = pr.lag > 0 ? `in ${pr.quarter} (latest available; some TrendForce figures are estimates)` : `in ${pr.quarter}`;
    const run = pr.streak >= 2 ? `, the ${ordinal(pr.streak)} straight quarterly ${pr.qoq > 0 ? 'rise' : 'drop'}` : '';
    const moved = `TrendForce has NAND contract prices ${pr.qoq > 0 ? 'up' : 'down'} ${Math.round(Math.abs(pr.qoq))}% ${when}${run}`;
    let line: string;
    if (Math.abs(pr.qoq) < 2) line = `TrendForce has contract prices roughly flat ${when}, so pricing neither confirms nor contradicts the gap.`;
    else if (pr.qoq > 0) line = L.zone === 'act'
      ? `Prices haven't turned yet: ${moved}. The narrowing isn't showing up in pricing so far.`
      : `Prices back this up: ${moved}.`;
    else line = L.zone === 'safe'
      ? `Prices disagree: ${moved}, even though the gap is holding up. Worth watching.`
      : `Prices agree: ${moved}.`;
    bullets.push(line);
  }

  // ── 4. Next quarter projection + distance to "take action"────────────────────
  if (N) {
    const nChange = N.gap - L.gap;
    const nDir = Math.abs(nChange) <= 2 ? 'stay about the same' : nChange > 0 ? `widen to about ${pts(N.gap)}` : `narrow to about ${pts(N.gap)}`;
    const conf = confidenceWord(N.confidence);
    const tail = N.zone === 'act'
      ? `That would be ${Math.round(N.narrowing)}% below its 1-year high, in the take-action zone.`
      : N.narrowing === 0 ? 'That would be a new 1-year high.'
      : `That would be ${Math.round(N.narrowing)}% below its 1-year high (${N.peakQuarter}); take action starts at ${ACT_MIN_NARROWING}%.`;
    const carried = N.carriedCapex.map(t => VENDOR_NAMES[t] ?? t);
    const carriedNote = carried.length === 0 ? ''
      : ` Supply repeats the last reported capex for ${listWords(carried)}, which ${carried.length === 1 ? 'has' : 'have'} no guidance for this quarter yet.`;
    bullets.push(
      `${N.quarter} forecast (${conf}): the gap would ${nDir} (demand ${pct(N.demand)}, supply ${pct(N.supply)}). ${tail}${carriedNote}`,
    );
  } else {
    if (L.zone !== 'act') bullets.push(`There's no forecast for next quarter yet. The meter reads take action if the gap falls below about ${pts(f.actThresholdGap)}, ${ACT_MIN_NARROWING}% under its 1-year high of ${pts(L.peakGap)}.`);
  }

  return { stateLabel: ZONE_LABEL[L.zone], headline, bullets, zone: L.zone };
}
