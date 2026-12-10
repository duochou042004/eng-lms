# T-M3.2 QA report (API-level, tier H)

Reviewer: qa-evaluator agent (fresh context, black box), PR #271 at `cefc224`. Returned as text; recorded by the LC (L-06). 77,400 tokens,
26 tool uses, 4.0 min.

**Verdict: `QA-VERDICT T-M3.2: PASS WITH MINOR`** (one S4).

## Environment
The packaged jar of the head (`mvnw package -Dmaven.test.skip=true`) on :8080/:8081 against a throwaway database `englms_qa_t32` in
`englms-dev-db` (Flyway from scratch; dropped afterwards); a bootstrap tutor `qa-tutor`; fictitious students "QA Student A" and "QA Student B"
created through the API. The dev database was not touched; no gate run; `git status` unchanged. The reviewer did not read the diff or the
implementer's tests (one grep after the verdict draft for QA-1's file:line).

## AC results

| AC | Checks (method path → status, key facts) | Result |
|---|---|---|
| AC1 create | POST `/tutor/students/{A}/notes` → 201, body trimmed, `pinned` false, `lessonId` null, `version` 0, `Location` set; `pinned:true` → pinned; `lessonId`/`studentId` in the body ignored | PASS |
| AC1 POST 422s | missing/`null`/`""`/whitespace → `REQUIRED`; 10,000 → 201, 10,001 → `TOO_LONG` (code points, also for U+1F600); U+0000, U+0001 → `INVALID_FORMAT`; tab/LF/CR accepted; wrong JSON types → 400 `MALFORMED_REQUEST`; unknown `sid` → 404 | PASS |
| AC1 edit, pin, unpin | PATCH → 200, `version` +1; no-op PATCH keeps `version`; pin/unpin → 200; `lessonId`/`studentId` ignored | PASS |
| AC1 stale version | old version → 409 `STALE_VERSION` (PATCH and DELETE); 6 parallel PATCHes on version 0 → one 200, five 409 | PASS |
| AC1 PATCH/DELETE 422s | `version` absent/null → `REQUIRED`, `-1` → `INVALID_VALUE`, non-integers → 400; empty body → `REQUIRED`; DELETE without `version` → 422 `REQUIRED` | PASS |
| AC1 hard delete | 204, then 404 on DELETE/PATCH; non-UUID ID → 400 | PASS |
| AC2 ordering | 20 notes over pages of 7: pinned first, then `createdAt` desc, then `id`; no duplicates | PASS |
| AC2 filters | `link=lesson` 9 + `none` 11 = `all` 20; `lessonId` filters; B's or an unknown lesson on A's list → 200 empty; bad `link`/`page`/`size` → 422; non-UUID `lessonId` → 400 | PASS |
| AC3 lesson note | POST `/tutor/lessons/{L1}/notes` → 201 linked to L1 and A; 422s as above; unknown or deleted lesson → 404; RESCHEDULED and CANCELLED lessons accept notes (accepted deviation) | PASS |
| AC3 note at create | `note` → 201 with `notes[1]`, `deletable` false; blank note → no note; bad note → 422 on `note` and **no lesson left behind** (count unchanged) | PASS |
| AC4 | `LessonView.notes` pinned first then newest; `noteExcerpt` 140 code points, newest note (not the pinned one), follows an edit, `null` without notes | PASS |
| AC5 | lesson with notes → 409 `IN_USE`, `deletable` false until the last note is deleted, then 204 | PASS |
| AC6 (black box) | all 23 note IDs and bodies (`SECRET-NOTE-BODY-*`) scanned across `/student/account`, both lesson scopes, `/auth/session` and every `/student/lessons/{id}` for A and B: 0 hits; `StudentLessonResponse` has exactly its 9 keys; B on A's lessons → 404; `/student/notes` → 404 | PASS |
| AC7 | all 5 notes handlers: anonymous 401, students 403 (target unchanged), tutor 200/201/204 | PASS (by hand) |
| AC8 | not run (the LC's gate) | n/a |

## Findings

| ID | Sev | Summary | Resolution |
|---|---|---|---|
| QA-1 | S4 | A blank-looking note is accepted: a body of only U+00A0 or U+200B → 201 (`String.strip()` at `NoteService.java:155` keeps U+00A0, U+2007, U+202F; U+3000 is already refused). The written rule does not cover it | Backlog polish (DEC-131 (5)), with validation-rules wording |

Observations (not findings): DEL (U+007F) and C1 (U+0085) accepted, as the written C0-only rule says; a no-op PATCH keeps `version` (the
students convention); no effect of SEC S4-1/S4-2 beyond SEC's report.

Not checked by QA: the AC4 query-count test, the AC6 mutation, gate and CI (implementer and LC evidence).
