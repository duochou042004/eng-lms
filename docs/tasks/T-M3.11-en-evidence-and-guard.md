# T-M3.11: English UI checks for every screen, and a guard so vi-only evidence fails the run

| Field | Value |
|---|---|
| Milestone | M3 |
| Status | ready (PO ruling DEC-220: first, before T-M3.5; G0 by the docs review of its PR) |
| Owner role | FE (E2E specs, `e2e/support`, CSS or copy fixes for an en-only layout defect) |
| Branch | `feature/T-M3.11-en-evidence` (from `develop`) |
| Depends on | T-M3.4 (merged, DEC-219) |
| Estimate | 2 agent-days |
| Risk tier | **M**: UI evidence and possible layout fixes, no endpoint → one combined QA+UX reviewer, who reviews **in en and vi** |
| Trace | OQ-02 / DEC-039 (vi default + en in the MVP); DEC-218, DEC-220; L-15; frontend-standards; accessibility.md; responsive-standards.md |

## Goal
Every screen the product has today is checked in English (axe, horizontal overflow, mid-word breaks, 44 px targets, no cell spill)
at 360 / 768 / 1280 px and captured as `<screen>-<state>-en.png` beside its `-vi.png`, and the E2E harness refuses evidence that breaks
the rule, so a vi-only screen can never again pass a gate unseen. The English strings already exist (all 8 catalogues have equal keys,
2026-12-11); what was never checked is the English layout.

## Scope
- In:
  1. **Guard (A):** `e2e/support/evidence.ts` `evidenceShot` throws when `name` does not end in `-vi` or `-en`; a test in
     `e2e/tests/checks.spec.ts` sees it fail on an unsuffixed name (coding-agent-rules §4.5, L-01).
  2. **Guard (B):** a pair check that fails the E2E run when a spec writes `X-vi` without `X-en` (or the reverse) in the same run, with a
     named, commented exemption list for shots whose language cannot matter (each exemption justified in one line; the list starts empty
     and the QA+UX reviewer reviews it); proven red on a vi-only fixture. Where it runs (a Playwright global teardown over the evidence
     folder, or a `scripts/` check the gate calls after `e2e`) is the implementer's choice; it must fail closed.
  3. **Part 1, the five specs with unsuffixed shots (34 names, inventory below):** rename every vi shot to `-vi` and add an "English UI"
     block that repeats each captured state in en with the same checks, as `e2e/tests/today.spec.ts` "English UI" does.
  4. **Part 2, suffixed vi shots with no en partner (inventory below):** add the en state for each, or an exemption under Scope 2.
  5. **This absorbs T-M3.9 (d)** (the T-M3.3 screens), which is removed from T-M3.9.
  6. A real en layout defect a new check finds (wrap, overflow, spill, a target under 44 px, a vi string in the en UI): fixed in this
     packet when the fix is CSS or copy in `web/src` (the en catalogue wording may be shortened; vi unchanged); anything else is an OQ to
     the LC at once (L-10).
- Out of scope (explicit): new features; vi copy changes; T-M3.9 (a)–(c) and T-M3.10; the `regression` workflow (PO approval per run).

## Inventory (LC, 2026-12-11, `develop` at `1f674ee`; a script over `shot(…)` / `evidenceShot(…)` calls and over `evidence/T-M3.4/` at
phone-small and laptop)
- **Part 1, unsuffixed (34):** `lessons.spec.ts` (11): new-defaults, new-filled, new-errors, overlap-warning, detail-scheduled,
  detail-completed, detail-cancel-dialog, detail-edit, detail-reschedule, detail-delete-dialog, detail-conflict · `schedule.spec.ts` (5):
  schedule-week, schedule-week-empty-filtered, schedule-loading, schedule-error, schedule-month · `settings-account.spec.ts` (7):
  settings-account-label, -default, -long-name-drawer, -client-error, -invisible-character, -error, -combobox-open ·
  `settings-workspace.spec.ts` (6): settings-workspace-default, -error, -invisible-character, -conflict, -combobox-open, -long-name ·
  `student-home-account.spec.ts` (5): student-home, student-account-combobox, student-account-long, student-account, student-account-error.
- **Part 2, `-vi` without `-en` (state names, viewport parts dropped):** account-active, account-alert-reset-archived,
  account-alert-status, account-alert-undo, account-archived, add-discard-dialog, add-empty, add-filled, add-suggestion,
  change-password-field-errors, change-password-forced, change-password-success, conflict-over-toasts,
  cross-tab-signed-out-students-notice, cross-tab-signed-out-tab-a, edit-form, edit-username, focus-h1-after-keyboard-navigation,
  forbidden-student, forbidden-tutor, guardian-add-form, guardian-remove-error, learning-profile-form, learning-profile-form-30,
  list-filtered-empty, list-first-use, list-long-name, list-pager, login-default, login-error, login-long-name, login-name-error,
  login-name-loading, login-rate-limited, login-route-loading, login-workspace-name, login-workspace-name-error,
  logout-failed-500-popover, logout-failed-again-student, logout-failed-again-tutor, logout-failed-drawer, logout-failed-more-sheet,
  logout-failed-offline-drawer, logout-failed-offline-popover, logout-failed-popover, profile-saved-toast, route-loading-login,
  route-loading-student, shell-header-student, shell-header-tutor, student-404, student-account-open, student-default,
  student-more-open, t-m2-20-tag-fill-save, t-m2-20-tag-two-reasons, t-m2-20-tag-two-reasons-summary, tutor-404, tutor-account-open,
  tutor-default, tutor-drawer-open, tutor-workspace-name-error, tutor-workspace-name-loading, ux9-student-meta-error,
  ux9-tutor-meta-error, workspace-not-found, workspace-refused-values. The pair check (Scope 2) is the authority: a state missing from
  this list but caught by it is in scope too.

## Guardrail answers (scope.md §6)
1. Trace: OQ-02 (vi + en in the MVP), DEC-218, DEC-220. 2. Drifts toward excluded scope? No. 3. Mandatory setup? None. 4. Weekly use?
Every English-speaking session. 5. Hard-coded semantics? None.

## Design notes
- Pattern: `e2e/tests/today.spec.ts` "English UI" (`localStorage englms.locale = 'en'` in `addInitScript`, then the same states and checks).
  A spec that already switches language through the account menu may reuse that path instead.
- Contradiction scan (L-03): renaming shots changes no assertion; any kept assertion an en block contradicts is listed in the summary.
- Specs on `/tutor/today` for another purpose call `quietToday(page)` (handoff gotcha, T-M3.4).
- Budget: a change to `e2e/support/evidence.ts` repeats every importing spec ×3 in the gate (~25+ min); plan one gate on the final head.

## Acceptance criteria
- AC1: `evidenceShot` rejects a name without `-vi`/`-en` (checks.spec.ts, seen failing on the old helper).
- AC2: the pair check fails a run with an unpaired shot (seen red on a fixture) and passes on the final head with its exemption list
  (each entry justified).
- AC3: Part 1: all 34 shots renamed `-vi` with an `-en` partner; each en state passes axe, overflow, mid-word-break, 44 px and no-spill
  checks at phone-small, tablet, laptop.
- AC4: Part 2: every listed state has its `-en` partner with the same checks, or a justified exemption.
- AC5: no vi string in an en screen and no en string in a vi screen (user data excepted), checked by the new blocks.
- AC6: every en defect found is fixed (Scope 6) with its check seen red first, or raised as an OQ before G3; the summary lists each.
- AC7: `./scripts/gate.sh` green once on the final head and CI green; existing assertions kept.

## Test plan
- Implementation: the blocks above; the two guards with their red proofs.
- Independent review (tier M): one combined QA+UX reviewer looks at every new `-en` screenshot beside its `-vi` at 360/768/1280 and
  reviews the exemption list.

## Evidence required
- `evidence/T-M3.11/summary.md`: the renamed and added shots per spec, the exemption list, each en defect and its fix, the G3 cost table;
  one gate log on the final head; local screenshots (not committed); the QA+UX record on the records `docs/` branch.

## Docs to update
- `docs/09-harness/evidence-protocol.md` (the `-vi`/`-en` naming rule and the two guards), `docs/05-frontend/responsive-standards.md`
  only if a breakpoint rule changes; backlog; `progress.json`.

## Risks & assumptions
- English labels may break a layout that vi fits (e.g. T-M3.10 (e), the 360 px quick actions): Scope 6 covers it; T-M3.10 (e) may be
  closed here if fixed.
- Size: if Part 2 grows past the estimate, the implementer stops after Part 1 and the guards, reports, and the LC splits the rest.

## Commands (reproducible)
```bash
source ~/.sdkman/bin/sdkman-init.sh; source ~/.nvm/nvm.sh && nvm use 24.21.0; source scripts/env.sh
./scripts/gate.sh
./scripts/check-path-ownership.sh feature/T-M3.11-en-evidence origin/develop
```
