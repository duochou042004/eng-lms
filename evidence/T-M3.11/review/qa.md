# T-M3.11 QA + UX review (combined, tier M)

Reviewer: qa-evaluator agent in combined QA+UX mode (fresh context, black box), PR #287. Returned as text; recorded by the LC (L-06).
Head `df50901` (code head `56c7f9c`); 171,940 tokens, 138 tool uses, 11.2 min (a 7.6 min full 3-project e2e run inside it).

**Verdicts: `QA-VERDICT T-M3.11: PASS WITH MINOR` and `UX-REVIEW T-M3.11: APPROVED`.** QA-1 (S3), QA-2 and QA-5 (S4) fixed by the LC
(`522d317`); QA-3, QA-4 → backlog T-M3.10 (i), (j); QA-6 accepted. No delta round (coding-agent-rules §11.6).

## Record (LC copy of the returned report)

- No S1/S2/SCOPE. 1 S3, 5 S4.
- Reviewer's run: a temporary vi-only scratch spec (deleted afterwards) plus the full 3-project suite (`--no-build`, the gate's jar): 825
  passed, 71 skipped, 1 failed (QA-1). The pair check went red with 4 unpaired shots: the scratch shot at the 3 projects (the check is wired
  on this head) and `[laptop] logout-failed-popover-vi` (its en partner lost to the QA-1 failure). No other unpaired shot.
- QA-1 S3: `shells.spec.ts:1249` (step `:1280`; same risk `:1156`/`:1175`): two logout-failure tests now take an extra en step and land on
  `/tutor/today` without `quietToday(page)` (packet Design notes); laptop timed out at `:86`, the account popover closed while Today showed
  6 lessons from parallel specs (T-M3.10 (h)). Intermittent; can turn the gate's `e2e` or CI's `e2e-smoke` red. Fix: `quietToday` before
  `page.goto(HOME.tutor)` at `:1175` and `:1262`.
- QA-2 S4: `evidence.ts` `VALUE_FLAGS`/`partialRunReason`: an option with a value not in the list has its value read as a spec filter, so
  the check skips (confirmed: `--tsconfig tsconfig.json`, `-u none`, `--update-snapshots all`). Not used by the gate or CI.
- QA-3 S4 (UX): en duration choices wrap 3 + 1 at 360 (`new-defaults`, `new-filled`, `new-errors`, `overlap-warning` `-en`); vi is 2 × 2.
  No rule broken.
- QA-4 S4 (UX): `overlap-warning-en` at 360 breaks between "Wednesday 4" and "Aug" (at a space, allowed); suggest a non-breaking space
  between day and month in the en format.
- QA-5 S4: the summary's AC6 line omits T-M3.10 (e) seen in `tutor-default-en` and `tutor-workspace-name-error-en` at 360 ("Schedule
  lesson" wraps below "Add student"); QA-1 is new evidence for T-M3.10 (h) (the popover closes when Today refetches).
- QA-6 S4: `expectOneLanguage` cannot pass on nothing (`lang` always asserted; self-tests fail on a text node, `aria-label`, an
  interpolated string, a document `lang`); no user-data false positive (digit-only placeholders; a mixed-language name passes). Cannot
  catch: `<1>` markup strings (split text nodes), other-language strings without a 3-letter word, `Intl` date output. Known limit.
- AC1 pass (suffix check first line of `evidenceShot`, `evidence.ts:25`, before the `ENGLMS_TASK` return; tests with the variable unset
  and set; `ac1-red-old-helper.log`). AC2 pass with QA-2 (per-run `ENGLMS_SHOT_LOG`, per project, no folder scan; fails closed on no
  names, unreadable record, missing `test` command; partial runs skip with a logged line, the gate's ×3 repeat skips; the gate's full
  `e2e` (`gate.sh:138`) and CI's `e2e-smoke` (`e2e-smoke.yml:92`) are full runs; an en shot cannot be faked on a vi page: `lang` is
  checked). AC3 pass (34 renamed `-vi`, each with an `-en` partner and the checks, at 3 viewports). AC4 pass (only the 4 `/dev/ui`
  exemptions). AC5 pass (QA-6). AC6 pass (QA-5; no `web/src` change). AC7: gate PASS on `56c7f9c`; CI pending at review time.
- Exemptions: all 4 `/dev/ui` entries accepted (not shipped, skipped in the gate and CI, each component checked in en on a shell screen).
- Deviations: all six accepted (pairing per project; the language check in `evidenceShot`; `expectUnobscured` moved, body unchanged;
  `quietToday` in three tests (QA-1: two more); the `ac11a-*-<locale>` names; a local `.only` run fails the pair check, closed).
- No assertion weakened (L-03): removed blocks became vi/en loops with their assertions kept and language strings swapped; other removed
  lines are imports; no `web/src` or `backend` file in the diff.
- Visual: about 25 en shots beside their vi partners (mostly phone-small, some tablet/laptop): forms and errors, lesson detail and
  actions, duration choices and the overlap warning, schedule week and month, settings (long name in the drawer), logout failure in the
  drawer and popover, the More sheet, login at 320 (rate limit), change-password errors, students list and pager, an odd-values profile,
  the tags errors. No overflow, spill, growing button or badge, or vi string in en (the workspace name is tutor data). Beyond QA-3, QA-4
  and T-M3.10 (e) the en layout holds.
- Not checked: all ~160 states × 3 viewports (mostly the top of each page; few lower dialogs and alerts); keyboard paths (no product code
  changed).
