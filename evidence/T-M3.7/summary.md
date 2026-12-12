# T-M3.7 — Student Lessons pages and the Home Next lesson card: summary

Packet: `docs/tasks/T-M3.7-student-lessons.md` · Branch: `feature/T-M3.7-student-lessons` · Implementer: frontend-implementer (one run;
the harness refused its write of this file (L-07), so the LC recorded it from the implementer's report).

## Commits
- `2f6099f` the pages, the Home card, the tests, the kept-assertion changes and IA §3.
- `88d1a41` the gate log (trimmed to 93 lines, all 32 `gate:` lines kept).

## Gate
`gate: PASS (13 steps, 1011s)` on `2f6099f` (`evidence/T-M3.7/gate-20261212T021540Z.log`); backend and contract-drift skipped (web-only
diff). Full E2E 862 passed, 71 skipped; the pair check: 1116 shots, every one paired in vi and en. The two changed specs ×3: 117 passed.
Web unit 1,195/1,195. Student first visit 197.3 of 200 KB gz. Commits after `2f6099f` touch only evidence and status files.

## AC → proof
| AC | Proof | Status |
|---|---|---|
| AC1 | Unit `web/src/features/lessons/routes/StudentLessons.test.tsx`: Upcoming with Join only in its window; History newest first; Load more focus; first use; errors. Detail: no Join before the window (a line says when it appears); Join appears and goes on the minute tick (fake clock); summary only when COMPLETED; 404 and a malformed id show not found. E2E `e2e/tests/student-lessons.spec.ts`: the main flow including another student's lesson URL → not found; the Join test with `page.clock`; Load more over 41 lessons. | met |
| AC2 | E2E plants a private note body, a cancel reason and two attendance notes (`SECRET-*`); none appears in the text or DOM of Lessons (both sections), the completed, cancelled and absent lesson pages, or Home, nor in any `/api/v1/student/**` response the student's page received. | met |
| AC3 | Unit "Home: Next lesson" (none, populated with Join, error, offline). E2E states `student-home-next` and `-none`. New check `expectColumn`: every `main header` and `main section` at most 40 rem wide at ≥ 768 px. | met |
| AC4 | Done in T-M3.4 (`b116f8c`, DEC-219). | n/a |
| AC5 | Each E2E state runs axe and the no-horizontal-scroll check (`expectSettledAccessible`) and the mid-word-break check on the 125-character topic (h1 and row), the date link, the summary and the error text. Row links 44 px. Keyboard-only reach by Tab: Join, the row link, Load more, Try again, "Back to lessons". All 6 projects. | met |
| AC6 | Gate PASS on `2f6099f`; CI 7/7 on `78a2de9`. | met |

## Changed existing assertions (contradiction scan (a)–(c))
- (a) `student-home-account.spec.ts` "AC5/AC9a" (was `:313`): the student nav `["Trang chủ"]` → `["Trang chủ", "Buổi học"]`; the same in its
  unit twin `StudentHome.test.tsx` "a student, More sheet below 768 px".
- (b) Only the Home empty-state description changed ("Bài tập và kết quả của bạn sẽ xuất hiện ở đây." / "Your tasks and results will appear
  here."); the title "Chưa có gì ở đây" / "Nothing here yet" is kept, so no assertion changed.
- (c) Unit tests are covered by the default handler `myLessonsAs()` in `web/src/test/server.ts`. Only the offline test in
  `student-home-account.spec.ts` ("AC4: offline, Home shows the greeting…") changed, by additions: it waits for the card before leaving Home,
  asserts the card's loading line ("Đang tải buổi học tới", `aria-busy`) offline beside the kept "no alert", and waits for the card again
  online. Its accepted console lines are unchanged. `shells.spec.ts`, `navigation.spec.ts`, `auth.spec.ts`, `settings-account.spec.ts` pass unchanged.

## A defect found and fixed in the packet's own code
The first version loaded the lessons code before Home could render: offline after a full load of another student page, Home showed only
chunk-load errors (T-M2.7 AC4, caught by the existing offline spec). Home stays in the shell bundle; the Next lesson card loads separately and
only online (offline: its loading line, no request). A unit test fails if the online check is removed.

## New checks seen failing
- Mutations, each red then restored: the summary without the COMPLETED check; focus always to the first new row after Load more; loading the
  card offline.
- First E2E run: the offline Home check (fixed in product code, above); the Join clock test (rewritten to one minute tick); a mid-word check
  aimed at a whole alert (now its text line).

## Shortcut ledger
The 7 existing markers in `web/src` checked before starting; none fires; no new marker.

## Screenshots (local, git-ignored, `evidence/T-M3.7/impl/<project>/`, all 6 projects, vi and en)
`student-lessons-` populated, empty, loading, error, more · `student-lesson-` join, upcoming, completed, not-found · `student-home-` next,
next-none. No `PAIR_EXEMPTIONS` added.

## Deviations (for G3)
- Upcoming and History are two sections on one page (as the tutor's Lessons tab), not tabs: the packet names no tab control; IA §3 says
  "Upcoming + history".
- The student detail never shows the meeting link text; before the window it says "Join appears 15 minutes before the start".
- Rows show no summary (the detail does); the Home card uses the list's row.
- Small shared changes: `LessonWhen` takes `to` instead of `link`; `JoinLink` accepts the student lesson shape; `useFocusWhenLoaded` moved to
  `model/display.ts` (body unchanged); the student pages read the zone with `cachedAccountZone`; Home renders the loaded card with
  `createElement` (a lint rule flags a component held in state).

## Self-check (frontend-standards)
All items ticked: UI rules block; long-data checks on all 6 projects; `expectFocusNotLost` after Load more disappears and after a focused
Join's window closes; polling assertions only; vi buttons carry the verb; headings h1 → h2 → h3; every state in vi and en; IA §3 updated.

## Notes for the LC
- No OQ. No backend change, no new dependency, no invisible characters in the diff (LC re-scanned).
- `WorkspaceTabs.test.tsx` "a tab switch moves focus…" (T-M3.5, untouched) failed once in a parallel unit run; passed 3/3 alone and in the gate.
- Student bundle at 197.3/200 KB gz: the next student-shell feature will likely hit the budget.

## G3 cost table
| Agent | Role | Tokens | Duration | Result |
|---|---|---|---|---|
| frontend-implementer | FE | 275,186 | 46 min | gate PASS on `2f6099f` |
| qa-evaluator (combined QA+UX, full, one round) | G3 on `64f8b42` | 140,122 | 10.7 min | QA PASS WITH MINOR, UX APPROVED; S4 UX-1, UX-2, QA-1 → T-M3.10 (o)–(q) |

Agents this task: 2 fresh (implementer, reviewer), 0 resumed, 1 records docs-reviewer. Gate runs: 1 (1011 s). CI: `e2e-smoke` timed out at 25 min twice on `64f8b42` (933 tests, no failing test); after the PO's ceiling of 40 min (DEC-224) CI 7/7 (checks: 5 full, 0 fast-path) on `78a2de9`, `e2e-smoke` 27m02s.

## Verdicts
- `QA-VERDICT T-M3.7: PASS WITH MINOR`, `UX-REVIEW T-M3.7: APPROVED` (record `evidence/T-M3.7/review/qa-ux.md`); `LC-APPROVED T-M3.7`.
- Merged as `cf143f7` (PR #291) via merge-gate at head `78a2de9` (DEC-225).
