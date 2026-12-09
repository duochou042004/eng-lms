# T-M3.4: Today v1 (today's lessons, upcoming, summary line, quick actions)

| Field | Value |
|---|---|
| Milestone | M3 |
| Status | draft (G0 with the cluster, DEC-211) |
| Owner role | BE+FE (one implementer per role, in turn: BE first, then FE on the same branch) |
| Branch | `feature/T-M3.4-today-v1` (from `develop`) |
| Depends on | T-M3.1 (merged: `LessonsApi`, `AccountApi.timeZoneOf`) |
| Estimate | 1 agent-day |
| Risk tier | **M**: one new tutor-only read endpoint (no student audience, no private data beyond what the tutor already reads) and one page → one combined QA+UX reviewer; the authz matrix entry is part of the AC |
| Trace | SPEC §27, §28; FR-DASH-01 (M3 part); NFR-PERF-01; IA §1; module-boundaries "dashboard"; DEC-211; design §8 |

## Goal
The tutor's start page answers "who am I teaching today?": the date, a one-line summary, today's lessons with Join and Open, the next 7
days, and the two quick actions that exist in M3.

## Scope
- In:
  1. Backend module `dashboard` (new, read-only, owns no table): `GET /tutor/dashboard/today` (design §8), `@Audience(TUTOR)`, through
     `LessonsApi.todayFor(zone)`/`upcomingFor` and `StudentsApi` (active count), the zone from `AccountApi.timeZoneOf`; policy-registry entry.
  2. Web: `/tutor/today` replaces the shell's empty state (`TutorShell.tsx` `TutorToday`) with a `features/today` page: greeting line with the
     date in the account zone, the summary line, **Today's lessons** (time range, student, title, status, Join for ONLINE in the join window,
     Open), **Upcoming** (grouped by day), quick actions **Add student** and **Schedule lesson**; loading, empty ("Hôm nay không có buổi học"),
     error states; vi + en.
  3. A query-count test: the endpoint runs ≤ 4 SQL statements for any data volume (design §8).
- Out of scope (explicit): Needs attention, Review queue, Recent student work, Wrap up, New assignment (M5/M7: not rendered); charts or
  KPI tiles (never); student Home (T-M3.5); the NFR-PERF-01 load run (M8).

## Guardrail answers (scope.md §6)
1. Trace: FR-DASH-01 M3 part. 2. Drifts toward excluded scope? No: no analytics, no charts. 3. Mandatory setup? None. 4. Weekly use? Every
session start. 5. Hard-coded semantics? None.

## Design notes
- **Contradiction scan (L-03):** `shells.spec.ts` (lines with `/tutor/today`), `shells.test.tsx`, `routeAnnouncement.test.tsx` and
  `guards.test.tsx` assert the Today page's heading and empty state: the heading and title stay; the empty-state assertions move to the new
  empty state (no lessons today) as this AC allows; list each in the summary.
- Module dependencies: `dashboard` → `lessons`, `students`, `identity`, `shared` (module-boundaries lists progress, activities, goals,
  settings for later milestones; only these four now).
- The response reuses `LessonSummary` (design §5) as a dashboard-owned DTO copy (no DTO shared across modules' web layers).

## UI rules (DEC-131 (2))
- One column at every width, sections in FR order: greeting (`h1` "Hôm nay, Thứ Hai 15/12"), summary line (text, non-breaking spaces in
  counts), Today's lessons, Upcoming, quick actions (in the page header at ≥ 768 px, below the summary line under 768 px).
- Lesson row: as the week agenda of T-M3.3 (time never wraps; student and title break at spaces). Join appears from 15 minutes before the
  start to the end, on the client clock, re-evaluated each minute.
- Focus: no action removes the focused element on this page; Open and Join are links.
- Copy (vi): Vào lớp (Join), Mở (Open), Thêm học viên (Add student), Lên lịch (Schedule lesson).

## Acceptance criteria
- AC1 (FR-DASH-01): `GET /tutor/dashboard/today` returns design §8's shape, with the local date and day boundaries in the tutor's account
  zone (a fixed-clock test at 23:30 and 00:30 local around a UTC day change), `todayLessons` in time order and `upcoming` for the next 7 days.
- AC2: the endpoint has its policy-registry entry (anonymous 401, student 403, tutor 200) and runs ≤ 4 SQL statements (query-count test).
- AC3 (FR-DASH-01): `/tutor/today` shows the greeting with the date, the summary line, Today's lessons and Upcoming in that order, with no
  M5/M7 section and no tile or chart.
- AC4: Join shows only inside the join window for ONLINE lessons and opens the URL in a new tab; Open goes to `/tutor/lessons/:lid`.
- AC5: Add student opens the existing F2 flow; Schedule lesson opens `/tutor/lessons/new`.
- AC6: loading, empty and error states; axe, overflow and mid-word-break checks at 360/768/1280; keyboard-only reach of every action.
- AC7: `./scripts/gate.sh` green once on the final head and CI green; existing assertions kept (the empty-state changes listed).
- A new check that finds a real defect outside this packet's allowed change: OQ at once; `test.fail` only until the LC rules (before G3; L-10).

## Test plan
- Implementation: backend controller + zone tests, the query-count test, the authz matrix; web component tests per state, an E2E for the
  page with seeded lessons today and tomorrow at the 6 viewports.
- Independent QA+UX (tier M): the page at 360/768/1280, the account zone ≠ browser zone near midnight, Join window by changing the clock.

## Evidence required
- `evidence/T-M3.4/summary.md` (self-check list, the assertion list, the G3 cost table), one gate log on the final head + green CI, local
  screenshots (not committed); the QA+UX record on the records `docs/` branch.
- The gate AC reads: "`./scripts/gate.sh` green once on the final head and CI green; existing assertions kept".

## Docs to update
- `docs/04-backend/api-catalog.md` (Today row **Live**, M3 shape), `docs/03-architecture/module-boundaries.md` (dashboard as built),
  `docs/04-backend/security.md` §4 (registry entry), `docs/05-frontend/information-architecture.md` (Today as built); backlog; `progress.json`.

## Risks & assumptions
- Two implementers on one branch run in turn, never together (DEC-094); the LC switches roles between them.

## Commands (reproducible)
```bash
source ~/.sdkman/bin/sdkman-init.sh; source ~/.nvm/nvm.sh && nvm use 24.21.0; source scripts/env.sh
./scripts/gate.sh
./scripts/check-path-ownership.sh feature/T-M3.4-today-v1 origin/develop
```
