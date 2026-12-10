# T-M3.2 summary: Notes backend (private notes, lesson-linked notes)

Packet `docs/tasks/T-M3.2-notes-backend.md`; design `docs/03-architecture/m3-schedule-design.md`; DEC-211. Implemented by the
backend-implementer (one agent, no subagents); recorded by the LC from the implementer's report (L-07).

Commits: `f6bcf26` (`notes` module, migration, lessons wiring, tests, `api/openapi.json`), `e28de99` (regenerated
`web/src/lib/api/schema.d.ts`), `6084c92` (docs as built), `7569cf5` (gate log), `b31a7c5` (LC: statuses), `cefc224` (LC: SEC S3-1 harness
self-test), then the LC's final gate logs, this summary and the statuses.

Gate: **PASS** on `6084c92`, 13 steps, 1080 s (`gate-20261210T093630Z.log`, implementer). Final gate: see G3 below.

## AC → proof

| AC | Proof |
|---|---|
| AC1 | `NotesApiIntegrationTest`: `theTutorCreatesEditsPinsAndHardDeletesANote`, `eachInvalidFieldGivesItsValidationRulesCode`, `twoConcurrentUpdatesFromOneVersionGiveOne200AndOne409` (10 rounds) |
| AC2 | `theListPutsPinnedFirstThenNewestAndFiltersByLink` (order, `link=all\|lesson\|none`, `lessonId`; another student's or an unknown lesson → 200 empty page) |
| AC3 | `aNoteOnALessonIsLinkedToItAndToItsStudent` (unknown lesson → 404), `aNoteAtSchedulingIsCreatedWithTheLessonAndAFailingNoteRollsTheLessonBack` (lesson count unchanged after 422 `note` `TOO_LONG` / `INVALID_FORMAT`) |
| AC4 | `theDetailListsTheLinkedNotesAndTheRowsCarryTheNewestOnesExcerpt` (first 140 code points), `theStudentListsMakeOneExcerptQueryWhateverTheNumberOfRows` (1 and 20 rows: upcoming 4, history 5 statements); red once with one query per lesson (`[4, 5]` → `[23, 24]`), reverted |
| AC5 | `aLinkedNoteBlocksTheLessonsDeleteUntilTheNoteIsDeleted` |
| AC6 | `IsolationTest` + `NotesWorldContributor` (`SECRET-NOTE-A-*` bodies on A's history and upcoming lessons; A's note IDs registered through `IsolationWorld.privateId`); mutation below; harness self-test `HarnessDetectionTest` (SEC S3-1) |
| AC7 | 5 new `PolicyRegistry` entries; `AuthzMatrixTest` (175), `IsolationTest` (44), `HarnessDetectionTest` (23), `ModularityTests`, `StudentIsolationRulesTest`, `FlywayMigrationTest.teacherNoteChecksTheBodyAndFollowsTheStudentAndTheLesson` |
| AC8 | Gate PASS on the final head (below); CI green on the PR |

## Kept-assertion changes (contradiction scan, L-03)
- `createSchedulesALessonFromAnOffsetInstantAndAnswersTheView` (`notes` empty, `deletable` true) and `theTutorsStudentListsSplitByLessonEnd`
  (`noteExcerpt` null): unchanged, pass (no note in their fixtures).
- Not named in the packet: `LessonsApiIntegrationTest.theListEndpointsMakeTheSameNumberOfStatementsWhateverTheNumberOfRows`: the cap ≤ 4 is
  ≤ 5 for the two tutor per-student lists only (the AC4 excerpt batch); the equal-count assertion is unchanged.
- `FlywayMigrationTest` inventory: 7 → 8 migrations (latest `202612100001`), table list gains `teacher_note`.

## Mutations (each red once, then reverted)
1. `String note` (newest linked note's ID and body) added to `StudentLessonResponse` → `IsolationTest` fails on both `GET /api/v1/student/lessons`
   entries: "a tutor-private identifier …" and `SECRET-NOTE-A-HISTORY` / `SECRET-NOTE-A-UPCOMING` (implementer).
2. The path-echo strip removed from `SecurityHarness.assertNoLeak` → `HarnessDetectionTest.theScanDropsOnlyTheEchoedRequestPath` fails
   ("echo-private/{privateId} as student A (status 200) leaks") (LC, SEC S3-1).

## Shortcut ledger
The same 3 backend `ponytail:` markers (`UsernameSuggestions`, `AccountStatusFilter`, `LoginThrottle`) and the design §5.1 `shortcut:`; none in
the touched area, none fired, none added.

## Deviations and LC rulings
- D1 statement cap ≤ 5 for the tutor per-student lists (above). **LC: accepted** (AC4 requires the batch; scaling assertion kept).
- D2 `SecurityHarness.assertNoLeak` drops the exact echoed request path (a Problem's `instance` names A's note ID on the 403 of
  `PATCH`/`DELETE /tutor/notes/{nid}`). **LC: accepted; SEC confirmed it cannot hide a leak**; self-tested (SEC S3-1).
- D3 `web/src/lib/api/schema.d.ts` regenerated (contract-drift). **LC: accepted** (T-M3.1 D1 precedent).
- D4 column `lesson_session_id`, API field `lessonId` (data-model); `NotesApi.create` takes the field name so a bad `note` on
  `POST /tutor/lessons` reports `note`. **LC: accepted.**
- D5 the `note` on `POST /tutor/lessons` is validated after the lesson insert: lesson and note errors come in two 422s; the lesson rolls back.
  **LC: accepted.**
- D6 PATCH `body`/`pinned` `null` = unchanged (validation-rules). **LC: accepted.**
- D7 `LessonsWorldContributor` `@Order(0)`; request `toString` overrides keep note text out of logs. **LC: accepted.**
- No defect found outside the packet (L-10).

## Self-check
`students` layout; `notes` → `students`, `shared` only, `lessons` → `notes` (Modulith green); hard delete; optimistic `version` with a
concurrency test; migration and checks tested; no student-audience method on `NotesApi`; `NoteView` and `noteExcerpt` `@TutorPrivate`;
registry and isolation entries with a mutation; statement-count test; contract regenerated; packet docs updated; no exam identifiers; no new
dependency; invisible-character scan of the diff clean.

## G3 (tier H: SEC + QA, one at a time)

| Review | Agent | Head | Tokens | Wall clock | Verdict | Findings → resolution |
|---|---|---|---|---|---|---|
| SEC | security-reviewer | `b31a7c5` | 82,320 | 4.3 min | **APPROVED** | S3-1 no harness self-test for the private-ID markers and the path strip → `HarnessDetectionTest` cases with a red check (`cefc224`, LC); S4-1 a note added while its lesson is deleted (FK 500 or unlinked note, no leak), S4-2 the excerpt query is not student-scoped (invariant held by `lessons`) → backlog polish row |
| QA | qa-evaluator (API-level black box, throwaway DB) | `cefc224` | 77,400 | 4.0 min | **PASS WITH MINOR** | QA-1 S4 a blank-looking note (only U+00A0 or U+200B) is accepted (`String.strip()`) → backlog polish row. All AC1–AC7 by hand; 0 note IDs or bodies in any student response |

Agents for the task: 1 implementer (232,325 tokens, 34.3 min including its gate) + 2 reviewers. The LC fixed the S3; S4s batched (DEC-131 (5)); no new round.
Final gate on `cefc224` (the final code head; later commits are evidence and statuses only): **PASS**. Run 1
(`gate-20261210T100711Z.log`): 12 steps OK in 685 s, then `e2e` failed one test, `[tablet] student-home-account.spec.ts:256` (AC4 offline:
`ERR_INTERNET_DISCONNECTED [/api/v1/meta]` reached the console guard), the known flake T-M2.39 (e), batched into T-M3.7; this PR changes no
web or E2E code except the generated types. Resumed `--from e2e` on the same head (`gate-20261210T102444Z.log`): `e2e` OK, 640 passed, 337 s.
CI on `cefc224`: 7/7 green. Both logs keep every `gate:` line; JSON application lines dropped and ESC bytes written as `<ESC>`.

## Not verified
WebKit/regression (backend-only); the S4 race (SEC S4-1) has no test. Untracked E2E run records under `evidence/T-M3.2/records/` are not committed.
