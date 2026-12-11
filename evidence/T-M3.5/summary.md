# T-M3.5 summary: workspace Overview, Lessons and Notes tabs, notes UI, students-list next lesson (with T-M3.9 (c))

Packet `docs/tasks/T-M3.5-workspace-lessons-notes.md`; design `docs/03-architecture/m3-schedule-design.md` §5.1, §7, §9; DEC-211, DEC-218,
DEC-221 (T-M3.9 (c) as Scope 5 / AC9), DEC-222 (OQ rulings). Implemented by the frontend-implementer; recorded by the LC from its report
(L-07). PR #289.

Commits: `d53cb4f` (LC: start), `8156f1c` (tabs, notes UI, renderer, list next lesson), `7110c13` (unit tests), `dd5f193` (workspace E2E,
Profile spec moves, docs as built), `9add0a9` (next-lesson column from 1280 px, empty/error E2E), `26382ac` (current tab scrolled into view,
rendered excerpts, shorter vi filter labels in the new `notes` catalogue), `e5ef015` (gate log), `0797adb` (LC: in review, DEC-222), `2593d4d` (LC: SEC S4s), `26320b0` (LC: G3 fixes), `8e0f01e` (LC: the list spec for UX-4), `a03e050` (LC: gate logs, summary, status). Merged as `2db98c3` via merge-gate (PR #289, head `a03e050`, CI 7/7, checks: 5 full,
0 fast-path); DEC-223.

## AC → proof

| AC | Proof |
|---|---|
| AC1 | `WorkspaceTabs.test.tsx`, the tab bar in `StudentWorkspacePage.test.tsx`; `workspace.spec.ts` "the index is the Overview" and the header F3 path (`steps-f3-header`: 3 steps, budget ≤ 5); the T-M2.14/15/17 specs pass at `/profile` |
| AC2 | Unit: Upcoming then history newest first, "Load more" paging with focus on the first new lesson; E2E: the Lessons tab and "Open lesson" from Last lesson in one click |
| AC3 | `WorkspaceNotesTab.test.tsx` (13 tests: add, edit, pin, delete with confirm, filter, states, focus rules); notes on the lesson detail in `LessonDetailPage.test.tsx` and E2E |
| AC4 | Unit test; E2E `steps-quick-note`: 1 step, keyboard only |
| AC5 | `Markdown.test.tsx` (hostile inputs, schemes, linear time on 10,000 characters, red on a quadratic mutation); `noRawHtml.test.ts` greps `web/src` (red on a real hit and a fixture) |
| AC6 | `listParams.test.ts`, `StudentsListPage.test.tsx`; E2E order, back/forward, shared link, unknown `sort`; the column per DEC-222 OQ-1 |
| AC7 | `workspace.spec.ts`: axe, overflow, mid-word, 44 px, one-row tab bar, keyboard-only notes, a hostile note body, empty and error states; vi and en shots at 360/768/1280 |
| AC8 | `gate: PASS (13 steps, 1473s)` on `26382ac` (`gate-20261211T152244Z.log`); a full 6-project E2E run before it: 1671 passed, 0 failed, 177 skipped; CI on PR #289 |
| AC9 | A unit test red on the mixed en lesson detail; en now "You can reopen it until 14:34, Thursday 17 Dec 2026."; E2E checks vi and en |

## Kept-assertion changes (contradiction scan (a)–(e), L-03; the (e) grep re-run first)
- (a) E2E to `/profile`: `students-profile.spec.ts` (`:114` ends `/profile$`), `students-guardians.spec.ts` (`:398` ends `/profile$`; extra ~`:458`
  clicks the Profile tab after "Open workspace"), `students-learning-profile.spec.ts` (`:422` ends `/profile$`), `students-account.spec.ts`,
  `students-focus.spec.ts` (`goto` only), `students-polish.spec.ts` (`:50`, `:71`, `:100`, extra `:129`, `:151`), `students-ui-checks.spec.ts`
  (`:60`; extra: Profile tab after a row click), `settings-account.spec.ts:664`; extra `students-list.spec.ts` (`:721`, `:863`; F2 and en
  "Open workspace" click the Profile tab; the `main a[href]` check, exactly `['/tutor/students']` before, now requires `/tutor/students`
  and no link leaving `/tutor/`). New: "the index is the Overview".
- (b) `StudentWorkspacePage.test.tsx` (4 Profile tests at `/profile`, plus the tab bar), `StudentProfileEdit`, `StudentGuardians`,
  `StudentLearningProfile` (render `/profile`; `path(router)` ends `/profile`); extra `StudentAccount.test.tsx`, `StudentWriteSession.test.tsx`;
  `test/server.ts` gains empty lessons and notes defaults.
- (c) `students-list.spec.ts:513` and the en line ~835: 'Buổi học tới' / 'Next lesson' at ≥ 1280 px; the four T-M2.5 headers stay at
  768–1279 px; extra `StudentsListPage.test.tsx` (default request sends `nextLesson`; Back restores the "Buổi học tới" radio). No spec needed
  `?sort=name` (students without lessons fall back to name order).
- (d) `listParams.ts`, `listParams.test.ts` per the packet. Extra `LessonDetailPage.test.tsx`: "a rescheduled lesson offers no action" kept (DEC-222 OQ-3).

## Shortcut ledger
No existing marker in the area fires (`lessons/api/lessons.ts:81` unaffected). New: `WorkspaceOverviewTab.tsx` "shortcut: page 1 only
(design §5.1)", the design's own shortcut in code.

## Screenshots (vi and en, phone-small, tablet, laptop; local, git-ignored)
`workspace-overview`, `-overview-empty`, `-lessons`, `-lessons-empty`, `-notes`, `-notes-editing`, `-notes-delete`, `-notes-empty`,
`-notes-error`, `lesson-detail-notes`, `students-next-lesson`. No `PAIR_EXEMPTIONS` added.

## Defects found and fixed
Closing a note edit caused a same-URL navigation that moved focus to the h1; at 360 px the current tab was scrolled out of view; the note
excerpt showed raw `**` (now rendered).

## Open questions → rulings (DEC-222)
OQ-1 the column from 1280 px (packet UI rule amended); OQ-2 `nextLesson` nullable in the contract → T-M3.12; OQ-3 notes read-only on a
rescheduled lesson's detail.

## Deviations
- A new `features/notes` folder (own i18n namespace) composed into the workspace and lesson pages by `app/router.tsx` (no feature imports
  another); `frontend-architecture.md` not updated (not a named doc).
- `ui/NavList` gains `orientation="tabs"`, `end`, item `state`; `ui/DataList` gains `labelInList`; tokens `--color-private-*` alias existing
  colours; each with tests and a `/dev/ui` entry. Route focus honours a navigation `state.focusId` (tab switches, Add note).
- Note actions are quiet text buttons with icons (accessible names carry the note context), not icon-only buttons; the one-field note
  editor shows an inline error and an alert on a failed save, no error summary.
- The linear-time check uses a 10× ratio bound (may need tuning on a noisy CI runner).

## G3 cost table (tier H)

| Agent | Tokens | Duration |
|---|---|---|
| frontend-implementer | 459,545 | 94.7 min |
| security-reviewer | 56,759 | 1.5 min |
| QA+UX reviewer (combined) | 160,601 | 12.0 min |

## G3
- SEC: `SEC-REVIEW T-M3.5: APPROVED` on `0797adb` (no S1–S3). Its two S4s fixed by the LC before the QA+UX review: S4-1 the raw-HTML grep
  also covers `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, and oxlint `react/no-danger` is on (a computed prop name
  escapes a text search; the rule failed on a fixture and passed without it); S4-2 the hostile-input list gains a leading U+0001, the
  `&#58;` and `&colon;` entity forms and `%6Aavascript:` (26 renderer tests pass).
- QA+UX (combined, logged `BUDGET-OVERRIDE`: the session's 7th fresh agent): `QA-VERDICT T-M3.5: PASS WITH MINOR`, `UX-REVIEW T-M3.5:
  APPROVED` on `2593d4d` (no S1/S2/SCOPE). LC after the verdict (no new round): QA-1, QA-2 (S3, a break between the time and the date) ruled
  allowed, each staying whole (UI rules amended, DEC-222); fixed in `26320b0`: UX-1 (S3) note action names and the delete title carry the
  note's opening words (four notes in one minute had identical names), UX-2 (S3) the header copy "No lesson in the next 30 days" / "Không
  có buổi học trong 30 ngày tới", UX-3 (S3) 44 px targets for "Open the lesson" and the header next-lesson link, UX-4 (S4) "—" on the
  768–1279 px name-cell line, QA-4 (S4) an exact no-link check on the Profile contacts again, DOC-1 (S4) the IA line; `8e0f01e`: the
  workspace spec's old no-line assertion (UX-4). QA-5, UX-5 and the mailto `target` nit → T-M3.10 (l)–(n).
- Final verification: the gate on `26320b0` passed its 12 steps before `e2e` and failed `e2e` on the UX-4 assertion
  (`gate-final-26320b0.log`); after `8e0f01e` (spec only), `./scripts/gate.sh --from e2e` PASS (1210 s; 843 passed; "1050 shots requested,
  every one paired in vi and en"; `gate-final-8e0f01e-from-e2e.log`); web unit tests of the touched features 421/421; CI on the final head.

Agents: 3 (FE, SEC, QA+UX).
