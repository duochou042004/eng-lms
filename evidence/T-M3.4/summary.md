# T-M3.4 summary: Today v1 (with T-M3.8 batched as AC8–AC10)

Packet `docs/tasks/T-M3.4-today-v1.md`; design `docs/03-architecture/m3-schedule-design.md` §3, §8; DEC-211, DEC-217, DEC-218.
Implemented by the backend-implementer (AC1, AC2, AC8–AC10) and then the frontend-implementer (AC3–AC7), one at a time on the branch;
G3 fixes (AC11) by the LC. Recorded by the LC from the agents' reports (L-07).

Commits: `593bda4` (LC: start, T-M3.8 batched, DEC-217), `addf4b5` (`AccountApi.timeZoneOf`, `StudentDirectory.countActive`), `c9e9c0e`
(dashboard endpoint, regenerated `api/openapi.json` and `schema.d.ts`), `a1bf99d` (AC8–AC10), `def894a` (backend docs), `43b3fc3` (Today
page), `3272e9e` (IA docs), `716ab2b` (implementer gate log), `71be364` (LC: in review), `c6e8eb5` (LC: AC11 fixes and the English UI
block), `0d7597c` (LC: AC11, DEC-218), `4ddd119` (LC: Today screenshots as `-vi`/`-en` pairs and the en loading state, PO 2026-12-11),
`d416e28` (LC: the five shell specs on `/tutor/today` get a fixed Today answer), `5686b67` (LC: final gate log, this summary), `b116f8c` (LC: T-M2.39 (e)), `195ec34` (LC: summary).

## AC → proof

| AC | Proof |
|---|---|
| AC1 | `TodayApiIntegrationTest`: shape and order (`todayAnswersTheLocalDate…`), empty day, 00:30 local in `Asia/Ho_Chi_Minh` and 23:30 local in `America/New_York` around a UTC day change, the 23 h (2027-03-28) and 25 h (2027-10-31) `Europe/London` days (red with a fixed 24 h day); `timeZoneOfReadsTheStoredZone…`, `countActiveCountsOnlyActiveStudents` |
| AC2 | `PolicyRegistry` entry checked by `AuthzMatrixTest` (anonymous 401, student 403, must-change 403, tutor 200; red when the student's status is set to 200); `ModularityTests`; `todayMakesTheSameNumberOfStatementsWithOneAndWithFiftyLessons`: 5 with 1 and 50 (red 6 vs 14 with a per-row name lookup) |
| AC3 | `TodayPage.test.tsx` "AC3" (heading list, summary with U+00A0, no M5/M7 section); `today.spec.ts` "AC3–AC5" |
| AC4 | `joinOpen` boundary tests; `TodayPage.test.tsx` "AC4" (fake timers: Join appears and leaves without a reload); `today.spec.ts` (Playwright clock 11:44 → +1 min → past 13:00; keyboard Join opens the URL in a popup with `rel="noopener noreferrer"`; Open → `/tutor/lessons/:lid`) |
| AC5 | `TodayPage.test.tsx` "AC5"; `today.spec.ts` (F2 and F3 URLs) |
| AC6 | `TodayPage.test.tsx` "AC6" (loading, error with Try again and focus to the h1, empty day and week); `today.spec.ts` "AC6" and the AC3 test: axe, overflow, mid-word breaks, a new no-cell-spill check (red on the first 768 px layout), 44 px targets, Tab reach |
| AC7 | Final gate below; CI on PR #284; kept-assertion changes below |
| AC8 | `NotesApiIntegrationTest.aNoteAddedWhileItsLessonIsBeingDeletedIs404AndLeavesNoNote` (red on the old code: 500), `aDeleteWhileANoteIsBeingAddedIs409AndTheNoteStaysLinked` (red: 204 and the note unlinked) |
| AC9 | `anotherStudentsNoteOnTheSameLessonIdIsNeverAnExcerpt` (red on the old query) |
| AC10 | `aBodyBlankAfterSpaceSeparatorsAndFormatCharactersIsRequired` (U+00A0, U+200B, U+3000, U+2028, U+FEFF, U+200D alone, a tab mix; both POSTs and PATCH; tab, LF, CR and U+200D inside text stay valid; red with the old check) |
| AC11 | (a) `today.spec.ts` "AC3–AC5": at ≥ 768 px the actions column is narrower than Join + Open (red at tablet with the old `max-content` column, LC); (b) `TodayPage.test.tsx` "AC11 (QA UX-2)" (red without the fix, LC); (c) `today.spec.ts` "English UI": populated, error, empty in en with axe, overflow, mid-word, cell-spill and 44 px checks and `-en` screenshots |

## Kept-assertion changes (Design notes (a)–(c), L-03)
- (a) The h1 name in 9 unit-test files now carries the date ("Hôm nay, Thứ Năm 10/12" / "Today, Thursday 10 Dec"): `app`, `guards`,
  `routeAnnouncement`, `sessionSync`, `LanguageSwitcher`, `AccountSettingsPage`, `StudentHome`, `shells`, `AddStudentPage`; the document title
  stays "Hôm nay". `app.test.tsx`: the old empty-state h2 became the new "No lessons today" h3, and one row matches `/^Hôm nay, /`. The unused
  `shell.json` keys `tutor.title`, `tutor.emptyTitle`, `tutor.emptyDescription` are removed.
- (b) `web/src/test/server.ts` answers an empty day by default; no other file needed an edit.
- (c) `shells.spec.ts`, `navigation.spec.ts`, `polish.spec.ts`: no change in the implementer's run (368 passed at 3 viewports). Two full LC
  gate runs on `4ddd119` then failed the same 5 laptop specs (`auth.spec.ts` AC9 tutor, `polish.spec.ts` AC2 on `/tutor`, `shells.spec.ts`
  T-M2.13 offline and 500, T-M2.31 AC3/AC4): the tutor's account popover opened, then closed during the axe check, on a Today whose real
  day the parallel specs keep changing (the implementer's run was earlier in the day, before the specs' 12:00 lessons entered their Join
  window). Isolated LC reproductions (a Join appearing, a minute tick, a full-page screenshot, a focus refetch with changed data) did not
  close it, so the exact trigger is unknown (an OQ row in the backlog). Fix `d416e28`: those specs check the shell, so they call
  `quietToday(page)` (`e2e/support/shell.ts`, a fixed empty Today answer) before landing on `/tutor/today`.

## Shortcut ledger
`grep -rnE '(shortcut|ponytail):'` over the touched area: the three older `ponytail:` markers in identity and students; none fires. No new marker.

## Deviations and LC rulings
- BE D1 `LessonService.delete` reads the lesson `FOR UPDATE` before its link checks (needed for "never left unlinked" in both orders). **Accepted** (SEC: no lock cycle).
- BE D2 a blank-looking note at scheduling is "no note" (`NotesApi.isBlank`), keeping validation-rules' "blank or absent = no note". **Accepted.**
- BE D3 one `inRange` over 8 local days, split in memory (5 statements). **Accepted.**
- BE D4 `NotesApi.latestExcerpts(studentId, lessonIds)`. **Accepted.**
- BE D5 `timeZoneOf` on an unknown account → 404 (unreachable through the endpoint). **Accepted** (SEC).
- FE D1 the page is `features/lessons/routes/TodayPage.tsx`, not `features/today` (frontend-architecture §1: no cross-feature imports). **Accepted.**
- FE D2 Join only for SCHEDULED online lessons. **Accepted.** FE D3 the vi greeting drops the comma. **Accepted** (QA UX-5 S4: the Upcoming headings keep it, backlog).
- FE row layout at ≥ 768 px: content-width time, status and actions, student:topic 32:35 (the agenda's fixed shares overlapped with Join). **Accepted**; the actions column narrowed by AC11 (a).
- FE OQ-1 `useAccountZone` and `useSessionTimeZone` observe the session query without a `queryFn`. **QA: not reproduced** in the packaged app on the paths tried (no session refetch there); TanStack v5 production rejects "Missing queryFn" instead of logging. **LC: an OQ row in the backlog** (outside this packet) with a targeted unit test as its first step.
- FE OQ-2 a focused Join unmounting at its window's end. **QA UX-2 (S3); fixed** (AC11 (b)).
- PO 2026-12-11 (DEC-218): the en screens were neither checked nor captured, and the new specs named vi shots without the `-vi` suffix;
  fixed for Today (AC11 (c): 4 states × `-vi`/`-en` at each viewport), filed for the T-M3.3 screens (T-M3.9 (d)), rule added to the skill and the packet template (records PR). The PO's return ends the DEC-215 delegation; DEC-217 was taken under it.

## G3 (tier H: SEC, then one combined QA+UX reviewer)

| Review | Agent | Head | Tokens | Wall clock | Verdict | Findings → resolution |
|---|---|---|---|---|---|---|
| SEC | security-reviewer | `71be364` | 66,265 | 4.1 min | **APPROVED** | S4-1 blank-looking bodies outside `\p{Z}`/`\p{Cf}` (C1 controls, Hangul fillers, U+2800, U+034F) still stored; S4-2 the AC8 tests stand in for one side with raw SQL (the `addNote` lock is proven only through the 409 test) → backlog polish row |
| QA+UX | qa-evaluator (combined mode) | `71be364` | 135,576 | 14.6 min | **QA PASS WITH MINOR, UX APPROVED** | UX-1 S3 Join column reserved on every row → AC11 (a); UX-2 S3 focus to body when a focused Join's window ends → AC11 (b); QA-1 (no summary skeleton, layout shift), UX-3 (columns differ between lists), UX-4 (360 en: the primary action wraps to line 2), UX-5 (vi comma) S4 → backlog polish row; en check (LC addition, DEC-218): axe 0, no overflow, no vi leak at 3 viewports; OQ-1 not reproduced |

No delta round: AC11 (a), (b) are S3 fixes after a PASS WITH MINOR (coding-agent-rules §11.6), each with a check seen red.
Agents for the task: 4 (no delta round) (backend-implementer 186,405 tokens / 20.5 min; frontend-implementer 223,129 tokens / 47.3 min including its gate;
SEC; QA+UX). Implementer gate: PASS on `3272e9e`, 13 steps, 1207 s. **Final gate: PASS on `d416e28`** (later commits: evidence, statuses and the test-only `b116f8c` (T-M2.39 (e)), re-verified by that spec ×3 and CI, coding-agent-rules §11.6), 13 steps, 2195 s
(`gate-final.log`): web-test 1124 passed, e2e 685 passed, the ×3 repeat of the 21 specs that import the changed `e2e/support/shell.ts`
1797 passed. CI on `5686b67`: 6/7 green; `e2e-smoke` failed twice (run and rerun) only on the known flake T-M2.39 (e)
(`student-home-account.spec.ts:256`, tablet, `ERR_INTERNET_DISCONNECTED [/api/v1/meta]`), so its prescribed fix moved here from T-M3.7: the
spec accepts only that line (a failed account read still fails it); that spec ×3 at phone-small, tablet, laptop: 72 passed; CI is the
second check on the final head (the only change after the gate is that test file). The LC's earlier full run on `4ddd119` and its `--from e2e` resume each failed the 5 laptop shell specs (Kept-assertion changes (c)).

## Not verified
WebKit (the M3 G5 `regression` run); a live midnight crossing against the server clock (client clock and real zones used); OQ-1 across a
cross-tab sign-out and sign-in; the NFR-PERF-01 load run (M8). Untracked E2E run records and the screenshots under `evidence/T-M3.4/impl/`
are not committed.
