# T-M3.5 QA + UX review (combined, tier H)

Reviewer: qa-evaluator agent in combined QA+UX mode (fresh context, black box), PR #289, head `2593d4d`. Returned as text; recorded by the
LC (L-06). 160,601 tokens, 50 tool uses, 12.0 min. Started with a logged `BUDGET-OVERRIDE` (the session's 7th fresh agent).

**Verdicts: `QA-VERDICT T-M3.5: PASS WITH MINOR` and `UX-REVIEW T-M3.5: APPROVED`.** No S1/S2/SCOPE; 4 S3, 6 S4. LC after the verdict
(`26320b0`, no new round): QA-1, QA-2 ruled (a break between time and date after the comma is allowed; each stays whole; UI rules amended,
DEC-222); UX-1, UX-2, UX-3 (S3) and QA-4, UX-4, DOC-1 (S4) fixed; QA-5, UX-5 and the mailto `target` nit → backlog T-M3.10 (l)–(n).

## Record (LC copy of the returned report)
- Run: the packaged jar at `2593d4d`, a fresh `englms_e2e` DB, own black-box scratch specs (deleted) at phone-small, tablet, laptop (+
  tablet-land for the column and dates), vi and en; verdict formed before reading the diff.
- AC1 pass: four tabs, `aria-current="page"`, one-row tab bar (45 px) at 360; Overview with Next and Last lesson; `/profile` with all its
  sections and actions; F3 from the header 3 steps (4 with the overlap warning; budget ≤ 5), student preselected.
- AC2 pass: last lesson in 1 click (Overview → Last lesson → Open); Upcoming then history newest first; Load more 20 → 23, focus to the
  first new row.
- AC3 pass: add/edit/pin/unpin/delete on the Notes tab and lesson detail; pinned first under "Other notes"; `?link=` filter survives
  Back; blank and 10,001-character bodies get inline errors (counter 10,001 / 10,000).
- AC4 pass: Add note opens a focused editor at `/notes?new=1` in 1 step, keyboard only.
- AC5 pass; hostile bodies (`<img onerror>`, `<script>`, `<b>`, mixed-case `javascript:`, `data:`, nested brackets, `javascript&#58;`, a raw
  `<a href=javascript:>`, 10,000 × "A", 2,000 words, 3,000 brackets and asterisks): no `img`/`script` created, no `window.__xss`, no dialog;
  tags literal; only `https:`/`mailto:` links with `target=_blank rel="noopener noreferrer"`; no overflow at 360; 4 notes in ~1.2 s.
- AC6 pass: no `sort` sends `nextLesson` (no next lesson last); `sort=name` → `fullName,asc`, `sort=newest` → `createdAt,desc`; `bogus`,
  `NAME`, empty fall back; back/forward and a shared link restore radio and order; search kept.
- AC7 pass: no axe violation, no horizontal scroll, language check passed on every screen and state, vi and en, three viewports.
  Focus rules hold (new note → Add note; edit → its Edit; pin → its Unpin; delete dialog opens on "Keep the note"; after delete → next
  Edit, else previous, else Add note; tab switch → panel h2; unsaved text → "Discard this note?"). States: `aria-busy` loading; empty for
  each tab and filtered-empty with "Show all notes"; a 500 shows Try again after the built-in retries (~3.5–4.8 s), retry recovers, focus
  to the section h2.
- AC9 pass: one style per locale (en "19:00, Thursday 10 Dec (2026)", vi "19:00, Thứ Năm, 10/12(/2026)"); the mixed form is gone.
- OQ-3 pass (read-only notes on a rescheduled lesson's detail; editable on the Notes tab). DEC-222 pass (column only at 1280 px, shares
  234/202/133/250/190 px; labelled line at 768/1024; card line below 768).
- Isolation: student A's pages showed no `SECRET-*` text in 12 API responses or the page; A's `GET /api/v1/tutor/students/{A}/notes` → 403,
  `/tutor/...` → `/forbidden`; student B asking for A's lesson → 404 and the not-found page.
- Kept assertions changed only as listed; one extra looser (QA-4).
- QA-1 S3 `WorkspaceLessons.tsx:19`: timeline rows break between the time and the day at 360 (en "Wednesday …", vi "Chủ Nhật …", "Thứ
  Năm …"; 50 px rows). Ruling or fit.
- QA-2 S3 `StudentsListPage.tsx:302-306, :389`: the name-cell line breaks "Next lesson: 08:00," / "16/12/2026" at 768/1024. Same cause.
- UX-1 S3 `NotesList.tsx:178`: note action names only carry the minute; four notes in one minute had identical names (and delete
  dialog titles). Add the body start or a position.
- UX-2 S3 `WorkspaceLessons.tsx:104`: a lesson 40–240 days ahead shows in the list while the header says "No upcoming lesson" (the
  header looks 30 days ahead). Copy "No lesson in the next 30 days".
- UX-3 S3 `NotesList.tsx:189`, `WorkspaceLessons.tsx` ~`:108`: "Open the lesson" (22 px) and the header next-lesson link (25 px) under 44 px.
- QA-4 S4 `students-list.spec.ts` (`main a[href]`): looser than before; a refused value turned into a `/tutor/…` link would pass. Restrict
  to the Profile panel, exact.
- QA-5 S4: the status line and header link omit the year while the Time row and reopen text include it (AC9 holds).
- UX-4 S4: at 768–1279 a row without a next lesson shows no line (the column and the card show "—").
- UX-5 S4: long notes are never clamped (a 10,000-character note makes a 24,000 px page at 360).
- DOC-1 S4 `information-architecture.md:154` still calls the 1024 px column an open question.
- Nit: `mailto:` links open with `target=_blank` (a blank tab in some browsers).
- Screenshots (local, the reviewer's scratchpad): `-vi`/`-en` pairs at three viewports of the workspace tabs and states, the lesson detail
  states, the F3 form and the students list; en matches vi in layout, no clipping.
- Not checked: WebKit; 390 and 1440 beyond the column; ×20 repeats; the implementer's unit tests.
