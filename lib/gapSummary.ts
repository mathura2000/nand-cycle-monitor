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
  position: number;    // 5..95 on the meter (same scaling as the old GapBar)
  zone: Zone;
  isForecast: boolean;
  confidence: number | null;
}

export interface GapFacts {
  prior: GapPoint | null;
  latest: GapPoint;
  next: GapPoint | null;
  firstQuarter: string;     // first quarter with a gap reading
  isRecordWide: boolean;    // latest actual gap is the widest actual on record
  isRecordNarrow: boolean;
  actThresholdGap: number;  // gap (pts) at which the meter enters "act"
  safeThresholdGap: number; // gap (pts) at which the meter enters "safe"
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

export function zoneFor(position: number): Zone {
  if (position > 66) return 'safe';
  if (position > 33) return 'monitor';
  return 'act';
}

export const ZONE_LABEL: Record<Zone, string> = {
  safe: 'Demand absorbing supply · safe',
  monitor: 'Balanced · monitor',
  act: 'Supply pressure building · act',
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
  forecastMeta: Record<string, { confidence: number }>,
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

  // Min-max scaling over every quarter (actual + forecast), identical to the
  // meter, so the card and the bar can never disagree.
  const all = qs.map(q => gaps[q]);
  const min = Math.min(...all);
  const max = Math.max(...all);
  const range = max - min || 1;
  const toPos = (g: number) => Math.round(5 + ((g - min) / range) * 90);
  // Inverse: the gap at which position crosses 33 / 66.
  const posToGap = (p: number) => min + ((p - 5) / 90) * range;

  const point = (q: string): GapPoint | null => {
    if (gaps[q] == null) return null;
    const supply = supplyByQuarter[q]!;
    const demand = demandByQuarter[q]!;
    const position = toPos(gaps[q]);
    const isForecast = !!forecastMeta[q];
    return {
      quarter: q, demand: r1(demand), supply: r1(supply), gap: r1(gaps[q]),
      position, zone: zoneFor(position), isForecast,
      confidence: isForecast ? forecastMeta[q].confidence : null,
    };
  };

  const latestKey = quarterSortKey(latestActual);
  const actualQs = qs.filter(q => !forecastMeta[q] && quarterSortKey(q) <= latestKey);
  const priorQ = actualQs.filter(q => quarterSortKey(q) < latestKey).at(-1) ?? null;
  // Only the quarter immediately after the latest actual, and only if it is a forecast.
  const nextCandidate = quarterAdd(latestActual, 1);
  const nextQ = forecastMeta[nextCandidate] && gaps[nextCandidate] != null ? nextCandidate : null;
  const actualGaps = actualQs.map(q => gaps[q]);

  return {
    price: latestPrice(priceByQuarter, latestActual),
    prior: priorQ ? point(priorQ) : null,
    latest: point(latestActual)!,
    next: nextQ ? point(nextQ) : null,
    firstQuarter: qs[0],
    isRecordWide: gaps[latestActual] >= Math.max(...actualGaps),
    isRecordNarrow: gaps[latestActual] <= Math.min(...actualGaps),
    actThresholdGap: r1(posToGap(33)),
    safeThresholdGap: r1(posToGap(66)),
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

export function rulesGapSummary(f: GapFacts): GapSummary {
  const { latest: L, prior: P, next: N } = f;
  const change = P ? L.gap - P.gap : 0;
  const widening = change > 2;
  const narrowing = change < -2;

  // ── Headline: zone × direction ──────────────────────────────────────────
  let headline: string;
  if (L.zone === 'safe') {
    headline = widening
      ? (f.isRecordWide ? 'Demand pulls further ahead of supply, to the widest gap on record'
                        : 'Demand pulls further ahead of supply')
      : narrowing ? 'Demand still well ahead of supply, but the lead is shrinking'
      : 'Demand holding a wide lead over supply';
  } else if (L.zone === 'monitor') {
    headline = narrowing ? "Demand's lead over supply is shrinking"
      : widening ? "Demand's lead over supply is rebuilding"
      : 'Demand ahead of supply, but the lead is middling by this cycle\'s standards';
  } else {
    // "act" is relative to this cycle's range, not demand < supply, so say "narrow", never "caught up".
    headline = f.isRecordNarrow ? "Demand's lead over supply is the thinnest on record"
      : narrowing ? 'Supply is closing in on demand, and the gap is still shrinking'
      : widening ? 'Gap is thin by this cycle\'s standards, though starting to reopen'
      : 'Gap between demand and supply is thin by this cycle\'s standards';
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
      ? `Prices haven't turned yet: ${moved}. The narrow gap isn't showing up in pricing so far.`
      : `Prices back this up: ${moved}.`;
    else line = L.zone === 'safe'
      ? `Prices disagree: ${moved}, despite the wide gap. Worth watching.`
      : `Prices agree: ${moved}.`;
    bullets.push(line);
  }

  // ── 4. Next quarter projection + distance to "act" ──────────────────────
  if (N) {
    const nChange = N.gap - L.gap;
    const nDir = Math.abs(nChange) <= 2 ? 'stay about the same' : nChange > 0 ? `widen to about ${pts(N.gap)}` : `narrow to about ${pts(N.gap)}`;
    const conf = confidenceWord(N.confidence);
    const toAct = N.gap - f.actThresholdGap;
    const tail = N.zone === 'act'
      ? 'That would put the meter in the act zone.'
      : `It would need to shrink another ${pts(toAct)} to reach act.`;
    bullets.push(
      `${N.quarter} forecast (${conf}): the gap would ${nDir} (demand ${pct(N.demand)}, supply ${pct(N.supply)}). ${tail}`,
    );
  } else {
    const toAct = L.gap - f.actThresholdGap;
    if (L.zone !== 'act') bullets.push(`There's no forecast for next quarter yet. The gap would need to shrink by ${pts(toAct)} before the meter reads act.`);
  }

  return { stateLabel: ZONE_LABEL[L.zone], headline, bullets, zone: L.zone };
}
