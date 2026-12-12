# T-M3.7: Student Lessons pages and Home "Next lesson" (T-M2.39 (b))

| Field | Value |
|---|---|
| Milestone | M3 |
| Status | done (merged `cf143f7`, PR #291, DEC-225; G0 with the cluster, DEC-211; T-M3.5 merged, DEC-223; e2e-smoke ceiling DEC-224) |
| Owner role | FE |
| Branch | `feature/T-M3.7-student-lessons` (from `develop`) |
| Depends on | T-M3.5 (merged; cluster order), hence T-M3.1 (student lessons API), T-M3.2 (note fixtures for the privacy check), T-M3.3 (`lib/time`, Join window) |
| Estimate | 1 agent-day |
| Risk tier | **M**: UI over existing student endpoints (no new endpoint; the API isolates private data, T-M3.1/T-M3.2) → one combined QA+UX reviewer whose brief includes "no note text, cancel reason or attendance note on any student page" |
| Trace | SPEC §22, §41, §47; FR-LES-07, FR-DASH-03 (M3 part); IA §3; DEC-206 (T-M2.39 (b)), DEC-211; T-M2.39 (e) done in T-M3.4 (DEC-219) |

## Goal
The student sees their upcoming lessons, their history and their next lesson on Home, with Join in the window.

## Scope
- In:
  1. `/student/lessons` (Upcoming from `GET /student/lessons?scope=upcoming`; History from `scope=history` with "Load more"),
     `/student/lessons/:lid` (date, time, mode, Join in the window, status, summary when completed), the Lessons item in the student nav (IA §3).
  2. Home: the **Next lesson** card (the first item of `scope=upcoming`, or its empty line) in place of that part of the empty state;
     `/student/home` stays M5 (design §1).
  3. `web/src/test/server.ts` gains a default handler for `GET /student/lessons` (empty upcoming, empty history page), so unit tests that
     render `/student/home` under `onUnhandledRequest: 'error'` keep passing.
  4. **T-M2.39 (b)** (QA-1): student Home content held to the 40 rem column at ≥ 768 px. (T-M2.39 (e) was done in T-M3.4, `b116f8c`,
     DEC-219: the spec accepts only the stale `/meta` line; a recurrence is a new backlog row.)
- Out of scope (explicit): any backend change (OQ to the LC); materials and homework on lessons (M4/M5); the Home composition endpoint (M5);
  the tutor workspace (T-M3.5).

## Guardrail answers (scope.md §6)
1. Trace: FR-LES-07, FR-DASH-03. 2. Drifts toward excluded scope? No: no self-booking (read-only for the student), no conferencing (Join
opens a URL). 3. Mandatory setup? None. 4. Weekly use? Every lesson. 5. Hard-coded semantics? None.

## Design notes
- **Contradiction scan (L-03; changes allowed by AC6, DEC-211 (12)); list each with its resolution in the summary:** (a)
  `student-home-account.spec.ts:313` asserts the student nav is exactly `["Trang chủ"]`: it becomes `["Trang chủ", "Buổi học"]` (IA §3: a
  live route). (b) The student Home empty state (`StudentHome.test.tsx`, `student-home-account.spec.ts`) loses its "Next lesson" part to the
  card. (c) `grep -rln "student/home" web/src` and the E2E specs that go offline or route failures on Home (`grep -ln "setOffline\|route("
  e2e/tests` ∩ `/student/home`, incl. `student-home-account.spec.ts`, `shells.spec.ts`): the new `/student/lessons` fetch is covered by the
  default handler (unit) and must not reach the E2E console guard (wait for the data before going offline, or accept that line as
  `shells.spec.ts:915` does, L-05). `student-home-account.spec.ts:275` asserts no `alert` while offline: the Next lesson card shows no error
  alert while its query is paused offline (it keeps the last data or its loading line).
- **Shortcut ledger:** `grep -rnE '(shortcut|ponytail):'` over the area this packet touches before starting; report any marker this work fires.
- Join: from 15 minutes before the start until the end, on the client clock, re-evaluated each minute (the same helper as T-M3.3).

## UI rules (DEC-131 (2))
- One column at every width, within 40 rem at ≥ 768 px (T-M2.39 (b)). Rows: date and time (never wrap), title (breaks at spaces), mode,
  status, Join. History: "Xem thêm" (Load more).
- Focus: after "Load more", focus stays on the button (or the first new row when the button disappears).
- Copy (vi): Buổi học (Lessons), Sắp tới (Upcoming), Đã học (History), Vào lớp (Join), Buổi học tới (Next lesson), Xem thêm (Load more).

## Acceptance criteria
- AC1 (FR-LES-07): the student sees Upcoming (30 days, design §5.1: a lesson in progress stays until its end) and History, opens a lesson,
  sees Join only in the window and the summary only for completed lessons; another student's lesson URL shows the not-found state.
- AC2 (privacy): an E2E plants a note body, a cancel reason and an attendance note on the student's lessons and checks none appears on any
  student page.
- AC3 (FR-DASH-03, T-M2.39 (b)): Home shows the Next lesson card (or its empty line), and its content stays within 40 rem at ≥ 768 px.
- AC4: done in T-M3.4 (`b116f8c`, DEC-219; T-M2.39 (e)); nothing to build here.
- AC5: axe, overflow and mid-word-break checks at 360/768/1280 on every new view; keyboard-only reach of every action.
- AC6: `./scripts/gate.sh` green once on the final head and CI green; existing assertions kept (the changes of Design notes listed).
- A new check that finds a real defect outside this packet's allowed change: OQ at once; `test.fail` only until the LC rules (before G3; L-10).

## Test plan
- Implementation: unit (Join window, empty and error states), component tests per state, E2E (student lessons, Home card, the privacy check,
  the offline fix) at the 6 viewports; changed specs ×3 by the gate.
- Independent QA+UX (tier M): the student flow at 360/768/1280; no private text anywhere; Join window by changing the clock.

## Evidence required
- `evidence/T-M3.7/summary.md` (self-check list, the changed-assertion list, the G3 cost table), one gate log on the final head + green CI,
  local screenshots (not committed); the QA+UX record on the records `docs/` branch.
- The gate AC reads: "`./scripts/gate.sh` green once on the final head and CI green; existing assertions kept".

## Docs to update
- `docs/05-frontend/information-architecture.md` (§3 Lessons as built);
  backlog; `progress.json`.

## Risks & assumptions
- None beyond the shared design.

## Commands (reproducible)
```bash
source ~/.nvm/nvm.sh && nvm use 24.21.0; source scripts/env.sh
cd web && pnpm test --run && cd ..
./scripts/gate.sh
./scripts/check-path-ownership.sh feature/T-M3.7-student-lessons origin/develop
```
