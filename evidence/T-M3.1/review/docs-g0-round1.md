# T-M3.1-G0-round1 (LC copy of the reviewer report)

DOCS-REVIEW G0 round 1 of the M3 cluster (fresh docs-reviewer; 168,979 tokens, 7.5 min, head f7685b2)

DOCS-REVIEW T-M3.1: CHANGES REQUESTED

The plan is sound, and DEC-211 does not weaken merge assurance. But six S2 findings must be fixed before merge. They are contract gaps between the packets, kept tests the packets would break without naming them, and one risk tier that breaks the G3 rule. Severity follows DEC-131 (5), and per DEC-158 PO-6 the S1/S2 fixes get a delta re-check by me.

`./scripts/check-docs.sh` passed: 408 markdown files, progress.json valid, sources intact, records consistent, handoff archived.

## S2 (fix before merge)

**S2-1: The upcoming/history split is undefined, so FR-LES-07 Join "until the end" and the "Next/Last lesson" cards have no reliable source.**
- **Where:** `docs/03-architecture/m3-schedule-design.md:91,111-112`; `T-M3.5-workspace-student-lessons.md:21,29-30`.
- **Problem:**
  - Student upcoming is "from now", and history is "lessons that ended or are COMPLETED/…". If "from now" means `starts_at ≥ now`, a lesson in progress is in neither list. Join then disappears at the start time.
  - Tutor history is "`startsAt < now` or not SCHEDULED", newest first. A CANCELLED lesson next week would top the history and become the Overview's "Last lesson".
  - Tutor upcoming does not say which statuses it includes.
  - T-M3.5 never says which endpoint feeds Home "Next lesson", the workspace header "next lesson (Join)", or Overview Next/Last. The catalog's `GET /student/home` (api-catalog.md:105) is neither used nor deferred.
- **Fix:**
  - Define both scopes by lesson end, so every lesson falls in exactly one list. Upcoming = SCHEDULED ∧ `starts_at + duration > now` ∧ `starts_at < now + 30 d`, ascending. History = everything else except RESCHEDULED, `starts_at` desc. "Last lesson" = the first history row with `starts_at < now`.
  - Name the data source of each card in T-M3.5 (e.g. the first item of `scope=upcoming`).
  - Note in api-catalog that `/student/home` stays for M5.
  - Add the in-progress case to T-M3.1 AC4 and AC5.

**S2-2: The FE packets need a field T-M3.1 does not deliver (`meetingUrl` in list DTOs).**
- **Where:** design:97,100,134; `T-M3.4-today-v1.md:23,56`; T-M3.5:21; `T-M3.3-schedule-ui.md:22` with design:148 (default "the student's last meeting link").
- **Problem:** Today's lessons Join, the workspace header Join and Overview Next lesson Join, and the F3 meeting-link default all need `meetingUrl`. But `LessonSummary` and `StudentLessonRow` don't carry it, and the FE packets forbid backend changes.
- **Fix:** Add `meetingUrl` (and `location`) to `LessonSummary`, or to the Today and row DTOs, in design §5 and §8. Also define the F3 default source in design §9, e.g. "history page size 1 → `LessonView`" or a field on the row.

**S2-3: T-M3.1 breaks a kept backend assertion it does not name (L-03).**
- **Where:** `backend/src/test/java/com/englms/students/StudentsApiIntegrationTest.java:491`; T-M3.1 packet lines 42-46.
- **Problem:** That kept test asserts `sort=nextLesson` → 422. The contradiction scan only covers name-order assertions.
- **Fix:** Name it in Design notes (a): replace `sort=nextLesson` with another unknown sort (e.g. `sort=recentlyActive`). Also record it in DEC-211 (see S3-12).

**S2-4: T-M3.5 changes kept assertions it does not name (L-03).**
- **Where:** T-M3.5:42-47.
- **Missing from the scan:**
  - `e2e/tests/student-home-account.spec.ts:313` asserts the student nav is exactly `["Trang chủ"]`. The new Lessons item breaks it.
  - `e2e/tests/students-list.spec.ts:506` asserts the exact column headers `['Họ tên','Trạng thái','Email','Điện thoại']`. The Next lesson column breaks it.
  - These open `/tutor/students/:sid` and expect Profile content at the index: `students-polish.spec.ts:50,71,100`, `students-ui-checks.spec.ts:60` and `settings-account.spec.ts:658` (the "Ngày thêm" region at the index).
  - `toHaveURL(…/${id}$)` at `students-profile.spec.ts:114`, `students-guardians.spec.ts:398` and `students-learning-profile.spec.ts:422`.
  - Unit tests: `StudentWorkspacePage.test.tsx`, `StudentProfileEdit.test.tsx`, `StudentGuardians.test.tsx`, `StudentLearningProfile.test.tsx`.
  - `web/src/features/students/model/listParams.ts` with `listParams.test.ts`: `DEFAULT_VIEW.sort = 'name'`, "plain list = `/tutor/students`", and `toListQuery` always sends `fullName,asc`.
- **Contradiction:** AC6's "URL state work as before" (line 74-75) cannot hold. The name sort now needs an explicit `sort=name`.
- **Fix:** List each file with its resolution, define the new URL values (absent = next lesson, `sort=name`, `sort=newest`), and reword AC6.

**S2-5: T-M3.4's risk tier M breaks the G3 tier rule.**
- **Where:** T-M3.4:11; `docs/06-quality/quality-gates.md:43`.
- **Problem:** Tier H applies when a PR "adds an endpoint", and T-M3.4 adds `GET /tutor/dashboard/today`. Choosing M because the endpoint is "tutor-only read" weakens a gate, which DEC-211 (4) says does not happen.
- **Fix:** Set tier H (SEC as its own agent + QA/UX), or have the PO change the rule by a DEC. The LC cannot downgrade it in the packet.

**S2-6: T-M3.4 and T-M3.5 add requests to landing pages that ~22 unit-test files render, under MSW `onUnhandledRequest: 'error'`.**
- **Where:** `web/src/test/setup.ts:17`; T-M3.4:35-37; T-M3.5:47.
- **Problem:**
  - `/tutor/today` will call `GET /tutor/dashboard/today`, and `/student/home` will call `/student/lessons`. 22 test files under `web/src` reference those routes (e.g. `app.test.tsx`, `sessionSync.test.tsx`, `sessionBoundaries.test.tsx`, `LoginPage.test.tsx`, `RouteLoading.test.tsx`, `AddStudentPage.test.tsx`). T-M3.4 names only four.
  - The E2E offline and routed-failure tests that land on these pages (`shells.spec.ts`, `navigation.spec.ts`, `polish.spec.ts`, `student-home-account.spec.ts`) will now log failed fetches to the console guard. That is the same mechanism as the T-M2.39 (e) flake.
- **Fix:** Add default handlers to `web/src/test/server.ts` (empty Today, empty upcoming) and name that change. Add "grep the specs that go offline or route failures on Today/Home" to both scans.

## S3 (fix in this PR; the LC verifies)

- **S3-1: Wrong API name and missing methods** (design:135; T-M3.4:21; T-M3.1:22-26).
  - `StudentsApi` does not exist; the module's API is `StudentDirectory` (`backend/.../students/StudentDirectory.java`). It only has `require` (returning `StudentRef{studentId,userId,fullName}`, no status) and `studentIdForUser`.
  - T-M3.1 needs status (to refuse new lessons for ARCHIVED students) and batch names (`studentName` in rows and overlaps, since there is no cross-module join). T-M3.4 needs an active-student count.
  - Fix: use the real name and list these additions in T-M3.1 scope 5 and module-boundaries.
- **S3-2: New module edges and a change to a PO-approved DEC are not recorded.**
  - `lessons → identity` and `dashboard → identity` are not in the module-boundaries graph (lines 174-181) or in DEC-211.
  - DEC-211 (6) widens DEC-024 (PO-approved: views only for progress and dashboard) to a lessons-owned view that `students` reads, against the graph direction.
  - Fix: record the edges in DEC-211. State that (6) amends DEC-024 and note the PO's acknowledgement or the LC's authority for it.
- **S3-3: `lesson_next_v` uses DB `now()`, but T-M3.1 AC7 asks for a "fixed-clock test"** (design:35-36; T-M3.1:83-84). The `Clock` bean cannot fix `now()`.
  - Fix: either drop the time filter from the view and pass `:now` from `Clock` in the list query, or reword AC7 to use data relative to the real clock.
- **S3-4: Problem codes** (T-M3.1:49-51).
  - `LESSON_HAS_LINKS` duplicates the existing 409 `IN_USE` (api-conventions §5; I-10).
  - The closed enum table in api-conventions §5 is not in T-M3.1's docs to update.
  - Fix: reuse `IN_USE`, or justify the new code in DEC-211, and add api-conventions to the docs list.
- **S3-5: `meetingUrl` limit conflicts** (T-M3.1:54). The packet says ≤ 2,000; validation-rules Common "URL" and security.md §6 say ≤ 2,048.
  - Fix: use 2,048.
- **S3-6: Mode change versus the new check constraint** (design:31). `ck_lesson_session__mode_fields` makes a mode switch with the other field still stored a DB violation, which surfaces as "a 409 logged as a bug".
  - Fix: specify it, e.g. a PATCH that changes `mode` clears the other field, and a create or PATCH sending both → 422 `INVALID_VALUE`.
- **S3-7: Overlap edge cases (L-04)** (design:72-75).
  - On reschedule the original is still SCHEDULED, so any small move warns against itself. Fix: exclude the original.
  - Reopen (CANCELLED/ABSENT → SCHEDULED) runs no overlap check, though the slot may have been reused. Fix: state whether it warns.
- **S3-8: An offset-less `startsAt` → 422 `INVALID_FORMAT`** (design:42). With `Instant`/`OffsetDateTime` binding, Jackson fails first and returns 400 `MALFORMED_REQUEST` (api-conventions §5).
  - Fix: say the field is bound as a string and parsed, or accept 400.
- **S3-9: FR-LES-02's optional "and a note" at scheduling is silently dropped** (create body design:85; F3 form).
  - Fix: add `note?` (lessons calls `NotesApi.create` in the same transaction) and an optional F3 field, or record the deferral in DEC-211.
- **S3-10: FR-NOTE's scan requirement is only half covered** (design:121-123). The AC wants every student endpoint scanned "for note bodies **and IDs**". The isolation scan checks `SECRET-*` and B's IDs, not A's own note IDs.
  - Fix: add A's note IDs to the scanned markers.
- **S3-11: Cross-packet ordering and gate checks.**
  - T-M3.3 AC3 (line 69) counts F3 steps from the student header link (built later by T-M3.5) and from "+ New" (scope 5 says it won't exist). Fix: test from the Schedule page button and the `?student=` URL; move the header path to T-M3.5 AC1.
  - T-M3.4:9 depends on T-M3.1 only, but it links to `/tutor/lessons/new` and `/tutor/lessons/:lid` and reuses T-M3.3's row. Design:18 says T-M3.3 ∥ T-M3.4, while backlog:94 says T-M3.4 depends on T-M3.3. Fix: make T-M3.4 depend on T-M3.3 everywhere.
  - HANDOFF.md:21 and next-session-prompt step 1 "set the four packets ready" conflict with the G0 check "Dependencies are merged". Fix: only T-M3.1 becomes `ready`; each later packet when its dependency merges.
- **S3-12: DEC-211 and design §10 don't match.**
  - Design §10 (lines 163-166) uses its own numbering ((4) overlap, (5) transition table), while DEC-211 has (4) gates and (5) overlap.
  - DEC-211 does not record the transition-table rules the design adds: the COMPLETED edit set, reschedule → 201 with the new lesson, the reschedule link blocking delete, reopen clearing fields.
  - Per task-packet step 2a, kept-assertion changes need a DEC, and DEC-211 does not list them (S2-3, S2-4, the nav list, the Today empty state).
  - Fix: align the numbering and add the missing items.
- **S3-13: Size.**
  - T-M3.1 (two modules, ~18 handlers with registry entries, a view, a new sort, the prod logging guard) at "2 agent-days" is not credible. Fix: keep T-M3.2 separate, or move T-M2.39 (a) out.
  - T-M3.5:101-102 already expects a split. Fix: split the student part (scope 5, AC7, AC8, T-M2.39 (b)/(e)) now, not mid-task.
- **S3-14: T-M3.5's tier.** `lib/markdown` is the notes' safe-rendering (sanitisation) control. Fix: set tier H, or have the LC trigger SEC for the renderer in the packet.
- **S3-15: T-M2.39 (a) logging guard** (T-M3.1:30-31, AC9). The SEC finding names a child logger (`org.springframework.web.servlet.mvc.method.annotation`), and `logging.level.root=DEBUG` also lowers `com.englms`. Fix: the guard checks the *effective* level of every configured logger under both prefixes and of root, with a test for a child logger.
- **S3-16: The Today "≤ 4 SQL statements" bound is unclear** (design:139; T-M3.4:26). Zone + today + upcoming + names + active count is already 5, before session and security queries.
  - Fix: define what is counted, and assert a constant count independent of data volume (e.g. the same count at 1 and 50 lessons).

## S4 (batch)

- Design:128: say what `sort=nextLesson,desc` does (the client sends `field,dir`). Design:48: a missing bound should be `REQUIRED`, not `INVALID_VALUE` (api-conventions §5).
- The DTO name `LessonSummary` collides with the glossary term "Lesson summary" (= `summaryForStudent`). Rename it to e.g. `LessonRow`.
- Design:60: "time/mode fields" is ambiguous for `meetingUrl` and `location`. Also state whether complete is allowed before the start, and what happens on reschedule or reopen for an ARCHIVED student and to their future lessons.
- T-M3.1:81-82: "a lesson of another student cannot be linked (404)" cannot happen, because the only link route derives the student from the lesson. Say whether it's meant for the `lessonId` filter.
- T-M3.1:94-95: the backend DST test checks nothing (ranges are instants). Test a 23 h or 25 h day boundary in Today or upcoming instead.
- `noteExcerpt` needs a batch `NotesApi` method (N+1 otherwise). Month counts and `lessonsToday` don't say which statuses count. A `deletable` flag on `LessonView` would spare the client from deriving it.
- Backlog:91,95: T-M3.1's trace lacks FR-NOTE-01..03; T-M3.5's still depends on T-M3.2, and its trace omits FR-STU-02, FR-DASH-03 and FR-STU-06.

## What I checked
- **Traceability:** every AC against FR-LES-02..05, 07, 08, FR-NOTE, FR-STU-02 and FR-DASH-01/03. No invented features; the M4/M5/M7 deferrals are explicit; the gaps are S3-9 and S3-10. Guardrails are answered in every packet.
- **Docs consistency:** checked against domain-model §4.2/§5 (reopen from ABSENT/CANCELLED matches), data-model §1/§2/§3, module-boundaries, api-catalog, api-conventions §2-§6, validation-rules, security.md §4/§6/§8 (no M3 audit actions is correct), IA §1-§5, ux-flows F3, interaction-states (conflict dialog) and the glossary.
- **Kept tests:** grep of the E2E specs, `web/src` tests, backend `StudentsApiIntegrationTest` and the MSW setup, against the existing code.
- **Isolation design:** no `studentId` on student routes, 404 for foreign and RESCHEDULED lessons, no private fields in `StudentLessonResponse`.
- **DEC-211:** (4) keeps G1-G4 per packet and adds no merge-assurance change; the only gate issues are S2-5 and S3-11.
- **Records:** progress.json keeps the "M2 G5 PO demo" `approvals[]` entry pending, and the M3 exit criteria match roadmap.md:41.

I did not run gate.sh or any backend or web tests, and did not confirm the PO's chat approval behind DEC-211. The kept-test sweep was a grep, so a few indirect breakages may remain; the implementers' scans should re-run it.