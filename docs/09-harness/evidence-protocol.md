# Evidence Protocol

> Evidence = reproducible proof that a task meets its gates. It is committed with the task (text only: summaries, logs, records JSON; PNGs are git-ignored since DEC-131). Bulky raw artefacts go to CI artefacts
> or `evidence/**/raw/` (git-ignored) and are **referenced** from the summary.

## 1. Layout

```text
evidence/
  README.md
  <task-id>/
    summary.md            # REQUIRED — the index (template below)
    gate-<UTC-ts>.log     # output of scripts/gate.sh (trimmed to ≤ 300 lines; full log in raw/)
    impl/                 # implementer: test reports summary, screenshots/<viewport>-<screen>-<state>.png, axe.json
    qa/                   # QA: report.md, plan link, screenshots, axe.json
    review/               # security.md, ux.md
    raw/                  # git-ignored bulky artefacts
  <milestone-id>/         # milestone regression report, retro.md, demo notes
  <release>/              # release gate evidence, restore-drill.md, perf report
```

Screenshot naming: `<viewport>-<route-slug>-<state>.png`, e.g. `phone-small-tutor-students-new-error.png`. Use PNG with a width ≤ 1440 px. Crop to the relevant region when possible.
Screenshots are **local working evidence**: `evidence/**/*.png` is git-ignored (DEC-131 (8)); the E2E helper still writes them, and reviewers look at them in the
session. The summary and the reports describe what each one shows. The PNGs tracked before DEC-131 were untracked (`git rm --cached`); history keeps them (no rewrite, PO).

**vi and en (DEC-218, DEC-220, T-M3.11).** Every E2E evidence shot is named `<screen>-<state>-vi` or `<screen>-<state>-en` (the helper writes
`<project>/<name>.png`), and each screen and state is captured in both languages with the same checks. Two guards in `e2e/support/evidence.ts` enforce it:
- **(A) the name guard:** `evidenceShot` throws on a name that does not end in `-vi` or `-en`, in every run (`ENGLMS_TASK` set or not). Before the
  capture it also checks the screen's language (`expectOneLanguage`, `e2e/support/checks.ts`): no whole string of the other language's catalogues.
- **(B) the pair check:** every shot name a run requests is recorded (`ENGLMS_SHOT_LOG`, set by `e2e/playwright.config.ts`); after the run
  (`e2e/support/global-teardown.ts`) each project that requested `X-vi` must also have requested `X-en`, and the reverse (per project, like the evidence folder; the
  partner may sit in another spec). It runs on full runs
  (the gate's `e2e` step, CI's `e2e-smoke`), fails closed when no name was recorded, and is skipped with a logged reason on a filtered or partial run (a
  spec path, `--grep`, `--repeat-each`, `--shard`…; the gate's ×3 repeat). The evidence folder is never scanned (old files would count).
  `PAIR_EXEMPTIONS` in `evidence.ts` holds the shots that need no partner (their language cannot matter, or a development-only screen such as
  `/dev/ui`), one line of reason each; the QA+UX reviewer reviews it. A skipped test requests no shot, so it records nothing to pair.

## 2. `summary.md` template

```markdown
# Evidence — <task-id> <title>
- Branch: … · PR: … · Final commit: <sha> · Date (UTC): …
## Acceptance criteria → proof
| AC | Proof (test name / screenshot / log line) | Status |
## Commands run (copy-pasteable, in order)
## Results (counts: tests passed/failed/skipped; coverage; budgets; axe)
## Deviations & known limitations (with DEC/OQ refs)
## Implementer self-check (UI tasks; frontend-standards)
- [ ] UI rules block met · [ ] long-data check at 360/768/1280 · [ ] vi button verbs · [ ] heading order · [ ] counters with non-breaking spaces · [ ] docs in sync
## Reviews
- QA: <verdict> (qa/report.md) · SEC: … · UX: …
## G3 cost (one row per round; DEC-131 (9))
| Round | Reviewer | Head | Verdict | S1/S2/S3/S4 | Scope (full / delta) | Agent tokens | Agent min | Gate runs | Gate min |
```

## 3. Rules

1. Evidence must be **reproducible**: commands, versions and seeds are recorded, and anyone can rerun them from the summary.
2. Record what happened, not what should happen: failed runs stay in the log history (append; don't rewrite).
3. No secrets or real personal data in evidence (synthetic fixtures only). Screenshots use fixture names.
4. The LC checks the summary completeness at G4. A missing proof for any AC blocks the merge.
