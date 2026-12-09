# T-M3.1: Lessons backend (T-M2.39 (a))

| Field | Value |
|---|---|
| Milestone | M3 |
| Status | **done** (`a9ffa7f`, DEC-212; G0 PASS with the cluster: round 1 CHANGES REQUESTED, delta re-check PASS, DEC-211) |
| Owner role | BE |
| Branch | `feature/T-M3.1-lessons-backend` (from `develop`); this packet on `docs/T-M3.1-m3-cluster-packets` |
| Depends on | M2 code (merged); the shared design `docs/03-architecture/m3-schedule-design.md` (this PR) |
| Estimate | 2 agent-days |
| Risk tier | **H**: new student-audience endpoints and tutor-private fields (`cancelReason`, `attendanceNote`) → SEC as its own agent, plus QA (API-level) in the same G3 |
| Trace | SPEC §22, §23, §46, §47, §55; FR-LES-02..05, 07, 08, FR-STU-02; NFR-SEC (isolation), NFR-PRIV; ADR-0016; DEC-017, DEC-024, DEC-026, DEC-097 (5), DEC-206 (T-M2.39 (a)), DEC-211; lessons-learned L-03, L-04, L-12 |

## Goal
The tutor can schedule, edit, move, complete, cancel, reopen and delete lessons through the API; a student sees only their own lessons and
never a tutor-private field. The students list carries the next lesson and sorts by it by default. Every rule is in the shared design
(§2–§7); this packet is its lessons backend.

## Scope
- In:
  1. Migration (design §2): `lessons` (`lesson_session` subset, checks, indexes incl. `(student_id, starts_at)`, `lesson_scheduled_v`).
  2. Module `lessons`: domain (state machine §4 incl. mode fields, archived students, reopen overlap), app services, `LessonsApi`
     (`inRange(from, to, statuses)` returning rows with `studentName`, `requireSessionOf`), tutor controllers (design §5 rows marked T-M3.1),
     student controller (§6), the upcoming/history rule (§5.1), overlap check (§4). `LessonView.notes` is `[]`, `noteExcerpt` null (T-M3.2).
  3. students: `StudentDirectory` gains `StudentRef.status` and `namesOf(Collection<UUID>) → Map<UUID, String>`; list rows gain `nextLesson`;
     sort `nextLesson`, the default (design §7).
  4. Authz: policy-registry entries for every new handler; isolation scan and `SECRET-*` fixtures in `cancelReason` and `attendanceNote` (§6).
  5. Docs: api-catalog (the T-M3.1 rows **Live**, the student scopes; `/student/home` stays M5), api-conventions §5 (`LESSON_OVERLAP` in the 409
     row), data-model (as built, the view), validation-rules (lessons rows below), module-boundaries (the view exception; `students` reads it),
     domain-model §4.2 ("as built" line).
  6. **T-M2.39 (a)** (SEC S4-1, DEC-206): with the `prod` profile, startup fails with a message naming the logger when the **effective** level
     of root, of `org.springframework.web` or of `com.englms`, or of any configured logger under those two prefixes (e.g.
     `org.springframework.web.servlet.mvc.method.annotation`), is below INFO.
- Out of scope (explicit): any UI (T-M3.3, T-M3.5, T-M3.7); notes and every notes part of the lesson API (T-M3.2); Today's endpoint and
  `AccountApi.timeZoneOf` (T-M3.4); templates, materials, `body_html` API field, sanitiser (M4); wrap-up, homework, idempotency store (M5);
  recurrence, duplicate (T-M3.6); audit entries (none in security.md §8 for these actions); events.

## Guardrail answers (scope.md §6)
1. Trace: FR-LES M3 rows, FR-STU-02 next lesson (DEC-097 (5)). 2. Drifts toward excluded scope? No: lessons are 1:1 sessions, no booking,
payment or conferencing (the meeting link is a URL only). 3. Mandatory setup added? No: one migration, no new service or dependency.
4. Weekly use? Every lesson, daily. 5. Hard-coded semantics? None: titles are free text.

## Design notes
- **Contradiction scan (L-03; changes allowed by AC10, DEC-211 (12)):** (a) `StudentsApiIntegrationTest.java:491`
  (`anUnknownSortOrStatusOrAnOutOfRangePageIs422NamingTheField`) lists `sort=nextLesson` as an unknown sort → 422: replace it with
  `sort=recentlyActive` (still unknown until T-M5.1/T-M7.7). (b) The default sort changes from `fullName` to `nextLesson`: grep the kept
  backend tests that list `/tutor/students` without a `sort` and assume name order; each passes `sort=fullName` explicitly or keeps its
  assertion. The web client always sends `fullName,asc` today (`listParams.ts`), so no E2E changes here (T-M3.5 changes the client). (c) The
  catalog's `GET /student/lessons?from=&to=` is replaced by the `scope` form (DEC-211 (7)). (d) data-model §1 "no cross-module joins" gains
  the view exception (DEC-211 (6)). (e) No kept assertion covers lessons yet. List each change in the summary.
- **Shortcut ledger:** `grep -rnE '(shortcut|ponytail):' backend/src` before starting; none is about lessons or time (L-12 was resolved by
  T-M2.6). Report any marker this work fires.
- Packages follow `students` (`internal/app`, `internal/domain`, `internal/persistence`, `internal/web/{tutor,student}`); one `ProblemCodes`
  addition: `LESSON_OVERLAP` (409, `overlaps[]` as a problem extension member). Delete refusals use the existing `IN_USE`, illegal
  transitions the existing `INVALID_STATE_TRANSITION`.
- Instants are bound as strings and parsed (design §3: offset-less → 422 `INVALID_FORMAT`, not 400).
- Dependencies (module-boundaries): `lessons` → `students`, `shared`; `students` reads `lesson_scheduled_v` in its list query (SQL view, no
  Java dependency on `lessons`). The Modulith verification test must pass.
- Validation rows added to validation-rules "lessons": `title` 0–200; `meetingUrl` ≤ 2,048, `http`/`https` only (the Common "URL" row);
  `location` 0–200; `cancelReason` 0–500; `attendanceNote` 0–2,000; `summaryForStudent` 0–5,000 (plain text); `durationMinutes` 5–600;
  `startsAt` with an offset (design §3); the mode-field rule (design §4).

## Domain rules (L-04)
- Invariants: design §2 checks (DB) and §4 (code); a lesson's student never changes after create (PATCH refuses `studentId`: 422 `INVALID_VALUE`).
- Transitions: design §4 table, every cell. Reopen window: 7 days from `status_changed_at`, compared with the server clock (`Clock` bean, fixed in tests).
- Concurrency: `version` on `lesson_session`; stale → 409 `STALE_VERSION`. Reschedule writes both rows in one transaction.
  Overlap is a warning (no lock; concurrent creates may overlap).
- Idempotency: none in M3 (a retried create makes a second lesson; the overlap warning surfaces it). Transaction per command.
- Time: design §3. Audit: none. Audience: tutor DTOs vs `StudentLessonResponse` (design §5, §6).
- Tests: one table-driven test over every (state × action) cell of design §4 incl. the 7-day edge (6 d 23 h ok, 7 d 1 min refused); one
  concurrent-update test.

## Acceptance criteria
- AC1 (FR-LES-02): `POST /tutor/lessons` creates a SCHEDULED lesson from an offset instant; an unknown or other-owner student → 404; an
  archived student (422 `INVALID_VALUE` on `studentId`), an offset-less instant (422 `INVALID_FORMAT`), a `startsAt` beyond ±1 year, a mode-field mismatch and each invalid field give the 422 codes of
  validation-rules; an intersecting SCHEDULED lesson gives 409 `LESSON_OVERLAP` with `overlaps[]`, and the same body with `allowOverlap: true` gives 201.
- AC2 (FR-LES-03): every cell of design §4 behaves as written (table-driven test): reschedule creates the linked SCHEDULED copy, answers 201
  with it and never warns against the original; reopen warns on a reused slot; a PATCH changing `mode` clears the other field; reschedule and
  reopen of an archived student's lesson give 409; delete refuses a reschedule-linked lesson (409 `IN_USE`, `deletable` false); stale versions give 409.
- AC3 (FR-LES-04, 05): the range endpoint returns `[from, to)` ordered by `startsAt`, filters by student and status, excludes RESCHEDULED by
  default, and refuses a missing bound (`REQUIRED`), `to ≤ from` or a span over 62 days (`INVALID_VALUE`) on `from`/`to`; the detail returns `LessonView`.
- AC4 (FR-LES-07, isolation): the student endpoints of design §6 return only the caller's lessons (B's lesson → 404, a RESCHEDULED one → 404)
  with the §5.1 split (a lesson in progress is upcoming until its end, then history), never `body_html`, `cancelReason` or `attendanceNote`
  (the `SECRET-*` scan over every student response is green and fails when one such field is added to `StudentLessonResponse`, shown once
  by a mutation in the summary); `summaryForStudent` only when COMPLETED.
- AC5 (FR-LES-08): `GET /tutor/students/{sid}/lessons` upcoming and history follow design §5.1 (incl. the in-progress case and a future
  CANCELLED lesson in history), history paged newest first with `summaryForStudent`.
- AC6 (FR-STU-02): student list rows carry `nextLesson` (the earliest SCHEDULED lesson not yet ended); `sort=nextLesson` (nulls last, then
  name) is the default; `sort=nextLesson,desc` → 422; `sort=fullName` still works; with a fixed `Clock`, moving the clock past a lesson's end
  moves the next lesson on without a write.
- AC7 (authz): every new handler has its policy-registry entry (anonymous 401, wrong role 403, owner 200/201/204, B-on-A 404), the matrix
  and isolation harnesses pass, and the Modulith verification passes with the dependencies of Design notes.
- AC8 (T-M2.39 (a)): under the `prod` profile, a below-INFO effective level on root, `org.springframework.web`, `com.englms` or a configured
  child logger (`org.springframework.web.servlet.mvc.method.annotation` in the test) stops startup with a message naming the logger; INFO and
  above start; the test fails when the guard is removed.
- AC9: `./scripts/gate.sh` green once on the final head and CI green; existing assertions kept (the changes of Design notes (a), (b) listed).
- A new check that finds a real defect outside this packet's allowed change: report it as an OQ at once; `test.fail` only until the LC rules
  (before G3; L-10).

## Test plan
- Implementation: domain unit tests (state machine table, overlap incl. self/original exclusion and reopen, 7-day edge, mode fields),
  repository and migration tests (Testcontainers), controller tests per endpoint (happy, each 4xx), the authz matrix and isolation suites
  (registry entries), the `SECRET-*` scan, the Modulith test, the prod logging guard test.
- Independent review (tier H): **SEC** (security-review skill): the student endpoints, DTO leaks, B-on-A, `meetingUrl` scheme, the view and
  its join, the logging guard; **QA** (API-level, black box against the design): the §4 table by hand on a running app, range edges, §5.1.

## Evidence required
- `evidence/T-M3.1/summary.md` (self-check list, the kept-assertion change list, the G3 cost table with the agent count, the PO-5 measurement
  against the T-M2.22 baseline §2 and §6, DEC-160 (7)), one gate log on the final head + green CI; the SEC and QA records on the records
  `docs/` branch (L-14).
- The gate AC reads: "`./scripts/gate.sh` green once on the final head and CI green; existing assertions kept".

## Docs to update
- `docs/04-backend/api-catalog.md`, `api-conventions.md` §5, `validation-rules.md`, `docs/03-architecture/data-model.md`, `module-boundaries.md`,
  `domain-model.md` §4.2 (as built), `docs/04-backend/security.md` §4 (the new registry entries, as built) and §10 or deployment.md (the prod
  logging guard); `docs/tasks/backlog.md`; `progress.json`.

## Risks & assumptions
- The next lesson is computed per list query over the view; at one tutor's volume (≤ a few hundred students) the `(student_id, starts_at)`
  index is enough; no materialisation.

## Commands (reproducible)
```bash
source ~/.sdkman/bin/sdkman-init.sh; source ~/.nvm/nvm.sh && nvm use 24.21.0; source scripts/env.sh
cd backend && ./mvnw -B verify && cd ..
./scripts/gate.sh
./scripts/check-path-ownership.sh feature/T-M3.1-lessons-backend origin/develop
```
