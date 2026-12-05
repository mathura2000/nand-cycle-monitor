// scripts/compare-supply.ts
//
// Before/after harness for supply-composite changes (C1, later C2).
// Runs the compute functions from a given git ref of app/api/sheets/route.ts
// (extracted verbatim, the same way signal_snapshot was produced) against live
// rows, so the comparison is against what the endpoint actually returns.
//
// Usage:
//   npx tsx scripts/compare-supply.ts <rows.json> [--ref=<git ref>] [--drop=<ticker> [--drop-quarter=<quarter>]]
//
// rows.json: array of
//   [ticker, type, quarter, is_forecast, capex_pct, capex_actual_usd,
//    node_transition_score, bit_growth_pct, inventory_days, asp_change_pct,
//    node_layer_count?, node_layer_yoy_pct?]
// e.g. from: SELECT json_agg(json_build_array(...) ORDER BY quarter_sort_key(quarter), ticker) FROM signals;
//
// Prints JSON: { quarter: { supply_index, demand_index, gap, leading } }.

import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import ts from 'typescript';
import { quarterAdd, sortQuarters, quarterSortKey } from '../lib/quarter';

const args = process.argv.slice(2);
const rowsPath = args.find(a => !a.startsWith('--'));
if (!rowsPath) { console.error('rows.json required'); process.exit(1); }
const ref = args.find(a => a.startsWith('--ref='))?.slice(6);
const removeTicker = args.find(a => a.startsWith('--drop='))?.slice(7);
const dropQuarter = args.find(a => a.startsWith('--drop-quarter='))?.slice(15);

const COLS = ['ticker', 'type', 'quarter', 'is_forecast', 'capex_pct', 'capex_actual_usd',
  'node_transition_score', 'bit_growth_pct', 'inventory_days', 'asp_change_pct',
  'node_layer_count', 'node_layer_yoy_pct'];
type Row = Record<string, unknown>;
let rows: Row[] = (JSON.parse(fs.readFileSync(rowsPath, 'utf-8')) as unknown[][])
  .map(a => Object.fromEntries(COLS.map((c, i) => [c, a[i]])));
if (removeTicker) {
  rows = rows.filter(r => !(r.ticker === removeTicker && (!dropQuarter || r.quarter === dropQuarter)));
}

const repo = path.resolve(__dirname, '..');
const routeSrc = ref
  ? execSync(`git show ${ref}:app/api/sheets/route.ts`, { cwd: repo }).toString()
  : fs.readFileSync(path.join(repo, 'app/api/sheets/route.ts'), 'utf-8');
const supplySrc = (() => {
  try {
    return ref
      ? execSync(`git show ${ref}:lib/supply.ts`, { cwd: repo, stdio: ['ignore', 'pipe', 'ignore'] }).toString()
      : fs.readFileSync(path.join(repo, 'lib/supply.ts'), 'utf-8');
  } catch { return ''; }
})();

// Compute functions sit between the parseTab helper and the GET handler.
const start = routeSrc.indexOf('// ── Composite signal computation');
const end = routeSrc.indexOf('// GET');
if (start < 0 || end < 0) throw new Error('could not locate compute block in route.ts');
let block = routeSrc.slice(start, end);
if (supplySrc) {
  block = supplySrc.replace(/^import .*$/gm, '').replace(/^export /gm, '') + '\n' + block;
}
const js = ts.transpileModule(block + `
;return { computeSupplyByQuarter, computeSupplyIndexByQuarter, computeDemandIndexByQuarter, computeForecastDemandIndex };`,
  { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None } }).outputText;
const fns = new Function('quarterAdd', 'sortQuarters', 'quarterSortKey', js)(quarterAdd, sortQuarters, quarterSortKey);

// Mirror the GET handler's pipeline (app/api/sheets/route.ts, action=data).
const signals = rows.filter(r => r.is_forecast !== true);
const forecastSignals = rows.filter(r => r.is_forecast === true);
const quarters = sortQuarters([...new Set(signals.map(r => r.quarter as string))]);
const forecastQuarters = sortQuarters([...new Set(forecastSignals.map(r => r.quarter as string))]);

const supply = fns.computeSupplyByQuarter(signals, signals);
const supplyIndex = fns.computeSupplyIndexByQuarter(supply, quarters);
const demandIndex = fns.computeDemandIndexByQuarter(signals, quarters);
const fSupply = fns.computeSupplyByQuarter(forecastSignals, [...signals, ...forecastSignals]);
const fSupplyIndex = fns.computeSupplyIndexByQuarter(fSupply, forecastQuarters, supply['Q2 2024']?.leading ?? undefined);
const baseActuals: Record<string, number> = {};
for (const t of ['AMZN', 'GOOG', 'META', 'MSFT']) {
  const b = rows.find(r => r.ticker === t && r.quarter === 'Q2 2024');
  if (b?.capex_actual_usd) baseActuals[t] = Number(b.capex_actual_usd);
}
const fDemandIndex = fns.computeForecastDemandIndex(signals, forecastSignals, baseActuals, forecastQuarters);

const out: Record<string, unknown> = {};
for (const q of [...quarters, ...forecastQuarters]) {
  const isF = forecastQuarters.includes(q);
  const s = isF ? fSupplyIndex[q] : supplyIndex[q];
  const d = isF ? fDemandIndex[q] : demandIndex[q];
  const lead = isF ? fSupply[q]?.leading : supply[q]?.leading;
  out[q] = {
    forecast: isF,
    leading: lead ?? null,
    supply_index: s ?? null,
    demand_index: d ?? null,
    gap: s != null && d != null ? Math.round((s - d) * 10) / 10 : null,
  };
}
console.log(JSON.stringify(out, null, 1));
