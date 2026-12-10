# T-M3.3 QA + UX review (combined, tier M)

Reviewer: qa-evaluator agent in combined QA+UX mode (fresh context, black box), PR #273. Returned as text; recorded by the LC (L-06).
Round 1 at `44d085c` (174,123 tokens, 69 tool uses, 19.7 min); delta round (same agent, resumed) at `de50632` (7,661 tokens, 5 tool uses,
3.8 min).

**Final verdicts (delta, `de50632`): `QA-VERDICT T-M3.3: PASS WITH MINOR` and `UX-REVIEW T-M3.3: APPROVED`.**
Round 1: `QA-VERDICT T-M3.3: FAIL`, `UX-REVIEW T-M3.3: CHANGES REQUESTED` (QA-1 S2).

## Environment (round 1)
The jar of the head built by `scripts/e2e-run.sh` (fresh `englms_e2e`), run by the reviewer; fictitious data through the API and UI; the
tutor's account zone `Europe/London`, the browser zone `Asia/Ho_Chi_Minh` (and `America/New_York` for the DST pass); scratch Playwright
scripts in the scratchpad with the pinned `qa/` toolchain. JVM stopped, `git status` unchanged.

## AC results (round 1)

| AC | What was checked | Viewports | Result |
|---|---|---|---|
| AC1 | Grouping by day in the account zone (23:30 Sat and 00:15 Sun on the right days); previous/next/This week; the filter in `?student=`; back/forward; loading, error with Try again, first-use and filtered empty states | 360 / 768 / 1280 | Partly met (QA-1) |
| AC2 | Counts without CANCELLED and RESCHEDULED; a 7-column grid at ≥ 768 px, a day list at 360; a day opens its week with focus on that day's `h2` | all | Pass |
| AC3 | Schedule button: 3 steps; `?student=`: 1 step with the defaults, 5 with a typed date, time and note; stored `startsAt` right with account zone ≠ browser zone (16/12 10:00 London = `2026-12-16T10:00:00Z`; 23:45 on 31/12 = `2026-12-31T23:45:00Z`); defaults per design §9 | 1280, 360 | Fails past the 100 newest students (QA-1) |
| AC4 | The warning lists the overlaps and takes focus; Schedule anyway saves with `allowOverlap`; Change time returns focus to the time field; the same pattern on reopen and reschedule | 1280, 360 | Pass |
| AC5 | Every Scope 3 field; Join `target=_blank`, `rel="noopener noreferrer"`; meeting link, title and name in `<bdi>`; reschedule links both ways | all | Pass |
| AC6 | Complete, absent, cancel (dialog, optional reason, pending state), reopen, reschedule (inline at 1280, a Sheet at 360), delete (dialog naming the lesson, then the Schedule `h1`); Delete hidden when a note or a reschedule link exists; Reopen hidden when `reopenableUntil` is null; a stale 409 offers Reload / Keep my changes; a lesson deleted elsewhere shows the not-found page; focus to the `h1` after each transition | 1280, 360 | Pass |
| AC7 | Week bounds across the London DST changes; 01:15 on 25 Oct takes the earlier offset; 01:30 on 28 Mar 2027 (gap) → 02:00 BST; unit tests 28/28 | — | Pass |
| AC8 | (d) with the route chunks aborted, the start-page link opens a working Today page; (f) the DevUiPage reads go through `waitFor` | 1280 | Pass |
| AC9 | axe 0 violations on week, month, new + overlap, detail, cancel dialog and reschedule; no horizontal scroll; F3 and every transition by keyboard alone | 360 / 768 / 1280 | Partly met (QA-2) |
| AC10 | The implementer's gate log; CI 7/7 | — | Pass |

Isolation: students get 403 on `/api/v1/tutor/lessons*` and `/forbidden` on the tutor routes; B on A's lessons → 404 and the reverse; 46
student responses scanned, no `SECRET-*` hit except a marker the reviewer had put in `location` (a student-visible field). vi and en
complete; the vi verbs match the packet.

## Findings

| ID | Sev | Summary | Resolution |
|---|---|---|---|
| QA-1 | **S2** | Students outside the 100 most recently added (archived ones count) cannot be found in the F3 picker or the schedule filter (`lessons.ts:69-79`); only a typed `?student=` URL reaches them | **Fixed by the LC in `de50632`** (every page read; unit test red without it; packet AC11); delta: the oldest of 111 students picked in both pickers at 1280 and 360 (touch) |
| QA-2 / UX-1 | S3 | Edit lesson dropped focus to the body (`LessonDetailPage.tsx:438`; WCAG 2.4.3) | **Fixed in `de50632`**: focus to the edit form's `h2`; delta: confirmed by keyboard at 1280 and 360 |
| UX-2 | S4 | The today heading's name read "Thứ Năm, 10/12Hôm nay" (`ScheduleViews.tsx:86`) | **Fixed in `de50632`** (a space); delta confirmed |
| UX-3 | S4 | Network-error copy for a 404 or 422 (`?student=<unknown>`, `?date=2040-01-01`); Retry cannot help | Backlog polish row |
| UX-4 | S4 | The status badge runs into the row padding at 768 and 1024 px (up to 12 px; text not clipped) | Backlog polish row |
| UX-5 | S4 (OQ) | F3 defaults may come from a CANCELLED last lesson; two lessons in the repeated DST hour read the same | **LC: as designed** (design §5.1) |
| UX-6 | S4 | Mixed date formats in en ("14:34, 17/12/2026" beside "Tuesday 8 Dec 2026") | Backlog polish row |

## Rulings on the implementer's items (round 1)
1. An archived student named in `?student=` is preselected; submitting gives the server's 422 in the ErrorSummary and the field ("archived,
   cannot be scheduled"): acceptable (a pre-submit warning would be polish).
2. `ui/ComboBox` at 360 px with touch: not a product defect (a coordinate tap and `click()` select; only Playwright's `locator.tap()`
   stalls); before this PR the component was used only on `/dev/ui`.
3. Badge spill: confirmed, cosmetic (UX-4).
4. No "⋯" menu: accepted.

Not checked: WebKit and Firefox; offline; reopen after the real 7-day expiry (mocked); in the delta, saving a lesson for the picked student.
Screenshots were local only (reviewer scratchpad).
