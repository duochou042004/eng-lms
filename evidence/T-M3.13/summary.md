# T-M3.13 — Test fixes from M3's G5: summary

Packet: `docs/tasks/T-M3.13-test-clock-and-logout-race.md` · Branch: `fix/T-M3.13-test-clock-and-logout-race` · Done by the LC inline (PO,
chat 2026-12-16: "Small fix task now"; re-check "Targeted + CI", DEC-226). Test-only: no product code changed.

## Commits
- `8e9e01f` QA-1, QA-2, QA-3 with the packet, DEC-226, backlog and progress.
- `6571f29` QA-5: the long student-lessons test split in four.
- After the QA delta re-check: QA-6, the card wait at all three student-Home sign-ins in the AC6 test.

## AC → proof
| AC | Proof | Status |
|---|---|---|
| AC1 (QA-1) | `auth.spec.ts` AC6 waits for the Home Next lesson card before `clearCookies`. `./scripts/e2e-run.sh --no-build tests/auth.spec.ts -g "AC6: Log out" --repeat-each=20 --project=phone-small --project=tablet --project=laptop`: **60 passed (1.9 m)**; before, 4/60 failed (M3 G5 QA). | met |
| AC2 (QA-2, QA-3) | `LessonDetailPage.test.tsx` and `SchedulePage.test.tsx` fake `Date` only. With the QA's fake-clock config (system clock faked to 2026-12-14T03:00Z, 2026-12-15T03:00Z, 2026-12-17T08:00Z, 2027-06-15T03:00Z): Schedule 7/7 and LessonDetail 11/11 at each date. The pre-fix files (`git show HEAD:…` copies, deleted after): LessonDetail 1 failed at 2026-12-17T08:00Z, Schedule 3 failed at 2026-12-15T03:00Z. | met |
| AC4 (QA-5) | `student-lessons.spec.ts`: one test (20–21 s in the regression, 31.3 s under the gate's load: timeout on laptop in the gate on `8e9e01f`) split into first use; loading and error, one per language; Load more. Same assertions and shot names. `--repeat-each=3` on phone-small, tablet, laptop: 54/54 passed; maxima first use 9.2 s, loading and error 11.5 s, Load more 10.1 s. | met |
| AC5 (QA-6) | `homeSettled()` before each student-Home logout in AC6. ×40 on phone-small, tablet, laptop: **120 passed (3.9 m)**. | met |
| AC3 | Final head `6e49e4a`: `./scripts/gate.sh --from e2e` → `gate: PASS (1 steps, 872s)` (871 passed; ×3 repeat 261 passed); CI 7/7 (checks: 5 full, 0 fast-path). Earlier: gate on `8e9e01f`: 12 steps OK, `e2e` failed on QA-5 only (861 passed, 1 failed). After the spec-only `6571f29`: `./scripts/gate.sh --from e2e` → `gate: PASS (1 steps, 856s)`: e2e 871 passed, 71 skipped, 1116 shots paired in vi and en; repeat ×3 of `auth.spec.ts` and `student-lessons.spec.ts`: 261 passed (`evidence/T-M3.13/gate-20261216T0836Z.log`). CI on the PR. | gate met |

## Changed assertions
None. Added: one wait (QA-1), two fake clocks (QA-2, QA-3), a test split (QA-5). `clearCookies` appears in no other spec.

## G3 cost table
| Agent | Role | Tokens | Duration | Result |
|---|---|---|---|---|
| — | LC inline (implementation) | — | — | gate PASS on `6571f29` (from e2e) |
| qa-evaluator (the M3 G5 reviewer, resumed; delta) | G3 on `b7bb8ae` | 21,214 (cumulative 245,954) | 11 min | `QA-VERDICT T-M3.13: PASS WITH MINOR`; QA-1, QA-2, QA-3, QA-5 closed; QA-6 (S3) fixed by the LC after the verdict (no new round, coding-agent-rules §11.6) |

## QA delta re-check (record)
QA-1: 198/200 over three post-fix runs (58/60, 60/60, ×40 80/80) against 56/60 before; the click timeout never appeared; the two failures
were QA-6. QA-2, QA-3: both files 18/18 at 2026-12-14T03, 15T03, 17T08, 2027-03-10T03, 2027-06-15T03 and on the real clock. QA-5: the
116 sorted `expect`/`check`/`tabTo`/`acceptStatus` lines of `origin/develop` and the head are identical; all shot names kept in vi and en;
×3 on three viewports 54/54, slowest 12.4 s. M3 after the fix: `QA-VERDICT M3: PASS WITH MINOR` on condition of green CI on the PR head and
on `develop` after the merge. Left: QA-6 fixed here; S4s G5 QA-4, T-M3.7 UX-1, UX-2, QA-1 unchanged; other specs that log a student out from
Home have the same exposure (both full runs green): an S4 for T-M3.10.

## Verdicts
`QA-VERDICT T-M3.13: PASS WITH MINOR`, `LC-APPROVED T-M3.13`; merged as `7178083` (PR #293) via merge-gate at `6e49e4a` (DEC-227).
