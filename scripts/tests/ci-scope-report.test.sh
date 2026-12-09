#!/usr/bin/env bash
# Tests for scripts/ci-scope-report.sh (T-M2.26 AC2): fixture merges, a fake gh and a fake merge-gate; planted wrong verdicts,
# disagreements and a missed saving must be counted.
source "$(dirname "$0")/lib.sh"
set -uo pipefail
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
repo=$tmp/repo FIX=$tmp/fix; mkdir -p "$repo" "$FIX"
g() { git -C "$repo" -c user.name=t -c user.email=t@t -c commit.gpgsign=false "$@"; }
g init -q; mkdir -p "$repo/web" "$repo/docs"; echo a >"$repo/web/a.ts"; echo a >"$repo/docs/a.md"; g add -A; g commit -q -m base
BASE=$(g rev-parse HEAD); TIP=$BASE
# merge <pr> <change>: a PR head on the current tip and its merge commit (tree of the head, first parent the tip)
merge() {
  g checkout -q --detach "$TIP"; (cd "$repo" && eval "$2"); g add -A; g commit -q -m "head $1"; local h; h=$(g rev-parse HEAD)
  TIP=$(g commit-tree "$h^{tree}" -p "$TIP" -p "$h" -m "Merge pull request #$1 from o/chore/T-M9.$1-x"); eval "H$1=$h M$1=$TIP"
}
merge 1 'echo b >>web/a.ts'                            # product, classified full: ok
merge 2 'echo b >>docs/a.md'                           # text-only, fast-path: ok (its push is the planted wrong push verdict)
merge 3 'echo c >>web/a.ts'                            # PLANTED: product but the classifier's markers say fast-path
merge 4 'echo c >>docs/a.md'                           # PLANTED: text-only, merge-gate agrees, classifier full (disagreement, missed saving)
merge 5 'echo d >>docs/a.md; chmod +x docs/a.md'       # PLANTED: an executable "text" file: merge-gate sees text, the mode rule does not
g update-ref refs/heads/develop "$TIP"

gate() { echo "merge-gate: scope $2; checks: $3" >"$FIX/gate-$1.txt"; }
gate 1 full "5 full, 0 fast-path"; gate 2 text-only "0 full, 5 fast-path"; gate 3 full "0 full, 5 fast-path"
gate 4 text-only "5 full, 0 fast-path"; gate 5 text-only "0 full, 5 fast-path"
runs() { printf '{"workflow_runs":[%s]}' "$(IFS=,; echo "$*")"; }
run() { printf '{"id":%s,"path":".github/workflows/web.yml","head_sha":"%s","event":"%s","status":"completed","conclusion":"%s","created_at":"2026-12-01T00:00:00Z"}' "$@"; }
jobs() { printf '{"jobs":[{"conclusion":"%s","steps":[{"name":"CI scope","completed_at":"2026-12-01T00:01:00Z"},{"name":"Full run on develop","conclusion":"%s"}],"completed_at":"2026-12-01T00:11:00Z"}]}' "${2:-success}" "$1"; }
runs "$(run 100 "$BASE" push success)" >"$FIX/push-$BASE.json"
runs "$(run 101 "$M1" push failure)" >"$FIX/push-$M1.json"; jobs skipped >"$FIX/jobs-101.json"     # b1 allows this fast path: ok
runs "$(run 201 "$H1" pull_request success)" >"$FIX/prrun-$H1.json"; jobs success >"$FIX/jobs-201.json"
runs "$(run 102 "$M2" push success)" >"$FIX/push-$M2.json"; jobs skipped >"$FIX/jobs-102.json"     # PLANTED: no b1 (PR run was a fast
runs "$(run 202 "$H2" pull_request success)" >"$FIX/prrun-$H2.json"; jobs skipped >"$FIX/jobs-202.json" # path), no b2 (first parent red)
runs "$(run 103 "$M3" push failure)" >"$FIX/push-$M3.json"; jobs skipped failure >"$FIX/jobs-103.json" # a failed job skips its marker too:
                                                                                                    # not a fast path (live data, 26b8c5d)

cat >"$tmp/gh" <<'EOF'
#!/usr/bin/env bash
F=$FIX; a="$*"
case "$a" in
  *"pr merge"*|*"pr comment"*|*"pr edit"*|*" -X "*|*"--method"*) echo "write call: $a" >>"$F/writes"; exit 9;;
  "pr checks "*) echo '[]';;
  *"actions/runs?head_sha="*) s=${a#*head_sha=}; s=${s%%&*}; ev=push; [[ "$a" == *pull_request* ]] && ev=prrun
       if [[ -f "$F/$ev-$s.json" ]]; then cat "$F/$ev-$s.json"; else echo '{"workflow_runs":[]}'; fi;;
  *"actions/runs/"*"/jobs"*) id=${a#*actions/runs/}; cat "$F/jobs-${id%%/*}.json";;
  *"actions/jobs/"*) echo '{}';;
  *) echo "fake gh: unsupported: $a" >&2; exit 2;;
esac
EOF
printf '#!/usr/bin/env bash\ncat "$FIX/gate-${2}.txt"\n' >"$tmp/merge-gate"; chmod +x "$tmp/gh" "$tmp/merge-gate"

report() { (cd "$repo" && FIX=$FIX GH_BIN="$tmp/gh" MERGE_GATE="$tmp/merge-gate" CI_SCOPE_ALLOW_FILE="$ROOT/scripts/ci-text-only.paths" \
  "$ROOT/scripts/ci-scope-report.sh" "$BASE" develop); }
echo " T-M2.26 AC2: the shadow report counts what was planted"
expect_exit 0 "the report runs" -- report
expect_output_contains "TOTALS: prs=5 prs_readable=5 pr_fast_path=3 pushes=3 push_fast_path=2 wrong=3 disagree=3 missed=1" "totals: 3 wrong (2 PR, 1 push), 3 disagreements, 1 missed saving"
expect_output_contains "| #3 | ${M3:0:7} | 1 | full | full | fast-path (0 full, 5 fast-path) | WRONG DISAGREE |" "a product PR classified fast-path is WRONG"
expect_output_contains "| #4 | ${M4:0:7} | 1 | text-only | text-only | full (5 full, 0 fast-path) | ok DISAGREE missed-saving |" "a text-only PR classified full is a disagreement and a missed saving"
expect_output_contains "| #5 | ${M5:0:7} | 1 | full | text-only | fast-path (0 full, 5 fast-path) | WRONG DISAGREE |" "an executable docs file is not text-only by the mode rule"
expect_output_contains "web:fast-path(b1=0,b2=0)WRONG" "a push fast path with neither b1 nor b2 is WRONG"
expect_output_contains "web:fast-path(b1=1,b2=0) " "a push fast path allowed by b1 is ok"
expect_output_contains "web:unknown(b1=0,b2=0) " "a failed job with a skipped marker is unknown, not a fast path"
expect_output_contains "Missed savings: PR #4" "the missed saving is listed"
expect_output_contains "Projected minutes saved (time after the scope step in fast-path jobs): PRs 0, pushes 20" "pushes: two fast-path jobs, 10 min each after the scope step"
[[ ! -e "$FIX/writes" ]]; expect_exit 0 "the report made no write call" -- test ! -e "$FIX/writes"
expect_exit 2 "no from-commit is a usage error" -- "$ROOT/scripts/ci-scope-report.sh"
if grep -nE 'gh (pr (merge|comment|edit|close|create)|api .*-X)|git (push|commit|reset|checkout|update-ref)' "$ROOT/scripts/ci-scope-report.sh"; then
  expect_exit 1 "the report source has no write verb" -- false; else expect_exit 0 "the report source has no write verb" -- true; fi
finish
