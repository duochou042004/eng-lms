# T-M2.26 summary: CI scope switched to `enforce`

Branch `chore/T-M2.26-ci-scope-enforce`; packet `docs/tasks/T-M2.26-ci-scope-enforce.md`; DEC-209.

## What changed
- `scripts/ci-scope.mode`: `shadow` → `enforce` (the last commit).
- `scripts/ci-scope-report.sh` (new, read-only) and `scripts/tests/ci-scope-report.test.sh` (13 checks; planted PR and push wrong verdicts,
  disagreements, a missed saving, a failed job with a skipped marker; each counting removed in turn makes it fail).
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
  fast-paths; 92 push rows, 369 push fast-path job verdicts (b1 and b2 both seen); **0 wrong, 0 disagreements, 0 missed savings**;
  13 push jobs `unknown` (failed jobs). Projected saving over the window: 1,261 job-minutes on PRs, 1,735 on pushes (time after the
  `CI scope` step in fast-path jobs).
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

## Verification
- `scripts/tests/run-all.sh` PASS, `check-docs` PASS, `./scripts/gate.sh` on the final head: see `gate-*.log`; CI green on the PR head.

## G3 cost table
| Agent | Tokens | Duration |
|---|---|---|
| docs-reviewer (G0: 1 fresh + 2 resumes) | ~71k | ~8 min |
| docs-reviewer (G3, resumed, adversarial) | see the review record | |
Agent count: 1 (R4: the G0 reviewer resumed for G3).
