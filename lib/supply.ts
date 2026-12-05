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
//   #5 (C2) Node leg = YoY % change in each vendor's leading-node layer count in
//      volume production (`node_layer_yoy_pct`), replacing the 1–5 ordinal, which
//      had ratcheted to 5 for every vendor while measured layer growth was 0.
//      Read it as LEADING (decision #6): a mass-production announcement precedes
//      majority-of-bits by roughly 4–8 quarters. If a vendor has no layer value
//      at all, the ordinal is used as a fallback so a missing column can't zero
//      the leg; `nodeSource` reports which one was used.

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
  nodeSource: 'layer_yoy' | 'ordinal' | null;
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
 *   0.6 × node_layer_yoy_pct_i + 0.4 × winsorize(capex_pct_i, ±60)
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
      const layer = lastKnown(rows, 'node_layer_yoy_pct', qKey);
      const ordinal = layer ? null : lastKnown(rows, 'node_transition_score', qKey);
      const node = layer ?? ordinal;
      const nodePct = layer ? layer.value : ordinal ? nodeScoreToPercent(ordinal.value) : null;
      const capex = lastKnown(rows, 'capex_pct', qKey);
      const contribution =
        nodePct != null && capex
          ? NODE_WEIGHT * nodePct +
            CAPEX_WEIGHT * winsorize(capex.value, -CAPEX_CLIP, CAPEX_CLIP)
          : null;
      breakdown.push({
        ticker: t,
        node: node?.value ?? null,
        nodeSource: layer ? 'layer_yoy' : ordinal ? 'ordinal' : null,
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
