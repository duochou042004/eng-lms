# T-M2.26 summary: CI scope switched to `enforce`

Branch `chore/T-M2.26-ci-scope-enforce`; packet `docs/tasks/T-M2.26-ci-scope-enforce.md`; DEC-209.

## What changed
- `scripts/ci-scope.mode`: `shadow` → `enforce` (the last commit).
- `scripts/ci-scope-report.sh` (new, read-only) and `scripts/tests/ci-scope-report.test.sh` (15 checks; planted PR and push wrong verdicts,
  disagreements, a missed saving, failed jobs with a skipped marker read through their `ci-scope` notice; each counting removed in turn makes it fail).
- `scripts/merge-gate.sh`: the scope-line echo moved above the refusal block (output only, G0 S2-R1); `merge-gate.test.sh` +1 assertion.
- `scripts/tests/ci-scope.test.sh` `:42`, `:127`, `:134` rewritten as the packet's Design notes say (meaning kept; `:127` now proves the
  runner ignores a `shadow` override while the committed file holds `enforce`, with a control off the runner).
- ci-cd.md §1.2 (state, rollback), handoff gotcha, backlog row, progress.json.

## ACs
- AC1: `probes.md`: P1 (a re-run keeps `pull_request`; attempts via `run_attempt` and `jobs?filter=all`), P2 (after a retarget plus a push
  the merge ref's first parent is the new base's tip; the classifier says `full`, "base is not develop"). PR #264 closed unmerged, both
  branches deleted.
- AC2: the report's fixture test (above), run by `run-all.sh`.
- AC3: `shadow.md`, `d2db003..origin/develop` at `fff9e93`: 92 PRs (91 at the packet plus the packet PR #263), all readable; 53 PR
  fast-paths; 92 push rows, 379 push fast-path job verdicts (b1 and b2 both seen); **0 wrong, 0 disagreements**, 1 missed saving
  (push `141c763` e2e-smoke, run 44099522964: the notice says `verdict=full`, "the first parent is not green": the parent `1d6ace4`'s
  e2e-smoke push run 44097096932 (attempt 1) was still in progress when the classifier ran (merge run created 14:06:35Z, parent run
  finished green 14:09:43Z); a race, fail closed, listed only; G3 round 2 S4-1); 0 `unknown` (the 13 failed jobs of the
  first run are read through their notices since G3 S3-2: 10 fast paths, each allowed by b1 or b2, and 3 `full`: 26b8c5d e2e-smoke,
  7f1a3aa web, and 141c763 e2e-smoke, the missed saving). Projected saving over the window: 1,261 job-minutes on PRs, 1,802 on pushes (time after the `CI scope` step in fast-path
  jobs). Generated 2026-12-09 on `fff9e93` (39 min).
- AC4: `ci-scope.sh`, `ci-text-only.paths` and the workflows unchanged; `merge-gate.sh` differs only by the moved echo
  (`git diff origin/develop -- scripts/`).
- AC5: ci-cd.md, backlog, handoff, progress.json agree. AC6: below. AC7: not triggered (see the deviations).

## Deviations and rulings (L-10)
- **merge-gate on a merged PR exits at its compare call** (404 for the deleted head branch, `set -e`) before the scope step, so the
  packet's "read the `--dry-run` line" needed more than the echo move. Ruled by the LC inside the packet: the report runs merge-gate
  through its existing `GH_BIN` override with a wrapper that answers only `/compare/` (`0`) and passes every other call to gh; the
  text-only computation is merge-gate's own. No further merge-gate change.
- **First run reported 2 wrong push verdicts** (26b8c5d e2e-smoke, 7f1a3aa web): both were report bugs, not classifier verdicts. The jobs
  failed, and a failed earlier step also skips the marker; the classifier's own notices said `full` ("the first parent is not green";
  "the merge tree differs from the merged head's tree"). Fixed with a failing fixture first (`marker_of_run`: a skipped marker counts as a
  fast path only in a green job); re-run clean. Not a wrong classifier verdict, so the 10-PR count does not restart (AC7).

- **G3 round 1 (CHANGES REQUESTED, no S1/S2):** S3-1 the documented rollback (mode back to `shadow`) failed `ci-scope.test.sh`
  `:42`/`:127`/`:134`: ci-cd.md §1.2 and DEC-209 now say the rollback PR flips those three assertions (how, per assertion); checked by
  applying that rollback in place: 244 passed, 0 failed, then restored. S3-2 `marker_of_run` turned a skipped marker in a failed job into
  `unknown`: it now reads that job's check-run annotations (`title == "ci-scope"`, `verdict=`), `full` → full, `fast-path` → fast path,
  none → `unknown`; fixtures: a failed job whose notice says `full` (full), one saying `fast-path` with neither b1 nor b2 (WRONG), one
  without a notice (`unknown`); the test fails with the annotation read removed (11 passed, 4 failed). Manual lookups of the two cells
  the first run flagged (`gh api …/check-runs/<job>/annotations`): run 45838903021 (26b8c5d, e2e-smoke, job 139975015919) `verdict=full`
  "no successful full run on the merged head; text-only, but the first parent is not green"; run 46163051004 (7f1a3aa, web, job
  141034427457) `verdict=full` "the merge tree differs from the merged head's tree". S4-1 (handoff wording) fixed.
  The report was re-run after the fix (AC3 above): 0 wrong, 0 disagreements, 0 `unknown`, 1 missed saving.

## Verification
- `scripts/tests/run-all.sh` PASS, `check-docs` PASS; `./scripts/gate.sh` PASS on `8a22b00` (13 steps, 672 s; `gate-8a22b00.log`,
  trimmed to its `gate:` lines and totals); later commits on the branch are text only (this log, S4 wording, the next-session prompt).
  CI green on the PR head.

## G3 cost table
| Round | Agent | Head | Verdict | Tokens | Duration |
|---|---|---|---|---|---|
| G0 | docs-reviewer (1 fresh + 2 resumes) | packet | PASS | ~71k | ~8 min |
| G3 1 | the G0 docs-reviewer, resumed, adversarial | `8b1523c` | CHANGES REQUESTED (S3-1, S3-2, S4-1) | 92,089 | 4.0 min |
| G3 2 | new docs-reviewer (`BUDGET-OVERRIDE`, R4), delta | `8a22b00` | PASS WITH MINOR (S4-1, S4-2) | 62,742 | 2.7 min |
| G3 2 confirmation | same, resumed | `32ded9d` | PASS | 8,637 | 0.3 min |

Agent count: 2 (the G0/G3 round 1 reviewer; the round 2 reviewer, a new session could not resume the first). Gate runs: 1 (672 s).
Review record: `review/docs.md`. Merged as `14ad547` (PR #265, merge-gate; CI 7/7 on `32ded9d`, checks: 5 full, 0 fast-path).
