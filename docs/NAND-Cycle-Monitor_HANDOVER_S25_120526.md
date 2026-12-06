# NAND Cycle Monitor: Handover

**Last updated: 2026-12-05 (Session 25, meter backtest).** **S25 headline: the meter's
"act" calls were half false alarms, and its bigger miss was reading "safe" in Q1–Q2 2026
right before SNDK fell 57% and 54%.** The moving min/max zones were not the cause: a
real-time replay gives identical calls. Fixed thresholds never fire, because the gap never
went below 34 pts. The share price led the gap. Full table in Session 25 below.
**Owner's decision: the tool tracks fundamentals only, not share price.** The meter now shows
how far the Momentum gap has narrowed from its 1-year high (safe ≤10%, monitor 10–30%,
act >30%). See S25 decisions.

**Session 24 summary:** Session 24 **closed out Q3 2026 (Gate 1)
and built C1 (Gate 2)**. SK Hynix's 분기보고서 landed on DART on **2026-11-16**; Q3 2026
HXSCL capex is **+151.8% YoY** and all 8 Q3 2026 rows are now actual. C1 (per-vendor
winsorization, fixed cohort with carry-forward) is in a PR. **Verdict against the
frozen baseline: criteria 1 and 2 pass, criterion 3 does not** — the gap's turning
points are unchanged in 9 of 9 quarters because the demand index (100→382) swamps the
supply index (0→48). The owner approved shipping C1 as a **bug fix, not a signal
improvement**. The real open question before C2 is now **scale**, not data: see
Next steps → Gate 3.

> **Session 23 note, still relevant:** the owner had not validated most of S23's
> twelve decisions. Decisions #1–#4 are now built and accepted as a bug fix. #5–#12
> (C2) remain proposed. See "The frozen baseline" for the comparison method.

Session 23's headline findings, in order of consequence:

1. **The supply index has been reading its arithmetic maximum for three
   quarters** and cannot move up. The primary signal's supply side is dead.
2. **Winsorization is applied to the cohort average, not per vendor**, which is a
   bug against v13's own stated intent. Writing SanDisk's capex moved the Q3 2026
   index by exactly 0.0.
3. **The 1–5 node ordinal is inverted, not merely capped.** Measured layer-count
   growth is 0.0 for four straight quarters while the ordinal reads 5.00.
4. **The TrendForce pricing series is six-ninths forecasts**, so the "lagging
   confirmation" tier of the three-signal model is mislabeled, and the write-up's
   Finding 2 is unsupported as stated.

Sessions 20, 21 and 22/23 all ran on **2026-11-07** — three sessions in one day.
Session 20 began as a routine Q3 2026 ingest and became a methodology session.
Session 21 closed out most of that ingest and found SanDisk has three distinct
capex numbers. Session 23 is the redesign both deferred to.

**This is now a living document.** Previous practice was a new dated file per
session (`{ProjectName}_{DocType}_v{N}_{YYYY-MM-DD}.ext`, established v16 after
the v18 loss). As of Session 23 the owner asked for the cross-project convention
instead: **`NAND-Cycle-Monitor_HANDOVER_S{N}_{MMDDYY}.md`, one continuously
updated doc, never a new file per session.** The next session renames it to
`_S24_<that day's MMDDYY>` and updates it **in place**. Older v-numbered files are
left as they were. This doc supersedes HANDOFF v20, v21 and v22 and absorbs
`INGEST_RUNBOOK.md` (retired in v21).

---

## Read this first in a fresh session

1. **This file**, then `git log --oneline -30` in
   `github.com/mathura2000/nand-cycle-monitor`. The DB has repeatedly proved a
   better record than the docs — when something is unclear, query first.
2. **Supabase MCP `snmcikbbkbhzcbyrpqtt`.** Five tables plus one added in S23:
   `signals`, `transcripts`, `config`, `pricing`, `methodology`,
   `signal_snapshot`.
3. **Routes are in `app/`, not `src/app/`.** Next.js 16.
4. **Never touch `app/layout.tsx` or `app/globals.css`.**
5. **Never re-extract `node_transition_note`.** All 29 were manually rewritten in
   v15 and are better than any AI extraction.
6. **Two DB triggers own forecast history and rolling placeholders.** Never
   manually insert into `forecast_history` or create placeholder rows. If you
   find yourself writing that logic by hand, the trigger isn't firing — flag it.
7. **SELECT after every UPDATE, in a separate call.** An UPDATE can appear to
   succeed while the DB keeps the old value. This has actually happened.
8. **Propose the diff in chat and get explicit confirmation before writing to
   `signals`.** Standing owner preference.
9. **`quarter` sorts incorrectly lexicographically.** Always use
   `quarter_sort_key()` in SQL, `quarterSortKey()` in TypeScript.
10. **`leading` and `trailing` are reserved words in Postgres.** `signal_snapshot`
    uses `leading_supply` / `trailing_supply`.
11. **Chart changes MUST be verified against the real production component** with
    mocked fetch and real SVG path inspection, never a scratch page. v17 spent two
    extra rounds learning this: a scratch page with transcribed logic validated the
    wrong thing.
12. **Do NOT add band keys to `DISPLAY_KEYS` in ChartTooltip.** Confidence-band
    computation keys leak into the tooltip otherwise.
13. **Config notes use `<b>` HTML tags.** Use `extractBullets()` /
    `renderBulletText()`, never `parseBold()`.
14. **Ingest runs locally only** (`localhost:3001`). Vercel serverless IPs are
    blocked by transcript providers. Platform-level block, not a rate limit. Never
    try to fix this with a proxy.
15. **Never write Flash Ventures net activity to `capex_pct`.** It is a financing
    flow that changes sign; a YoY off a negative base is undefined.
16. **Do not quote the write-up's sell-signal "condition 1" or "Finding 2."** Both
    are currently unsupported — see Session 23 findings.
17. **Supabase keep-alive cron lives in `athena-love-splash`**, hourly since
    2026-09-22. Settled. Do not re-raise.
18. **The owner's north star: direction and shape of the lines, not absolute
    numbers. Consistency over accuracy.** Do not chase precision that doesn't move
    a line.

---

## What this tool does

A personal early-warning system for when to reduce **SanDisk (SNDK)** exposure,
built for one user, deployed to Vercel, no auth.

**Core thesis:**

```
ANY vendor(s) accelerating bit supply growth
        +
Hyperscaler demand flattening or declining
        = NAND pricing pressure incoming
        = time to consider reducing SanDisk exposure
```

**Framing — SUPERSEDED 2026-12-05 (S25 owner decision).** v13 said the signal predicts
SNDK *stock price* direction. The owner has since ruled: **the tool measures NAND
supply/demand fundamentals only; share price and market perception are out of scope.**
The SanDisk-exposure thesis below is kept for history. S25b QA also found the gap is a
*coincident* fundamentals gauge (it moves with contract prices in the same quarter), not
a 2–3 quarter lead, so treat the lead times in the table below as unproven.

- Gap widening + inventory falling → prices about to rise → **hold or add**
- Gap narrowing + inventory rebuilding → prices about to fall → **reduce**

**The three-signal model (settled v13):**

| Tier | Signal | Lead time |
|---|---|---|
| Earliest | Supply/demand gap (node + capex) | 2–3 quarters |
| Middle | Inventory days falling | 1 quarter |
| Latest | TrendForce NAND price QoQ% | lagging confirmation |

**Session 23 caveat on the third tier:** six of nine stored TrendForce rows are
forward forecasts published at or before the quarter they describe. A forecast
published at quarter start is not lagging. The tier is mislabeled and the measured
lead may partly be the gap leading TrendForce's own forecasting.

**Coverage.** Eight tickers. Vendors: MU, HXSCL (SK Hynix), SSNLF (Samsung), SNDK.
Hyperscalers: AMZN, GOOG, META, MSFT. Quarters Q2 2024 → Q4 2026 (the last two are
forecast).

**Why SanDisk is hard.** SNDK is fabless post the February 2025 spinoff from
Western Digital. All manufacturing runs through Flash Ventures, a JV with Kioxia.
Its own PP&E (~$54M/quarter) is IT and office equipment and is **not a supply
signal**. See Architecture → SanDisk's three capex numbers.

---

## Current checklist

- [ ] **Owner reviews the twelve Session 23 decisions against before/after.** The
      frozen baseline exists for this. Until then treat the `methodology` rows as
      *proposed*, not settled.
- [x] **SK Hynix Q3 2026 capex from DART** (S24): filed 2026-11-16, `20261116001715`,
      +151.8% YoY. Q2 2026 re-derived first and matched 10,671,433M exactly.
- [x] **All 8 Q3 2026 rows flipped together** (S24, 2026-12-05). Trigger created the
      8 Q1 2027 placeholders. Consistency check (incl. new rule F) returns zero rows.
- [x] **This doc committed to `docs/` and `AGENTS.md` updated** (S24).
- [x] **C1 built** (S24): decisions #1–#4. PR open; merge = deploy.
- [x] **Owner decided the scale question** (S24): the meter reads the Momentum gap.
- [x] **C2 #5 built** (S24): node leg = layer-count YoY. `signals.node_layer_count` /
      `node_layer_yoy_pct` filled for all 46 vendor rows (Q2 2024 – Q1 2027). PR #23.
- [x] **Commentary refreshed for the layer-count supply line** (S24, 16 rows).
- [ ] **Test the meter's 2024–25 "act" readings against prices** (possible false alarm).
- [x] **v21 committed to the repo** — `docs/NAND-Cycle-Monitor_HANDOFF_v21_2026-11-07.md`
      is at HEAD `502cfd0` and `AGENTS.md` already points at it. v21 §11 said this
      hadn't happened; it had.
- [x] **Baseline frozen** (2026-11-07): `signal_snapshot`, label
      `v21-baseline-2026-11-07`, 11 rows.
- [x] **Band convention settled and applied** — 8 `bit_growth_pct` cells corrected.
- [x] **Gross capex Q3 2025 base resolved** at $387M from SanDisk's own Q1 FY2026
      deck. It was never paywalled.
- [ ] **Re-examine write-up Finding 2 and sell-signal condition 1.** Both currently
      unsupported.
- [ ] **Backfill the `transcripts` table.** Nothing written since 2026-05-10.

---

## Where the real code lives

- **Repo:** `github.com/mathura2000/nand-cycle-monitor`
- **Live:** `nand-cycle-monitor.vercel.app`, auto-deploys on merge to `main`
- **Supabase:** `snmcikbbkbhzcbyrpqtt.supabase.co`
- **Local dev:** `npm run dev -- -p 3001`. Each git worktree needs `.env.local`
  copied manually and its own `npm install`. The Claude desktop app can shadow
  `ANTHROPIC_API_KEY` with an empty string; `next.config.ts` has a force-read
  workaround.
- **Current handoff doc:** `docs/` in the repo; `AGENTS.md` names the live one.
  `CLAUDE.md` is a one-line `@AGENTS.md` include.

---

## Repository structure

```
AGENTS.md                      names the current handover doc — update in the same commit
CLAUDE.md                      one line: @AGENTS.md
docs/
  NAND-Cycle-Monitor_HANDOFF_v21_2026-11-07.md   superseded by this file
app/
  layout.tsx                   Nav — DO NOT TOUCH
  globals.css                  design tokens — DO NOT TOUCH
  Nav.tsx
  page.tsx                     P1 Overview: indexed chart, gap bar scrubber, signal panels
  signals/page.tsx             P2 Signals: supply + demand tabs, evidence panels
  ingest/page.tsx              P3 Ingest: 8×N grid, extract, batch, EDGAR refresh
  api/
    sheets/route.ts            THE data API. action=data. All compute functions live here.
                               Line ~66 comment says 80/20; code does 60/40 (stale, fix it)
                               Lines ~84-88: the winsorization-order bug (S23 finding)
    ingest/route.ts            POST: transcript → Claude → signals
    ingest/status/route.ts     GET: grid state
    edgar/refresh/             EDGAR XBRL refresh (MU + hyperscalers; SNDK skip:true)
lib/
  supabase.ts                  client singleton
  quarter.ts                   quarterSortKey / quarterAdd / sortQuarters
                               (mirrors the Postgres helpers used by the triggers)
scripts/
  fill-capex.ts                one-off EDGAR fill; does NOT flip is_forecast (known bug)
```

Dead code worth knowing about: `googleapis` is still a dependency and
`app/api/sheets/route.ts` still carries a `SHEET_ID` constant and `getSheets()`
helper from the pre-v9 Google Sheets era. Harmless, unused by `action=data`.

---

## Architecture

### The composite, as actually implemented

Demand, inventory and the indexes live in `app/api/sheets/route.ts`. Since S24 the
leading supply composite lives in `lib/supply.ts`, and the API returns a per-vendor
breakdown (value used and quarters carried) inside `supplyByQuarter[q].vendors`.
`scripts/compare-supply.ts` runs any git ref's compute code against a rows JSON —
use it for every before/after.

```
leading supply = mean over fixed cohort {HXSCL, MU, SNDK, SSNLF} of
                 0.6 × nodeScoreToPercent(node_i) + 0.4 × winsorize(capex_pct_i, ±60)
                 (per-vendor clip since S24/C1; missing values carried forward at
                  read time; lives in lib/supply.ts, not route.ts)

nodeScoreToPercent: {1:-20, 2:-5, 3:0, 4:+15, 5:+35}, linear interpolation
trailing supply   = avg bit_growth_pct across vendors
demand (raw)      = avg hyperscaler capex_pct
demand index      = avg(capex_actual_usd / same ticker's Q2 2024 actual) × 100
supply index      = leading − leading(Q2 2024)
gap               = supply index − demand index
```

**Both P1 lines are indexed to Q2 2024 = 0** (v17a). Before that they were raw
YoY% on both sides, which hid a 2–3× absolute difference and made the gap
uninterpretable. Never revert to YoY% on the gap view. The separate *YoY Cycle
Momentum* view exists for the raw-YoY reading.

### Four structural defects in the composite, all found 2026-11-07

**1. The supply index is pinned at its arithmetic maximum.** Node maxes at 5 →
+35, so the node leg maxes at 21.0. Capex clips at +60, so the capex leg maxes at
24.0. Total 45.0 raw. Every vendor has carried node = 5 since Q2 2026, so both
legs are simultaneously at their ceiling:

| | Q2 2026 | Q3 2026 | Q4 2026 |
|---|---|---|---|
| leading | **45.0** | **45.0** | 44.4 |
| supply index | **48.1** | **48.1** | 47.5 |

The line cannot move up and can only move down if the cohort capex average falls
below +60. (v20 §3.6 computed the ceiling as +47.7; it is 48.1 today because the
Q2 2024 base changed when HXSCL capex was revised from tier scores to real DART
YoY. Minor, unreconciled, noted so nobody re-derives it.)

**2. Winsorization is applied to the cohort average, not per vendor.** The v13
methodology row says the ±60% band "prevents single-quarter outliers from
dominating the composite," which describes a per-vendor guard. The code averages
first, then clips once. Consequence: once the cohort mean leaves the band, the
derivative of the output with respect to every input is zero. Writing SNDK at
−5.5% in Q3 2026 moved the index by **exactly 0.0** — the 3-ticker average (102.0)
and the 2-ticker average (155.8) both clip to +60.

**3. The gap widens from growth alone.** Supply is a per-quarter *rate*; demand is
a cumulative *level*. v20 proved by simulation that with both sides growing at an
identical 50%/year and node held flat, the gap still reads 205 and climbing; at
80% common growth, 403. So "the gap is 112 points and widening" is substantially
mechanical.

**4. Vendor capex is DRAM-contaminated.** Three of four vendors are majority-DRAM
during an HBM boom and all report total-company capex. Micron's own Q4 FY26
prepared remarks say the capex increase is mostly construction aimed at DRAM
cleanroom space, with the only NAND-specific item a Singapore facility producing
2H CY2028. The contamination can invert the conclusion, not merely add noise.

### SanDisk's three capex numbers — do not conflate

| Measure | Q3 2026 | What it is | Use |
|---|---|---|---|
| PP&E, net (EDGAR) | $54M | SanDisk's own IT and equipment | **not** a supply signal |
| Activity related to Flash Ventures, net | $148M | a **financing** flow to the JV | own USD column, never `capex_pct` |
| **Gross capital expenditures** | **$378M** | economic capital spend incl. SanDisk's share of JV equipment | best NAND supply measure available |

$378M − $54M = $324M ≠ $148M, so gross capex is genuinely a third measure and is
not reconstructible from the other two — which means neither older proxy was
approximating it well.

### Database

| Table | Rows | Notes |
|---|---|---|
| `signals` | 85 | One row per ticker × quarter. The primary store. |
| `transcripts` | 61 | Raw transcript text. **Nothing written since 2026-05-10.** |
| `config` | ~67 | Ingest URLs plus tooltip narratives (`ticker='SIGNAL'`, `SIGNAL_MOM`, `SIGNAL_FORECAST`, `SIGNAL_FORECAST_MOM`). Notes stored as `<b>` HTML. |
| `pricing` | 11 | TrendForce NAND contract price QoQ%, Q2 2024 → Q4 2026 (start-of-quarter guide midpoints). Q3/Q4 2026 added 2026-12-06 (+12.5 / +17.5). Q1 2026 keeps the Feb upgrade (+57.5) rather than the Jan guide (+35.5), owner's call. Add the next quarter's row at each TrendForce quarterly release, or the supply-tile sparkline shows a gap. |
| `methodology` | **43** | Permanent record of sourcing and design decisions. Institutional memory, not display data. 12 rows added in S23. |
| `signal_snapshot` | 11 | **New S23.** Frozen computed series for before/after comparison. |

Key `signals` columns: `ticker`, `type` (vendor/hyperscaler), `quarter`,
`capex_pct`, `capex_actual_usd`, `node_transition_score` (1–5),
`node_transition_note` (immutable), `bit_growth_pct` (QoQ basis),
`asp_change_pct`, `inventory_days`, `mgmt_tone_score`, `storage_score`,
`is_forecast`, `forecast_confidence`, `forecast_basis`, `extraction_notes`,
`extracted_at`, plus a `*_quote` column per signal.

**Two-source architecture for capex, do not collapse:** `capex_actual_usd` is
authoritative from EDGAR XBRL and never touched by AI; `capex_pct` is the YoY%
the charts use; `extraction_notes` always records which source populated the
value.

### The frozen baseline (`signal_snapshot`)

**Why it exists.** The owner asked at 15:08 on 2026-11-07 to be able to compare
before and after, in his words: *"I need to see the before + after to decide if
today was useful / a waste."* He initially proposed a second database schema.
That is more machinery than needed, because **the old and new series differ by
computation, not by data** — per-vendor winsorization reads identical rows, and
the layer-count column is additive (`node_transition_score` keeps all 41 cells).
What was genuinely at risk was the *computed output*, which disappears the moment
`route.ts` changes. That is what is frozen.

**How it was produced.** Not reimplemented. The six compute functions
(`computeSupplyByQuarter`, `computeSupplyIndexByQuarter`,
`computeDemandByQuarter`, `computeDemandIndexByQuarter`,
`computeForecastDemandIndex`, `computeInventoryByQuarter`) were extracted
**verbatim by line range** from `app/api/sheets/route.ts` at HEAD `502cfd0`,
transpiled, and executed against the live rows. It is what the production
endpoint returns.

```sql
SELECT quarter, supply_index, demand_index, gap
FROM signal_snapshot
WHERE label = 'v21-baseline-2026-11-07'
ORDER BY quarter_sort_key(quarter);
```

| Quarter | supply_index | demand_index | gap |
|---|---|---|---|
| Q2 2024 | 0.0 | 100.0 | −100.0 |
| Q3 2024 | 32.0 | 109.0 | −77.0 |
| Q4 2024 | 27.1 | 139.2 | −112.1 |
| Q1 2025 | 29.4 | 137.9 | −108.5 |
| Q2 2025 | 33.9 | 169.6 | −135.7 |
| Q3 2025 | 24.8 | 187.8 | −163.0 |
| Q4 2025 | 31.5 | 228.1 | −196.6 |
| Q1 2026 | 27.6 | 244.1 | −216.5 |
| Q2 2026 | **48.1** | 318.7 | −270.6 |
| Q3 2026 (f) | **48.1** | 381.8 | −333.7 |
| Q4 2026 (f) | **47.5** | 389.5 | −342.0 |

**One honest gap:** the eight `bit_growth_pct` corrections landed *before* the
snapshot and they feed `trailing_supply`, so that column is post-correction. The
leading composite, supply index, demand and gap are untouched by those edits.

**The acceptance test.** Plot the baseline as a ghost line and state a verdict
against each:

1. **No quarter is pinned at the arithmetic maximum.** The baseline has three.
2. **Removing a vendor changes the output.** Drop SNDK from Q3 2026; in the
   baseline this moves the index by exactly 0.0.
3. **The new gap's turning points track realized vendor ASP better than the old
   one.** `asp_change_pct` is retrospective company-reported data across nine
   quarters and is the only realized-price series available, since TrendForce is
   forecasts. State the mix caveat with the result.

Criterion 3 is the real test; 1 and 2 only confirm the bug is gone. Future
snapshots use a new `label` on the same table.

---

## Data sources and provenance

### Where every number comes from

**EDGAR XBRL**, authoritative for all US-filer financials.
`https://data.sec.gov/api/xbrl/companyconcept/CIK{cik}/us-gaap/{tag}.json`.
Requires a `User-Agent` of the form `Name email@domain`; `www.sec.gov` returns
403 to non-conforming agents. Both `data.sec.gov` and `www.sec.gov` must be on the
session's allowed-domains list, and **both are reachable from the shell**, so
prefer `curl` plus a script over web fetch for anything multi-ticker.

| Ticker | CIK | Capex concept | Derivation |
|---|---|---|---|
| AMZN | 0001018724 | `PaymentsToAcquireProductiveAssets` | direct single-quarter tag |
| GOOG | 0001652044 | `PaymentsToAcquirePropertyPlantAndEquipment` | **cumulative subtraction**; calendar Q2 = 6M − 3M, Q3 = 9M − 6M |
| META | 0001326801 | same | **cumulative subtraction**, same shape as GOOG |
| MSFT | 0000789019 | same | **cumulative subtraction, not a direct tag.** No single-quarter record exists for the June quarter, so calendar Q2 = FY total − 9M. FY ends 30 Jun, so fiscal Q1 = calendar Q3 |
| MU | 0000723125 | same | FY ends ~early Sep; **FQ4 = FY total − 9M** |
| SNDK | 0002023554 | `InventoryNet`, `CostOfGoodsAndServicesSold`, `PaymentsToAcquireNotesReceivable`, `ProceedsFromCollectionOfNotesReceivable` | see below |

**Fiscal-to-calendar mapping — do not re-derive.**

- **MU** quarter-end month → app quarter: Feb→Q1, May→Q2, Aug/Sep→Q3, Nov→Q4.
- **SNDK**: Mar/Apr→Q1, Jun/Jul→Q2, Oct→Q3, **Jan→Q4 of the _previous_ year**.
- **MSFT** fiscal Q1 = calendar Q3; fiscal Q4 = calendar Q2.
- **Kioxia** FY runs Apr→Mar. FY Q1 = calendar Q2, Q2 = Q3, Q3 = Q4, Q4 = Q1.

**Non-EDGAR sources.**

| Ticker | Source | Notes |
|---|---|---|
| SSNLF | `news.samsung.com` quarterly results release | Total-company capex. DS division capex is also disclosed and is less contaminated. |
| HXSCL | **DART** (`dart.fss.or.kr`) | Quarterly capex is in no SEC filing. SK Hynix listed in the US 2026-07-09 (SKHY, CIK 0002120882) but files 6-K only with no XBRL financials. |
| SNDK gross capex | `investor.sandisk.com` quarterly results decks | **Not paywalled.** The capex slide begins with the Q1 FY2026 deck. |
| TrendForce | `trendforce.com/presscenter/` | Primary release only. Six of nine stored rows are forecasts. |

### Provenance census (S23, all 375 populated cells)

| Source class | Cells | Share |
|---|---|---|
| Statutory filings (EDGAR XBRL, DART) | 113 | 30% |
| Subjective scoring (`mgmt_tone` 85, `storage_score` 42, `node_score` 41) | 168 | 45% |
| Verbal band → number (`bit_growth` 29, `asp_change` 28) | 57 | 15% |
| Company proxy or derived (Samsung PP&E, Kioxia H1 split) | 15 | 4% |
| Forward guidance on forecast rows | 13 | 3% |
| Third party (TrendForce) | 9 | 2% |

**Weight by what drives the primary signal instead.** The demand index is
`capex_actual_usd` only — 100% EDGAR. The supply index is 60% node score plus 40%
capex, so **the supply leg of the headline signal is 60% subjective by
construction.** `mgmt_tone_score` and `storage_score` are 127 of the 168
subjective cells but are display overlays and do not touch the gap.

**All thirteen forecast rows are grounded in a named, dated management quote**
(Hood, Jassy, Li, Ashkenazi, Park, Mehrotra). No analyst anywhere in them. But
only MSFT and MU carry an actual company figure computed against an EDGAR actual.
**Six rows — the whole Q4 2026 row at 0.35 confidence — rest on qualitative
quotes like "capacity will remain tight" with no company number behind them.**
Those numbers are ours and are **not auditable to a raw figure**; everything else
is.

**The owner's stated line (2026-11-07):** TrendForce is accepted as third-party
because there is no alternative source for memory contract pricing. His objection
is specifically to **an outside analyst's interpretation of growth**, not to
third-party data as such. A reported fact (a layer count, a production date)
passes; a projection does not. By that line TrendForce's six forecast rows are
the only place in the whole tool where an outside analyst's growth estimate drives
a displayed signal. He also accepts our own interpretations provided they are
auditable to raw figures.

---

## Operating procedure — quarterly ingest

_Absorbed from `INGEST_RUNBOOK.md` (retired v21). Changes rarely._

### Before you start

Run the consistency check. It should return zero rows. Fix anything it reports
before adding new data, because every defect found on 2026-11-07 was invisible at
write time and only visible looking down a column.

### Derivation rules

**Duration-based EDGAR extraction (replaces v18's frame-only rule).** v18 said
only records with a `frame` matching `CY20##Q#` are safe. That rule is **wrong in
practice**: SEC assigns frames lazily, and on 2026-11-07 GOOG, META and MU had no
Q3 2026 frame despite filed, public 10-Qs. Following it literally would have
reported three of five tickers as unreported.

Use instead: select entries whose `end − start` falls between 80 and 100 days,
dedupe by `(start, end)` keeping the **earliest-filed** record, and where no
single-quarter record exists, derive by cumulative subtraction from the YTD
series. Deterministic, and it reproduces every previously accepted value.

**`inventory_days`**

```
inventory_days = InventoryNet(quarter end) / quarterly COGS × actual days in period
```

EDGAR only. **Actual days, not a fixed 90** — period-length-neutral by
construction, since a 98-day quarter carries proportionally more COGS and the
longer divisor cancels. MU and SNDK only. SK Hynix is formally rejected
(DRAM-dominant, revenue-based denominator). Do not reintroduce transcript-sourced
inventory.

**Band-to-number convention (settled S23, replaces the open question at v21 §10.10).**
A verbal band names a range within a decade; take the midpoint.
**low = decade+2, mid = decade+5, high = decade+8.**

| Band | Value | | Band | Value |
|---|---|---|---|---|
| low single digit | 2 | | low teens | 12 |
| mid single digit | 5 | | mid teens | 15 |
| high single digit | 8 | | high teens | 18 |
| low 20s | 22 | | mid 20s | 25 |
| high 20s | 28 | | low double-digit (unqualified) | 12 |

"Flat"/"flattish" = 0. Sign follows the direction word. **An explicit figure
always beats a band.** A figure on a different basis from the column (YoY or
fiscal-YTD in a QoQ column) is **not usable** — leave the field null and store the
text in `*_quote`.

**Flash Ventures is a disclosed line, not a derivation.** SanDisk reports
"Activity related to Flash Ventures, net" directly in the adjusted-FCF
reconciliation of its quarterly 8-K Ex.99.1, with the prior-year comparative. The
EDGAR two-tag derivation (`PaymentsToAcquireNotesReceivable` −
`ProceedsFromCollectionOfNotesReceivable`, cumulative subtraction within fiscal
years) reproduces it exactly and is kept as a cross-check. **Five of twelve
quarters are now two-source confirmed.**

Full series ($M, positive = JV repaying SanDisk, negative = SanDisk funding JV):
Q4 2023 +79, Q1 2024 +128, Q2 2024 +32, Q3 2024 +48, Q4 2024 −132, Q1 2025 +238,
Q2 2025 +28, Q3 2025 +10, Q4 2025 −137, Q1 2026 −38, Q2 2026 −110, Q3 2026 −148.

Trailing 4Q: Q3 2025 +144, Q4 2025 +139, **Q1 2026 −137**, Q2 2026 −275,
Q3 2026 −433. The net-collecting → net-funding crossover is **Q1 2026** and has
deepened every quarter since. On the 6–8 quarter lag that converts to bits around
Q3 2027 – Q1 2028, **later** than the write-up's Q3–Q4 2026 risk window.

**SNDK gross capex.** Disclosed in the results deck only, never the press release.
Confirmed history: Q3 2025 $387M (16.8% of revenue), Q4 2025 $525M (8.4%),
Q1 2026 $240M (4.0% of $5,950M), Q2 2026 $562M (6.3%), Q3 2026 $378M (3.4%).
Forward guide mid-single-digit percent of revenue for FY2027 — the only
forward-looking capex signal in the tool. **Only one YoY pair is computable**
(Q3 2026, −2.3%). **Do not quote the Q4 2025 8.4%** — it implies ~$6.25B revenue,
which exceeds the following quarter's confirmed $5.95B in a rising-price
environment and looks wrong.

**SNDK capex — Kioxia proxy (legacy, still in `capex_pct`).** Kioxia discloses
capex **only** semiannually and annually, never quarterly, not even in the annual
report. Confirmed twice by direct read. **Do not spend session time looking for a
Kioxia quarterly capex table — it structurally does not exist.** FY runs Apr–Mar,
so an H1 figure spans two calendar quarters and cannot be split: apply the H1 YoY
to both. H1 FY2026 = ¥135,296M vs ¥143,127M = **−5.5%**, written to Q2 2026 and
Q3 2026.

**Layer count (new S23, replaces `node_transition_score`; built in C2).** Layer
count of each vendor's leading node in volume/mass production, placed in the
calendar quarter of the vendor's own mass-production statement. Signal is YoY
change, averaged across the fixed cohort. Full dataset, source grading and pending
transitions are in the `node_layer_count` methodology row. **Read it as a LEADING
indicator** — an MP announcement leads majority-of-bits by about two years.

### SK Hynix via DART — step by step

Requires `dart.fss.or.kr` on the allowed-domains list. **S24: the Claude Code cloud
shell's proxy refused DART (403).** What worked: the desktop app's built-in browser,
opening `dart.fss.or.kr/dsab007/main.do` and running the three requests below as
same-origin `fetch()` calls in the page. The parsing steps are unchanged.

1. **Find the filing.** POST to `https://dart.fss.or.kr/dsab007/detailSearch.ax`
   with form fields `textCrpNm=SK하이닉스`, `startDate`, `endDate`, `maxResults`,
   and `publicType=A001&publicType=A002&publicType=A003`. Set a `Referer` of
   `https://dart.fss.or.kr/dsab007/main.do`. Parse `rcpNo=(\d{14})`. The first 8
   digits are the filing date.
2. **Find the cash flow section.** GET
   `https://dart.fss.or.kr/dsaf001/main.do?rcpNo={rcpNo}`. The page embeds a JS
   tree; each node sets `node N['text']`, `rcpNo`, `dcmNo`, `eleId`, `offset`,
   `length`, `dtd`. Find the node whose text contains both `연결` and `현금흐름표`.
3. **Fetch it.** GET `https://dart.fss.or.kr/report/viewer.do` with that node's
   params as query string and a `Referer` of the main.do URL.
4. **Extract.** Line item `유형자산의 취득`. Units 백만원 (KRW millions). Values
   are cumulative YTD and parenthesised as negative. Each filing carries the
   **prior-year comparative column**, which is how 2023 and 2024 history was
   recovered.
5. **Derive quarterly** by cumulative subtraction within the calendar year
   (SK Hynix FY = calendar year).

**Filing schedule:** Q1 분기보고서 ~May 15, 반기보고서 ~Aug 14, Q3 분기보고서
**~Nov 14**, 사업보고서 ~Mar 17. Verified 2026-11-07: only the Aug 14 반기보고서
was present.

Validation anchors: derived Q2 2026 = KRW 10,671,433M (re-confirmed S24 from the
Q1 and H1 filings), Q3 2026 = 12,669,806M (9M 30,998,642 − H1 18,328,836), Q3 2025
base = 5,032,611M (9M 2025 comparative 15,648,350 − H1 2025 10,615,739). Q2 2026 = independently matching the
KRW 10.67T figure found via press coverage in the 2026-08-09 session.

### Recurring ingest calendar

| Source | Original estimate | **Actual** | Artifact |
|---|---|---|---|
| MU earnings | ~Sep 24 | **Sep 30** | 10-K filed Oct 9 |
| META | ~Oct 30 | **Oct 21** | 10-Q Oct 22 |
| GOOG | ~Oct 22 | **Oct 28** | 10-Q Oct 29 |
| MSFT | ~Oct 28 | **Oct 28** | 10-Q Oct 28 |
| HXSCL earnings | ~Oct 27 | **Oct 28** | DART report ~Nov 14 |
| SSNLF | ~Oct 29 | **Oct 29** | results release |
| AMZN | ~Oct 31 | **Oct 29** | 10-Q Oct 30 |
| SNDK | ~Nov 5 | **Oct 29** | 10-Q Oct 30 |
| Kioxia results (tanshin) | ~Nov 16 | **Oct 30** | H1 FY2026 results |
| Kioxia semi-annual securities report | ~Nov 16 | **Nov 6** | full cash flow statement |
| SK Hynix 분기보고서 | ~Nov 14 | **Nov 16** (deadline fell on a Saturday) | DART `20261116001715` |

**Key the HXSCL row to the DART filing, never the earnings call.** The Oct 28 call
gave no usable capex figure; the number only exists in the 분기보고서. Q4 2026 comes
in the 사업보고서, ~mid-March 2027 (shift forward if the deadline lands on a weekend).

**Kioxia is NOT a late filer** — the ~Nov 16 estimate was wrong by about two
weeks. Both Kioxia artifacts land with the US filers. **SK Hynix alone trails.**
Plan each quarter as a **main batch ~Nov 1 covering everything except SK Hynix**,
then a short **SK Hynix-only pass after ~Nov 14**, which is also when the quarter
flips to actual.

### Validation step (mandatory, costs one query)

Before trusting any new quarter, **recompute the _prior_ quarter from scratch and
confirm it reproduces what's in the DB.** Done twice on 2026-11-07; both times it
reproduced all five Q2 2026 capex values exactly, including both YTD-subtraction
cases and MU's fiscal offset. A synthetic test does not substitute — the test case
must be a real prior quarter.

**S23 addendum:** the same principle applies to arithmetic carried *between*
sessions. v21 §3.4's "36.3" was hand arithmetic never run against the app, and it
was wrong about the app. **Any figure a prompt asks you to build on gets
reproduced against the real code before you build on it.**

### Series consistency check — run before close-out

Zero rows = clean. Structurally-expected gaps are suppressed so any output means
act.

```sql
WITH q AS (SELECT *, quarter_sort_key(quarter) AS k FROM signals)
SELECT * FROM (
  -- A. ACTUAL hyperscaler row missing capex_actual_usd -> silently dropped from the P1
  --    demand index, which averages over surviving rows and yields a plausible wrong number.
  --    Forecast rows exempt: computeForecastDemandIndex derives USD from prior-year x capex_pct.
  SELECT 'A. demand index drops this row' AS issue, ticker, quarter,
         'capex_pct='||capex_pct||' but capex_actual_usd null' AS detail
  FROM q WHERE type='hyperscaler' AND is_forecast IS NOT TRUE
    AND capex_pct IS NOT NULL AND capex_actual_usd IS NULL
  UNION ALL
  -- A2. forecast demand needs the prior-year same quarter actual USD present
  SELECT 'A2. forecast demand has no prior-year base', f.ticker, f.quarter,
         'no capex_actual_usd at '||quarter_add(f.quarter,-4)
  FROM q f WHERE f.type='hyperscaler' AND f.is_forecast IS TRUE AND f.capex_pct IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM q p WHERE p.ticker=f.ticker
                    AND p.quarter=quarter_add(f.quarter,-4) AND p.capex_actual_usd IS NOT NULL)
  UNION ALL
  -- B. trigger's placeholder note still attached to a row that now holds a real value
  SELECT 'B. stale placeholder note', ticker, quarter, 'notes say pending but capex_pct='||capex_pct
  FROM q WHERE extraction_notes ILIKE '%pending guidance%' AND capex_pct IS NOT NULL
  UNION ALL
  -- C. actual row whose provenance stamp predates the quarter it describes
  SELECT 'C. extracted_at predates its quarter', ticker, quarter,
         'stamped '||to_char(extracted_at,'YYYY-MM-DD')
  FROM q WHERE is_forecast IS NOT TRUE AND extracted_at IS NOT NULL
    AND extracted_at < make_date((split_part(quarter,' ',2))::int,
                                 (substr(split_part(quarter,' ',1),2,1))::int*3, 1)
  UNION ALL
  -- D. vendor actual with no capex. SNDK exempt: structurally semiannual.
  SELECT 'D. vendor actual with no capex', ticker, quarter, 'capex_pct null'
  FROM q WHERE type='vendor' AND is_forecast IS NOT TRUE AND capex_pct IS NULL AND ticker <> 'SNDK'
  UNION ALL
  -- E. inventory gap for the two tickers carrying the inventory tier
  SELECT 'E. inventory gap', ticker, quarter, 'inventory_days null'
  FROM q WHERE ticker IN ('MU','SNDK') AND is_forecast IS NOT TRUE AND inventory_days IS NULL
) z ORDER BY issue, quarter, ticker;
```

**C1 rule F (built S24).** Carry-forward happens at read time in the app (owner
chose this over writing carried values into `signals`), so the rule is computed from
the length of a null run rather than a stored stamp. Add inside the UNION:

```sql
  UNION ALL
  -- F. cohort vendor whose capex_pct the app has been carrying for more than 2 quarters
  SELECT 'F. capex carried > 2 quarters', v.ticker, v.quarter, 'last value '||
         (v.k - (SELECT max(p.k) FROM q p WHERE p.ticker=v.ticker AND p.k < v.k
                 AND p.capex_pct IS NOT NULL))||' quarters back'
  FROM q v WHERE v.type='vendor' AND v.ticker IN ('HXSCL','MU','SNDK','SSNLF')
    AND v.capex_pct IS NULL
    AND v.k - COALESCE((SELECT max(p.k) FROM q p WHERE p.ticker=v.ticker AND p.k < v.k
                        AND p.capex_pct IS NOT NULL), v.k) > 2
```

Negative control run S24: nulling HXSCL Q2 and Q3 2026 in a CTE makes F fire on
HXSCL Q4 2026 and Q1 2027; on live data it returns nothing. It also fires on forecast
placeholders, deliberately: a forecast quarter drawn on a 3-quarter-old value should
be visible.

Validate the check itself with a negative control: re-introduce a known defect in
a CTE (not a write) and confirm the rule fires. An empty result from an unvalidated
check proves nothing.

### Write procedure

1. SELECT existing rows first.
2. Propose the diff in chat, get explicit confirmation.
3. Execute via Supabase MCP `execute_sql`; `apply_migration` for schema only.
4. **SELECT again in a separate call** to confirm the write landed.
5. Batch multi-row updates into one statement. Each write to an
   `is_forecast = true` row fires a `forecast_history` snapshot.
6. Set `extracted_at` on every write. It was silently frozen at the forecast
   seeding date until 2026-11-07.
7. Always use `quarter_sort_key()`.

**Store the raw transcript before extracting from it.** The `transcripts` table
has not been written since 2026-05-10 — 61 rows, nothing for Q2 or Q3 2026. The
Q3 2026 qualitative fields cite an ~8,000-word SK Hynix call and a ~7,000-word
Samsung call whose text is not in the DB, so those fields cannot be re-extracted
if the prompt changes. **S23 note:** the existing 61 rows proved their worth —
they are what allowed the layer-count dataset to be re-sourced from C-suite
statements rather than press.

### Ingest modes

**Mode A — EDGAR XBRL.** Structured financial data, no AI. All capex for MU and
the hyperscalers.

**Mode B — earnings call transcripts.** Qualitative signals only. Raw transcript
stored **before** extraction. Source of truth is always the raw text.

**The governing principle: if a number appears in a financial statement, it comes
from EDGAR, not from AI extraction.** Mixed sourcing silently corrupts signal
direction.

**S23 carve-out, owner-approved:** layer-count transition dates come from company
statements (transcripts preferred, company press releases second) because they
exist in no filing. The only approved exception, and it is field-specific.

### Known structurally unavailable — do not chase

- Kioxia quarterly capex (semiannual/annual only, permanent)
- SK Hynix quarterly capex from SEC (6-K only, no XBRL financials)
- SEC `frame` values for GOOG and META single quarters
- **SNDK NAND bit shipment and ASP figures, in any form.** Confirmed 2026-11-07 by
  reading the full Q1 FY27 call. The closest is a volume/price decomposition of
  total revenue (~60% volume / 40% price of a +23% sequential rise), which bakes in
  mix across data center, edge and consumer and is **not** comparable to MU's
  NAND-specific figures. Both fields stay null; the decomposition lives in the
  `*_quote` columns.
- **SNDK gross capex before Q1 FY2026.** The capex slide begins with that deck.
  Checked — genuinely unavailable.
- **SNDK/Kioxia 218L transition date from a SanDisk transcript.** Predates the
  Feb 2025 spinoff; no SanDisk call exists.

**Removed from this list in S23:** the Q3 2025 gross capex base. v21 recorded it as
needing a paywalled transcript host; it was in SanDisk's own investor deck.

---

## Verifying things directly

```bash
# EDGAR single-quarter capex, any ticker (shell reaches data.sec.gov directly)
UA="Name email@domain"
curl -s -H "User-Agent: $UA" \
  "https://data.sec.gov/api/xbrl/companyconcept/CIK0000723125/us-gaap/PaymentsToAcquirePropertyPlantAndEquipment.json" \
  | python3 -I -c "
import json,sys; from datetime import date
d=json.load(sys.stdin)
for r in d['units']['USD']:
    s,e=r.get('start'),r.get('end')
    if not s: continue
    dd=(date.fromisoformat(e)-date.fromisoformat(s)).days
    if 80<=dd<=100: print(s,e,f\"{r['val']:>16,}\")
"
```

```sql
-- Is the series clean? (expect zero rows — see the consistency check above)

-- Where does a quarter stand?
SELECT ticker, type, is_forecast, capex_pct, capex_actual_usd,
       node_transition_score, bit_growth_pct, inventory_days
FROM signals WHERE quarter = 'Q3 2026' ORDER BY type, ticker;

-- Baseline vs anything new
SELECT quarter, supply_index, demand_index, gap FROM signal_snapshot
WHERE label = 'v21-baseline-2026-11-07' ORDER BY quarter_sort_key(quarter);

-- Every decision this project has recorded
SELECT ticker, field, title, pending_update_date FROM methodology
ORDER BY created_at;

-- What Session 23 decided specifically
SELECT field, title FROM methodology WHERE detail LIKE '%session B%' ORDER BY created_at;
```

**Reproducing the production composite without running the app** (this is how the
baseline was frozen, and how any "does it reproduce?" question should be
answered): clone the repo, `sed -n '50,228p' app/api/sheets/route.ts` to extract
the compute functions verbatim, append an export line, transpile with the local
`typescript` package, and execute against rows pulled from Supabase. Never retype
the logic — v17's lesson is that transcribed logic validates the wrong thing.

---

## 1. Full context

**What the tool is for.** One user, one decision: when to reduce SNDK exposure.
SNDK traded from ~$35 at its February 2025 spinoff to roughly $1,450 by May 2026,
about 40× in 15 months, which is what makes the sell-timing question worth a tool.

**The two structural clocks** the thesis rests on. The *supply clock* moves on an
18–24 month lag: fab investment decisions, equipment orders and node qualification
make supply slow to respond. The *demand clock* moves quarterly: hyperscalers
adjust AI infrastructure spending every 90 days. That asymmetry is the source of
the cycle's predictability and the tool's claimed edge.

**v20 evidence qualifies the lag.** Microsoft says ~75% of capex is short-lived
assets (CPUs/GPUs); Alphabet reports 65% servers and networking against 35% data
centers. So most hyperscaler capex converts to demand within a couple of quarters
while fab capex is almost all long-lead. The asymmetry is real but **smaller than
the 6–8 quarters originally assumed, maybe 2–4.** Prefer dated capacity events
over a modelled constant.

**Division of labour.** Chat holds Supabase MCP, EDGAR, DART and the discussion,
so analysis and DB work happen there. Claude Code holds the app, so code changes
happen there. The mitigation for the chat→CC handoff is to write agreed design
decisions to the `methodology` table at the end of a design session, so the CC
spec cites rows instead of restating rationale.

**Why sessions get split.** The v17 rule requires every chart-rendering change to
be verified against the real production component with mocked fetch and real SVG
inspection. That is slow CC work. Mixing it with open-ended design analysis is how
a session runs out of context halfway through and loses the reasoning.

---

**Session 24 (2026-12-05), in one paragraph.** Resumed from the S23 handover (this
file), which was the latest — `main` only had v21. Gate 1: DART had the SK Hynix
filing (Nov 16), Q2 re-derived exactly, Q3 = +151.8%, owner approved the diff, all 8
rows flipped, Q1 2027 placeholders appeared, check clean. Gate 2: C1 built on branch
`claude/project-thread-pizsjn` off `main`; the old code at HEAD reproduced the frozen
baseline to the decimal before anything was compared. Verdict: C1 un-pins the supply
index (Q3 2026 48.1 → 41.6) and makes SNDK matter again, but does not change a single
gap turning point. Chart: `docs/c1-vs-baseline.png`.

## 2. Key decisions made (and why)

### Settled and not to be relitigated

| Decision | Rationale | Session |
|---|---|---|
| **Signal direction: reduce when the gap narrows** | The tool predicts SNDK stock direction, not NAND prices. Gap narrowing = supply outrunning demand = future pricing pressure. Confused in earlier sessions; settled. | v13 |
| **Winsorization at ±60%** | Tool needs directional confidence, not precision. MU Q2 2025 at +193.1% is a one-quarter low-base anomaly. | v13 |
| **Equal vendor weighting** | Market-share weighting adds complexity without meaningful accuracy gain. | v13 |
| **Node score → % map** `{1:−20, 2:−5, 3:0, 4:+15, 5:+35}` | Linear interpolation for fractional scores. | v11 |
| **60/40 node/capex weighting** (was 80/20) | Sensitivity analysis across 8 quarters showed identical signal direction under both. Max delta 5.8pts at Q2 2025. Capex is harder data than AI-extracted node scores. | v15 |
| **Two-source capex architecture** | `capex_actual_usd` authoritative from EDGAR, never AI-touched; `capex_pct` is the charted YoY%; `extraction_notes` records the source. Do not collapse. | v12 |
| **EDGAR is authoritative for financials; AI extraction is authoritative for nothing permanent** | Core principle behind the ingest guard. | v18 |
| **Both P1 lines indexed to Q2 2024 = 0** | YoY% on both sides hid a 2–3× absolute difference and made the gap uninterpretable. | v17a |
| **Trailing supply removed from the main chart** | YoY% conflicts with index units. Available in the momentum view. | v17a |
| **`node_transition_note` rewritten to plain English, immutable** | AI-extracted notes carried layer counts and process specs that obscured the supply-posture signal. All 29 rewritten. | v15 |
| **`bit_growth_pct` standardised to QoQ** | The column mixed QoQ and YoY. | v20 |
| **mgmt_tone and ASP removed from display, kept in DB** | IR teams cluster 3–5 every quarter — no directional signal. ASP is lagging and redundant with TF price. | v15 |
| **SK Hynix rejected as an inventory signal** | DRAM-dominant with a revenue-based denominator; mixing it with MU/SNDK COGS-based days would mislead. | v18 |
| **MU + SNDK as the inventory proxy** | Most transparent reporters. HXSCL and SSNLF don't report in days. | v13 |
| **Inventory on one EDGAR basis, actual days not fixed 90** | Mixed sourcing produced a 160→120 "decline" that was really 154→120. Period-length-neutral by construction. | v20 |
| **HXSCL capex = real DART YoY, not a tier score** | See Lessons. The revision moved four quarters into supply-led territory. | v20 |
| **EDGAR extraction is duration-based, not frame-based** | Frames are assigned lazily; three of five tickers would have read as unreported. | v20 |
| **Consistency check mandatory before close-out** | Validation was per-write, never per-series. | v20 |
| **Kioxia H1 YoY applied to both calendar quarters** | A null is not neutral: the composite averages over whichever vendors carry a value, so a null moves membership underneath the series. Consistency over precision. | v21 |
| **Ingest permanently local-only** | Platform-level IP block by transcript providers, not a rate limit. | v13 |
| **Supabase keep-alive cron, hourly, in `athena-love-splash`** | Daily wasn't enough; this project gets essentially zero organic traffic. Settled — do not re-raise. | v19 |

### Session 25 decisions (owner-approved 2026-12-05)

| Decision | Why |
|---|---|
| **The tool measures fundamentals only. Share price and market perception are out of scope; "safe" says nothing about the stock.** | The backtest showed the gap lags SNDK's price, and the owner wants a fundamentals gauge, not a trading signal. |
| **Meter = % the Momentum gap sits below its trailing 1-year high (this quarter + 3 before, actuals and forecasts). Safe ≤10%, monitor 10–30%, act >30%. A gap ≤0 reads act.** | It answers "is supply catching up?" directly. The zones are fixed, so they no longer move when a new record arrives. A 1-year lookback was chosen over 2 because 2 years kept Q1 2025 pinned to the mid-2024 peak. |
| **Cut-offs are judgment calls; re-check each quarter** (owner: "only time will tell") | There is only one post-AI cycle of history (10 quarters). |
| **User-facing wording says "take action", never "act"** (owner, 2026-12-05) | "Act" read confusingly. The internal zone key stays `act` in code (`Zone`, `ZONE_COLOR`, `ACT_MIN_NARROWING`); only the text on screen changed. Stored commentary had no "act" wording, so the DB was not touched. |
| **No 2017–2023 backfill** | The owner's view is that AI changed memory demand and cycles, so pre-AI history doesn't apply. |
| **NAND tool sales (Lam + AMAT + TEL) are commentary only: one gap-card bullet and a tooltip line. They are NOT in the supply line or meter** (owner, 2026-12-05, S25c) | Formula A (50% layer YoY + 50% tool-sales trailing-4Q YoY lagged 2q) was backtested 2021–26 against TrendForce prices: the gap then ran *against* prices (−0.66 at a 1q lead vs +0.40 for the current line) and read narrowest in Q4 2025, just before the +57.5% Q1 2026 price spike. The tool→wafer lag can't be calibrated from prices (tool buying follows high prices). Data in `equipment_spend`; working in project files `lam-test/`. |

### Session 24 decisions (owner-approved 2026-12-05)

| Decision | Why |
|---|---|
| **Ship C1 (decisions #1–#4) as a bug fix, labelled as not improving the signal** | It fixes a real implementation bug against v13 intent and un-pins the live quarter. It fails criterion 3, so it must not be sold as a better signal. |
| **Carry-forward at read time, not written into `signals`** ("Option A") | The DB keeps only reported values; nothing stale to clean up when the real figure lands. Rule F replaces the stored `provenance = carried_forward` stamp. |
| **Provenance column (#4) not added yet** | With read-time carry, the column's main job (auditing carried values) is done by the API breakdown + rule F. Labelling the other four source classes is still useful but needs a per-cell classification pass the owner should see first. Deferred, not dropped. |
| **`fill-capex.ts` will NOT flip `is_forecast` per row** (reverses a v17 backlog item) | Flipping one hyperscaler at a time breaks "flip all 8 together", which is what keeps rule D quiet and makes the trigger create the next placeholders once. The script's period table also stops at Q1 2026, so it can't fill current quarters anyway. |
| **HXSCL calendar entries key to the DART filing date** | The earnings call carries no capex figure. |
| **The safe/act meter reads the Momentum gap (demand YoY − leading supply) in every view; Momentum is the default view** (PR #23) | The Absorption gap compares a supply *rate* with a cumulative demand *level*, so it widens whenever demand grows and the meter could never say "act". Supersedes v17a's "never revert to YoY% on the gap view": the owner reads shapes, not absolute values. With the switch Q3 2026 reads Balanced and projected Q4 2026 reads act (low confidence 0.35). |
| **Keep two forecast quarters on the chart; the second is speculative** | Owner wants a two-quarter view with a widening cone. Unsourced placeholders now default to 0.25 confidence (was 0.5) so Q1 2027's cone is wider than Q4's. Carried-forward supply is acceptable there. |
| **Node leg = layer-count YoY (C2 #5), ordinal kept only as fallback** (owner: "let's do now", then "Yes, write and ship") | The 1–5 ordinal is inverted against measured layer growth. Layer YoY = count(q)/count(q−4) − 1, from the S23 transition dates (MU 232→276 Q4 2024; SSNLF 236→286 Q3 2024; HXSCL 238→321 Q4 2024; SNDK 162→218 Q3 2024). Cohort average reproduces the `node_layer_count` methodology series exactly (0, 7.1, 25.0, 27.4, 27.4, 13.5, then 0). New columns are additive; `node_transition_score` untouched. |
| **Whole-company capex stays as the direction signal** | Pure NAND capex is ideal but rarely disclosed; the owner wants direction ("is supply growing") over precision. |
| **Commentary rewritten for 7 actual quarters + Q3 2026 actual + Q4 2026 / Q1 2027 forecasts** (config SIGNAL* rows, owner-approved) | Several said inventory fell when it rose; Q1–Q2 2026 claimed new nodes the layer-count data contradicts; Q2 2026 quoted pre-C1 gap numbers. Review file: project files `narratives/commentary-rewrites-2026-12-05.md`. Stale Q3 2026 SIGNAL_FORECAST* rows were left in place (unused now Q3 is actual; deleting them triggered a Supabase confirmation that never surfaced). |
| **Gap summary ("halo") card at the top of the overview, text written by rules, not stored** (owner-approved 2026-12-05) | Stored commentary goes stale whenever a figure changes; rule text is recomputed from the same Momentum-gap numbers as the meter on every load. Window = prior actual, latest actual (anchor, = MAX MU actual quarter), next quarter only if it is a forecast. Q1 2027 deliberately excluded (speculative). The card absorbs the old gap bar, so there is one meter; the bar's hover-to-inspect-a-quarter was dropped. Owner is open to an LLM writer later (as for the Athena finance comments): `buildGapFacts()` in `lib/gapSummary.ts` is the seam. |

### Session 23 decisions — #1–#4 BUILT IN S24; #5–#12 STILL PROPOSED

Twelve rows written to `methodology` (table 31 → 43). Classed honestly: roughly a
third are corrections, five are genuine departures, one is a discovery.

| # | Decision | Reason | Class |
|---|---|---|---|
| 1 | **Winsorize per vendor, then average** | v13's stated intent; the code bounds the cohort average instead. 60/40 and ±60 unchanged. | Correction |
| 2 | **Fixed cohort of 4 with carry-forward** | Extends the Kioxia "a null is not neutral" reasoning. Membership never changes, so levels stay comparable. **Cost: asserts a stale value as current.** | **Departure** |
| 3 | **Supply index rebases outright, no dual display series** | Measured: 0.936 level correlation, 9 of 10 directions agree. The one disagreement is the live quarter. Two permanent definitions is the failure mode this tool keeps hitting. | Consequence of 1 |
| 4 | **`provenance` column is required, not optional** | Carry-forward is only safe if staleness is auditable. Values: `edgar`, `h1_derived`, `band_midpoint`, `disclosed_nongaap`, `carried_forward`. | Departure |
| 5 | **Replace the node ordinal with layer-count YoY** — BUILT S24 | Swaps 60% of the supply leg onto a different data class. | **Departure** |
| 6 | **The layer index is LEADING, not contemporaneous** | An MP announcement leads majority-of-bits by ~2 years. Changes how every reading is interpreted. | **Departure** |
| 7 | **NAND-share weighting CLOSED as rejected** (backlog #14, deferred since v14) | SEMI's 40/60 is industry-wide, yields one common factor, and cancels in a weighted mean — unexecutable as written. Scaling a growth rate by a level share is a category error. Direction is 8/10 robust to plausible weights anyway. | Closure |
| 8 | **Flash Ventures: own USD column, trailing-4Q overlay, state flag. Never in the composite** | A dollar flow averaged with percentages is the tier-score-in-a-percentage-column failure. | Departure (additive) |
| 9 | **Gross capex supersedes Kioxia in principle; deferred to Feb 2027** | Agrees on direction (−2.3% vs −5.5%), but only one YoY pair exists. | Deferral |
| 10 | **NBM goes in the regime-to-action mapping, not the gap** | Changes what the tool *recommends*, not what it measures. | **Departure** |
| 11 | **Band convention: low/mid/high = decade+2/+5/+8** | Derived, not chosen, which is what v21 §10.10 asked for. | Correction |
| 12 | **TrendForce relabeled as forecasts; `pricing` needs `published_date` + a forecast flag** | Not a change we chose — it was already true. | Discovery |

**On #10, the part v21 under-weighted.** v21 framed NBM only through its *floors*:
downside damped, sell signal later and shallower. The contracts also have
**ceilings**. ~50% of FY2027 bits and ~two-thirds of FY2028 are capped with the
committed share rising, so SanDisk captures materially less of the current price
spike than peers — and that is already in the actuals, with SanDisk's realised
pricing contribution far below MU (+30%), SK Hynix (mid-20s%) and Samsung
(high-teens%) in the same quarter. **The ceiling is binding now.** With SNDK up
~40× on a pricing thesis, the equity is priced against spot economics SanDisk has
contractually agreed not to fully realise. That is a reduce-exposure argument
independent of the gap turning, and the monitor as designed would never surface it.

---

## 3. Lessons learned

**S25: test a signal against the thing it is meant to time, before tuning it.** The
meter was built and tuned (min/max zones, layer leg, card) without ever being scored
against SNDK's share price. The first scoring showed the premise points the wrong way for
stock timing. The suspected bug (moving zones) changed nothing. Score first, then tune.

**S25: the cloud proxy blocks Yahoo and Stooq price APIs.** Month-end closes came from
digrin.com via WebFetch (adjusted and real columns). Check for splits: SNDK went 8:1 in
Nov 2026 and SOXX also shows a break in Nov 2026.

**S24: an acceptance test can pass by construction.** Criteria 1 and 2 were always
going to pass once clipping moved per vendor — SNDK is the only vendor inside ±60,
so it has to matter. Only criterion 3 tested anything, and it failed. Write
acceptance criteria that could fail.

**S24: check the scale of both sides before tuning one.** The gap is supply index
minus demand index; demand spans ~280 points, supply ~45. No supply-side change can
move the gap's turning points while that holds. Four sessions of supply work went in
before this was measured. Measure it first next time.

**S24: reproduce the baseline before comparing against it.** `compare-supply.ts
--ref=HEAD` reproduced all 11 snapshot rows exactly before the new code was run.
Without that, any difference could have been the harness.

**S24: a local dev server runs whatever branch its folder is on.** The owner's launcher
(`Launch Local Apps.command`) starts `npm run dev` in `~/nand-cycle-monitor` without
touching git, so port 4000 kept serving the stale branch after a merge. The launcher now
prints a "Code versions" line per repo (branch, commits behind origin/main); it never
pulls on its own. Check `localhost:4000/api/sheets?action=data` for
`supplyByQuarter[q].vendors` to confirm a server is on post-C1 code.

**S24: Supabase execute_sql can stall on a hidden confirmation.** A statement containing
DELETE timed out waiting for an approval the owner never saw. Keep writes as plain
upserts where possible and run deletes separately.

**S24: DART is not reachable from every environment.** The cloud shell proxy refused
it; the Chrome extension was offline; the desktop built-in browser worked. Try the
built-in browser first next time rather than spending calls on the shell.

**Verify arithmetic carried between sessions before building on it.** v21 §3.4's
"36.3" was carried into the S23 prompt as the de-risk evidence and as a partial
answer to the kill condition. It was arithmetic for a composite the app does not
implement. The prompt's own instruction — verify it first, stop if it doesn't
reproduce — is the only reason this was caught. **Hand arithmetic that is
internally correct can still be arithmetic about the wrong thing.**

**"Unreached, not unavailable" applies to itself.** v21 made this a lesson about
the Kioxia calendar, then recorded the gross capex base as needing a paywalled
transcript host. It was in SanDisk's own investor deck. One version later, the same
error. **Check the company's own materials before concluding a figure is behind
someone else's wall.**

**A defect class can have variants worth naming separately.** v21 named "absent
data silently becoming a plausible number" and counted three instances (v17 nulls
rendering as zero in Recharts, v20 the demand index averaging three tickers
instead of four, v21 the vendor average running on two instead of four). S23 found
a fourth that is the mirror image: **present data becoming no number at all.** Same
root cause, opposite symptom, and it would not have been caught by looking for
nulls.

**A placeholder in a typed column is more dangerous than a null**, because
downstream arithmetic consumes it silently. HXSCL's tier scores sat in
`capex_pct` and understated supply growth by 2.5× to 32× in every single quarter,
always in the same direction — a systematic bias toward HOLD inside the one signal
built to say when to sell.

**A fix applied locally does not generalise itself.** v17 spent three rounds
hunting a null-rendering-as-zero bug in Recharts and fixed it correctly, in that
one place. The same pattern produced the demand-index defect a cycle later in a
different layer. **When a defect is found, ask what class it belongs to, not just
where it is.**

**A decision recorded as made is not a decision executed.** v20 reasoned carefully
about where the runbook should live, wrote the conclusion down, and the file never
reached the repo. Nothing in the process checks that. **Where a decision has a
physical artifact, verify the artifact exists before the next session builds on
it.**

**Ask what the instrument can physically show before reading its output.** The
+47.7 ceiling was found by reading the formula's bounds, not by looking at the
chart. The chart looked fine.

**Checks that cry wolf get ignored.** The first consistency check flagged twelve
rows, eight structurally expected. Tightened so any output means act, then
validated with a negative control — an empty result from an unvalidated check is
indistinguishable from a broken one.

**Two independently-derived numbers agreeing is the cheapest validation
available.** The DART-derived SK Hynix Q2 2026 matched a press figure found in
August by a different route. Flash Ventures matched SanDisk's own disclosure in
five quarters. Each took seconds and each materially raised confidence.

**When arithmetic doesn't close, that's the finding.** $378M − $54M ≠ $148M looked
like a reconciliation failure and was the discovery that SanDisk has three distinct
capex measures. The instinct to force agreement would have buried it.

**Validate the method on the real prior quarter, not a synthetic case.**
Recomputing Q2 2026 from scratch and matching all five values is what justified
trusting Q3. One query.

**Press dates and company statements disagree, and it matters.** Two of four
layer-count transitions moved by a quarter when re-derived from transcripts. More
importantly the transcripts revealed that an MP announcement leads
majority-of-bits by about two years, which changed what the index *means* rather
than just when it steps.

**Numbering a document is not versioning it.** Two branches, one number, a lost
doc, and the first 20 minutes of v20 spent reconstructing which doc was current.
The convention existed; applying it was the fix. **As of S23 the model changed
again — one living doc, renamed per session — which removes the problem rather
than managing it.**

**The database was a better record than the handoffs.** `forecast_history`
recovered what the lost v18 session did. When a doc goes missing: query first,
reconstruct second.

**Volume of change is itself a risk.** Twelve decisions in one day exceeds what one
validation pass can attribute. This is why C is split in two and why the baseline
exists.

**Do not treat delegation as ratification.** The owner said at 14:13 he could not
see the data and would rely on Claude's judgment, and at 15:11 that he had not
followed or validated many of the changes. Both pushbacks he made were procedural,
not substantive.

**Write the handover when asked.** Claude twice began one unprompted in S23 because
the project convention is that sessions end with one. Pattern-matching on
convention is not the same as the owner calling the session over.

**Older, still-standing process lessons:** specify exact lines and show a diff
before any change >10 lines (CC rewrote a whole component for a small fix, +149/−45);
never merge without reading the diff; `git revert HEAD -m 1` for merge commits;
Recharts tooltips need `pointerEvents: 'auto'` for clickable links; dual Y-axis
hides the gap, which is the signal — single shared axis always wins; never
manipulate scale to make a flat line look interesting.

---

## 4. What was achieved (session log)

Reverse chronological. Sessions before v13 are summarised; the detail is in the
older files, which are left as they were.

### Session 24 — 2026-12-05, Gate 1 close-out + Gate 2 C1 + meter switch + C2 #5

**C2 #5 (layer-count node leg), PR #23, commit `5a18553` + data.** Migration
`add_node_layer_columns`; one UPDATE filled 46 vendor rows; SELECT confirmed 46/46.
Preview API (Vercel, PR #23 head) shows `nodeSource: layer_yoy` for every vendor.
Leading supply now: Q2 2024 −3.1, Q3 2024 17.6, Q4 2024 25.2, Q1 2025 33.5,
**Q2 2025 34.8 (peak)**, Q3 2025 20.7, Q4 2025 13.9, Q1 2026 5.8, Q2 2026 14.3,
Q3 2026 17.5. Supply now peaks in 2025 and falls into 2026, instead of rising to
the capex ceiling. Momentum gap: Q3 2026 = 104.5 − 17.5 = 87.0, the widest on
record, so the meter reads **safe**; projected Q4 2026 reads **Balanced** (low
confidence). Gap-leads-ASP correlation on changes 0.84 vs 0.49 for C1 (n small,
same mix caveat as below). Smoothing the layer step function is deferred.

**Demand forecast refresh (owner-approved card).** Q4 2026 hyperscaler rows were
July estimates (65/85/40/100, avg ~72%), set before the October calls, and showed
a false slump from 104.5%. Rewritten from October guidance as implied Q4 = FY
guide − 9M actuals: AMZN 12.2 (~$220B guide; Q3 release verified), GOOG 144.3,
META 166.3, MSFT 45.8 (">$50bn" scaled to cash basis); confidence 0.6, basis
cites source. Q4 demand now ~+95%. Caveat: AMZN's guide implies Q4 $44B after
$77B in Q3; at Q3 run-rate demand would be ~+115%. **Lesson: refresh forecast
rows in the same sitting as flipping a quarter; they go stale at every earnings
round.** Demand placeholders now carry forward at read time (commit `b145dd6`,
same rule as supply), so Q1 2027 shows ~+93%. Meter: safe for Q4 2026 and Q1 2027.
Commentary refreshed for Q3 2024, Q4 2024, Q4 2025, Q1–Q3 2026 and both
forecast quarters (16 config rows, verified). Review file: project files
`narratives/commentary-refresh-layer-2026-12-05.md`. Open: the meter reads act
for Q3 2024 – Q2 2025, right before the price spike; test whether that is a
false alarm before trusting act signals.


- DART: SK Hynix Q3 2026 분기보고서 `20261116001715` (filed 2026-11-16). 유형자산의 취득:
  Q1 7,657,403 / H1 18,328,836 / 9M 30,998,642; 9M 2025 comparative 15,648,350.
- Q2 2026 re-derived = 10,671,433 ✓; Q3 2026 = 12,669,806; YoY +151.8% (stored YoY
  method also reproduces Q2's 146.4).
- `signals`: one UPDATE flipped all 8 Q3 2026 rows (HXSCL capex 151.8 + note),
  verified by a separate SELECT; trigger created 8 Q1 2027 placeholders.
  Consistency check A–F: zero rows. Rule F negative control fired as expected.
- Code (PR from `claude/project-thread-pizsjn`): `lib/supply.ts` (new composite),
  `app/api/sheets/route.ts` (uses it; stale "80/20" comment removed with the old
  block), `scripts/compare-supply.ts` (before/after harness), this doc,
  `docs/c1-vs-baseline.png`, `AGENTS.md` pointer.
- Results (live rows after the flip):

| Quarter | baseline supply | C1 supply | baseline gap | C1 gap | vendor ASP avg (n) |
|---|---|---|---|---|---|
| Q2 2024 | 0.0 | 0.0 | −100.0 | −100.0 | 15.0 (3) |
| Q3 2024 | 32.0 | 22.5 | −77.0 | −86.5 | 14.3 (3) |
| Q4 2024 | 27.1 | 15.3 | −112.1 | −123.9 | −0.7 (3) |
| Q1 2025 | 29.4 | 23.9 | −108.5 | −114.0 | −7.8 (4) |
| Q2 2025 | 33.9 | 28.2 | −135.7 | −141.4 | −6.0 (3) |
| Q3 2025 | 24.8 | 25.5 | −163.0 | −162.3 | 6.0 (4) |
| Q4 2025 | 31.5 | 29.0 | −196.6 | −199.1 | 25.7 (3) |
| Q1 2026 | 27.6 | 26.9 | −216.5 | −217.2 | 37.5 (2) |
| Q2 2026 | **48.1** | 38.4 | −270.6 | −280.3 | — (0) |
| Q3 2026 | **48.1** | 41.6 | −333.7 | −340.2 | 24.3 (3) |
| Q4 2026 (f) | 47.5 | 38.8 | −342.0 | −350.7 | |

- Criterion 1 (nothing at the max): **pass**. Criterion 2 (SNDK matters): **pass** —
  SNDK −5.5 → +20 moves Q3 2026 by +2.5; but dropping SNDK returns it to 48.1, since
  the other three all clip at +60. Criterion 3 (tracks ASP better): **fail / no
  change** — gap direction agrees 9/9; gap-leads-ASP correlation −0.72 → −0.67
  (levels), −0.63 → −0.48 (changes), n = 6–8. **Mix caveat:** the ASP average has
  2–4 reporters per quarter with changing membership and none in Q2 2026; the
  correlation differences are noise.
- Supply index alone: direction agrees 8 of 9 quarters with the baseline; the
  disagreement is Q2 → Q3 2026 (baseline flat at the ceiling, C1 +3.2), as S23
  predicted.

### Session 25c — 2026-12-05, NAND tool sales as commentary

New table `equipment_spend` (vendor, quarter, nand_musd; public read): Lam systems revenue ×
NAND share (Q1 2021–Q3 2026), AMAT Semi Systems × Flash share (fiscal quarter ends ~1 month
after the calendar quarter; 2025 recast for 200mm), TEL non-volatile-memory new-equipment
sales (Q2 2024–Q3 2026, ¥ at a constant ¥150/$). `/api/sheets` adds `equipmentByQuarter`
(total $M + like-for-like YoY vs the same quarter a year earlier). `lib/gapSummary.ts`
`equipmentRule` speaks only at ≥+50% YoY ("Supply warning…") or ≤−25% ("Supply easing…");
the chart tooltip shows "NAND tool sales $X, ±Y% YoY" on actual quarters. Q3 2026: $2.7B,
+100% YoY (trailing-4Q only +14%). Correction to an earlier claim: Q3 2026 is the highest
combined spend since 2022, not a record; 2021 was higher. Lam alone is at a record. Refresh:
add the three vendors' rows when flipping a quarter (Lam/AMAT 8-K + call, TEL quarterly deck).

**S25c follow-up (owner, 2026-12-06):** the tooltip line became a proper bullet, and both the
card and the tooltip now fire only on a material move, at |YoY| ≥ 50% in either direction
(`EQUIP_MATERIAL_YOY`). They point at the wafer window 2–4 quarters out
(`equipmentSignal()` in lib/gapSummary.ts). For example, Q3 2026 at +100% reads "watch for
more supply Q1–Q3 2027". It fires historically in Q1–Q4 2023 (down), Q1–Q3 2025 (up) and
Q3 2026 (up), and stays quiet on the −30% reads in Q4 2025 and Q1 2026. The lag is a window
because the backtest could not pin it.

### Session 25b — 2026-12-05, data and signal QA (read only)

Owner asked for a step back after the day's fixes: are the data and what the tool shows
sound for judging fundamentals? Checked all 96 `signals` rows, `pricing`, the live API and
the code on `main` + PR #26. Nothing written to the DB. **Verdict: the headline holds.**
Demand growth (69% → 104.5%) runs far ahead of supply growth (peak 34.8 in Q2 2025, 17.5
now). No error found changes an actual quarter's reading. All 24 hyperscaler YoY cells from
Q2 2025 on recompute exactly from the EDGAR dollars. Vendor capex errors are mostly hidden by
the ±60 per-vendor clip. Layer count at zero for 2026 matches the industry: Samsung V10 is
unconfirmed for H2 2026, SK hynix 375-layer is targeted for end-2026, BiCS10 for 2027.
With corrected TF rows, the gap correlates 0.7 with same-quarter TF price and 0.4 one
quarter ahead (n = 9), so it's coincident, not leading. Regressions found: commentary
quoting old TF values, the stale share-price framing (fixed above), and PR #24's
vendor-refresh note (carried in below). Issues and fixes are listed in Open questions → S25b.

Carried in from PR #24 (would otherwise be lost to the S24→S25 rename): vendor Q4 2026
rows refreshed too (owner-approved). MU 85 → 113.4 (FQ1 FY27 guide ~$11.5B *net* vs
$5.389B *gross*, different bases, clipped either way; becomes actual ~Dec 17). SSNLF
32 → 49.2 (base error, see Open questions). HXSCL and SNDK stay null/carried. Q4 cone stays
wide because confidence is the min across rows (0.35).

### Session 25 — 2026-12-05, meter false-alarm backtest

Question: were the meter's 2024–25 "act" calls false alarms? Report and script are in
project files `meter-test/` and `scripts/meter-backtest.py`. Read-only, with nothing
written to the DB. Gap = demand YoY − leading supply, from the live API. A reading counts as
known 2 months after quarter end. Stock = WDC holder package before the Feb 2025 spin
(WDC + ⅓ SNDK), SNDK after (8:1 split Nov 2026 adjusted). Prices: digrin month-end.

| Quarter | Gap | Meter (today = real-time replay) | Stock +1Q | +2Q | SOXX +1Q/+2Q |
|---|---|---|---|---|---|
| Q2 2024 | 82.6 | safe | +11% | −2% | −7/−10 |
| Q3 2024 | 47.2 | act | −12% | −12% | −3/−5 |
| Q4 2024 | 47.3 | act | −20% | +12% | −2/+18 |
| Q1 2025 | 35.3 | act | +39% | +492% | +20/+45 |
| Q2 2025 | 34.7 | act | +326% | +1111% | +21/+44 |
| Q3 2025 | 53.3 | monitor | +185% | +659% | +19/+92 |
| Q4 2025 | 54.6 | monitor | +167% | +147% | +62/+45 |
| Q1 2026 | 73.0 | safe | −8% | −57% | −10/n/a |
| Q2 2026 | 75.7 | safe | −54% | — | n/a |
| Q3 2026 | 87.0 | safe | not yet | | |

Rules compared. Current meter: 4 act calls, 1.5 right, 2 badly wrong, and it missed the
2026 top. Act if gap < 0 or < 25: never fires. Convergence (supply up 2 quarters while
demand eases): Q4'24 and Q2'25, 0.5 right. Contrarian hypothesis (act if gap ≥ 70): Q2'24,
Q1'26, Q2'26, 2 right and 1 mixed, and it caught the top. n = 8 from one cycle, so this is a
hypothesis only. Also uses today's revised data, not point-in-time vintages.

**Data issue:** the `pricing` table disagrees with TrendForce's published start-of-quarter
blended NAND contract guides: Q2'24 −17.5 vs +13–18; Q3'24 −10 vs +5–10; Q4'24 −12.5
vs −3–8; Q1'25 −7.5 vs −10–15; Q3'25 17.5 vs +5–10 (wafer +8–13). Q2'25 12.5 is the
*wafer* guide (+10–15); TrendForce gave no blended figure that quarter. Q4'25 7.5 matches.
Q1–Q2 2026 not re-checked. **Fixed 2026-12-05 (owner chose "fix 5 rows"):** Q2'24 15.5, Q3'24 7.5, Q4'24 −5.5, Q1'25 −12.5, Q3'25 7.5; Q2'25 kept at 12.5 with its note relabelled as the wafer guide. Every note cites its source; verified by a separate SELECT. The backtest table's TF column predates this fix.

**Meter rework (same session, owner-approved design).** `lib/gapSummary.ts`: `GapPoint`
gains `peakGap`, `peakQuarter`, `narrowing`; `zoneFor(narrowing)`; piecewise strip position
(0% → 95, 10% → 66, 30% → 33, 60%+ → 5) so the card's 33/66 shading still lines up.
Labels: "Gap holding or widening · safe" / "Gap narrowing · monitor" / "Gap narrowing
fast · take action". Headlines and the forecast bullet now speak in "% below its 1-year high".
`app/page.tsx`: strip end labels, a "x% below 1-yr high" line under the gap number, and the
marker tooltip. Replay: Q2'24 safe, Q3'24–Q1'25 act (−43/−43/−57%), Q2'25 monitor (−27%),
Q3'25–Q3'26 safe, Q4'26f safe (−9%), Q1'27f monitor (−13%). Before/after card
screenshots are in project files `meter-test/`. Known quirk: when the prior quarter was also
at its own 1-year high, its marker sits under the latest dot.

### Session 24b — 2026-12-05, gap summary card

- New `lib/gapSummary.ts`: `buildGapFacts()` (prior / latest actual / next forecast, meter positions, record flags, act/safe thresholds in points) and `rulesGapSummary()` (state label, headline, up to 3 bullets).
- Price-check bullet (owner asked, 4–5 bullets OK if plain English): latest TrendForce contract-price QoQ at or before the latest actual (usually one quarter behind, named in the text) with its streak; it says whether pricing agrees with the gap or contradicts it. Wording says "TrendForce has prices up/down" because 6 of 9 TF rows are start-of-quarter forecasts (S23 caveat), not realised prices. Replay (corrected S25b, after the TF row fix): Q1 2025 read act while TF prices were falling (−12.5%), and Q2 2025 read act as they turned up (+12.5%). The gap trough lags the price trough by about a quarter.
- `app/page.tsx`: `GapSummaryCard` at the top of the overview (headline, bullets with the forecast bullet greyed and confidence-worded, gap in points, change vs prior, zone-shaded meter with prior/latest/forecast markers). `GapBar` and the chart hover state were removed.
- Live data (Q3 2026): "Demand pulls further ahead of supply, to the widest gap on record". Gap 87 pts (+11 vs Q2); Q4 2026 forecast ~79 pts, low confidence, 28 pts above act.

### Session 23 — 2026-11-07 (third session that day), signal redesign

Scope: analysis and decisions only, no application code. Worked all seven items in
the v21 Session B prompt plus the two deferred small items.

**Written and verified:**
- **12 methodology rows** (31 → **43**), one per decision in §2
- **8 `signals.bit_growth_pct` corrections** from the band audit, each with its
  quote basis appended to `extraction_notes`:

  | Ticker | Quarter | Was | Now | Basis |
  |---|---|---|---|---|
  | MU | Q2 2024 | −5 | −2 | "low single-digit" |
  | MU | Q3 2024 | 7 | 8 | "high single-digit" |
  | MU | Q1 2025 | −3 | −2 | "low single-digit" |
  | SSNLF | Q4 2024 | −2.5 | −2 | "low-single percentage" |
  | SSNLF | Q2 2025 | 22.5 | 28 | "high 20%" — largest error |
  | HXSCL | Q1 2025 | −17.5 | −18 | "high-teen" |
  | SNDK | Q4 2025 | 22 | 2 | quote gives 22% YoY **and** low single digits QoQ; column is QoQ |
  | SNDK | Q1 2026 | 18 | null | "18% fiscal year-to-date" is neither QoQ nor YoY |

  The last two resolve LOW backlog items carried since v17 and v20, with evidence.
- **New `signal_snapshot` table + 11 frozen rows.**

**Found:**
- v21 §3.4's 36.3 **failed to reproduce**; the real composite returns 45.0 and
  SNDK moved it by 0.0. Root cause: winsorization order plus leg-by-leg
  membership.
- The supply index has been at its arithmetic maximum for three quarters.
- Membership handling, not clipping order, decides the **sign** of the current
  quarter: shipped flat/pinned, nulls-as-zero −2.8 (down), complete-only +1.0 (up),
  carry-forward +3.2 (up).
- The node ordinal is a one-way ratchet (3.00 → 5.00 over ten quarters, never
  falling) and is **inverted** against measured layer growth.
- **Layer-count dataset built, then re-sourced from transcripts at the owner's
  request.** Two dates moved: MU 276L/G9 Q3 2024 → **Q4 2024** (the Q3 call still
  names 232-layer as leading; the Q4 call is the first to say "G8 and G9 NAND nodes
  are ramping in high volume"); SSNLF 286L/V9 Q2 2024 → **Q3 2024** (Q2 call: "plan
  to start mass production of V9 TLC in the third quarter", contradicting
  TrendForce's April date). Revised series (cohort avg YoY %): Q2 2024 0.0,
  Q3 2024 +7.1, Q4 2024 +25.0, Q1 2025 +27.4, Q2 2025 +27.4, Q3 2025 +13.5,
  Q4 2025 → Q4 2026 all **0.0**. The conclusion survived re-sourcing.
- **Gross capex Q3 2025 base = $387M**, found in SanDisk's own Q1 FY2026 deck.
  Only five consecutive quarters of gross capex exist, so only one YoY pair is
  computable.
- **Flash Ventures: twelve quarters derived**, five two-source confirmed, crossover
  datable to Q1 2026.
- **TrendForce is six-ninths forecasts**, answered from the `pricing` table's own
  `notes` column with no research needed.
- **Provenance census** of all 375 populated cells.

**Corrections to v21's own record:** the handoff **was** pushed (`502cfd0`,
`AGENTS.md` points at it), and the gross capex base was never paywalled.

**Not done, deliberately:** no application code changed, no `is_forecast` flips,
no TrendForce pricing written, no schema change beyond `signal_snapshot`.

### Session 22 — 2026-11-07, superseded

A first consolidated handoff written at the end of Session 23's work. Superseded by
this document, which carries the full history Session 22 only pointed at.

### Session 21 — 2026-11-07 (second session that day), Q3 2026 close-out attempt

Ran the Session A scope early, found it couldn't complete, and found that part of
the reason it had been scheduled late was wrong.

- **The calendar was wrong in both directions.** Kioxia is not a late filer
  (tanshin 2026-10-30, semi-annual securities report 2026-11-06, both ~2 weeks
  earlier than estimated). SK Hynix alone trails. Kioxia being assumed unavailable
  is the only reason the Q2 2026 SNDK capex row sat null, and that null was silently
  shrinking the vendor average.
- **Validation passed 5 of 5** on Q2 2026 capex; two procedure errors fell out of
  doing it rather than trusting it (MSFT is not a direct single-quarter tag; the
  GOOG/META note described the Q3 shape as if general).
- **SanDisk has three capex numbers**, closing v20's supersede-or-complement
  question as a false binary.
- **Kioxia capex is contracting**, −5.5% YoY — the only pure-play NAND capex series
  in existence shrinking while the blended vendor average reads supply-led.
- **SanDisk discloses no bit growth and no ASP in any form**, confirmed by reading
  the full Q1 FY27 call.
- **NBM contracts blunt the sell signal** — thesis-level, written as a methodology
  row.
- **The transcripts table stopped being written in May.**
- **The runbook was never actually in the repo**, so v20's careful separation was
  never executed; merged back into the handoff.
- Written: SNDK Q2/Q3 2026 `capex_pct = −5.5`, quotes and notes; 4 methodology rows
  (27 → 31); consistency check zero rows.

### Session 20 — 2026-11-07 (first session that day), methodology

Started as a routine Q3 2026 ingest, became a methodology session because
validating the ingest surfaced defects in the data and then in the core metric.

- **The v18 version collision** diagnosed and the naming rule restated. The real
  v18 (2026-08-09) is lost; `forecast_history` reconstructed what it did.
- **Inventory recomputed on one EDGAR basis**, 9 quarters MU + 7 SNDK.
- **HXSCL capex switched from tier scores to real DART YoY**, Q2 2024 → Q2 2026
  backfilled. This produced the historical revision that broke the write-up's
  "demand-led in every quarter" claim: Q4 2024 −63.6 → **+40.2**, Q2 2025 +0.8 →
  **+22.1**, Q2 2026 −6.7 → **+23.8**, Q3 2026 −42.3 → **+51.4**.
- **META Q2 2026 `capex_actual_usd` backfilled**, fixing a 16.6-point
  understatement of the demand index.
- **Duration-based EDGAR extraction** replaces the frame-only rule.
- **The supply index ceiling identified** (+47.7) and the growth-alone gap widening
  proven by simulation.
- **DRAM contamination identified** as able to invert the NAND conclusion.
- Q3 2026 hyperscaler and vendor capex written; Q3 2026 transcript fields for all
  8 tickers; 7 methodology rows (20 → 27); `INGEST_RUNBOOK.md` written (though
  never actually committed).
- Access unblocked: `data.sec.gov`, `www.sec.gov`, `dart.fss.or.kr`.

### Session 19 — 2026-09-15, infrastructure only

Not run from this repo — came out of an `athena-love-splash` session prompted by
Supabase inactivity-pause emails. A `_keepalive` table plus a narrow
`bump_keepalive()` RPC, called by a launchd agent. **Addendum 2026-09-22:** daily
wasn't enough for this project specifically (it gets essentially zero organic
traffic, unlike `boating-dashboard`), so the interval went hourly. Fallback if
that ever fails: `pg_cron` inside Supabase.

### Session 18 (real) — 2026-08-09, LOST

Recorded the Q2 2026 ingest. Never located. `forecast_history` shows it flipped
Q2 2026 to actual, rewrote the Q3 2026 forecasts, and wrote Q4 2026 twice.

### Session 18 (May branch, mislabeled) — 2026-05-11

The file `HANDOFF_v18 - Pretty good baseline WITH forecasting.md`, which caused the
numbering collision: a descriptive suffix replaced the version/date stem, so there
was no date to order by. Content is real — ingestion-guard spec with a per-field
protection policy, earnings calendar research, Kioxia identified as a missing
first-class ingestion source.

### Session 17a — 2026-05-10, forecasting shipped

16 forecast rows (Q2 + Q3 2026 × 8 tickers), `is_forecast` /
`forecast_confidence` / `forecast_basis` schema, dotted forecast lines, confidence
bands, vertical Actuals/Projected divider, confidence gauge, TF price forecast dot,
the `extractBullets()` / `renderBulletText()` HTML pipeline, and baseline tag
`v1.0-pre-forecast`.

### Session 16 — 2026-05-09

`storage_score` + `storage_quote` added and all 32 hyperscaler rows scored;
StoragePanel and AiUrgencyPanel on P2; AI urgency and Storage hunger overlays on
P1; all 32 hyperscaler `capex_actual_usd` filled via EDGAR; the Demand Absorption
Gap vs YoY Cycle Momentum chart toggle; 8 momentum narratives.

### Session 15 — 2026-05-08

80/20 → **60/40** weighting with the sensitivity analysis that closed the debate;
all 29 `node_transition_note` fields rewritten to plain English; gap bar scrubber
wired to chart hover with normalised position; P2 trimmed to 4 signals; P2 vendor
dropdown and `?quarter=` deep-link; `nand_thesis_v1.md` written and peer reviewed.

Peer review confirmed the thesis correctly focuses on supply additions rather than
spot pricing, recognises the 18–24 month capital cycle, separates
leading/middle/lagging, and treats NAND as oligopolistic. Accepted limitations:
hyperscaler capex is an AI-infrastructure proxy not pure NAND demand; the node
score is subjective and culturally variable across vendors (the reason for 60/40
rather than 80/20); single-vendor inventory proxy.

### Session 14 — 2026-05-08

Claude Code reference doc written. Documented BUG-1: the code did 80/20 while the
spec said 60/40. Null-guard fix in the P2 evidence panel so null `inventory_days`
stopped rendering as "0 days".

### Session 13 — 2026-05-07

**The three-signal model established** — the most important analytical finding of
the early sessions. MU `capex_pct` corrected across 6 quarters against SEC 8-Ks
with an annual-sum crosscheck. All 32 vendor `node_transition_note` fields
reviewed; MU Q3 2025 was the only scoring error (AI read a "10% structural NAND
wafer capacity cut" as contraction when it was a transition mechanism with
leading-edge fully utilised; 1 → 3). TrendForce pricing sourced for 8 quarters.
Winsorization and equal weighting both confirmed sufficient.

### Sessions 9–12 — 2026-05-05 to 2026-05-07

Architecture redesigned: Supabase replaced Google Sheets. OpenAI removed,
Claude-only extraction. `node_transition_score` column added and all 28 vendor rows
scored. Hyperscaler capex switched to 10-Q actuals. Two-mode ingestion architecture
designed. EDGAR XBRL refresh pipeline built; `capex_actual_usd`, `capex_filed_date`,
`edgar_frame` columns added.

### Sessions 1–8 — through 2026-05-04

Infrastructure: Vercel, GitHub, Google Sheets, service account. Dual Claude+OpenAI
extraction. Ingest UI with URL override, quarter-mismatch detection, divergence
panel. Design system v4. P1 and P2 built and deployed. Transcript sources mapped
(Motley Fool works for US filers; Yahoo, Seeking Alpha, GuruFocus and Morningstar
historical never work server-side).

---

## 5. Next steps

Three gates. **Do not skip ahead** — the ordering is the point.

### Gate 1 — DONE (S24, 2026-12-05)

Remaining MED item: none. Calendar updated above with the Nov 16 date.

### Gate 2 — C1 BUILT (S24); merge the PR

Merging deploys (Vercel auto-deploys `main`). After merge: freeze a new
`signal_snapshot` label `c1-2026-12-05` from the live endpoint so C2 compares
against C1, not v21. Then do the config-narrative pass the rebase row called for
(absolute figures in `config` SIGNAL rows and the write-up are now stale).

### Gate 3 — C2, new signals (scale question ANSWERED in S24: meter now on the Momentum gap)

**New precondition from S24: decide the scale question first.** Gap = supply index −
demand index, and demand moves ~6× more than supply, so the gap's turning points are
set by demand alone. C2 swaps the node leg, which can't change that either. Options
to put to the owner: (a) z-score or range-normalise both indexes over a frozen window
before differencing (overlaps the deferred "normalization" item), (b) compare
direction-of-change on each side instead of levels, (c) accept that the gap is a
demand gauge and judge supply on its own panel. Recommend measuring (a) and (b) with
`compare-supply.ts`-style harness on live rows before any C2 code.

Scope: decisions #5, #6, #8, #10, #12. `node_layer_count` replacing the ordinal
(full series is in the methodology row — use it, do not re-derive; keep
`node_transition_score` in place); `flash_ventures_net_usd` with trailing-4Q
overlay and state flag; `nbm_committed_bits_pct`; NBM threshold change in the
regime mapping; `published_date` + forecast flag on `pricing`; NAND-pure capex
reference line. Freeze a new `signal_snapshot` label before changing anything.

---

## 6. Open questions / known issues

**New in Session 25b (data QA; full scorecard in project files `qa/data-qa-scorecard-2026-12-05.md`):**

- **FIXED (owner OK, 2026-12-05): commentary quoted the pre-fix TrendForce prices** in Q2 2024,
  Q3 2024 and Q1 2025, in both views (6 `config` rows): "glut intact" (now +15.5), "TrendForce
  −10%" (now +7.5), "declines ease −7.5%" (now −12.5). Those clauses are rewritten; verified by SELECT.
- **Forecast demand YoY uses a different formula from actual quarters.** Actual = mean of the
  four `capex_pct`; forecast = `forecastDemandIndex / demandIndex(q−4) − 1` (app/page.tsx).
  Q4 2026: 92.2 vs 94.9 on the same rows. **FIXED in PR #28:** API `forecastDemandYoY` (mean basis)
  feeds the meter and the Momentum chart. Q4 2026 now reads 75.8 pts, 12.9% below the high → **monitor**.
  `forecastMeta[q].carriedCapex` names the carried vendors, and the card says so (Q4: SK Hynix, SanDisk).
- **Q4 2026 forecast is 9.8% below the 1-year high, 0.2 pts inside "safe".** The demand seam
  (→12.9%) or SanDisk's carry (→ up to 17%) each flip it to monitor.
- **SanDisk capex −5.5 is carried into Q4 2026 / Q1 2027**, but Kioxia+SanDisk's FY2026 plan
  is reportedly +41% YoY (TrendForce, 2026-06-01), so H2 must be sharply up. Flag as low
  confidence; don't invent a number.
- **FIXED (owner OK, 2026-12-05): Samsung Q4 2026 row 49.2 → 34.1, verified by SELECT; Q4 gap now ~77 pts, 11% below high, monitor.** Was: Samsung Q4 2026 forecast base is wrong. Samsung's Q3 2026 release gives 9M 2026 56.9T,
  +24.7T YoY, so 9M 2025 = 32.2T, not the 34.3T derived from stored YoY rates. Q4 2025 =
  52.7 − 32.2 = 20.5T, so Q4 2026 ≈ 27.5/20.5 − 1 = **+34%, not +49.2%**. Samsung's 2025
  quarterly rows mix slide-deck "PP&E purchase" and release "capex" bases (immaterial for actuals).
- **MU Q4 2025 `capex_pct` 81.3 vs 68.1 from the stored dollars** (5,389 / 3,206). Clipped at
  +60 either way, so it doesn't matter. Fix it at the next MU ingest.
- **Q3 2026's "widest gap on record" rests on Amazon's +120%** ($54B → $77B in one quarter).
  Re-check at the Q4 ingest.

**New in Session 25:**

- **Re-check the 10%/30% cut-offs each quarter** (one post-AI cycle of history).
- **TrendForce `pricing` Q1–Q2 2026 rows not re-checked** against press releases (2024–25 fixed in S25).

**New in Session 24:**

- **Gap card amplifies the meter.** The card's state label and "act" headline come straight from the meter's min–max zones (thresholds move as new extremes arrive; today act < ~51 pts, safe > ~70 pts). Run the 2024–25 false-"act" test before trusting a red card. Replaying the rules on history labels Q3 2024, Q1 2025 and Q2 2025 as act.
- **LLM-written card text** (optional): pass `GapFacts` to Claude through an API route, with the rules text as fallback. Needs an API key in Vercel and caching per quarter.
- **Supply leg accuracy is now the main weakness.** 60% of it is the 1–5 node ordinal,
  pinned at 5 for every vendor while layer-count growth is 0. Owner agreed C2 #5
  (layer-count YoY) is next. Whole-company capex for SK Hynix/Samsung is mostly
  HBM/DRAM; accepted for direction.
- **Q1 2027 needs forecast rows** from management guidance (Q4 calls, late Jan–Feb 2027)
  for the second forecast quarter to show demand.

- **Scale: should supply and demand be normalised before differencing?** Without it
  no supply-side change moves the gap. Blocks C2's value, not its correctness.
- **Q1 2027 supply is drawn entirely from carried values** (all 8 placeholders are
  empty). Under read-time carry-forward the forecast supply line extends with no new
  data. Acceptable by decision #2, but worth a visual cue (dashed or flagged) so a
  carried-only quarter doesn't read as a forecast.
- **Provenance column (#4):** build it with a per-cell classification the owner
  reviews, or drop it now that carry-forward is read time? DART-sourced HXSCL has no
  matching value in the five-value list (`edgar` would mislabel it).

**Carried, still open:**

- **Does MU deserve the scrutiny that removed SK Hynix as an inventory signal?**
  MU's inventory is DRAM-heavy, same contamination argument.
- **Is comparing two growth rates off very different bases sound at all?** Vendor
  capex is a far smaller base than hyperscaler capex, so a vendor growing 150% may
  add less absolute capacity than a hyperscaler growing 100% adds demand. Partly
  illuminated by the ceiling work, not resolved.
- **Does the forecast-accuracy backtest become a dashboard feature or a manual
  query?** Unanswered since v17.

**New in Session 23:**

- **Can the supply leg get onto filings at all?** Nobody has tried pulling node or
  capacity disclosures from the vendors' own annual reports and 10-Ks, where
  technology-transition language is sometimes quantified. Untried, not ruled out.
- **Is there a realized TrendForce contract-price series?** They publish
  retrospective actuals in some products. Nobody has checked. Untried.
- **Should the six Q4 2026 forecast rows at 0.35 confidence exist at all?** They
  are the only numbers in the tool not auditable to a raw figure.
- **Does Samsung V10 count from Q3 2026?** Reported in mass production and
  supplying NVIDIA (Seoul Economic Daily, unnamed sources, July 2026), unveiled at
  FMS August 2026, no Samsung announcement, TrendForce declined to confirm.
  Counting it moves Q3 and Q4 2026 from 0.0 to +10.0.
- **Was Session 23 useful or a waste?** The owner's framing, and the explicit
  purpose of the frozen baseline. Answered at the end of C1, not before.

**Resolved in Session 23, recorded so they are not reopened:** the TrendForce
forecast-vs-actual question (it is forecasts); the band-to-number convention;
whether the composite should average over variable membership (no); Flash Ventures
representation; gross capex supersede-vs-seam (supersede, deferred); NAND-share
weighting (closed as rejected).

**Known code issues:**

- `scripts/fill-capex.ts` stops at Q1 2026 in `QUARTER_PERIODS`. Extend it before
  relying on it. (The per-row `is_forecast` flip was rejected in S24; see decisions.)
- v20's ceiling figure (+47.7) and today's (48.1) differ because the Q2 2024 base
  changed with the HXSCL revision. Unreconciled, immaterial.

---

## Backlog

| Priority | Item | Notes |
|---|---|---|
| HIGH | Re-examine write-up Finding 2 and sell-signal condition 1 | Both currently unsupported |
| MED | Backfill the `transcripts` table | Nothing since 2026-05-10. Q2 and Q3 2026 for all 8 tickers where still reachable. Blocks re-extraction if any prompt changes. |
| MED | Gross capex Q4 2026 figure (Jan 2027 quarter) | Second YoY pair. `pending_update_date` 2027-02-15. |
| MED | Promote Kioxia to a first-class ticker | Only pure-play NAND capex series in existence. Backlog #17 since v18, never done. Use as a calibration line against the blended vendor average. **Scoping (v18):** do not backfill pre-IPO; no English calls exist. |
| MED | Samsung DS division capex instead of total company | DS was KRW 27.2T of 29.0T in Q3. Less contaminated. Check how far back it's disclosed. |
| MED | Capacity events table | vendor, facility, announced online date, scale, source filing. Builds the forward view from disclosed timelines rather than an assumed lag. Seed list below. |
| MED | Solidigm ₩60T disclosure needs a home | SK Hynix's US NAND subsidiary reportedly pursuing ~₩60T for a US fab; confirmed under review and undetermined in a 6-K dated 2026-10-29. No home in the current schema. |
| MED | Supply Synchronization Index | Count of vendors simultaneously ramping (capex YoY% > 0 AND node ≥ 4). Cycles break when all vendors move together, not when the average rises. Recommended by the thesis peer review. |
| LOW | HXSCL Q2 2025 `bit_growth_pct` is null | Quote says "over 70% sequentially" — an explicit figure, but a floor with no upper bound, so the midpoint rule doesn't apply. Owner's call. |
| LOW | Extend `fill-capex.ts` period table past Q1 2026 | |
| LOW | Toast UX polish | Move closer to the trigger button, show a loading state. Carried since v13. |
| DEFERRED | **Smoothing (2–4 quarters)** | **Reclassified from cosmetic to required in S23.** YoY on a step function makes a contribution fall to zero on the fourth anniversary of a transition rather than on any event. |
| DEFERRED | Normalization against a frozen window | Recalibrated deliberately, never continuously, parameters stored and version-stamped. Judgment-heavy on ~11 quarters and closer to open research than settled engineering. |
| DEFERRED | Lag handling | Prefer dated capacity events over a modelled constant. |
| DEFERRED | Demand deceleration second derivative | Too noisy on 8 quarters; revisit at 12+. |
| DEFERRED | Dynamic inventory weighting | Needs broader inventory coverage first. |

### Dated capacity events found in v20 (seed for the events table)

| Vendor | Event | Date | Source |
|---|---|---|---|
| Micron | Singapore NAND facility output | 2H CY2028 | Q4 FY26 prepared remarks |
| Micron | Next-gen DRAM and NAND nodes, volume production | 2H CY2027 | Q4 FY26 prepared remarks |
| SK Hynix | Yongin Fab 1 startup; 2027 capex rises significantly | 2027 | Q3 2026 call |
| SK Hynix | 321-layer above 50% of domestic NAND capacity | Q4 2026 | Q3 2026 call |
| SK Hynix | M17 and Yongin shells accelerated, cleanrooms phased | undated | Q3 2026 call |
| SK Hynix / Solidigm | ~₩60T US NAND fab, under review | undated | 6-K 2026-10-29 |
| Samsung | V10 TLC production-ready | Q3 2026 | Q3 2026 call |
| Samsung | 256TB product on V9 2Tb QLC | early 2027 | Q3 2026 call |
| TrendForce | NAND supply overtakes demand | 2H 2027 | press release 2026-07-21 |
| Samsung | AI demand outpaces supply by more than in 2026 | 2027 | Q3 2026 results release |

The last two disagree outright about 2027. Keep both and score them later rather
than picking one now.

---

## Session starters

### Next session — scale question, then C2 (Claude Code)

```
Read docs/NAND-Cycle-Monitor_HANDOVER_S25_120526.md fully (AGENTS.md points at it).
Supabase MCP: snmcikbbkbhzcbyrpqtt. Routes in ./app/. Never touch app/layout.tsx or
app/globals.css. Show the diff and get an explicit yes before writing to signals.

1. Confirm the C1 PR is merged and deployed; freeze signal_snapshot label
   'c1-<date>' from live rows with scripts/compare-supply.ts (reproduce first).
2. Scale question: measure, do not build. On live rows, compute the gap three ways
   (current levels; both sides normalised over a frozen window; direction-of-change)
   and report which tracks asp_change_pct turning points, with the mix caveat.
3. Stop and let the owner choose before any C2 code (decisions #5-#12).
Update this handover in place and rename it _S25_<MMDDYY>.
```

### Q4 2026 ingest (chat or Claude Code, from ~late Jan 2027)

Main batch when the US filers and Samsung report (~late Jan to early Feb). SK Hynix
Q4 capex only exists in the 사업보고서, ~mid-March 2027: plan a separate HXSCL pass
then, and flip all 8 Q4 2026 rows together only at that point. Use the built-in
browser for DART.

---

## Deployment

- **Frontend:** push to `main` → Vercel auto-deploys. No manual publish step.
- **Database:** Supabase MCP `execute_sql`; `apply_migration` for schema only.
- **Claude Code sessions can push branches and open PRs** (S24). **Chat-session pushes
  are refused** — Claude lacks GitHub write
  access for this account. Fix by installing the Claude GitHub App at
  `https://github.com/apps/claude/installations/select_target`, or reconnecting
  GitHub from claude.ai settings. **The copy in `docs/` is canonical** (S24).
- When this doc lands in `docs/`, **update `AGENTS.md` to name it in the same
  commit.** That pointer is what lets Claude Code find the live doc without
  guessing.

---

## Appendix — unbuilt design exploration

`NAND_Cycle_UX_Spec.rtf` names this tool but describes an architecture that was
**never built**: TanStack Start, seven routes (`/forensics`, `/trends`,
`/divergence`, `/evidence`, `/config`, plus the landing and `/ingest`), dual
Claude + OpenAI extraction, a Google Sheets backend, a 0–100 cycle score with
regime bands, analyst-divergence tracking, SEMI BBB data, and four correlation
pairs as the landing hero.

Verified against the repo on 2026-11-07: Next.js 16, exactly three routes
(`app/page.tsx`, `app/signals/page.tsx`, `app/ingest/page.tsx`), no TanStack, no
OpenAI dependency. OpenAI was removed in v9 and Sheets retired as the primary store
the same session.

Recorded because two of its ideas have never been revisited and might be worth
something: **analyst divergence** (tracking what sell-side estimates say against
the hard-data composite, and whether they are catching up or falling further
behind) and **correlation pairs** as an explicit decision rule with persistence
counters and deliberate counter-evidence bullets. Neither exists in the shipped
tool.

---

## Accounts and access

- **Owner:** Ankur. GitHub `mathura2000`. (Email deliberately omitted: this repo is public.)
- **Supabase:** project `snmcikbbkbhzcbyrpqtt`, org also holds `boating-dashboard`
  and `busy-status-app` (the latter deliberately left paused).
- **Vercel:** `nand-cycle-monitor.vercel.app`. Env vars `SUPABASE_URL`,
  `SUPABASE_SERVICE_KEY`, `ANTHROPIC_API_KEY`, and a legacy
  `GOOGLE_CREDENTIALS_JSON`.
- **Allowed domains needed in chat sessions:** `data.sec.gov`, `www.sec.gov`,
  `dart.fss.or.kr`. `investor.sandisk.com` and `kioxia-holdings.com` are reachable
  via web fetch from search results. `fool.com` and `benzinga.com` are reachable by
  neither route — and as of Session 23, nothing needs them.
- **No auth on the app itself.** Single user, deploy-gated.
