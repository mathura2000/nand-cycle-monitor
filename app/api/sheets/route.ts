// app/api/sheets/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { supabase } from '@/lib/supabase';
import { quarterAdd, quarterSortKey, sortQuarters } from '@/lib/quarter';
import { computeSupplyByQuarter, type SupplyQuarter } from '@/lib/supply';

const SHEET_ID = '1RFYBmGqCeoG0RwcsXZ5HHrCFqa3ViN-J26g-sAAQEDc';

function getSheets() {
  // In production (Vercel): use GOOGLE_CREDENTIALS_JSON env var
  // In development: fall back to credentials.json file
  let auth;

  if (process.env.GOOGLE_CREDENTIALS_JSON) {
    const creds = JSON.parse(process.env.GOOGLE_CREDENTIALS_JSON);
    auth = new google.auth.GoogleAuth({
      credentials: creds,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
  } else {
    // Local dev — walk up from cwd to find credentials.json (handles git worktrees)
    const path = require('path');
    const fs = require('fs');
    let dir = process.cwd();
    while (dir !== path.dirname(dir)) {
      if (fs.existsSync(path.join(dir, 'credentials.json'))) break;
      dir = path.dirname(dir);
    }
    auth = new google.auth.GoogleAuth({
      keyFile: path.join(dir, 'credentials.json'),
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
  }

  return google.sheets({ version: 'v4', auth });
}

function parseTab(rows: string[][]): Record<string, string>[] {
  if (rows.length < 2) return [];
  const headers = rows[0];
  return rows.slice(1).map(row => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h] = row[i] ?? ''; });
    return obj;
  });
}

// ── Composite signal computation ───────────────────────────────────────────

type SigRow = Record<string, unknown> & { quarter?: string; extracted_at?: string };

// Leading supply composite lives in lib/supply.ts (per-vendor winsorize, fixed
// cohort with carry-forward). Leading = 60% node score (as %) + 40% capex_pct.

function computeDemandByQuarter(signals: SigRow[]): Record<string, number | null> {
  const hyperscalers = signals.filter(r => r.type === 'hyperscaler');
  const quarters = [...new Set(hyperscalers.map(r => r.quarter as string))];
  const result: Record<string, number | null> = {};

  for (const q of quarters) {
    const qRows = hyperscalers.filter(r => r.quarter === q && r.capex_pct != null && r.capex_pct !== '');
    if (qRows.length === 0) { result[q] = null; continue; }
    const avg = qRows.reduce((s, r) => s + Number(r.capex_pct), 0) / qRows.length;
    result[q] = Math.round(avg * 10) / 10;
  }

  return result;
}

// Forecast demand growth on the same basis as actual quarters (computeDemandByQuarter):
// the simple mean of the four hyperscalers' capex YoY%. Before S25b the page derived it
// from the demand index ratio, which reads ~3 pts higher on the same rows (Q4 2026:
// 94.9 vs 92.2) and put a method seam at the actual/forecast boundary of the meter.
// Unguided placeholders carry the ticker's latest earlier YoY (decision "Option A").
function computeForecastDemandYoY(
  actualSignals: SigRow[],
  forecastSignals: SigRow[],
  forecastQuarters: string[]
): Record<string, number | null> {
  const result: Record<string, number | null> = {};
  const all = [...actualSignals, ...forecastSignals];
  for (const fq of forecastQuarters) {
    const vals: number[] = [];
    for (const row of forecastSignals.filter(r => r.type === 'hyperscaler' && r.quarter === fq)) {
      let yoy = row.capex_pct;
      if (yoy == null || yoy === '') {
        yoy = all
          .filter(r => r.ticker === row.ticker && r.capex_pct != null && r.capex_pct !== ''
            && quarterSortKey(r.quarter as string) < quarterSortKey(fq))
          .sort((a, b) => quarterSortKey(b.quarter as string) - quarterSortKey(a.quarter as string))[0]?.capex_pct;
      }
      if (yoy != null && yoy !== '') vals.push(Number(yoy));
    }
    result[fq] = vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null;
  }
  return result;
}

function computeStorageByQuarter(signals: SigRow[]): Record<string, number | null> {
  const hyperscalers = signals.filter(r => r.type === 'hyperscaler');
  const quarters = [...new Set(hyperscalers.map(r => r.quarter as string))];
  const result: Record<string, number | null> = {};
  for (const q of quarters) {
    const rows = hyperscalers.filter(r => r.quarter === q && r.storage_score != null && r.storage_score !== '');
    if (rows.length === 0) { result[q] = null; continue; }
    const avg = rows.reduce((s, r) => s + Number(r.storage_score), 0) / rows.length;
    result[q] = Math.round(avg * 100) / 100;
  }
  return result;
}

function computeUrgencyByQuarter(signals: SigRow[]): Record<string, number | null> {
  const hyperscalers = signals.filter(r => r.type === 'hyperscaler');
  const quarters = [...new Set(hyperscalers.map(r => r.quarter as string))];
  const result: Record<string, number | null> = {};
  for (const q of quarters) {
    const rows = hyperscalers.filter(r => r.quarter === q && r.mgmt_tone_score != null && r.mgmt_tone_score !== '');
    if (rows.length === 0) { result[q] = null; continue; }
    const avg = rows.reduce((s, r) => s + Number(r.mgmt_tone_score), 0) / rows.length;
    result[q] = Math.round(avg * 100) / 100;
  }
  return result;
}

function computeDemandIndexByQuarter(signals: SigRow[], quarters: string[]): Record<string, number | null> {
  const hyperscalers = signals.filter(r => r.type === 'hyperscaler');
  const baseActuals: Record<string, number> = {};
  for (const ticker of ['AMZN', 'GOOG', 'META', 'MSFT']) {
    const base = hyperscalers.find(s => s.ticker === ticker && s.quarter === 'Q2 2024');
    if (base?.capex_actual_usd) baseActuals[ticker] = Number(base.capex_actual_usd);
  }
  const result: Record<string, number | null> = {};
  for (const q of quarters) {
    const rows = hyperscalers.filter(s =>
      s.quarter === q && s.capex_actual_usd && baseActuals[s.ticker as string]
    );
    if (rows.length === 0) { result[q] = null; continue; }
    const avgIndex = rows.reduce((sum, r) =>
      sum + (Number(r.capex_actual_usd) / baseActuals[r.ticker as string]) * 100, 0) / rows.length;
    result[q] = Math.round(avgIndex * 10) / 10;
  }
  return result;
}

// Indexes the pre-computed leading supply value relative to Q2 2024.
// Returns (value - Q2_2024_value) for each quarter, so Q2 2024 = 0.
function computeSupplyIndexByQuarter(
  supplyByQuarter: Record<string, SupplyQuarter>,
  quarters: string[],
  base?: number
): Record<string, number | null> {
  const baseVal = base ?? supplyByQuarter['Q2 2024']?.leading;
  if (baseVal == null) return {};
  const result: Record<string, number | null> = {};
  for (const q of quarters) {
    const v = supplyByQuarter[q]?.leading;
    result[q] = v != null ? Math.round((v - baseVal) * 10) / 10 : null;
  }
  return result;
}

// For forecast quarters: extrapolate demand index from same-quarter-prior-year actuals + forecast capex_pct (YoY%).
// Q2 2026 extrapolates from Q2 2025 actuals; Q3 2026 extrapolates from Q3 2025 actuals.
function computeForecastDemandIndex(
  actualSignals: SigRow[],
  forecastSignals: SigRow[],
  baseActuals: Record<string, number>,
  forecastQuarters: string[]
): Record<string, number | null> {
  const result: Record<string, number | null> = {};

  for (const fq of forecastQuarters) {
    const priorQ = quarterAdd(fq, -4); // same quarter, prior year
    const forecastHypers = forecastSignals.filter(r => r.type === 'hyperscaler' && r.quarter === fq);
    const tickers = forecastHypers.map(r => r.ticker as string);
    const indices: number[] = [];

    for (const ticker of tickers) {
      const base = baseActuals[ticker];
      if (!base) continue;
      const priorRow = actualSignals.find(r => r.ticker === ticker && r.quarter === priorQ && r.capex_actual_usd);
      const fRow = forecastHypers.find(r => r.ticker === ticker);
      if (!priorRow || !fRow) continue;
      // Read-time carry-forward (same rule as supply, decision "Option A"): an
      // unguided placeholder repeats the ticker's latest earlier YoY, forecast
      // or actual. Nothing is written back; the placeholder's low confidence
      // (0.25 default) widens the cone instead.
      let yoyRaw = fRow.capex_pct;
      if (yoyRaw == null || yoyRaw === '') {
        const earlier = [...actualSignals, ...forecastSignals]
          .filter(r => r.ticker === ticker && r.capex_pct != null && r.capex_pct !== ''
            && quarterSortKey(r.quarter as string) < quarterSortKey(fq))
          .sort((a, b) => quarterSortKey(b.quarter as string) - quarterSortKey(a.quarter as string));
        yoyRaw = earlier[0]?.capex_pct;
      }
      if (yoyRaw == null || yoyRaw === '') continue;
      const priorUsd = Number(priorRow.capex_actual_usd);
      const yoyPct = Number(yoyRaw);
      const estUsd = priorUsd * (1 + yoyPct / 100);
      indices.push((estUsd / base) * 100);
    }

    result[fq] = indices.length > 0 ? Math.round((indices.reduce((a, b) => a + b, 0) / indices.length) * 10) / 10 : null;
  }
  return result;
}

function computeInventoryByQuarter(signals: SigRow[]): Record<string, number | null> {
  const vendors = signals.filter(r => r.type === 'vendor');
  const quarters = [...new Set(vendors.map(r => r.quarter as string))];
  const result: Record<string, number | null> = {};

  for (const q of quarters) {
    const rows = vendors.filter(r => r.quarter === q && r.inventory_days != null && r.inventory_days !== '');
    if (rows.length === 0) { result[q] = null; continue; }
    const avg = rows.reduce((s, r) => s + Number(r.inventory_days), 0) / rows.length;
    result[q] = Math.round(avg * 10) / 10;
  }

  return result;
}

// GET — read a tab, or action=data for pre-processed page data
// ── NAND tool sales (Lam + AMAT + TEL) ─────────────────────────────────────
// Commentary only: shown in the gap card and chart tooltip, never in the
// supply line or meter (owner decision 2026-12-05 after the Formula A backtest).
type EquipmentRow = { vendor: string; quarter: string; nand_musd: number | string | null };
interface EquipmentPoint {
  totalMusd: number;        // all vendors reporting this quarter, USD millions
  vendors: string[];
  yoyPct: number | null;    // vs the same quarter a year earlier, like-for-like vendors only
}
function computeEquipmentByQuarter(rows: EquipmentRow[]): Record<string, EquipmentPoint> {
  const byQ: Record<string, Record<string, number>> = {};
  for (const r of rows) {
    if (r.nand_musd == null) continue;
    (byQ[r.quarter] ??= {})[r.vendor] = Number(r.nand_musd);
  }
  const out: Record<string, EquipmentPoint> = {};
  for (const [q, vs] of Object.entries(byQ)) {
    const [qn, y] = q.split(' ');
    const prev = byQ[`${qn} ${Number(y) - 1}`];
    const common = prev ? Object.keys(vs).filter(v => prev[v] != null) : [];
    const now = common.reduce((a, v) => a + vs[v], 0);
    const then = common.reduce((a, v) => a + prev![v], 0);
    out[q] = {
      totalMusd: Math.round(Object.values(vs).reduce((a, b) => a + b, 0)),
      vendors: Object.keys(vs).sort(),
      yoyPct: then > 0 ? Math.round((now / then - 1) * 1000) / 10 : null,
    };
  }
  return out;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get('action');

  // Structured data endpoint used by page components — reads from Supabase
  if (action === 'data') {
    try {
      const [{ data: signalsRows }, { data: forecastRows }, { data: configRows }, { data: pricingRows }, { data: equipmentRows }] = await Promise.all([
        supabase.from('signals').select('*').or('is_forecast.is.null,is_forecast.eq.false').order('quarter', { ascending: true }),
        supabase.from('signals').select('*').eq('is_forecast', true).order('quarter', { ascending: true }),
        supabase.from('config').select('ticker, quarter, company, type, default_url, notes'),
        supabase.from('pricing').select('quarter, nand_price_qoq_pct'),
        supabase.from('equipment_spend').select('vendor, quarter, nand_musd'),
      ]);

      type CfgRow = Record<string, unknown> & { ticker?: string; quarter?: string; company?: string; type?: string; default_url?: string; notes?: string };

      const signals = ((signalsRows ?? []) as SigRow[]).map(r => ({
        ...r,
        ingested_at: (r.extracted_at as string) ?? '',
      }));

      const config = ((configRows ?? []) as CfgRow[]).map(r => ({
        ticker: r.ticker ?? '',
        quarter: r.quarter ?? '',
        company: r.company ?? '',
        type: r.type ?? '',
        default_url: r.default_url ?? '',
      }));

      const narratives: Record<string, string> = {};
      const narrativesMom: Record<string, string> = {};
      const narrativesForecast: Record<string, string> = {};
      const narrativesForecastMom: Record<string, string> = {};
      for (const r of (configRows ?? []) as CfgRow[]) {
        if (r.ticker === 'SIGNAL' && r.quarter && r.notes) narratives[r.quarter] = r.notes;
        if (r.ticker === 'SIGNAL_MOM' && r.type === 'narrative_mom' && r.quarter && r.notes) narrativesMom[r.quarter] = r.notes;
        if (r.ticker === 'SIGNAL_FORECAST' && r.type === 'narrative_forecast' && r.quarter && r.notes) narrativesForecast[r.quarter] = r.notes;
        if (r.ticker === 'SIGNAL_FORECAST_MOM' && r.type === 'narrative_forecast_mom' && r.quarter && r.notes) narrativesForecastMom[r.quarter] = r.notes;
      }

      const quarters = sortQuarters([...new Set(signals.map(r => r.quarter as string).filter(Boolean))]);
      const latestQuarter = quarters.at(-1) ?? '';

      const latestRows = signals.filter(r => r.quarter === latestQuarter);
      const sourcesCount = latestRows.length;
      const totalSources = 8;

      const dates = latestRows.map(r => r.ingested_at as string).filter(Boolean);
      dates.sort();
      const lastIngested = dates.at(-1) ?? '';

      const supplyByQuarter = computeSupplyByQuarter(signals);
      const supplyIndexByQuarter = computeSupplyIndexByQuarter(supplyByQuarter, quarters);
      const demandByQuarter = computeDemandByQuarter(signals);
      const demandIndexByQuarter = computeDemandIndexByQuarter(signals, quarters);
      const inventoryByQuarter = computeInventoryByQuarter(signals);
      const storageByQuarter = computeStorageByQuarter(signals);
      const urgencyByQuarter = computeUrgencyByQuarter(signals);

      // Forecast indexes
      const forecastSignals = ((forecastRows ?? []) as SigRow[]);
      const forecastQuarters = sortQuarters([...new Set(forecastSignals.map(r => r.quarter as string).filter(Boolean))]);
      // Forecast quarters carry forward from actuals too (fixed cohort, decision #2).
      const forecastSupplyByQuarter = computeSupplyByQuarter(forecastSignals, [...signals, ...forecastSignals]);
      const actualBase = supplyByQuarter['Q2 2024']?.leading;
      const forecastSupplyIndex = computeSupplyIndexByQuarter(forecastSupplyByQuarter, forecastQuarters, actualBase ?? undefined);

      const baseActualsForDemand: Record<string, number> = {};
      for (const ticker of ['AMZN', 'GOOG', 'META', 'MSFT']) {
        const base = (signalsRows ?? []).find((s: Record<string, unknown>) => s['ticker'] === ticker && s['quarter'] === 'Q2 2024');
        if (base?.['capex_actual_usd']) baseActualsForDemand[ticker] = Number(base['capex_actual_usd']);
      }
      const forecastDemandIndex = computeForecastDemandIndex(signals, forecastSignals, baseActualsForDemand, forecastQuarters);
      const forecastDemandYoY = computeForecastDemandYoY(signals, forecastSignals, forecastQuarters);

      const forecastMeta: Record<string, { confidence: number; basis: string; carriedCapex: string[] }> = {};
      for (const row of forecastSignals) {
        const q = row.quarter as string;
        // An unsourced rolling placeholder (null confidence) is the most speculative
        // quarter on the chart, so it must not read as more confident than a sourced one.
        const conf = row.forecast_confidence != null ? Number(row.forecast_confidence) : 0.25;
        if (!forecastMeta[q]) {
          // Vendors whose capex in this forecast quarter is a carried-forward value, not
          // guidance (e.g. SanDisk's Kioxia H1 proxy). The card names them so a carried
          // number doesn't read as a forecast.
          const carriedCapex = (forecastSupplyByQuarter[q]?.vendors ?? [])
            .filter(v => v.capexCarriedQuarters > 0).map(v => v.ticker);
          forecastMeta[q] = { confidence: conf, basis: (row.forecast_basis as string) ?? '', carriedCapex };
        } else {
          forecastMeta[q].confidence = Math.min(forecastMeta[q].confidence, conf);
        }
      }

      type PricingRow = { quarter: string; nand_price_qoq_pct: string | null };
      const tfPricingByQuarter: Record<string, number | null> = {};
      for (const row of (pricingRows ?? []) as PricingRow[]) {
        tfPricingByQuarter[row.quarter] = row.nand_price_qoq_pct != null ? Number(row.nand_price_qoq_pct) : null;
      }
      const sortedPricingQs = sortQuarters(Object.keys(tfPricingByQuarter));
      const latestTfPrice = sortedPricingQs.length > 0 ? tfPricingByQuarter[sortedPricingQs.at(-1)!] : null;

      const equipmentByQuarter = computeEquipmentByQuarter((equipmentRows ?? []) as EquipmentRow[]);

      return NextResponse.json({ signals, config, latestQuarter, sourcesCount, totalSources, lastIngested, supplyByQuarter, supplyIndexByQuarter, demandByQuarter, demandIndexByQuarter, inventoryByQuarter, storageByQuarter, urgencyByQuarter, tfPricingByQuarter, latestTfPrice, narratives, narrativesMom, narrativesForecast, narrativesForecastMom, forecastSupplyIndex, forecastDemandIndex, forecastDemandYoY, forecastMeta, equipmentByQuarter });
    } catch (error) {
      console.error('Supabase data error:', error);
      return NextResponse.json({ signals: [], config: [], latestQuarter: '', sourcesCount: 0, totalSources: 8, lastIngested: '', supplyByQuarter: {}, supplyIndexByQuarter: {}, demandByQuarter: {}, demandIndexByQuarter: {}, inventoryByQuarter: {}, storageByQuarter: {}, urgencyByQuarter: {}, tfPricingByQuarter: {}, latestTfPrice: null, narratives: {}, narrativesMom: {}, narrativesForecast: {}, narrativesForecastMom: {}, forecastSupplyIndex: {}, forecastDemandIndex: {}, forecastDemandYoY: {}, forecastMeta: {}, equipmentByQuarter: {} });
    }
  }

  const tab = searchParams.get('tab');
  const range = searchParams.get('range') || `${tab}!A:ZZ`;

  if (!tab) return NextResponse.json({ error: 'tab required' }, { status: 400 });

  try {
    const sheets = getSheets();
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: SHEET_ID,
      range,
    });

    const rows = res.data.values || [];
    if (rows.length === 0) return NextResponse.json({ headers: [], rows: [] });

    const headers = rows[0];
    const data = rows.slice(1).map(row => {
      const obj: Record<string, string> = {};
      headers.forEach((h: string, i: number) => { obj[h] = row[i] ?? ''; });
      return obj;
    });

    return NextResponse.json({ headers, rows: data });
  } catch (error) {
    console.error('Sheets GET error:', error);
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}

// POST — append a row or update a range
export async function POST(req: NextRequest) {
  try {
    const { tab, action, data, range } = await req.json();
    const sheets = getSheets();

    if (action === 'append') {
      const headerRes = await sheets.spreadsheets.values.get({
        spreadsheetId: SHEET_ID,
        range: `${tab}!1:1`,
      });
      const headers: string[] = headerRes.data.values?.[0] || [];
      const row = headers.map((h: string) => data[h] ?? '');

      await sheets.spreadsheets.values.append({
        spreadsheetId: SHEET_ID,
        range: `${tab}!A:A`,
        valueInputOption: 'RAW',
        requestBody: { values: [row] },
      });

      return NextResponse.json({ success: true, action: 'append', tab });
    }

    if (action === 'update') {
      await sheets.spreadsheets.values.update({
        spreadsheetId: SHEET_ID,
        range: range || `${tab}!A1`,
        valueInputOption: 'RAW',
        requestBody: { values: data },
      });

      return NextResponse.json({ success: true, action: 'update', tab });
    }

    if (action === 'append_batch') {
      const headerRes = await sheets.spreadsheets.values.get({
        spreadsheetId: SHEET_ID,
        range: `${tab}!1:1`,
      });
      const headers: string[] = headerRes.data.values?.[0] || [];
      const rows = (data as Record<string, unknown>[]).map(obj =>
        headers.map((h: string) => obj[h] ?? '')
      );

      await sheets.spreadsheets.values.append({
        spreadsheetId: SHEET_ID,
        range: `${tab}!A:A`,
        valueInputOption: 'RAW',
        requestBody: { values: rows },
      });

      return NextResponse.json({ success: true, action: 'append_batch', tab, count: rows.length });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });

  } catch (error) {
    console.error('Sheets POST error:', error);
    return NextResponse.json({ error: String(error) }, { status: 500 });
  }
}
