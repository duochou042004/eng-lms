# T-M2.26 entry probes (AC1)

Run 2026-12-09 by the LC on the throwaway PR #264 (`chore/T-M2.26-probe` → `develop`, one text line in `evidence/T-M2.26/probe.md`),
opened with the PO's OK (chat 2026-12-09, "Yes, open it"). Both probes behave as `scripts/ci-scope.sh` assumes. **Result: no OQ; the
task continues.**

## P1: a re-run keeps the original event; how attempts show

Head `dc279b4`. The `web` run 48239161790 (attempt 1, success) was re-run with `gh run rerun 48239161790`.

| Query | Answer |
|---|---|
| `gh api repos/{o}/{r}/actions/runs/48239161790 -q '{event,run_attempt,head_sha}'` after the re-run | `event: pull_request`, `run_attempt: 2`, `head_sha: dc279b4…` |
| `…/runs/48239161790/attempts/1` | `event: pull_request`, `run_attempt: 1` |
| `…/runs/48239161790/jobs` (default `filter=latest`) | one job, id 148083198966, `run_attempt: 2` |
| `…/runs/48239161790/jobs?filter=all` | `total_count: 2`: job 148081657873 (`run_attempt: 1`) and 148083198966 (`run_attempt: 2`), both success, marker `Full run on develop` **skipped** in both |
| `…/check-runs/<job>/annotations` (both jobs) | `ci-scope: mode=shadow verdict=fast-path why=text-only pull request` |

Conclusion: a re-run is still a `pull_request` event, so the classifier takes the same `pr` path and gives the same verdict. The run
keeps its id and `run_attempt` grows; the jobs API returns only the latest attempt's jobs by default and every attempt with `filter=all`,
each job with its own id and `run_attempt`. A reader that wants the marker of the newest attempt reads the default (`latest`) list.

## P2: after a retarget plus a push, the merge ref's first parent is the new base's tip

`chore/T-M2.26-probe-base` was made one commit ahead of `develop` (`6518165`, `develop` at `fff9e93`), the PR retargeted to it
(`gh pr edit 264 --base chore/T-M2.26-probe-base`), then one commit pushed to the PR head (`a22eec6`).

| Query | Answer |
|---|---|
| `git ls-remote origin refs/pull/264/merge` before the retarget | `dd83e04` |
| `gh api repos/{o}/{r}/pulls/264 -q '{mergeable,base,base_sha,head_sha,merge_commit_sha}'` after the push | `mergeable: true`, base `chore/T-M2.26-probe-base`, `base_sha: 6518165…`, `head_sha: a22eec6…`, `merge_commit_sha: a2eaad0…` |
| `git ls-remote origin refs/pull/264/merge` | `a2eaad0` |
| `git show -s --format=%P a2eaad0` (fetched) | `6518165… a22eec6…`: first parent = the new base's tip, second = the PR head |
| `web` run 48240182216 on `a22eec6`: job annotation and marker | `ci-scope: mode=shadow verdict=full why=base is not develop`; marker `Full run on chore/T-M2.26-probe-base` **success** |

Conclusion: after a retarget the merge ref is rebuilt on the new base, so `HEAD^1` is the new base's tip, never stale `develop`. The
classifier sees a non-`develop` base and runs in full, and the marker names the new base, so merge-gate (which wants `Full run on
develop`) cannot accept a run made against another base (DEC-160 (3), (4)).

## Clean-up
The runs still going on `a22eec6` (docs-check 48240182317, e2e-smoke 48240182209) were cancelled; PR #264 closed unmerged
(`gh pr view 264 --json state,mergedAt` → `CLOSED`, `mergedAt: null`); both branches deleted on `origin` (`git ls-remote origin
'refs/heads/chore/T-M2.26-probe*'` → none) and locally.
