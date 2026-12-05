// lib/supply.ts
//
// Leading supply composite. Extracted from app/api/sheets/route.ts so it can be
// executed directly against live rows when comparing against signal_snapshot.
//
// Methodology (Session 23 decisions, `methodology` table, C1 = correctness only):
//   #1 Winsorize per vendor THEN average. v13 set the ±60 band as a per-vendor
//      outlier guard; the old code clipped the cohort average instead, which pinned
//      the index at its arithmetic maximum. 60/40 and ±60 are unchanged.
//   #2 Fixed vendor cohort (HXSCL, MU, SNDK, SSNLF) from the quarter each enters
//      the universe. A missing value carries the vendor's last known value forward;
//      it never contributes 0 and the vendor is never silently dropped.
//   #3 The supply index history rebases outright. No dual display series.
//
// The node leg (1–5 ordinal) is deliberately untouched here: replacing it is C2.

import { quarterSortKey } from './quarter';

export const SUPPLY_COHORT = ['HXSCL', 'MU', 'SNDK', 'SSNLF'] as const;
export const CAPEX_CLIP = 60;
export const NODE_WEIGHT = 0.6;
export const CAPEX_WEIGHT = 0.4;

type Row = Record<string, unknown>;

// node score (1-5) → equivalent % via breakpoint interpolation
// 1=-20, 2=-5, 3=0, 4=15, 5=35
export function nodeScoreToPercent(score: number): number {
  const map: Record<number, number> = { 1: -20, 2: -5, 3: 0, 4: 15, 5: 35 };
  const lo = Math.floor(score);
  const hi = Math.ceil(score);
  if (lo === hi) return map[lo] ?? 0;
  return (map[lo] ?? 0) + ((map[hi] ?? 0) - (map[lo] ?? 0)) * (score - lo);
}

export function winsorize(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

const present = (v: unknown) => v != null && v !== '';

export type VendorSupply = {
  ticker: string;
  node: number | null;
  capex: number | null;
  /** Quarters since the capex value was reported (0 = reported this quarter). */
  capexCarriedQuarters: number;
  nodeCarriedQuarters: number;
  contribution: number | null;
};

export type SupplyQuarter = {
  leading: number | null;
  trailing: number | null;
  vendors: VendorSupply[];
};

/** Latest non-empty value of `field` at or before quarter `q`, with how far back it sat. */
function lastKnown(rows: Row[], field: string, qKey: number): { value: number; age: number } | null {
  for (let i = rows.length - 1; i >= 0; i--) {
    const k = quarterSortKey(rows[i].quarter as string);
    if (k > qKey) continue;
    if (present(rows[i][field])) return { value: Number(rows[i][field]), age: qKey - k };
  }
  return null;
}

/**
 * Leading = mean over the fixed cohort of
 *   0.6 × nodeScoreToPercent(node_i) + 0.4 × winsorize(capex_pct_i, ±60)
 * Trailing = avg bit_growth_pct across vendors reporting it (unchanged).
 *
 * `signals` decides which quarters are computed. `history` supplies the rows that
 * carry-forward may draw on; pass actuals + forecasts together so a forecast quarter
 * can carry an actual value forward.
 */
export function computeSupplyByQuarter(signals: Row[], history: Row[] = signals): Record<string, SupplyQuarter> {
  const vendors = signals.filter(r => r.type === 'vendor');
  const quarters = [...new Set(vendors.map(r => r.quarter as string))];

  const historyByTicker: Record<string, Row[]> = {};
  for (const t of SUPPLY_COHORT) {
    historyByTicker[t] = history
      .filter(r => r.type === 'vendor' && r.ticker === t)
      .sort((a, b) => quarterSortKey(a.quarter as string) - quarterSortKey(b.quarter as string));
  }

  const result: Record<string, SupplyQuarter> = {};

  for (const q of quarters) {
    const qKey = quarterSortKey(q);
    const breakdown: VendorSupply[] = [];

    for (const t of SUPPLY_COHORT) {
      const rows = historyByTicker[t];
      // Cohort membership starts at the vendor's first row in the universe.
      if (rows.length === 0 || quarterSortKey(rows[0].quarter as string) > qKey) continue;
      const node = lastKnown(rows, 'node_transition_score', qKey);
      const capex = lastKnown(rows, 'capex_pct', qKey);
      const contribution =
        node && capex
          ? NODE_WEIGHT * nodeScoreToPercent(node.value) +
            CAPEX_WEIGHT * winsorize(capex.value, -CAPEX_CLIP, CAPEX_CLIP)
          : null;
      breakdown.push({
        ticker: t,
        node: node?.value ?? null,
        capex: capex?.value ?? null,
        nodeCarriedQuarters: node?.age ?? 0,
        capexCarriedQuarters: capex?.age ?? 0,
        contribution,
      });
    }

    const contribs = breakdown.map(v => v.contribution).filter((c): c is number => c != null);
    const leading = contribs.length > 0
      ? Math.round((contribs.reduce((s, c) => s + c, 0) / contribs.length) * 10) / 10
      : null;

    const bitRows = vendors.filter(r => r.quarter === q && present(r.bit_growth_pct));
    const trailing = bitRows.length > 0
      ? Math.round((bitRows.reduce((s, r) => s + Number(r.bit_growth_pct), 0) / bitRows.length) * 10) / 10
      : null;

    result[q] = { leading, trailing, vendors: breakdown };
  }

  return result;
}
