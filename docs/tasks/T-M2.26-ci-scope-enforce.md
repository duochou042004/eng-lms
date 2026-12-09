# T-M2.26: Switch the CI scope on (shadow report, two GitHub probes, `shadow` → `enforce`)

| Field | Value |
|---|---|
| Milestone | M2 (carried; not an M2 exit criterion, DEC-205 (1)) |
| Status | done (`14ad547`, DEC-210; G0: DOCS-REVIEW T-M2.26-packet, DEC-207; DEC-209) |
| Owner role | LC (implements the report script, the probes, the switch and the docs; G3 by a docs-reviewer with an adversarial brief) |
| Branch | `chore/T-M2.26-ci-scope-enforce` (from `develop`); this packet on `docs/T-M2.26-packet` |
| Depends on | T-M2.23 (`d2db003`, DEC-162), merged in shadow mode; at least 10 PRs to `develop` since then (91 first-parent merges by 2026-12-09); the PO's device steps (DEC-207 (1): Node 24, Playwright Chromium, dev DB image, hooks), without which AC6's gate cannot run |
| Estimate | 1 agent-day |
| Risk tier | **L**: one mode file, one read-only report script with its test, script-test and docs changes; no product code, endpoint, UI or data. It changes what CI runs, so G3 carries an adversarial brief (the backlog row, DEC-160) |
| Trace | Backlog row T-M2.26; DEC-157 (T-M2.22 U2, validation (4)), DEC-158 (PO-1, PO-2), DEC-160 (1) split, (4) marker, (6) switch (b), (7) measurement; DEC-162 (T-M2.23 merged, its G3 entry conditions); DEC-205 (1) moved to the new device; DEC-207 (this packet); `docs/07-operations/ci-cd.md` §1.2; packet `T-M2.23-ci-scope.md` (terms, switches, constraints) |

## Goal
T-M2.23 built the two CI switches the PO accepted (DEC-158 PO-1, PO-2) and merged them in **shadow mode**: the classifier decides and
reports, every heavy step still runs. This task checks those decisions on the real PRs since then, probes the two GitHub behaviours the
T-M2.23 G3 named as entry conditions, and then changes `scripts/ci-scope.mode` from `shadow` to `enforce`, so a text-only PR and a
post-merge run on an already-tested tree skip the heavy steps. Nothing beyond PO-1 and PO-2 changes: same allow-list, same merge-gate rules.

## Terms
As in the T-M2.23 packet (heavy job, allow-list, text-only diff, verdict, mode, fast path, marker step). Added here:
- **Window:** every PR merged into `develop` from the merge of T-M2.23 (`d2db003`, PR #158) up to the
  commit this task branches from, Dependabot PRs included, and every `push` run on `develop` in the same span. Before the switch
  merges, the report is re-run on the final base so PRs merged meanwhile are covered too.
- **Wrong verdict:** a `fast-path` verdict where the independent recomputation (AC2) says the diff was not text-only, or (push) the
  tree was not tested or the head was behind; or any disagreement between the classifier's verdict and merge-gate's text-only result on
  the same PR. A `full` verdict on a text-only diff is a **missed saving** (fail closed), listed, not a wrong verdict.

## Scope
- In:
  1. **Two probes** (entry conditions, T-M2.23 G3), on one throwaway PR from `chore/T-M2.26-probe` (base branch for P2: `chore/T-M2.26-probe-base`) with a one-line text change, **opened only after
     the PO's OK** (an outward action on the repository; asked at the start of the task): (P1) a re-run (`gh run rerun <id>`) keeps the
     original event (`pull_request`), and how the runs API (`run_attempt`) and the jobs API (`filter=all`, attempts) show attempts;
     (P2) after a retarget to a second throwaway base branch plus a push, `refs/pull/<n>/merge`'s first parent is the new base's tip
     (`git ls-remote` and `git show -s --format=%P`). Each recorded with its API answers in `evidence/T-M2.26/probes.md`. The PR is closed
     unmerged and both throwaway branches deleted at the end. If either probe contradicts the classifier's assumption, stop: an OQ to the
     PO, no switch.
  2. **The shadow report** `evidence/T-M2.26/shadow.md`, produced by a read-only script `scripts/ci-scope-report.sh` (bash, `git`, `jq`,
     `gh`; no new tool; reads only): per PR in the window its number, author, the files changed (count and whether all are on the
     allow-list), the classifier's verdict per heavy job (from the marker step's conclusion in the jobs API, cross-checked with the
     `ci-scope:` notice), merge-gate's own text-only result, and the independent recomputation; per `push` run its verdict and the
     facts switch (b) depends on (tree equal to a tested PR head or text-only on a green first parent, 0 commits behind, a newest green
     full run), recomputed independently of `ci-scope.sh`. Totals: PRs,
     fast-path verdicts, wrong verdicts (must be 0), missed savings, and the **projected minutes saved** (the summed duration of the
     heavy steps in fast-path runs). It says in its first lines that it is a regression check on real PRs, not proof (no job skipped in
     shadow mode; the fixtures and the T-M2.23 adversarial reviews carry the proof).
  3. **The switch:** `scripts/ci-scope.mode` holds `enforce`; the three assertions in `scripts/tests/ci-scope.test.sh` that depend on
     the committed file change as Design notes say; ci-cd.md §1.2 says the state is `enforce` (with this task and DEC), and how to roll back.
  4. **Docs:** ci-cd.md §1.2 state line and rollback; `docs/tasks/backlog.md` row; DEC entry at merge; the handoff gotcha list (a skipped
     heavy step on a text-only PR is expected from now on); a handoff next step and a `progress.json` `nextSteps` entry for the
     measurement of the first task after the switch against baseline §2 and §6, and PO-5 then (DEC-160 (7)).
- Out of scope (explicit):
  - Any change to the allow-list `scripts/ci-text-only.paths`, the classifier's rules, merge-gate's rules or the marker steps (DEC-158:
    nothing beyond PO-1, PO-2; never widen the allow-list).
  - Measuring the saving on the first task after the switch and asking PO-5 (one records PR): the next task's job (DEC-160 (7)); this task only leaves the pointer (scope 4).
  - Branch protection or required checks (DEC-031), sharding or extra runner minutes (DEC-158 PO-7), the `regression` workflow.
  - Dependabot PRs themselves (the PO's; they are only read for the report).

## Guardrail answers (scope.md §6)
1. Trace: backlog row T-M2.26, DEC-158 PO-1/PO-2, DEC-160. 2. Drifts toward excluded scope? No: CI tooling only. 3. Mandatory setup added?
No: a mode file changes; no new tool, secret or service. 4. Weekly use? Every text-only PR and post-merge run. 5. Hard-coded semantics? None.

## Design notes
- **Contradiction scan** (L-03): three assertions in `scripts/tests/ci-scope.test.sh` read the committed mode file (its `scope()` helper
  unsets `CI_SCOPE_MODE_FILE`; G0 S2-1 confirmed them failing under `enforce`). Each keeps its meaning (backlog row, DEC-207):
  `:134` ("the committed mode file holds shadow") asserts `enforce`; `:42` ("the default mode is shadow") says the default comes from the
  committed file (`mode=enforce`), and shadow behaviour stays tested through an explicit `CI_SCOPE_MODE_FILE` fixture holding `shadow`;
  `:127` ("on a runner the mode-file override is ignored") gets an override file holding `shadow` while the committed file holds
  `enforce`, and expects `scope=fast-path` under `GITHUB_ACTIONS=true` (the override is still ignored), plus a control off a runner
  where the same override gives `scope=full`. No other assertion changes. ci-cd.md §1.2 lines 51–54 ("shadow mode", "Nothing below skips anything until
  then") are rewritten. merge-gate's T-M2.23 fixtures already cover text-only PRs with skipped markers (`merge-gate.test.sh:528–538`):
  no merge-gate change. No `shortcut:`/`ponytail:` marker in `scripts/` or `.github/` fires (the two in `check_docs.py` are about
  Markdown parsing).
- **Merge-gate's text-only result** in the report is read from the `merge-gate: scope text-only|full; …` line of
  `./scripts/merge-gate.sh --dry-run <n>`. Today that line is printed only when every gate passes (`merge-gate.sh:402–409`: a merged PR is
  refused first, G0 S2-R1), so the one allowed change to `merge-gate.sh` is output-only: `echo "merge-gate: $scope_line"` moves above
  the refusal block and prints on stdout in both cases. No rule, check or exit path changes; one new `merge-gate.test.sh` assertion shows
  a refused PR's output holds the scope line, and every existing assertion is kept.
- **check-docs:** if `scripts/ci-scope-report.sh` mentions an allow-listed path (it writes under `evidence/`), add its entry to
  `scripts/ci-text-only.known-mentions` with its reason (a reviewer accepts it at G3); a build input must never read those paths.
- **Independent recomputation:** `git diff --raw -z --no-renames <merge>^1 <merge>` against the allow-list with the T-M2.23 rules
  (modes `100644`/`000000`, control characters off the list), written separately from `ci-scope.sh` so a shared bug cannot hide.
- **Rollback:** a PR that sets `scripts/ci-scope.mode` back to `shadow` (not text-only, so it runs in full); any wrong verdict found later
  → rollback first, then a failing fixture and the fix, and the 10-PR count restarts (backlog row).
- **Order:** probes → report → if 0 wrong verdicts and both probes as assumed, the switch commit last. The switch PR itself is not
  text-only (`scripts/`), so its own CI runs in full; the first fast path is seen on a later text-only PR (the records PR).

## Acceptance criteria
- AC1 (entry conditions): `evidence/T-M2.26/probes.md` records P1 and P2 with the commands, the API answers (fields named) and the
  conclusion; the throwaway PR is closed unmerged and its branches deleted (`gh pr view <n> --json state,mergedAt`, `git ls-remote`).
- AC2: `scripts/ci-scope-report.sh` is read-only (no `gh` write verb, no `git push`/`commit`), has a script test in `scripts/tests/`
  (run by `run-all.sh`) that feeds it fixture API answers and shows it counting a planted PR wrong verdict, a planted push `fast-path`
  that fails one switch (b) fact, a planted classifier/merge-gate disagreement and a missed saving; the test fails with that counting removed.
- AC3: `evidence/T-M2.26/shadow.md` covers every PR and `push` run in the window (count matched against `gh pr list` and the runs API),
  has at least 10 PRs whose verdict could be read (`unknown` excluded), at least one PR `fast-path` and at least one push `fast-path`
  (b1 or b2), shows 0 wrong verdicts and 0 disagreements, lists the missed savings, and gives the projected minutes saved with its formula.
- AC4: `scripts/ci-scope.mode` holds exactly `enforce` (plus a final newline); `ci-scope.test.sh` asserts it; `ci-scope.sh`,
  `ci-text-only.paths` and the workflows are unchanged, and `merge-gate.sh` differs only by the moved scope-line echo
  (`git diff origin/develop -- scripts/`); G3 checks that diff.
- AC5: ci-cd.md §1.2 states `enforce`, the rollback and this task's DEC; the backlog row, the handoff gotcha and `progress.json` agree.
- AC6: `./scripts/tests/run-all.sh` and `./scripts/check-docs.sh` PASS; `./scripts/gate.sh` green once on the final head and CI green;
  existing assertions kept, except the three `ci-scope.test.sh` assertions (`:42`, `:127`, `:134`) rewritten as Design notes say.
- AC7: if a probe or the report finds a problem: no switch; the finding is an OQ to the PO with its evidence (L-10), and the task stops
  at the report. A wrong verdict in the window is fixed with a failing fixture first, and the 10-PR count restarts from the fix's merge
  (backlog row).

## Test plan
- Implementation: the report script's fixture test (AC2); `run-all.sh`; the gate once; CI on the final head (which runs in full).
- Independent review (G3, tier L, adversarial brief): try to find a PR in the window the report misclassifies or omits; a way a product
  change reaches `develop` without a full run once `enforce` is on; whether the probes' answers really support switch (a)'s first-parent
  rule and switch (b)'s attempt handling; whether anything beyond PO-1/PO-2 changed. Verdict token copied from
  `.claude/agents/docs-reviewer.md`: `DOCS-REVIEW T-M2.26: PASS | CHANGES REQUESTED`.

## Evidence required
- `evidence/T-M2.26/summary.md` (self-check list, the G3 cost table with the agent count), `probes.md`, `shadow.md`, one gate log on the
  final head + green CI; the review record `evidence/T-M2.26/review/docs.md` on the records `docs/` branch (L-14).
- The gate AC reads: "`./scripts/gate.sh` green once on the final head and CI green; existing assertions kept".
- No `regression` run (scripts and docs only).

## Docs to update
- `docs/07-operations/ci-cd.md` §1.2; `docs/tasks/backlog.md` (row T-M2.26); `docs/10-governance/decision-log.md` (the merge DEC);
  `docs/handoff/HANDOFF.md` (gotcha); `progress.json`.

## Risks & assumptions
- The jobs API keeps step conclusions for the whole window (runs older than GitHub's retention lose logs, not step conclusions); if a run
  is unreadable it is listed as `unknown` and does not count toward the 10.
- The probes need a CI run on the throwaway PR (a few runner minutes) and the PO's OK first.
- `enforce` makes a broken classifier able to skip tests; mitigations: fail closed, merge-gate's own recomputation (DEC-160 (5)), the
  one-line rollback.

## Commands (reproducible)
```bash
source scripts/env.sh
mkdir -p evidence/T-M2.26
./scripts/ci-scope-report.sh d2db003 > evidence/T-M2.26/shadow.md   # read-only; window from T-M2.23's merge
./scripts/ci-scope.sh replay 50                                     # offline cross-check (existing)
./scripts/tests/run-all.sh && ./scripts/check-docs.sh
./scripts/gate.sh
./scripts/check-path-ownership.sh chore/T-M2.26-ci-scope-enforce origin/develop
```
