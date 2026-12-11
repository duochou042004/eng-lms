# T-M3.4 QA + UX review (combined, tier H)

Reviewer: qa-evaluator agent in combined QA+UX mode (fresh context, black box), PR #284. Returned as text; recorded by the LC (L-06).
Head `71be364`; 135,576 tokens, 51 tool uses, 14.6 min. The LC added an en check mid-run (PO, DEC-218).

**Verdicts: `QA-VERDICT T-M3.4: PASS WITH MINOR` and `UX-REVIEW T-M3.4: APPROVED`.** UX-1, UX-2 (S3) fixed by the LC as AC11 (`c6e8eb5`);
QA-1, UX-3, UX-4, UX-5 (S4) and OQ-1 → backlog T-M3.10. No delta round (coding-agent-rules §11.6).

## Record (LC copy of the returned report)

- QA-VERDICT T-M3.4: PASS WITH MINOR / UX-REVIEW T-M3.4: APPROVED. No S1/S2/SCOPE. 3 S3, 4 S4.
- AC1 pass (statuses, order, 00:00, in-progress, rescheduled, upcoming 7-day edges); AC1 zone pass (NY 23:2x vs HCM browser; Halifax 00:2x; one midnight refetch); AC3 pass (U+00A0 counts); AC4 pass (window by client clock, -15:30 none, -14:29 shown, end gone; new tab noopener); AC5 pass; AC6 pass (axe 0 in 30 runs vi+en x3 viewports, no overflow, no mid-word break, keyboard); AC7 LC scope.
- en check: all states x 3 viewports axe 0, no overflow, no vi leak; at 360 en quick actions wrap (UX-4).
- UX-1 S3: >=768 each row reserves the Join column (subgrid last col max-content sized by widest Join+Open, Lessons.module.css l.143): name column ~110 px at 768, long name 6 lines, titles clamp; ~100 px gap before Open on rows without Join. Fix: actions column sized for Open, Join wraps, or no subgrid for actions.
- UX-2/OQ-2 S3: focused Join unmounts at window end -> focus BODY; breaks the UI rule "no action removes the focused element". Fix: move focus to the row's Open, or keep Join until blur.
- QA-1 S4: summary line missing while loading/error -> quick actions shift ~30 px at 360 (skeleton line).
- UX-3 S4: columns differ between lists (each ul its own grid; title x 651 vs 703).
- UX-4 S4: 360 en: "Add student" line 1, primary "Schedule lesson" wraps to line 2.
- UX-5 S4: vi greeting no comma ("Thứ Sáu 11/12") but Upcoming headings "Thứ Bảy, 12/12".
- QA-2 S3 process (outside): OQ-1 not reproduced in the packaged app (no session refetch on the tried paths); v5 prod rejects "Missing queryFn" instead of logging; cross-tab sign-out/in not exercised; worth a targeted unit test.
- Isolation: anon 401, student 403 FORBIDDEN_ROLE and /forbidden, 0 SECRET- markers in 8 student responses; DTO = catalog TodayLesson.
