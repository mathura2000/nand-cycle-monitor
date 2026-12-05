<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

<!-- END:nextjs-agent-rules -->

# Project documentation

**Current handoff:** `docs/NAND-Cycle-Monitor_HANDOVER_S24_120526.md`

Single canonical, living doc: updated in place each session and renamed
`NAND-Cycle-Monitor_HANDOVER_S{N}_{MMDDYY}.md`. It holds the narrative (context,
decisions, lessons, session log, next steps, session starters) and the quarterly
ingest operating procedure (sources, CIKs, DART steps, calendar, consistency check
SQL, write procedure). It supersedes HANDOFF v20-v22 and `INGEST_RUNBOOK.md`.

Read it fully before touching signal logic, ingest, or chart rendering.

**When a new handoff supersedes it, update the filename above in the same commit.**
The dated filename is the version; this pointer is what makes that safe.
