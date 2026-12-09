#!/usr/bin/env bash
# ci-scope-report.sh — the T-M2.26 shadow report: checks the CI-scope classifier's past verdicts on real merges (read-only).
#
# Usage: scripts/ci-scope-report.sh <from-commit> [<to-ref>]   (default to-ref: origin/develop; run from the repository root)
#   Every first-parent merge in <from>..<to> is a row. A "Merge pull request #<n>" merge is judged three ways for its PR:
#     classifier  the marker steps of its heavy checks, as merge-gate counts them (all full → full, all skipped → fast-path)
#     merge-gate  merge-gate's own text-only result (its `merge-gate: scope …` line from `--dry-run`)
#     own         this script's recomputation from the merge commit (`git diff --raw` against the allow-list), separate code
#   and the push run on the merge commit, per heavy workflow, against the switch (b) facts recomputed here.
# Env: GH_BIN (default gh), MERGE_GATE (default scripts/merge-gate.sh), CI_SCOPE_ALLOW_FILE (default scripts/ci-text-only.paths): tests.
# Reads only: no gh write verb, no git write. Prints Markdown; the totals are the last lines.
source "$(dirname "$0")/lib/require-bash.sh"
set -uo pipefail
export LC_ALL=C
SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
GH=${GH_BIN:-gh}
MERGE_GATE=${MERGE_GATE:-$SCRIPT_DIR/merge-gate.sh}
ALLOW_FILE=${CI_SCOPE_ALLOW_FILE:-$SCRIPT_DIR/ci-text-only.paths}
FROM=${1:-}; TO=${2:-origin/develop}
[[ -n "$FROM" && $# -le 2 ]] || { echo "usage: ci-scope-report.sh <from-commit> [<to-ref>]" >&2; exit 2; }
WORKFLOWS=(backend container contract-drift e2e-smoke web)   # the heavy jobs' workflow files (.github/workflows/<name>.yml)
MARKER="Full run on develop"
mapfile -t PATS < <(grep -vE '^(#|$)' "$ALLOW_FILE")
((${#PATS[@]})) || { echo "ci-scope-report: empty allow-list $ALLOW_FILE" >&2; exit 2; }

# merge-gate exits early on a merged PR when GitHub cannot compare its deleted branch; that check is not part of the scope, so this
# wrapper answers only the compare call and passes every other call to gh unchanged.
WRAP=$(mktemp); trap 'rm -f "$WRAP"' EXIT
printf '#!/usr/bin/env bash\ncase "$*" in *"/compare/"*) echo 0;; *) exec %q "$@";; esac\n' "$GH" >"$WRAP"; chmod +x "$WRAP"

api() { "$GH" api "$@" 2>/dev/null; }
own_text_only() { # <old> <new> → 0 when the diff is text-only by the T-M2.23 rules (written apart from ci-scope.sh)
  local raw entry meta path n=0 re ok
  raw=$(git -c core.quotePath=false diff --raw -z --no-renames "$1" "$2" | tr '\0' '\n') || return 1
  while IFS= read -r meta && IFS= read -r path; do
    n=$((n + 1))
    read -r om nm _ <<<"${meta#:}"
    [[ ("$om" == 100644 || "$om" == 000000) && ("$nm" == 100644 || "$nm" == 000000) ]] || return 1
    [[ "$path" =~ [[:cntrl:]] ]] && return 1
    ok=1; for re in "${PATS[@]}"; do [[ "$path" =~ $re ]] && { ok=0; break; }; done
    ((ok == 0)) || return 1
  done <<<"$raw"
  ((n > 0))
}
marker_of_run() { # <run id> → full | fast-path | unknown (every job's marker)
  local jobs id c v all=()
  jobs=$(api "repos/{owner}/{repo}/actions/runs/$1/jobs?per_page=100") || { echo unknown; return; }
  while IFS=$'\t' read -r id c; do
    # A failed earlier step skips the marker too, so a failed job's verdict is read from its ci-scope notice (annotation) instead.
    if [[ "$c" == failed ]]; then
      v=$(api "repos/{owner}/{repo}/check-runs/$id/annotations" \
        | jq -r '[.[]? | select(.title == "ci-scope") | .message | capture("verdict=(?<v>[a-z-]+)").v][0] // ""' 2>/dev/null)
      case "$v" in full) c=success;; fast-path) c=skipped;; *) c=unknown;; esac
    fi
    all+=("$c")
  done < <(jq -r --arg m "$MARKER" '.jobs[]? | ([.steps[]? | select(.name == $m) | .conclusion][0] // "none") as $mc
      | [.id, (if $mc == "skipped" and .conclusion != "success" then "failed" else $mc end)] | @tsv' <<<"$jobs" 2>/dev/null)
  local u; u=$(printf '%s\n' "${all[@]}" | sort -u)
  case "$u" in success) echo full;; skipped) echo fast-path;; *) echo unknown;; esac   # none, mixed or no job: unknown
}
newest() { # <runs json> <workflow> <sha> <event> → the newest run of that workflow file as JSON (empty when none)
  jq -c --arg p ".github/workflows/$2.yml" --arg s "$3" --arg e "$4" \
    '[.workflow_runs[]? | select(.path == $p and .head_sha == $s and .event == $e)] | sort_by(.created_at, .id) | last // empty' <<<"$1" 2>/dev/null
}
saved_after_scope() { # <job json> → seconds from the end of the `scope` step to the job's end (the heavy steps a fast path skips)
  jq -r '((.completed_at // "") | if . == "" then null else fromdateiso8601 end) as $end
    | ([.steps[]? | select(.name == "CI scope") | .completed_at][0] // null) as $s
    | if $end and $s then ($end - ($s | fromdateiso8601)) else 0 end' <<<"$1" 2>/dev/null || echo 0
}

PR_ROWS=(); PUSH_ROWS=(); MISSED=()
n_pr=0 n_pr_read=0 n_pr_fast=0 n_push=0 n_push_fast=0 wrong=0 disagree=0 missed=0 pr_secs=0 push_secs=0
while IFS=' ' read -r M P1 P2 rest; do
  subj=$(git log -1 --format=%s "$M")
  pr=$(sed -nE 's/^Merge pull request #([0-9]+) .*/\1/p' <<<"$subj")
  own=full; own_text_only "$P1" "$M" && own=text-only
  if [[ -n "$pr" ]]; then
    n_pr=$((n_pr + 1))
    line=$(GH_BIN="$WRAP" "$MERGE_GATE" --dry-run "$pr" 2>/dev/null | sed -n 's/^merge-gate: scope //p' | head -1)
    gate=$(sed -nE 's/^(text-only|full);.*/\1/p' <<<"$line")
    if [[ "$line" =~ checks:\ ([0-9]+)\ full,\ ([0-9]+)\ fast-path ]]; then
      f=${BASH_REMATCH[1]}; s=${BASH_REMATCH[2]}
      if ((f > 0 && s == 0)); then cls=full; elif ((s > 0 && f == 0)); then cls=fast-path; else cls=mixed; fi
    else cls=unknown; fi
    res=ok
    if [[ "$cls" == full || "$cls" == fast-path ]] && [[ -n "$gate" ]]; then
      n_pr_read=$((n_pr_read + 1))
      [[ "$cls" == fast-path ]] && n_pr_fast=$((n_pr_fast + 1))
      if [[ "$cls" == fast-path && "$own" != text-only ]]; then wrong=$((wrong + 1)); res="WRONG"; fi
      cf=$([[ "$cls" == fast-path ]] && echo text-only || echo full)
      if [[ "$cf" != "$gate" || "$gate" != "$own" ]]; then disagree=$((disagree + 1)); res+=" DISAGREE"; fi
      if [[ "$cls" == full && "$own" == text-only ]]; then missed=$((missed + 1)); MISSED+=("PR #$pr"); res+=" missed-saving"; fi
      if [[ "$cls" == fast-path ]]; then  # projected saving: the heavy checks' time after their scope step
        while IFS=$'\t' read -r name link; do
          [[ "$name" == docs-check || "$name" == secrets-scan || ! "$link" =~ /job/([0-9]+)$ ]] && continue
          j=$(api "repos/{owner}/{repo}/actions/jobs/${BASH_REMATCH[1]}") && pr_secs=$((pr_secs + $(saved_after_scope "$j")))
        done < <("$GH" pr checks "$pr" --json name,link 2>/dev/null | jq -r '.[]? | [.name, (.link // "")] | @tsv')
      fi
    else res=unknown; fi
    nfiles=$(git diff --name-only "$P1" "$M" | wc -l)
    PR_ROWS+=("| #$pr | ${M:0:7} | $nfiles | $own | ${gate:-?} | $cls (${line#*checks: }) | $res |")
  fi

  # The push run on the merge commit, per heavy workflow, against switch (b)'s facts.
  [[ -n "$P2" ]] || continue
  runs=$(api "repos/{owner}/{repo}/actions/runs?head_sha=$M&event=push&per_page=100") || continue
  common=1; why=""
  p1_runs=$(api "repos/{owner}/{repo}/actions/runs?head_sha=$P1&event=push&per_page=100") || p1_runs='{}'
  [[ "$(jq '[.workflow_runs[]?] | length' <<<"$p1_runs" 2>/dev/null)" -gt 0 ]] || { common=0; why+=" first-parent-not-pushed-alone"; }
  [[ "$(git rev-parse "$M^{tree}")" == "$(git rev-parse "$P2^{tree}")" ]] || { common=0; why+=" tree-differs"; }
  git merge-base --is-ancestor "$P1" "$P2" || { common=0; why+=" head-behind"; }
  pr_runs=$(api "repos/{owner}/{repo}/actions/runs?head_sha=$P2&event=pull_request&per_page=100") || pr_runs='{}'
  cells=""; any=0
  for w in "${WORKFLOWS[@]}"; do
    run=$(newest "$runs" "$w" "$M" push)
    [[ -n "$run" ]] || { cells+=" $w:none"; continue; }
    any=1; v=$(marker_of_run "$(jq -r .id <<<"$run")")
    b1=0; r=$(newest "$pr_runs" "$w" "$P2" pull_request)
    [[ -n "$r" && "$(jq -r '.status + "/" + (.conclusion // "")' <<<"$r")" == completed/success && "$(marker_of_run "$(jq -r .id <<<"$r")")" == full ]] && b1=1
    b2=0; r=$(newest "$p1_runs" "$w" "$P1" push)
    [[ "$own" == text-only && -n "$r" && "$(jq -r '.status + "/" + (.conclusion // "")' <<<"$r")" == completed/success ]] && b2=1
    allowed=$((common && (b1 || b2)))
    mark=ok
    if [[ "$v" == fast-path ]]; then
      n_push_fast=$((n_push_fast + 1))
      ((allowed)) || { wrong=$((wrong + 1)); mark=WRONG; }
      if j=$(api "repos/{owner}/{repo}/actions/runs/$(jq -r .id <<<"$run")/jobs?per_page=100"); then
        while IFS= read -r jj; do push_secs=$((push_secs + $(saved_after_scope "$jj"))); done < <(jq -c '.jobs[]?' <<<"$j")
      fi
    elif [[ "$v" == full ]] && ((allowed)); then missed=$((missed + 1)); MISSED+=("push ${M:0:7} $w"); mark=missed-saving; fi
    cells+=" $w:$v(b1=$b1,b2=$b2)${mark/#ok/}"
  done
  ((any)) || continue
  n_push=$((n_push + 1))
  PUSH_ROWS+=("| ${M:0:7} | ${pr:+#$pr} | ${why:-ok} |$cells |")
done < <(git log --first-parent --merges --reverse --format='%H %P' "$FROM..$TO")

echo "# CI-scope shadow report ($FROM..$TO, generated $(date -u +%Y-%m-%dT%H:%MZ))"
echo
echo "A regression check on real PRs, not proof: in shadow mode no heavy step was skipped; the fixtures and the T-M2.23 adversarial reviews"
echo "carry the proof. A wrong verdict is a fast-path the recomputation refutes; a disagreement is classifier vs merge-gate (or merge-gate vs"
echo "own) on one PR; a missed saving is a full verdict where a fast path was allowed (fail closed, listed only)."
echo
echo "## Pull requests"
echo
echo "| PR | merge | files | own | merge-gate | classifier (checks) | result |"
echo "|---|---|---|---|---|---|---|"
printf '%s\n' "${PR_ROWS[@]}"
echo
echo "## Push runs on develop (per heavy workflow: verdict, b1, b2)"
echo
echo "| merge | PR | common facts | workflows |"
echo "|---|---|---|---|"
printf '%s\n' "${PUSH_ROWS[@]}"
echo
echo "## Totals"
echo
echo "Missed savings: ${MISSED[*]:-none}"
echo "Projected minutes saved (time after the scope step in fast-path jobs): PRs $((pr_secs / 60)), pushes $((push_secs / 60))"
echo "TOTALS: prs=$n_pr prs_readable=$n_pr_read pr_fast_path=$n_pr_fast pushes=$n_push push_fast_path=$n_push_fast wrong=$wrong disagree=$disagree missed=$missed"
