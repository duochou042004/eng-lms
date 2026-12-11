# T-M3.11 summary: English UI checks for every screen and the -vi/-en evidence guards

Packet `docs/tasks/T-M3.11-en-evidence-and-guard.md`; DEC-218, DEC-220; L-15. Implemented by two frontend-implementers one after the other on
the branch (the first stopped near its context limit after Part 1, the guards and Part 2 except `shells.spec.ts`; the LC kept the rest in
this packet instead of splitting it, because a split would have needed exemptions for the shells states, the gap the guard closes).
Recorded by the LC from the agents' reports (L-07). PR #287.

Commits: `1148fbb` (LC: start), `191b245` (guards, Part 1), `25e40d3`, `df87e0d`, `9809625`, `985c3b3` (Part 2 by spec), `94a0a49` (WIP log),
`56c7f9c` (shells en states, `/dev/ui` exemptions, pair check green), `a10b6b6` (gate log), `df50901` (LC: in review, summary), `522d317` (LC: G3 fixes QA-1, QA-2; summary, status). Merged as `db80587` via merge-gate
(PR #287, head `522d317`, CI 7/7, checks: 5 full, 0 fast-path); DEC-221.

## AC → proof

| AC | Proof |
|---|---|
| AC1 | `evidenceShot` checks the `-vi`/`-en` suffix before its `ENGLMS_TASK` return; `checks.spec.ts` "evidenceShot name guard" with the variable unset and set; red on the old helper: `ac1-red-old-helper.log` |
| AC2 | Names recorded per run by `evidenceShot`; `e2e/support/global-teardown.ts` pairs them per project over the whole run; filtered/partial runs (spec path, `--grep`, `--repeat-each`, `--shard`) skip with a logged line; fails closed (no names, unreadable record, no `test` command). Red: `checks.spec.ts` fixtures and `ac2-red-full-run.log`; green: `ac2-pair-check-green-run.log` ("984 shots requested, every one paired in vi and en") and the gate's `e2e` step |
| AC3 | The 34 shots of the 5 specs renamed `-vi`, each with an "English UI" `-en` partner (axe, overflow, mid-word breaks, 44 px) at 360/768/1280 |
| AC4 | Part 2 en partners in students-polish, loading, route-focus, navigation, students-guardians, students-learning-profile, students-profile, students-account, students-list, auth and shells; `tutor-`/`student-long-name` gained a `-vi` partner |
| AC5 | `expectOneLanguage` (`e2e/support/checks.ts`) runs inside every `evidenceShot`: `lang` matches, and no visible text, accessible name or title equals a whole string of the other catalogue (placeholders match digits only); self-tests in `checks.spec.ts` |
| AC6 | No new en-only defect; no `web/src` change. Seen and left to T-M3.10 as the packet allows: (e) "Schedule lesson" wraps below "Add student" at 360 px (`tutor-default-en`, `tutor-workspace-name-error-en`); QA-3 and QA-4 filed as T-M3.10 (i), (j) |
| AC7 | `gate: PASS (13 steps, 2124s)` on code head `56c7f9c` (`gate-final-head.log`); CI on PR #287 |

## Exemptions (`PAIR_EXEMPTIONS`)
The four dev-server-only `/dev/ui` shots (`devui-entries`, `devui-sheet-start-open`, `devui-sheet-bottom-open`, `devui-popover-open`): not
shipped, skipped in the gate and CI (a skipped test requests no shot), and each component is checked in en on a shell screen.

## Deviations
- Pairing is per project across the run, not per spec (`students-account.spec.ts` holds en states of three students-profile screens).
- The language check sits in `evidenceShot`, so it covers every shot, not only the new blocks.
- `expectUnobscured` moved to the top of `students-account.spec.ts` (body unchanged); some vi states gained the checks their en partner has.
- `quietToday(page)` added to three shell tests that land on `/tutor/today`.
- The 320–740 px records are named `ac11a-public-{frame,skeleton}-<width>-<locale>`.
- A `.only` in a local run is not seen as a partial run, so the pair check runs and fails it (fails closed; the gate and CI forbid `.only`).

## Kept assertions (L-03)
Renaming shots changed no assertion; no kept assertion is contradicted by an en block.

## G3 cost table (tier M)

| Agent | Tokens | Duration |
|---|---|---|
| frontend-implementer 1 | 309,704 | 42.5 min |
| frontend-implementer 2 | 133,205 | 52.0 min |
| QA+UX reviewer (combined) | 171,940 | 11.2 min |

Agents: 3. Gate: one run, 2124 s.

## G3 (tier M, combined QA+UX)
`QA-VERDICT T-M3.11: PASS WITH MINOR`, `UX-REVIEW T-M3.11: APPROVED` on `df50901` (record on the records branch). Fixed by the LC after the
verdict (S3/S4, no new round): QA-1 (S3) `quietToday(page)` in the two logout-failure specs that land on `/tutor/today` (`shells.spec.ts`);
QA-2 (S4) the pair check's option parser reads `--tsconfig`, `--update-source-method`, `--ui-host`, `--ui-port` values and the optional
`-u`/`--update-snapshots` mode (new `checks.spec.ts` lines red on the old parser, green on the new); QA-5 (S4) the AC6 line above. QA-3,
QA-4 → T-M3.10 (i), (j); QA-6 accepted (known limits of `expectOneLanguage`: `<1>` markup strings, words under 3 letters, `Intl` output).
The two changed specs ×3 at 3 viewports: 41 passed, 1 failed (a 403 at sign-in in `freshSession`, before the changed line; T-M3.10 (k)),
then 42/42 on a rerun. The final head `522d317` was verified by those changed specs ×3 and CI 7/7, not by a second gate run (the T-M3.4 precedent, DEC-219, `b116f8c`; coding-agent-rules §11.6).
