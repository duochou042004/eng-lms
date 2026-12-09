# T-M2.26 G3 docs review (tier L, adversarial brief; DEC-207, DEC-209)

Recorded by the LC from each agent's returned text (LC copies in `.claude/scratch/lc-records/`). Reviewers wrote no files in the tree
and posted no PR comments; the LC posted the verdict and `LC-APPROVED` on PR #265 after CI was green on the final head.

| Round | Reviewer | Head | Scope | Verdict | Findings | Tokens | Time |
|---|---|---|---|---|---|---|---|
| 1 | G0 docs-reviewer, resumed (R4) | `8b1523c` | full, adversarial | CHANGES REQUESTED | S3-1, S3-2, S4-1 | 92,089 | 4.0 min |
| 2 | new docs-reviewer (`BUDGET-OVERRIDE`: round 1 ran in an earlier session) | `8a22b00` | delta `0130c6c..8a22b00` | PASS WITH MINOR | S4-1, S4-2 | 62,742 | 2.7 min |
| 2 (confirmation) | same, resumed | `32ded9d` | delta `8a22b00..32ded9d` | PASS | none | 8,637 | 0.3 min |

Gate: one run, PASS on `8a22b00` (13 steps, 672 s); later commits text only. CI 7/7 on `32ded9d` (checks: 5 full, 0 fast-path).

## Round 1 (head `8b1523c`): CHANGES REQUESTED

(1) no path for a product change without a full run; (2) merge-gate diff output-only; (3) report independent, spot-checks match
(PR 159, 241, 170; pushes 26b8c5d, 7f1a3aa); (4) assertions keep meaning; (5) nothing beyond PO-1/PO-2; (6) AC7 right.
Trade-off noted (not a finding): a1bcf12 (PR #187) e2e-smoke b1 fast-path, the run failed (flaky, run 43622303400); enforce skips it (PO-2).
S3-1 the documented rollback (mode back to shadow) fails ci-scope.test.sh :42/:127/:134 -> make the assertions follow the committed
     mode (override = the opposite) OR say in ci-cd.md §1.2 and DEC-209 that the rollback PR flips those three assertions too.
S3-2 marker_of_run drops a fast-path verdict in a failed job to unknown; never reads the ci-scope: notice -> read
     check-runs/<job>/annotations verdict= for non-green jobs with a skipped marker + fixture (failed job, verdict=fast-path, (b) not
     allowed -> WRONG); minimum: count unknown cells with (b) not allowed as "needs manual check" and record the two lookups
     (runs 45838903021, 46163051004) in summary.md.
S4-1 HANDOFF "In flight" says unpushed: PR #265 is open.

Fixed at `8a22b00`: S3-1 in ci-cd.md §1.2 and DEC-209 (the documented rollback applied in place: 244 passed, 0 failed); S3-2 in
`marker_of_run` (a failed job's `ci-scope` annotation gives its verdict; three fixtures) and the report re-run; S4-1 in the handoff.

## Round 2 (delta, head `8a22b00`, confirmation on `32ded9d`)

DOCS-REVIEW T-M2.26: PASS WITH MINOR

No S1, S2 or S3 findings in the delta `0130c6c..8a22b00`. All three round 1 findings are fixed, and AC3 still holds. There are two S4 findings.

**Findings**

- **S4-1: the explanation for the one missed saving is wrong.** `/home/deb/Projects/eng-lms/evidence/T-M2.26/summary.md:22` says the first parent's run was green "presumably [after] a later re-run". The GitHub API shows something else:
  - The first parent is `1d6ace4`. Its e2e-smoke push run 44097096932 is `run_attempt` 1. It was created at 13:52:29Z and finished (`updated_at`) at 14:09:43Z, with success.
  - The merge's run 44099522964 was created at 14:06:35Z, while the parent's run was still going.
  - `scripts/ci-scope.sh:140-141` requires `develop/completed/success`, so a parent run that is still in progress counts as "not green". That is a race, not a re-run.
  - The conclusion still stands: this is a fail-closed `full`, so it is correctly a missed saving and not a wrong verdict.
  - Suggested fix: replace "presumably a later re-run" with "that run (44097096932, attempt 1) was still in progress when the classifier ran (merge run created 14:06:35Z, parent run finished 14:09:43Z)". DEC-209 (`decision-log.md:217`) only says "saw the first parent not green", which is accurate.
- **S4-2: the next-session prompt is out of date.** `/home/deb/Projects/eng-lms/docs/handoff/next-session-prompt.md:4-7` still lists S3-1 and S3-2 under "Do next". Both are done at 8a22b00, so a new session that reads this file could redo them. Suggested fix: refresh it with the next handoff (the gate, then this delta check, CI, comments, merge-gate, and the records PR).

**What I verified**

1. **S3-1 (the rollback).** I extracted a copy of HEAD into the scratchpad with `git archive` and a throwaway `git init`. Results:
   - HEAD as it stands: 244 passed, 0 failed.
   - Mode file set back to `shadow` and nothing else: 241 passed, 3 failed, at `:42`, `:127` and `:135`. (The old `:134` is now `:135` because a control line was added at `:128`.)
   - The rollback as written in ci-cd.md §1.2 (`:42` and `:135` expect `shadow`, the override file at `:126` becomes `enforce`, `:127` expects `scope=full`, the `:128` control expects `scope=fast-path`): 244 passed, 0 failed, exit 0.
   - The ci-cd.md text is correct and complete, and DEC-209 is consistent with it. The copy was deleted afterwards; the checkout is untouched.
2. **S3-2 (`marker_of_run`).** It fails closed:
   - An error from the annotations API, a jq error, no `ci-scope` notice, or a value that is neither `full` nor `fast-path` all give `unknown`.
   - A mix of jobs, a `none` marker or no jobs at all also gives `unknown`. The script has no `set -e`, so a failed `v=$(…)` cannot abort it.
   - A failed job whose notice says `fast-path` now counts as a fast path and is checked against b1 and b2, so a real wrong verdict can no longer hide as `unknown`.
   - `ci-scope-report.test.sh` gives 15 passed, 0 failed. Three mutations each fail it:
     - annotation mapping removed: 11 passed, 4 failed (matches the LC's figure)
     - `fast-path` mapped to `full`: 12 passed, 3 failed, including the M4 WRONG check
     - the default changed from `unknown` to `skipped`: 12 passed, 3 failed, including the M5 `unknown` check
3. **AC3 and the evidence.**
   - The 13 cells changed in `shadow.md` are exactly the 13 that were `unknown` before: 10 became fast-path, each allowed by b1 or b2, and 3 became `full` (26b8c5d, 7f1a3aa, 141c763). 369 + 10 = 379, which matches the totals line.
   - I spot-checked four cells with read-only `gh api` calls, and all four match the report:
     - a1bcf12 e2e-smoke: job 132530465686 says `verdict=fast-path`, "merged tree had a successful full run", which is b1.
     - ea365bb backend: job 134935956607 says `verdict=fast-path`, "text-only merge on a green first parent", which is b2.
     - 26b8c5d e2e-smoke: job 139975015919 says `verdict=full`, "first parent is not green".
     - 141c763 e2e-smoke: job 134095464155 says `verdict=full`, with the same reason.
   - The `ci-scope` notice title is present in the live data.
   - AC3 holds: wrong=0, disagree=0, and the one missed saving is fail-closed.
   - Observation, not a finding: those 10 push jobs failed in shadow mode on content that had already been proven green, and enforce mode would have skipped and passed them. This is how DEC-158 was designed.
4. **Records.**
   - `progress.json`: the task is `in_review`, `pr` is `"265"`, and the events and next steps match the evidence.
   - HANDOFF: the word "unpushed" is gone, so the old S4-1 is fixed.
   - The archive file `20261209T1200Z-T-M2.26-G3-round1.md` exists.
   - DEC-209's totals, minutes (1,802) and rollback text match `shadow.md` and ci-cd.md.
5. **Scope.** `git diff origin/develop -- scripts/ .github/` changes no workflow file. Under `scripts/` it shows the mode file, the report script and its test, the three `ci-scope.test.sh` assertions (plus the `:128` control), the moved echo in merge-gate.sh and its one test, and one more file. That file is a line added to `scripts/ci-text-only.known-mentions` in 93d75d1, which round 1 already saw. The packet allows it at `docs/tasks/T-M2.26-ci-scope-enforce.md:80`. The allow-list, the classifier, merge-gate's rules and the markers are unchanged.

**Not run, as you instructed:** `check-docs.sh`, the gate, `run-all.sh` and the E2E tests. The full-SPEC traceability, non-goals and glossary checks were not part of this delta. I also did not test the case where the `ci-scope` notice falls past the annotations API's default page of 30; it would come out as `unknown`, which is fail-closed.
--- Confirmation (resumed, cumulative 71,379 tokens, delta 8,637; 16 s; head 32ded9d)
DOCS-REVIEW T-M2.26: PASS
S4-1 fixed (summary.md:21-23 race, matches the API); S4-2 fixed (next-session prompt). Delta 8a22b00..32ded9d text only (4 files, none
under scripts/ or .github/). Gate log: PASS 13 steps 672 s, ci-scope.test.sh 244/244, ci-scope-report.test.sh 15/15, E2E 640 passed.
Notes (not findings): progress.json updatedBy label still "G3 round 1 fixes" (refresh on the records commit); the trimmed gate log keeps
some passing test lines whose titles contain "failed".
