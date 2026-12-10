# T-M3.3 summary: Schedule UI (week, month, schedule/edit, lesson detail, transitions; T-M2.39 (d), (f))

Packet `docs/tasks/T-M3.3-schedule-ui.md`; design `docs/03-architecture/m3-schedule-design.md` §3–§5.1, §9; DEC-211. Implemented by the
frontend-implementer (one agent, no subagents); recorded by the LC from its report (L-07).

Commits: `4adf037` (schedule UI, lib/time zoned helpers, specs, docs), `cdb5d75` (pickers: recent students first and the URL's student),
`c95cb15` (gate log), `44d085c` (LC: statuses), `de50632` (LC: G3 round 1 fixes QA-1, QA-2, UX-2; packet AC11), then the LC's final gate log,
this summary and the statuses.

## AC → proof

| AC | Proof |
|---|---|
| AC1 | `schedule.spec.ts` "AC1: the week agenda…", "AC1: loading … error … Try again", "AC1: the Schedule nav item"; `SchedulePage.test.tsx` (week, navigation, empty, error, students) |
| AC2 | `schedule.spec.ts` "AC2: the month…"; `SchedulePage.test.tsx` "month: …" |
| AC3 | `lessons.spec.ts` "AC3: from the Schedule button", "AC3: from ?student=" (browser `America/New_York`, account `Asia/Ho_Chi_Minh`: stored `startsAt` 02:00Z), "AC3: errors"; `NewLessonPage.test.tsx`; `model.test.ts` |
| AC4 | `lessons.spec.ts` "AC4: …"; `NewLessonPage.test.tsx` overlap |
| AC5 | `lessons.spec.ts` "AC5, AC6: …" (Join in a popup, `rel="noopener noreferrer"`); `LessonDetailPage.test.tsx` |
| AC6 | `lessons.spec.ts` "AC5, AC6", "AC6: delete … stale version"; `LessonDetailPage.test.tsx`; `model.test.ts` |
| AC7 | `web/src/lib/time/zoned.test.ts`: Ho Chi Minh, London (gap and overlap), New York (both changes), round trip over a DST week |
| AC8 | (d) `lessons.spec.ts` "AC8 (T-M2.39 (d))", `chunkError.test.ts`; (f) `DevUiPage.test.tsx` four `waitFor` reads (red by hand with a 300 ms delayed value) |
| AC9 | `expectSettledAccessible`, `expectNoMidWordBreak`, line-count and column-share checks on every screen; "AC9: keyboard only: F3 and each transition" |
| AC10 | Final gate below; CI on the PR |
| AC11 | `SchedulePage.test.tsx` "reads every page of students, so a student past the first 100 can be picked (QA-1)"; `LessonDetailPage.test.tsx` "Edit moves focus to the edit form heading, not the body (QA-2)"; each red once with its fix removed (LC), reverted |

## F3 step counts (ux-flows F3, budget ≤ 5)
From the Schedule button: 3 (Schedule lesson → student → Schedule). From `?student=`: 1 with the defaults, 5 with a typed date, time and note.
Same at the 6 viewports (QA confirmed by hand at 1280 and 360).

## Kept-assertion changes (contradiction scan, L-03)
- `web/src/app/routes/settings/AccountSettingsPage.test.tsx:65`: the expected tutor nav list gains "Lịch dạy" (allowed by the packet: every
  item is a live route). `navigation.spec.ts`, `shells.spec.ts`, `shells.test.tsx`, `NavList.test.tsx` assert no full list: unchanged.
  `schedule.spec.ts` adds the Schedule nav item check.

## Shortcut ledger
- New: `web/src/features/lessons/api/lessons.ts`: the pickers load the whole roster (every page, after QA-1); upgrade to a server-side
  combobox search past ~1,000 students.
- Design §5.1 (last lesson from history page 1): built as designed; its trigger has not fired.

## Deviations and LC rulings
- D1 the zone helpers in `web/src/lib/time/zoned.ts`, not `index.ts` (kept out of the student's first-visit bundle). **LC: accepted.**
- D2 `ui/TextField` unchanged (its `type` already takes `date`/`time`). **LC: accepted.**
- D3 `InlineAlert` `assertive` prop (unit-tested), `ui/status` `LESSON_STATUS`, `ApiError.overlaps`. **LC: accepted** (small, tested, used by this packet).
- D4 no "⋯" menu (`ui/` has no Menu): Delete in a danger area below a divider, Cancel lesson a secondary button, both confirmed by a dialog
  naming the lesson. **LC: accepted; QA+UX accepted.**
- D5 the pickers first loaded the 100 newest students (a `shortcut:`); **QA-1 (S2) refused it**; fixed by the LC (every page).
- OQ (implementer): Playwright could not click a `ui/ComboBox` option at phone-small. **QA: not a product defect** (a coordinate tap and
  `click()` under touch select it; only `locator.tap()` stalls in its scroll step); the specs keep ArrowDown+Enter.
- UX-5 (QA+UX OQ): the F3 defaults may come from a CANCELLED last lesson, and two lessons in the repeated DST hour read the same. **LC: as
  designed** (design §5.1 "last lesson" = the first history row that started); no change.
- No defect found outside the packet (L-10).

## G3 (tier M: one combined QA+UX reviewer)

| Review | Agent | Head | Tokens | Wall clock | Verdict | Findings → resolution |
|---|---|---|---|---|---|---|
| QA+UX round 1 | qa-evaluator (combined mode, black box) | `44d085c` | 174,123 | 19.7 min | **QA FAIL, UX CHANGES REQUESTED** | QA-1 S2 pickers limited to the 100 newest students → every page read; QA-2/UX-1 S3 Edit dropped focus to the body → focus to the edit heading; UX-2 S4 today tag without a separator → a space (all `de50632`, LC, packet AC11); UX-3 (network copy for a 404/422), UX-4 (badge spill at 768–1024 px), UX-6 (mixed en date formats) → backlog polish row; UX-5 → as designed |
| QA+UX delta (resumed) | same agent | `de50632` | 7,661 | 3.8 min | **QA PASS WITH MINOR, UX APPROVED** | QA-1, QA-2, UX-2 closed at 1280 and 360 (touch) with > 100 students; open: the backlog S4s |

Agents for the task: 1 implementer (456,574 tokens, 67.7 min including two gate runs) + 1 reviewer (two rounds).
Implementer gate: PASS on `cdb5d75`, 13 steps, 730 s (`gate-20261210T115317Z.log`; its first run on `4adf037` failed e2e on its own
new specs, fixed in `cdb5d75`). **Final gate: PASS on `de50632`** (the final code head; later commits are evidence and statuses only), 13 steps,
808 s (`gate-20261210T145733Z.log`): backend and contract-drift skipped (no backend change; CI runs them), e2e 676 passed, the ×3 repeat of
`lessons.spec.ts` and `schedule.spec.ts` 108 passed. JSON application lines dropped, ESC bytes written as `<ESC>`.

## Not verified
WebKit (the M3 G5 `regression` run); saving a lesson for a student past the first 100 (picked, not saved, in the delta). Untracked E2E run
records under `evidence/T-M3.3/records/` and the screenshots under `evidence/T-M3.3/impl/` are not committed.
