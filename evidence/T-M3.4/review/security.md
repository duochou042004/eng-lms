# T-M3.4 security review (tier H)

Reviewer: security-reviewer agent (fresh context), PR #284. Returned as text; recorded by the LC (L-06). Head `71be364`;
66,265 tokens, 15 tool uses, 4.1 min. **Verdict: `SEC-REVIEW T-M3.4: APPROVED`** (no S1–S3; two S4 → backlog T-M3.10).

## Record (LC copy of the returned report)

- Ran: AuthzMatrixTest 179, IsolationTest 45, HarnessDetectionTest 23, TodayApiIntegrationTest 9, NotesApiIntegrationTest 13, ModularityTests, StudentIsolationRulesTest: all pass. Tree untouched.
- §11 checklist: @Audience(TUTOR) class-level, PolicyRegistry.java:146 (anon 401, tutor 200, student 403, must-change 403, B-on-A n/a); no student handler; Today.TodayLesson copies the 10 LessonRow fields (no cancelReason, attendanceNote, summaryForStudent, note, excerpt); dashboard reads only LessonsApi, StudentDirectory, AccountApi (allowedDependencies, Modulith pass); timeZoneOf JPQL PK read in identity, countActive derived count in students; meetingUrl via LessonFields.url at write (http/https + host, LessonFields.java:144-161); no new logging; no migrations.
- AC8 lock order (LessonService.java:162, :253; LessonRepository.java:314, :318): addNote FOR SHARE, delete FOR UPDATE first; single-row locks, no cycle (no student hard delete); outcomes: delete first -> 404, note first -> 409 IN_USE, rollback -> linked; no 500; both orders tested.
- AC9 NoteRepository.java:410 AND n.student_id = :studentId; callers pass the path studentId checked by students.require.
- AC10/D2 NotesApi.java:50-54, NoteService.java:159, LessonService.java:102: all paths through NoteService.body -> 422 REQUIRED; blank at scheduling dropped before notes.create.
- D5 acceptable. Web: Join ButtonLink target=_blank rel=noopener noreferrer (TodayPage.tsx:37); ['lessons','today'] cleared on session/user change (guards.ts:137, :170).
- S4-1: blank-looking bodies outside \p{Z}/\p{Cf} still stored: NoteService.java:42 CONTROL matches C0 only; U+0085 (C1 U+0080-U+009F), U+3164, U+115F, U+1160, U+FFA0, U+2800, U+034F -> 201, shows empty. Tutor-only, self-inflicted. Fix: add \x7F-\x9F to CONTROL (INVALID_FORMAT); optionally treat Hangul fillers, U+2800, default-ignorables as blank in isBlank; record in validation-rules "notes".
- S4-2: AC8 tests use raw SQL for one side (NotesApiIntegrationTest whileOpen ~433-450); removing findForShareById from addNote keeps "delete first" green (FK check blocks anyway); only the 409 test proves the lock, delete side. Fix: a test that the share lock is held (FOR UPDATE NOWAIT fails during a paused addNote). Not blocking.
- Not run: full verify, web, e2e; no two-live-HTTP race.
