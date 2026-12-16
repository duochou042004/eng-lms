# M3 retrospective (gate G5)

Milestone M3, "Schedule, lessons and private notes", 2026-12-09 (T-M3.1 merged, `a9ffa7f`) → 2026-12-16 (T-M3.13 merged, `7178083`).
Written by the LC for gate G5 (quality-gates §G5). Regression and milestone QA: `evidence/M3/qa-regression.md`.

## Delivered
- 8 task IDs merged through merge-gate (T-M3.1, T-M3.2, T-M3.3, T-M3.4, T-M3.11, T-M3.5, T-M3.7, T-M3.13; `progress.json` `completed[]`);
  T-M3.8 done inside T-M3.4 (DEC-217); T-M3.6 (duplicate a lesson to next week) not built: it waits on OQ-13, open (not an exit criterion);
  decisions DEC-207..DEC-228. T-M2.26 (CI scope `enforce`, DEC-210) also landed in this window.
- Exit criteria (roadmap §M3) met, each traced in the milestone QA report:
  - FR-LES-02..05, 07, 08 and FR-NOTE-01..03 accepted task by task (T-M3.1..T-M3.5, T-M3.7).
  - Today v1 shows the schedule (T-M3.4).
  - A student sees only their own lessons: `AuthzMatrixTest`, `IsolationTest` with the lessons world, the student-lessons not-found E2E.
  - Notes never appear in a student response: the isolation marker scan and the student-lessons E2E.
- G5 regression: the one PO-approved run 49741303402 on `13216b5`: 1,694 passed, 177 skipped, 1 failed (a test race, not a product
  defect); the local `E2E_KEEP_DB=1` run 1,689 passed, 0 failed (on an empty dev DB: QA-4). Fixed in T-M3.13 and re-checked by targeted
  runs + CI by the PO's choice (DEC-226): **`QA-VERDICT M3: PASS WITH MINOR`**, its condition met (`develop` push CI 7/7 on `7178083`, DEC-227).
- vi and en evidence for every screen and state, guarded by the harness (T-M3.11, DEC-218, DEC-220).
- Carried past M3: T-M3.9 (a), (b); T-M3.10 (a)–(r); T-M3.12; T-M2.39 (c) (the PO's copy); T-M2.40; T-M3.6 on OQ-13.

## What worked
- The M3 cluster's single design and G0 (`m3-schedule-design.md`, PR #267, DEC-211): the M3 packets were written from it, so G0 per packet was short.
- Batching S4s into the next task that touches the area (the M2 retro's proposal): T-M2.39 (a), (b), (d)–(f) and T-M3.8, T-M3.9 (c) all
  closed inside feature packets instead of their own rows.
- The milestone QA found test defects, not product ones: every exit criterion was met on the first regression.

## What didn't, and proposed changes
- **A shared page's new fetch raced an old logout test** (QA-1, QA-6): T-M3.7's contradiction scan checked offline and route-failure specs,
  not specs that end the session. Change: L-16.
- **Date-pinned unit fixtures** (QA-2, QA-3): two tests read the real clock against fixed dates; one would have turned every `web` run red
  from 2026-12-17T07:34Z. Change: L-16.
- **A spec near the 30-s timeout** (QA-5) passed alone and failed under the gate's load. Change: L-16.
- **Wrong first triage** of the `develop` push-CI failure after five Dependabot merges (the LC blamed the bumps; it was QA-3's date). Change: L-16.
- **Agent budget over the cap twice** (T-M3.5, DEC-223: 8 of 6 with a logged `BUDGET-OVERRIDE`), caused by inserting T-M3.11 (DEC-220).
  No change: the override path worked as designed.

## Risk register review
Reviewed `docs/10-governance/risk-register.md`:
- **R-03** (cross-student leakage): stays Mitigating; lessons and notes joined the isolation harness and the marker scan (T-M3.1, T-M3.2).
- **R-09** (context loss): stays Mitigating; M3 ran across several sessions on handoffs; a third device move is next (DEC-185, DEC-207 were the first two).
- **R-12** (personal data of minors): stays Open; notes are tutor-only (FR-NOTE) and never in a student response.
- **R-16** (slow student phones): stays Open, near its trigger: the student first visit is 197.3 of 200 KB gz (T-M3.7). The next student
  page must check the budget at G0.
- **R-18** (test theatre): stays Mitigating; the vi/en pair guard and the T-M3.13 fixes were shown red first.
- CI time: `e2e-smoke` 26–27 min of its 40-min ceiling (DEC-224); sharding stays out until measured (DEC-158 PO-7). Not a new risk row
  (score < 12); watched in the handoff.
- Others unchanged; nothing new reached score ≥ 12.

## Decision log, roadmap and ledger
- Decision log reviewed through DEC-227: no open contradictions.
- Roadmap unchanged: M4 (library and files) is next, after the joint M2 + M3 PO review (DEC-206). OQ-13 (T-M3.6) goes to the PO at that review.
- `shortcut:` ledger: 9 markers in `backend/src` and `web/src` (the toast pair counted once; `grep -rnE '(shortcut|ponytail):'`): 7 from M2 (8 as the M2 G5 counted them, the toast pair as two)
  and 2 new in M3 (`WorkspaceOverviewTab.tsx`: the last lesson from page 1 only; `lessons.ts` `useStudentOptions`: the whole roster, past
  ~1,000 students). None fires in M4 (one tutor, no RTL locale, no profiling finding); no new row.

## G5 checklist
- [x] Every M3 packet merged or carried by a DEC (T-M3.6 on OQ-13); exit criteria met (`evidence/M3/qa-regression.md`).
- [x] Regression run (one run, cap 1) re-checked after T-M3.13 by targeted runs + CI (PO, DEC-226); local run green.
- [x] Risk register, decision log, roadmap and the `shortcut:` ledger reviewed; lessons-learned updated (L-16).
- [x] README roadmap row and the roadmap status say M2 and M3 await the joint PO demo.
- [x] PO demo (joint M2 + M3, live session, 2026-12-16): accepted (DEC-229); feedback T-M3.14, seed T-M3.15, OQ-13 yes (T-M3.6 in M4).
