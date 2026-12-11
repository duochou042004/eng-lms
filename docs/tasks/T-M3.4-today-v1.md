# T-M3.4: Today v1 (today's lessons, upcoming, summary line, quick actions)

| Field | Value |
|---|---|
| Milestone | M3 |
| Status | done (`c08e19b`, PR #284, DEC-219; G0 PASS with the cluster, DEC-211; T-M3.3 merged, DEC-216; T-M3.8 batched as AC8–AC10, DEC-217) |
| Owner role | BE+FE (one implementer per role, in turn: BE first, then FE on the same branch) |
| Branch | `feature/T-M3.4-today-v1` (from `develop`) |
| Depends on | T-M3.3 (merged; it reuses T-M3.3's lesson row and links to `/tutor/lessons/new` and `/tutor/lessons/:lid`), hence T-M3.1 and T-M3.2 (`LessonsApi.inRange`) |
| Estimate | 1.5 agent-days |
| Risk tier | **H**: it adds an endpoint (quality-gates G3 tier rule) → SEC as its own agent, plus one combined QA+UX reviewer |
| Trace | SPEC §27, §28; FR-DASH-01 (M3 part); NFR-PERF-01; IA §1; module-boundaries "dashboard"; DEC-211; design §8 |

## Goal
The tutor's start page answers "who am I teaching today?": the date, a one-line summary, today's lessons with Join and Open, the next 7
days, and the two quick actions that exist in M3.

## Scope
- In:
  1. Backend module `dashboard` (new, read-only, owns no table): `GET /tutor/dashboard/today` (design §8), `@Audience(TUTOR)`, through
     `LessonsApi.inRange` (T-M3.1) for the local day and the next 7 days, `StudentDirectory.countActive()` (added here), and the zone from a new
     `AccountApi.timeZoneOf(UUID userId)` (identity, added here; design §3); policy-registry entry.
  2. Web: `/tutor/today` replaces the shell's empty state (`TutorShell.tsx` `TutorToday`) with a `features/today` page: greeting line with the
     date in the account zone, the summary line, **Today's lessons** (time range, student, title, status, Join for ONLINE in the join window,
     Open), **Upcoming** (grouped by day), quick actions **Add student** and **Schedule lesson**; loading, empty ("Hôm nay không có buổi học"),
     error states; vi + en.
  3. A query-count test as design §8 defines it: the statements the handler issues are the same number with 1 and with 50 lessons, ≤ 6.
  4. Web test defaults: `web/src/test/server.ts` gains a default handler for `GET /tutor/dashboard/today` (an empty day), so the ~22 unit-test
     files that render `/tutor/today` under `onUnhandledRequest: 'error'` keep passing unchanged.
  5. T-M3.8 batched (DEC-217): the three M3 backend S4s of the T-M3.2 G3, as AC8–AC10 (lessons and notes modules, no migration).
- Out of scope (explicit): Needs attention, Review queue, Recent student work, Wrap up, New assignment (M5/M7: not rendered); charts or
  KPI tiles (never); student Home (T-M3.7); the NFR-PERF-01 load run (M8).

## Guardrail answers (scope.md §6)
1. Trace: FR-DASH-01 M3 part. 2. Drifts toward excluded scope? No: no analytics, no charts. 3. Mandatory setup? None. 4. Weekly use? Every
session start. 5. Hard-coded semantics? None.

## Design notes
- **Contradiction scan (L-03; changes allowed by AC7, DEC-211 (12)):** (a) `shells.spec.ts` (lines with `/tutor/today`), `shells.test.tsx`,
  `routeAnnouncement.test.tsx` and `guards.test.tsx` assert the Today page's heading and empty state: the heading and title stay; the
  empty-state assertions move to the new empty state (no lessons today). (b) `grep -rln "tutor/today" web/src` (~22 files, e.g. `app.test.tsx`,
  `sessionSync.test.tsx`, `sessionBoundaries.test.tsx`, `LoginPage.test.tsx`, `RouteLoading.test.tsx`, `AddStudentPage.test.tsx`): covered by
  the default handler of Scope 4, no edit expected; a file that still fails is listed with its fix. (c) The E2E specs that go offline or route
  failures while on Today (`grep -ln "setOffline\|route(" e2e/tests` ∩ `/tutor/today`: `shells.spec.ts`, `navigation.spec.ts`, `polish.spec.ts`):
  the new fetch must not reach the console guard (wait for the Today data before going offline, or accept that request's failure line as
  `shells.spec.ts:915` does, L-05). List each change in the summary.
- **Shortcut ledger:** `grep -rnE '(shortcut|ponytail):'` over the area this packet touches before starting; report any marker this work fires.
- Module dependencies: `dashboard` → `lessons`, `students`, `identity`, `shared` (the `dashboard → identity` edge is new, DEC-211 (6);
  module-boundaries lists progress, activities, goals, settings for later milestones; only these four now).
- The response reuses `LessonRow` (design §5, with `meetingUrl` for Join) as a dashboard-owned DTO copy (no DTO shared across modules' web
  layers). `lessonsToday` counts SCHEDULED, COMPLETED and STUDENT_ABSENT (design §8).

## UI rules (DEC-131 (2))
- One column at every width, sections in FR order: greeting (`h1` "Hôm nay, Thứ Hai 15/12"), summary line (text, non-breaking spaces in
  counts), Today's lessons, Upcoming, quick actions (in the page header at ≥ 768 px, below the summary line under 768 px).
- Lesson row: as the week agenda of T-M3.3 (time never wraps; student and title break at spaces). Join appears from 15 minutes before the
  start to the end, on the client clock, re-evaluated each minute.
- Focus: no action removes the focused element on this page; Open and Join are links.
- Copy (vi): Vào lớp (Join), Mở (Open), Thêm học viên (Add student), Lên lịch (Schedule lesson).

## Acceptance criteria
- AC1 (FR-DASH-01): `GET /tutor/dashboard/today` returns design §8's shape, with the local date and day boundaries in the tutor's account
  zone (a fixed-clock test at 23:30 and 00:30 local around a UTC day change, and a 23 h and a 25 h local day in `Europe/London`),
  `todayLessons` in time order (a lesson in progress included) and `upcoming` for the next 7 local days.
- AC2: the endpoint has its policy-registry entry (anonymous 401, student 403, tutor 200), the Modulith test passes, and the query count is
  constant and ≤ 6 (design §8).
- AC3 (FR-DASH-01): `/tutor/today` shows the greeting with the date, the summary line, Today's lessons and Upcoming in that order, with no
  M5/M7 section and no tile or chart.
- AC4: Join shows only inside the join window for ONLINE lessons and opens the URL in a new tab; Open goes to `/tutor/lessons/:lid`.
- AC5: Add student opens the existing F2 flow; Schedule lesson opens `/tutor/lessons/new`.
- AC6: loading, empty and error states; axe, overflow and mid-word-break checks at 360/768/1280; keyboard-only reach of every action.
- AC7: `./scripts/gate.sh` green once on the final head and CI green; existing assertions kept (the changes of Design notes listed).
- AC8 (T-M3.8 (a), SEC S4-1 of T-M3.2): a note added to a lesson that is deleted concurrently never gives a 500 and is never left unlinked
  past the T-M3.2 AC5 rule: `LessonService.addNote` loads the lesson `FOR SHARE` (or maps SQLState 23503 there to 404 `NOT_FOUND`), with a
  test that forces the interleaving.
- AC9 (T-M3.8 (b), SEC S4-2): the `NoteRepository` excerpt query is student-scoped (`AND n.student_id = :studentId`; no migration), with a
  test where a note row of another student on the same lesson ID set is not returned.
- AC10 (T-M3.8 (c), QA-1): a note body that is empty after removing `\p{Z}` and `\p{Cf}` (e.g. only U+00A0 or U+200B) → 422 `REQUIRED`,
  the stored body unchanged; tab, LF, CR and U+200D inside text stay valid; the rule worded in `docs/04-backend/validation-rules.md` "notes".
- AC11 (G3 fixes, DEC-088, DEC-218): (a) QA UX-1: at ≥ 768 px the actions column is as wide as its widest button (Join wraps
  above Open), so rows without Join keep no gap and the student and topic keep their width; (b) QA UX-2: a focused Join stays until
  it loses focus when its window ends (UI rules: focus never drops to the page); (c) PO 2026-12-11: the page is checked (axe,
  overflow, mid-word breaks, no cell spill, 44 px targets) and captured in **en** as well as vi (`today.spec.ts` "English UI").
- A new check that finds a real defect outside this packet's allowed change: OQ at once; `test.fail` only until the LC rules (before G3; L-10).

## Test plan
- Implementation: AC8–AC10 tests in the lessons/notes test classes; backend controller + zone tests, `AccountApi.timeZoneOf` and `countActive` tests, the query-count test, the authz matrix;
  web component tests per state, an E2E for the page with seeded lessons today and tomorrow at the 6 viewports.
- Independent review (tier H): **SEC**: the endpoint's audience and registry entry, no private field in the DTO, AC8–AC10; **QA+UX**: the page at 360/768/1280, the account zone ≠ browser zone near midnight, Join window by changing the clock.

## Evidence required
- `evidence/T-M3.4/summary.md` (self-check list, the assertion list, the G3 cost table), one gate log on the final head + green CI, local
  screenshots (not committed); the SEC and QA+UX records on the records `docs/` branch.
- The gate AC reads: "`./scripts/gate.sh` green once on the final head and CI green; existing assertions kept".

## Docs to update
- `docs/04-backend/api-catalog.md` (Today row **Live**, M3 shape), `docs/03-architecture/module-boundaries.md` (dashboard as built, the
  `dashboard → identity` edge, `AccountApi.timeZoneOf`, `StudentDirectory.countActive`),
  `docs/04-backend/security.md` §4 (registry entry), `docs/04-backend/validation-rules.md` "notes" (AC10), `docs/05-frontend/information-architecture.md` (Today as built); backlog; `progress.json`.

## Risks & assumptions
- Two implementers on one branch run in turn, never together (DEC-094); the LC switches roles between them.

## Commands (reproducible)
```bash
source ~/.sdkman/bin/sdkman-init.sh; source ~/.nvm/nvm.sh && nvm use 24.21.0; source scripts/env.sh
./scripts/gate.sh
./scripts/check-path-ownership.sh feature/T-M3.4-today-v1 origin/develop
```
