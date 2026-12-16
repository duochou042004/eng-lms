# T-M3.13: Test fixes from M3's G5 (a date-pinned unit test, a logout-test race)

| Field | Value |
|---|---|
| Milestone | M3 (G5) |
| Status | in_progress (PO, chat 2026-12-16: "Small fix task now", re-check "Targeted + CI", DEC-226; packet and fix in one PR, as T-M1.15) |
| Owner role | LC (test-only change, done inline by the PO's choice) |
| Branch | `fix/T-M3.13-test-clock-and-logout-race` (from `develop` `13216b5`) |
| Depends on | T-M3.7 (merged, `cf143f7`) |
| Estimate | 0.2 agent-day |
| Risk tier | **L** for product (no product code) with one QA delta re-check: the M3 G5 QA reviewer (resumed) confirms QA-1 to QA-3 closed |
| Trace | M3 G5 QA report (`evidence/M3/qa/report.md`) QA-1 (S2), QA-2 (S2), QA-3 (S4); quality-gates G5; DEC-218 (vi + en, unchanged here); L-05 |

## Goal
Make `develop` CI and the M3 milestone regression green without changing product behaviour: the tests that fail on a date or a race are
fixed; their assertions are kept.

## Scope
- In:
  1. **QA-1** `e2e/tests/auth.spec.ts` "AC6: Log out ends the session…": before `context.clearCookies({ name: 'ENGLMS_SESSION' })`, wait
     for the Home Next lesson card's content (as `student-home-account.spec.ts` does since T-M3.7), so its `GET /student/lessons?scope=upcoming`
     cannot leave after the cookie is gone (a 401 for the console guard, then the app's correct redirect to `/login`).
  2. **QA-2** `web/src/features/lessons/routes/LessonDetailPage.test.tsx` "shows every date in one format per locale": fix "now" (fake `Date`
     only) before the fixture's `reopenableUntil` (2026-12-17T07:34Z); from that instant every `web` unit run failed.
  3. **QA-3** `web/src/features/lessons/routes/SchedulePage.test.tsx`: fix "today" (fake `Date` only) outside the fixtures' December 2026
     weeks, so no week or month heading gains "Hôm nay" on a real date (failed on 2026-12-14 and 15).
  4. **QA-5** (LC, found by this packet's own gate on `8e9e01f`, L-10: ruled into scope as the same class of test defect)
     `e2e/tests/student-lessons.spec.ts` "AC1, AC5: Load more …, first use, loading and error; vi and en" timed out at 30 s on laptop
     (20–21 s alone in the regression, 31.3 s under the gate's load). Split into four tests with the same assertions: first use;
     loading and error, one per language; Load more. No timeout is raised.
  5. **QA-6** (S3, the QA delta re-check on `b7bb8ae`: 2/60 in one ×20 run): the same AC6 test logs the student out right after Home's h1
     at two more points; a local `homeSettled()` waits for the Next lesson card at all three student-Home sign-ins.
- Out of scope: product code; other specs; the parallel load flakes the QA saw only under fake-date parallel runs (none reproduce one file
  at a time); a large-data-set seed (QA-4, the PO's call).

## Guardrail answers (scope.md §6)
1. Trace: M3 G5 QA-1..QA-3. 2. Drifts toward excluded scope? No. 3. Mandatory setup? None. 4. Weekly use? n/a (tests). 5. Hard-coded
semantics? None.

## Design notes
- Contradiction scan: every changed test keeps its assertions word for word; only a clock and a wait are added. `clearCookies` appears in
  no other spec (grep). No `shortcut:` marker in the touched files.

## Acceptance criteria
- AC1 (QA-1): `./scripts/e2e-run.sh --no-build tests/auth.spec.ts -g "AC6: Log out" --repeat-each=20 --project=phone-small --project=tablet
  --project=laptop` → 60/60 passed (before: 4/60 failed, QA).
- AC2 (QA-2, QA-3): both files pass with the system clock faked to 2026-12-14T03:00Z, 2026-12-15T03:00Z, 2026-12-17T08:00Z and
  2027-06-15T03:00Z; the pre-fix files fail at 2026-12-17T08:00Z (1 test) and 2026-12-15T03:00Z (3 tests).
- AC4 (QA-5): the four tests from the split each pass in ≤ 12 s (`--repeat-each=3` on phone-small, tablet and laptop: 54/54 passed; maxima 9.2,
  11.5 and 10.1 s against 31.3 s before), with the same assertions and `-vi`/`-en` evidence names.
- AC5 (QA-6): the AC6 test ×40 on phone-small, tablet and laptop: 120/120 passed.
- AC3: `./scripts/gate.sh` green once on the final head, CI green (incl. `e2e-smoke`, the full Chromium suite: the PO's "Targeted + CI"
  re-check instead of a second regression run).
- A new check that finds a real defect outside this packet: OQ at once (L-10).

## Evidence required
`evidence/T-M3.13/summary.md` (AC → proof, before/after counts), one gate log; the QA delta verdict on the PR and in the records PR.

## Docs to update
Backlog; `progress.json`; the M3 G5 records (`evidence/M3/`).

## Risks & assumptions
- The wait in AC1 assumes the fresh student has no lessons (the card shows its empty line `p`); a populated card shows `ul`; both match.

## Commands (reproducible)
```bash
source ~/.nvm/nvm.sh && nvm use 24.21.0; source scripts/env.sh
cd web && pnpm test --run && cd ..
./scripts/e2e-run.sh --no-build tests/auth.spec.ts -g "AC6: Log out" --repeat-each=20 --project=phone-small --project=tablet --project=laptop
./scripts/gate.sh
```
