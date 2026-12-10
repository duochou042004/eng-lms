# T-M3.2 security review (SEC, tier H)

Reviewer: security-reviewer agent (fresh context), PR #271 at `b31a7c5`. Returned as text; recorded by the LC (L-06). 82,320 tokens, 19 tool
uses, 4.3 min.

**Verdict: `SEC-REVIEW T-M3.2: APPROVED`.** No S1 or S2. One S3, two S4.

## Scope and runs
Read `git diff origin/develop..HEAD` (gate log ignored), the packet, security.md §4 and §11, ADR-0016, the design rows. Ran AuthzMatrixTest
(175), IsolationTest (44), HarnessDetectionTest (21), StudentIsolationRulesTest (3), ArchitectureRulesTest, ModularityViolationTest,
NotesApiIntegrationTest (9), LessonsApiIntegrationTest (18): all green. No gate run.

## Findings

| ID | Sev | Where | Finding | Resolution |
|---|---|---|---|---|
| S3-1 | S3 | `SecurityHarness.java:98` (path strip), `:111-114` (private-ID check); `HarnessDetectionTest` unchanged | The harness has no self-test for its two new behaviours: a later change that stops registering A's note IDs, or widens the strip, would let a student handler returning A's note ID pass `IsolationTest`; the only proof was the one-off mutation | **Fixed by the LC in `cefc224`**: `HarnessDetectionTest` gains a dashless upper-case private-ID probe (must be named "a tutor-private identifier") and two echo probes (the echo alone passes; echo plus the ID in a field fails). Red check: without the strip the echo-only probe fails |
| S4-1 | S4 | `LessonService.java:252-254` against `:168` | A note added while its lesson is deleted concurrently: either the FK fails (generic 500, no detail, no note body in logs) or the delete wins and `ON DELETE SET NULL` unlinks the note, bypassing the AC5 rule. No security effect (tutor-only, one tutor) | Backlog polish (DEC-131 (5)): load the lesson `FOR SHARE` in `addNote`, or map SQLState 23503 there to 404 |
| S4-2 | S4 | `NoteRepository.java:35-37` | The excerpt query filters only on `lesson_session_id IN (...)`; the invariant "a linked note's student is the lesson's student" is held by `lessons` (`LessonService.java:103`, `:254`), not the schema. A future writer breaking it would show an excerpt in the wrong student's tutor list (still tutor-only) | Backlog polish: a composite FK `(lesson_session_id, student_id)` → `lesson_session(id, student_id)`, or `AND n.student_id = :studentId` |

## §11 checklist (summary)
1. All 5 new handlers `@Audience(TUTOR)` with registry entries (anonymous 401, tutor 200/201/204, student and must-change 403); completeness green.
2. No new student handler; `NotesApi` has no student-audience method.
3. `NoteView` `@TutorPrivate` in `com.englms.notes`; ArchUnit rule 4 bans `..notes..` and `@TutorPrivate` types from `..web.student..`;
   `noteExcerpt` stays `@TutorPrivate`; the isolation world carries `SECRET-NOTE-*` bodies and A's note IDs (canonical and dashless); green.
4. Inputs: body trimmed, 1–10,000 code points, C0 controls refused, matching DB check; plain text; page size ≤ 100; bound parameters.
5. Files: none. 6. Logs: `toString()` omits the body on `Note`, `NoteView` and the request types; no new log statements.
7. Migration: new table only; `ON DELETE CASCADE` from student is right for erasure. 8. Tests: isolation coverage through `NotesWorldContributor`.

## Focus items
- `lessonId` filter: `n.studentId = :studentId AND n.lessonId = :lessonId`; another student's or an unknown lesson → 200 empty page; no existence leak.
- Excerpt: one batch query per page; `left(body, 140)` counts code points (no split surrogate pair; may cut a grapheme cluster: cosmetic).
- Deviation D2 (path strip) cannot hide a real leak: B's IDs and `SECRET-*` markers never appear in a resolved path; A's note IDs appear only in
  tutor paths (403 to a student); only the exact path string is removed.
- D1 (statement cap ≤ 5) and D3 (`schema.d.ts`, tutor operations only): no security effect.
- Implementer limitations: FK race (S4-1, no leak); 140-code-point truncation acceptable; notes on a RESCHEDULED lesson (tutor path only) acceptable.

Not done by the reviewer: re-running the AC6 mutation; dependency check (no pom change).
