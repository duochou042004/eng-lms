# T-M3.1: Lessons and notes backend (absorbs T-M3.2; T-M2.39 (a))

| Field | Value |
|---|---|
| Milestone | M3 |
| Status | draft (G0 with the cluster, DEC-211) |
| Owner role | BE |
| Branch | `feature/T-M3.1-lessons-notes-backend` (from `develop`); this packet on `docs/T-M3.1-m3-cluster-packets` |
| Depends on | M2 code (merged); the shared design `docs/03-architecture/m3-schedule-design.md` (this PR) |
| Estimate | 2 agent-days |
| Risk tier | **H**: new student-audience endpoints and private tutor data (notes) → SEC as its own agent, plus QA (API-level) in the same G3 |
| Trace | SPEC §22, §23, §24, §46, §47, §55; FR-LES-02..05, 07, 08, FR-NOTE-01..03, FR-STU-02; NFR-SEC (isolation), NFR-PRIV; ADR-0016; DEC-017, DEC-024, DEC-026, DEC-097 (5), DEC-206 (T-M2.39 (a)), DEC-211; lessons-learned L-04, L-12 |

## Goal
The tutor can schedule, edit, move, complete, cancel, reopen and delete lessons and keep private notes per student and per lesson through
the API; a student sees only their own lessons and never a note. The students list carries the next lesson and sorts by it by default.
Every rule is in the shared design (§2–§7); this packet is its backend.

## Scope
- In:
  1. Migrations (design §2): `lessons` (`lesson_session` subset, checks, indexes, `lesson_next_v`) and `notes` (`teacher_note` subset).
  2. Module `lessons`: domain (state machine §4), app services, `LessonsApi` (`upcomingFor`, `historyFor`, `todayFor(zone)`, `requireSessionOf`,
     `countForTutorDay`), tutor controllers (design §5), student controller (§6), overlap check (§4), `POST /tutor/lessons/{id}/notes`.
  3. Module `notes`: `NotesApi` (`create`, `forLesson`, `countForLesson`, `notesFor`), tutor controllers (§5). No student-audience method.
  4. identity: `AccountApi.timeZoneOf(UUID)` (design §3).
  5. students: list rows gain `nextLesson`; sort `nextLesson`, the default (design §7).
  6. Authz: policy-registry entries for every new handler; isolation scan and `SECRET-*` fixtures (design §6).
  7. Docs: api-catalog (the M3 rows **Live**, the student scopes), data-model (as built), validation-rules (lessons, notes rows below),
     module-boundaries (the `lesson_next_v` exception, `AccountApi.timeZoneOf`), domain-model §4.2 (unchanged rules; "as built" line).
  8. **T-M2.39 (a)** (SEC S4-1, DEC-206): a production guard against `org.springframework.web` or `com.englms` at DEBUG/TRACE: with the `prod`
     profile active, startup fails with a clear message when either logger is below INFO (a test starts a context with each and expects the failure).
- Out of scope (explicit): any UI (T-M3.3–T-M3.5); Today's endpoint (T-M3.4); templates, materials, `body_html` API field, sanitiser (M4);
  wrap-up, homework, idempotency store, notes on activities (M5); recurrence, duplicate (T-M3.6); audit entries (none in security.md §8 for
  these actions); events.

## Guardrail answers (scope.md §6)
1. Trace: FR-LES/NOTE M3 rows, FR-STU-02 next lesson (DEC-097 (5)). 2. Drifts toward excluded scope? No: lessons are 1:1 sessions, no booking,
payment or conferencing (the meeting link is a URL only). 3. Mandatory setup added? No: two migrations, no new service or dependency.
4. Weekly use? Every lesson, daily. 5. Hard-coded semantics? None: titles and notes are free text.

## Design notes
- **Contradiction scan (L-03):** (a) `GET /tutor/students` default sort changes from `fullName` to `nextLesson`: grep the kept backend tests
  and E2E (`students-list.spec.ts`) that assume name order without a `sort`; each either passes `sort=fullName` explicitly (a test change
  allowed by this AC, meaning kept) or keeps its assertion. List each one in the summary. (b) The catalog's `GET /student/lessons?from=&to=`
  is replaced by the `scope` form (design §6; DEC-211 (7)). (c) data-model §1 "no cross-module joins" gains the `lesson_next_v` exception
  (DEC-211 (6)). (d) No kept assertion covers lessons or notes yet.
- **Shortcut ledger:** `grep -rnE '(shortcut|ponytail):' backend/src` before starting; none is about lessons, notes or time (L-12 was
  resolved by T-M2.6). Report any marker this work fires.
- Packages follow `students` (`internal/app`, `internal/domain`, `internal/persistence`, `internal/web/{tutor,student}`); one `ProblemCodes`
  addition each: `LESSON_OVERLAP` (409, with `overlaps[]` as a problem extension member), `LESSON_HAS_LINKS` (409). Illegal transitions use
  the existing `INVALID_STATE_TRANSITION`.
- Dependencies (module-boundaries): `lessons` → `students`, `notes`, `identity` (zone), `shared`; `notes` → `students`, `shared` only;
  `students` reads `lesson_next_v` in its list query (SQL view, no Java dependency on `lessons`). The Modulith verification test must pass.
- Validation rows added to validation-rules "lessons": `title` 0–200; `meetingUrl` ≤ 2,000, `http`/`https` only; `location` 0–200;
  `cancelReason` 0–500; `attendanceNote` 0–2,000; `summaryForStudent` 0–5,000 (plain text); `startsAt` with an offset (design §3).
  "notes": as today (body 1–10,000; the lesson belongs to the note's student).

## Domain rules (L-04)
- Invariants: design §2 checks (DB) and §4 (code); a lesson's student never changes after create (PATCH refuses `studentId`: 422 `INVALID_VALUE`).
- Transitions: design §4 table, every cell. Reopen window: 7 days from `status_changed_at`, compared with the server clock (`Clock` bean, fixed in tests).
- Concurrency: `version` on `lesson_session` and `teacher_note`; stale → 409 `STALE_VERSION`. Reschedule writes both rows in one transaction.
  Overlap is a warning (no lock; concurrent creates may overlap).
- Idempotency: none in M3 (a retried create makes a second lesson; the overlap warning surfaces it). Transaction per command.
- Time: design §3. Audit: none. Audience: tutor DTOs vs `StudentLessonResponse` (design §5, §6).
- Tests: one table-driven test over every (state × action) cell of design §4 incl. the 7-day edge (6 d 23 h ok, 7 d 1 min refused); one
  concurrent-update test per aggregate (lesson, note).

## Acceptance criteria
- AC1 (FR-LES-02): `POST /tutor/lessons` creates a SCHEDULED lesson from an offset instant; an archived or unknown student, an offset-less
  instant, a `startsAt` beyond ±1 year and each invalid field give the 422 codes of validation-rules; an intersecting SCHEDULED lesson gives
  409 `LESSON_OVERLAP` with `overlaps[]`, and the same body with `allowOverlap: true` gives 201.
- AC2 (FR-LES-03): every cell of design §4 behaves as written (table-driven test), reschedule creates the linked SCHEDULED copy and answers
  201 with it, delete refuses a lesson with a linked note or a reschedule link (409 `LESSON_HAS_LINKS`), and stale versions give 409.
- AC3 (FR-LES-04, 05): the range endpoint returns `[from, to)` ordered by `startsAt`, filters by student and status, excludes RESCHEDULED by
  default, and refuses a missing bound, `to ≤ from` or a span over 62 days (422 on `from`/`to`); the detail returns `LessonView` with its notes.
- AC4 (FR-LES-07, isolation): the student endpoints of design §6 return only the caller's lessons (B's lesson → 404, a RESCHEDULED one → 404),
  never `body_html`, `cancelReason`, `attendanceNote` or any note (the `SECRET-*` scan over every student response is green and fails when one
  such field is added to `StudentLessonResponse`, shown once by a mutation in the summary); `summaryForStudent` only when COMPLETED.
- AC5 (FR-LES-08): `GET /tutor/students/{sid}/lessons` upcoming (30 days in the tutor's zone) and history (paged, newest first, with
  `summaryForStudent` and `noteExcerpt`) behave as design §5.
- AC6 (FR-NOTE-01..03): notes CRUD and pin through `/tutor/students/{sid}/notes` and `/tutor/notes/{id}`, the lesson-linked create, the
  ordering (pinned, then newest), the `link`/`lessonId` filters, hard delete; a lesson of another student cannot be linked (404).
- AC7 (FR-STU-02): student list rows carry `nextLesson` (the earliest SCHEDULED lesson not yet ended); `sort=nextLesson` (nulls last, then
  name) is the default; `sort=fullName` still works; a lesson that ends moves the next lesson on without a write (view, fixed-clock test).
- AC8 (authz): every new handler has its policy-registry entry (anonymous 401, wrong role 403, owner 200/201/204, B-on-A 404), the matrix
  and isolation harnesses pass, and the Modulith verification passes with the dependencies of Design notes.
- AC9 (T-M2.39 (a)): under the `prod` profile, `org.springframework.web` or `com.englms` at DEBUG or TRACE stops startup with a message naming
  the logger; INFO and above start; the test fails when the guard is removed.
- AC10: `./scripts/gate.sh` green once on the final head and CI green; existing assertions kept (the sort changes of Design notes (a) listed).
- A new check that finds a real defect outside this packet's allowed change: report it as an OQ at once; `test.fail` only until the LC rules
  (before G3; L-10).

## Test plan
- Implementation: domain unit tests (state machine table, overlap, 7-day edge, DST: a 09:00 lesson in `Europe/London` across the March change
  keeps 09:00 local in the range query), repository and migration tests (Testcontainers), controller tests per endpoint (happy, each 4xx),
  the authz matrix and isolation suites (registry entries), the `SECRET-*` scan, the Modulith test, the prod logging guard test.
- Independent review (tier H): **SEC** (security-review skill): the student endpoints, DTO leaks, B-on-A, the note privacy, `meetingUrl`
  scheme, the view's join; **QA** (API-level, black box against the design): the §4 table by hand on a running app, range edges, time zones.

## Evidence required
- `evidence/T-M3.1/summary.md` (self-check list, the sort-change list, the G3 cost table with the agent count), one gate log on the final head
  + green CI; the SEC and QA records on the records `docs/` branch (L-14).
- The gate AC reads: "`./scripts/gate.sh` green once on the final head and CI green; existing assertions kept".

## Docs to update
- `docs/04-backend/api-catalog.md`, `validation-rules.md`, `docs/03-architecture/data-model.md`, `module-boundaries.md`, `domain-model.md` §4.2
  (as built), `docs/04-backend/security.md` §4 (the new registry entries, as built) and §10 or deployment.md (the prod logging guard);
  `docs/tasks/backlog.md`; `progress.json`.

## Risks & assumptions
- The view-based next lesson is computed per list query; at one tutor's volume (≤ a few hundred students) an index on
  `(student_id, starts_at)` with `status = 'SCHEDULED'` is enough; no materialisation.
- `AccountApi.timeZoneOf` reads the stored zone per call; Today (T-M3.4) calls it once per request.

## Commands (reproducible)
```bash
source ~/.sdkman/bin/sdkman-init.sh; source ~/.nvm/nvm.sh && nvm use 24.21.0; source scripts/env.sh
cd backend && ./mvnw -B verify && cd ..
./scripts/gate.sh
./scripts/check-path-ownership.sh feature/T-M3.1-lessons-notes-backend origin/develop
```
