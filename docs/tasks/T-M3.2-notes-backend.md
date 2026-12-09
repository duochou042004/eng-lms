# T-M3.2: Notes backend (private notes, lesson-linked notes)

| Field | Value |
|---|---|
| Milestone | M3 |
| Status | ready (G0 PASS with the cluster, DEC-211; T-M3.1 merged, DEC-212) |
| Owner role | BE |
| Branch | `feature/T-M3.2-notes-backend` (from `develop`) |
| Depends on | T-M3.1 (merged: `lessons` module, `LessonView`, `StudentLessonRow`, the delete rule, the isolation fixtures) |
| Estimate | 1.5 agent-days |
| Risk tier | **H**: private tutor data (notes) next to student-audience endpoints → SEC as its own agent, plus QA (API-level) in the same G3 |
| Trace | SPEC §24, §28, §46, §55; FR-NOTE-01..03, FR-LES-02 (note at scheduling), FR-LES-05 (notes on the detail), FR-LES-08 (note excerpt); NFR-PRIV; ADR-0016; DEC-211; lessons-learned L-03, L-04 |

## Goal
The tutor keeps private notes per student and per lesson through the API: create (also while scheduling), edit, pin, delete, list with
filters; the lesson detail and the student's lesson history carry them; no student endpoint ever returns a note body or a note ID.

## Scope
- In:
  1. Migration (design §2): `notes` (`teacher_note` subset, `ck_teacher_note__body`, indexes for `(student_id, pinned, created_at)` and `lesson_id`).
  2. Module `notes`: domain, app services, `NotesApi` (`create`, `forLesson`, `countForLesson`, `latestExcerpts(Collection<UUID> lessonIds)`,
     `notesFor`), tutor controllers (design §5 rows marked T-M3.2 under `/tutor/students/{sid}/notes` and `/tutor/notes/{id}`). No student-audience method.
  3. `lessons` wiring: `POST /tutor/lessons/{id}/notes`; `note?` on `POST /tutor/lessons` (created in the same transaction); `LessonView.notes`
     via `forLesson`; `StudentLessonRow.noteExcerpt` via one `latestExcerpts` call per page; a linked note blocks delete (`countForLesson`,
     409 `IN_USE`, `deletable` false).
  4. Authz: policy-registry entries for every new handler; `SECRET-*` fixtures in a note body and **student A's own note IDs** added to the
     isolation scan's markers (design §6).
  5. Docs: api-catalog (the notes rows **Live**), data-model (as built), validation-rules "notes" (unchanged rules, "as built"),
     module-boundaries (`notes` as built; `lessons` → `notes`).
- Out of scope (explicit): any UI (T-M3.3, T-M3.5); notes on activities and the grading screen (M5); the Markdown renderer (web, T-M3.5;
  the API stores plain text); audit entries (none in security.md §8); events.

## Guardrail answers (scope.md §6)
1. Trace: FR-NOTE-01..03 and the notes parts of FR-LES-02, 05, 08. 2. Drifts toward excluded scope? No: notes are private and one-way, no
messaging. 3. Mandatory setup? None: one migration. 4. Weekly use? Every lesson. 5. Hard-coded semantics? None: free text.

## Design notes
- **Contradiction scan (L-03):** T-M3.1's tests assert `LessonView.notes = []`, `noteExcerpt = null` and `deletable = true` for a lesson
  without links; they keep passing (no note in those fixtures). Grep the T-M3.1 tests for those three and list any that a linked note changes.
  No other kept assertion covers notes.
- **Shortcut ledger:** `grep -rnE '(shortcut|ponytail):'` over the area this packet touches before starting; report any marker this work fires.
- Dependencies (module-boundaries): `notes` → `students`, `shared` **only**; `lessons` → `notes` (added here). The Modulith test must pass.
- From T-M3.1 SEC (S4-4): `StudentLessonRow.noteExcerpt` is already `@TutorPrivate`; `LessonsApi.requireSessionOf` resolves RESCHEDULED
  lessons too: fine for the tutor path here, a student-path caller must filter that status.
- Packages follow `students`. Hard delete (DEC-211 (9)); `version` on `teacher_note`, stale → 409 `STALE_VERSION`.
- `lessonId` filter: `notes` must not depend on `lessons`, so the filter only matches this student's notes: an unknown lesson or
  another student's lesson gives an **empty page** (no existence leak, no 404 path). The lesson-owner 404 lives in `lessons`
  (`POST /tutor/lessons/{id}/notes`). Record it in api-catalog.

## Domain rules (L-04)
- Invariants: body 1–10,000 (DB check and validation); a note's student never changes; a lesson-linked note's lesson belongs to the note's
  student (`lessons` validates before calling `NotesApi.create`).
- Transitions: none (CRUD + pin).
- Concurrency: optimistic `version`; one concurrent-update test.
- Idempotency: none in M3. Transaction per command; the `note` on a lesson create is in the create's transaction.
- Audit: none. Audience: tutor only; no student DTO carries a note field.

## Acceptance criteria
- AC1 (FR-NOTE-01): create, edit, pin/unpin and hard delete through `/tutor/students/{sid}/notes` and `/tutor/notes/{id}`; stale versions give 409;
  each invalid field gives the 422 of validation-rules.
- AC2 (FR-NOTE-02): the list orders pinned first, then `createdAt` desc, and filters by `link=all|lesson|none` and `lessonId` (an unknown or
  another student's lesson gives an empty page, as api-catalog records).
- AC3 (FR-NOTE-03, FR-LES-02): `POST /tutor/lessons/{id}/notes` and `note` on `POST /tutor/lessons` create a lesson-linked note (a failing
  note rolls the lesson create back); a lesson of another owner → 404.
- AC4 (FR-LES-05, 08): `LessonView.notes` lists the lesson's notes; `StudentLessonRow.noteExcerpt` is the newest linked note's first 140
  characters, filled with one batch query per page (a query-count assertion: the same statement count for 1 and 20 rows).
- AC5 (FR-LES-03): a lesson with a linked note cannot be deleted (409 `IN_USE`, `deletable` false); after the note is deleted it can.
- AC6 (FR-NOTE AC, isolation): the isolation scan covers every student endpoint with `SECRET-*` note bodies and student A's own note IDs as
  markers and stays green; it fails when a note field is added to `StudentLessonResponse` (one mutation shown in the summary).
- AC7 (authz): every new handler has its policy-registry entry (anonymous 401, wrong role 403, owner 200/201/204, B-on-A 404); the matrix,
  isolation and Modulith tests pass.
- AC8: `./scripts/gate.sh` green once on the final head and CI green; existing assertions kept (any change of Design notes listed).
- A new check that finds a real defect outside this packet's allowed change: OQ at once; `test.fail` only until the LC rules (before G3; L-10).

## Test plan
- Implementation: domain and service tests, migration test, controller tests per endpoint (happy, each 4xx), the lesson wiring (create with
  note, rollback, delete rule, excerpts), the query-count test, authz matrix and isolation suites, the Modulith test.
- Independent review (tier H): **SEC**: note privacy on every student endpoint, B-on-A, the excerpt path, the `lessonId` filter;
  **QA** (API-level): notes CRUD, ordering, filters, the delete rule by hand.

## Evidence required
- `evidence/T-M3.2/summary.md` (self-check list, the assertion list, the G3 cost table), one gate log on the final head + green CI; the SEC
  and QA records on the records `docs/` branch.
- The gate AC reads: "`./scripts/gate.sh` green once on the final head and CI green; existing assertions kept".

## Docs to update
- `docs/04-backend/api-catalog.md`, `validation-rules.md`, `docs/03-architecture/data-model.md`, `module-boundaries.md`,
  `docs/04-backend/security.md` §4 (registry entries, the note markers); `docs/tasks/backlog.md`; `progress.json`.

## Risks & assumptions
- Notes are small (≤ 10,000 characters) and per student; the excerpt query reads one row per lesson through the `lesson_id` index.

## Commands (reproducible)
```bash
source ~/.sdkman/bin/sdkman-init.sh; source ~/.nvm/nvm.sh && nvm use 24.21.0; source scripts/env.sh
cd backend && ./mvnw -B verify && cd ..
./scripts/gate.sh
./scripts/check-path-ownership.sh feature/T-M3.2-notes-backend origin/develop
```
