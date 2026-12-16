# M3 milestone QA report (G5) — LC copy of the qa-evaluator's text report

**Current: `QA-VERDICT M3: PASS WITH MINOR`** after T-M3.13 (see "After the fix" at the end, DEC-227); round 1 below.

QA-VERDICT M3: FAIL

Build `13216b5` (develop) · 2026-12-16 · qa-evaluator (resumed T-M3.7 reviewer; agent-policy R4) · 224,740 tokens cumulative (M3 round ≈ 84,600 over the T-M3.7 round's 140,122), ~75 min wall clock.

Verdict basis: the product meets every M3 exit criterion; no product defect. FAIL because the G5 regression and develop CI are red from two test defects (QA-1, QA-2).

## Local run (E2E_KEEP_DB=1, six Chromium projects)
Ended 07:30Z, Playwright 16.6 min, 8 workers, exit 0. 1,866 tests: 1,689 passed, 177 skipped, 0 failed, 0 flaky.
phone-small 290/21 · phone 275/36 · tablet 280/31 · tablet-land 276/35 · laptop 292 (3 meant to fail)/19 · desktop 276/35 (passed/skipped).
Pair check: "2178 shots requested, every one paired in vi and en". auth.spec.ts:400 passed on all six here.
QA-4 (S4): the .env DB was empty (no tables), not the large data set (as M2 QA-3); the run created the schema and e2e-tutor; no purge, no hand edits.

## Regression run 49741303402 on 13216b5 (E2E_ENGINES=all)
Failure. Job 07:10:35Z–08:01:51Z, Playwright 49.3 min, 2 workers. 1,872 tests: 1,694 passed, 177 skipped, 1 failed.
phone-small 290/21/0 · phone 275/36/0 · tablet 279/31/1 · tablet-land 276/35/0 · laptop 292/19/0 · desktop 276/35/0 · webkit-smoke 6/0/0.
Pair check: 2186 shots, all paired. Failure: [tablet] auth.spec.ts:400 "AC6: Log out ends the session…", 30.7 s:
console.error 401 on /api/v1/student/lessons?scope=upcoming; locator.click timeout on the banner account button ("element was detached").

## Triage of develop push CI on 13216b5
(a) SchedulePage.test.tsx "lists the week by day…": the week heading adds "Hôm nay" when the day equals todayIn(zone) (ScheduleViews.tsx:77-81, SchedulePage.tsx:46); the test fakes no clock. Fails 2026-12-14 (1 test) and 2026-12-15 (3 tests: :26, :124, :144); window 2026-12-13T17:00Z–2026-12-15T17:00Z, past now. Sweep at 12 fake dates over lessons, notes, shells, StudentsListPage, lib/time (193 tests) and the whole suite one file at a time at 2027-06-15 (1,195): one more date trap, QA-2. Parallel fake-date runs showed load flakes in 7 files, all 71 tests pass one file at a time.
(b) auth.spec.ts:400 recurs: CI attempt 1 tablet, attempt 2 phone-small (run 49306661945), regression tablet; local full run pass; targeted ×20 on phone-small/tablet/laptop: 4/60 failed (1 tablet, 3 laptop), same 401 signature.

## Exit criteria (roadmap M3) — all met
FR-LES-02 (T-M3.1, T-M3.3; LessonsApiIntegrationTest, LessonFieldsTest, lessons.spec AC3/AC4/AC9) · FR-LES-03 (LessonTransitionsTest, lessons.spec AC5/AC6) · FR-LES-04 (T-M3.3; SchedulePage.test, schedule.spec AC1/AC2) · FR-LES-05 (T-M3.3, T-M3.2, T-M3.5; lessons.spec AC5, workspace.spec AC3/AC9, NotesApiIntegrationTest) · FR-LES-07 (T-M3.1, T-M3.7; student-lessons.spec) · FR-LES-08 (T-M3.1, T-M3.2, T-M3.5; workspace.spec AC1/AC2) · FR-NOTE-01..03 (T-M3.2, T-M3.5; NotesApiIntegrationTest, workspace.spec AC3/AC4/AC7) · Today v1 (T-M3.4; TodayApiIntegrationTest, today.spec AC3–AC6) · student sees only own lessons (AuthzMatrixTest, IsolationTest + LessonsWorldContributor, student-lessons.spec not-found) · notes never in a student response (IsolationTest marker scan, student-lessons.spec AC2). All E2E specs passed on all six projects in both runs; backend via the green `backend` push job on 13216b5 (not re-run).

## Findings
| ID | Sev | Summary | Fix |
|---|---|---|---|
| QA-1 | S2 (test defect; regression and develop CI red) | auth.spec.ts:400 races with the T-M3.7 Home Next lesson card: Home's h1 shows before the card loads, so GET /student/lessons?scope=upcoming can go out after clearCookies (auth.spec.ts:431) → 401 (console guard) and the app correctly redirects to /login, detaching the account button (:432). Missed by T-M3.7's contradiction scan (c) and its G3. Repro: `./scripts/e2e-run.sh --no-build tests/auth.spec.ts -g "AC6: Log out" --repeat-each=20 --project=phone-small --project=tablet --project=laptop` → 4/60 fail. | e2e: wait for the Next lesson card before clearing the cookie (as student-home-account.spec.ts); ×20 on three viewports. |
| QA-2 | S2 (from 2026-12-17T07:34Z every web unit run fails) | LessonDetailPage.test.tsx:96 "shows every date in one format per locale": fixture reopenableUntil 2026-12-17T07:34:00Z; lessonActions(lesson, new Date()) hides Reopen and "Có thể mở lại đến …" once real time passes it (actions.ts:26-27, LessonDetailPage.tsx:482) → :101 fails. Only failure in the full suite at 2027-06-15. | Fake the clock in that test (as TodayPage.test.tsx) or set reopenableUntil relative to now; before 07:34Z 2026-12-17. |
| QA-3 | S4 | SchedulePage.test.tsx reads the real today (past window, won't recur). | Fake the clock or fixed date. |
| QA-4 | S4 | KEEP_DB run on an empty DB, not the large data set. | PO/LC decision on seeding. |

## Not verified
No large-data-set run; no manual exploratory session this round; backend tests not re-run; qa/regression suite not run (no M3 scenarios); no Firefox (DEC-180); LC/PO G5 items not checked.

## After the fix (T-M3.13, PR #293 → `7178083`, DEC-227)
Delta re-check by the same reviewer on `b7bb8ae` (21,214 tokens, 11 min; no regression or gate run, by the PO's "Targeted + CI" choice):
`QA-VERDICT T-M3.13: PASS WITH MINOR`; **`QA-VERDICT M3: PASS WITH MINOR`** on condition of green CI on the PR head and on `develop`.
QA-1 198/200 over three post-fix runs, QA-2/QA-3 18/18 at five fake dates and the real clock, QA-5 (the LC's split of the long
student-lessons test) loses no assertion or shot. New QA-6 (S3: the AC6 test's other logouts) fixed by the LC (120/120 ×40). CI 7/7 on
`6e49e4a` (checks: 5 full, 0 fast-path; `e2e-smoke` 26m24s). Open: QA-4 (S4, no large data set: the PO's call); other specs that log a
student out from Home share QA-6's exposure (S4, T-M3.10 (r)).
