# T-M3.5: Workspace Overview, Lessons and Notes tabs, notes UI, students-list next lesson

| Field | Value |
|---|---|
| Milestone | M3 |
| Status | done (merged `2db98c3`, PR #289, DEC-223; OQ-1..3 ruled by DEC-222; G0 with the cluster, DEC-211; T-M3.4 merged, DEC-219; T-M3.11 merged, DEC-221; T-M3.9 (c) batched in as Scope 5 / AC9, DEC-221) |
| Owner role | FE |
| Branch | `feature/T-M3.5-workspace-lessons-notes` (from `develop`) |
| Depends on | T-M3.2 (merged: notes API), T-M3.3 (merged: lesson detail, `lib/time` helpers, the lesson row); after T-M3.4 in the cluster order |
| Estimate | 2 agent-days |
| Risk tier | **H**: `web/src/lib/markdown` is the notes' safe-rendering control (sanitisation, quality-gates G3) → SEC as its own agent (the renderer and the private-note surfaces), plus one combined QA+UX reviewer |
| Trace | SPEC §24, §26, §28, §46, §55; FR-LES-08, FR-NOTE-01..03, FR-STU-02; IA §2; security.md §6; DEC-097 (5), DEC-120 (8), DEC-211 |

## Goal
From a student's page the tutor answers "what did we do last time?" in one click and keeps private notes; the students list shows and sorts
by the next lesson.

## Scope
- In:
  1. Workspace (design §9, IA §2): the tab bar **Overview · Lessons · Notes · Profile**; Profile moves to `/tutor/students/:sid/profile`; the
     index becomes the Overview: **Next lesson** with Join/Open (the first item of `GET /tutor/students/{sid}/lessons?scope=upcoming`) and
     **Last lesson** with its summary and note excerpt (design §5.1: the first `scope=history` row with `startsAt < now`). Header: the next
     lesson with Join (same source), **Schedule lesson** (→ `/tutor/lessons/new?student=:sid`), **Add note** (→ the Notes tab with the editor open).
  2. Lessons tab (FR-LES-08): Upcoming, then the history timeline (newest first, status, summary, note excerpt; "Load more" paging).
  3. Notes tab and the notes list on the lesson detail of T-M3.3 (FR-NOTE-01..03): add (quick note from the header), edit inline, pin/unpin,
     delete with confirm, the `link` filter (all / linked to a lesson / not linked), pinned first; the Markdown subset renderer (design §9).
  4. Students list (FR-STU-02): a "Next lesson" column (date and time in the account zone, or "—"); the sort control gains "Next lesson" as
     the default; URL values per design §7: no `sort` = next lesson (sends `nextLesson`), `sort=name` (sends `fullName,asc`), `sort=newest`
     (sends `createdAt,desc`), unknown → default.
  5. (T-M3.9 (c), batched in by DEC-221: this packet changes the lesson detail) one date format per locale on the lesson detail: the en
     page shows "14:34, 17/12/2026" beside "Tuesday 8 Dec 2026"; every date on it goes through the same `lib/time` format for the locale
     (vi unchanged unless it mixes formats too).
- Out of scope (explicit): any backend change (a missing behaviour → OQ to the LC); the student pages and Home (T-M3.7); Plan, Work,
  Materials, Progress tabs (later milestones; no dead tabs); notes on activities (M5); materials and homework on lessons (M4/M5); "recently
  active" sort (T-M5.1/T-M7.7).

## Guardrail answers (scope.md §6)
1. Trace: FR-LES-08, FR-NOTE, FR-STU-02. 2. Drifts toward excluded scope? No: no messaging (notes are private, one-way).
3. Mandatory setup? None. 4. Weekly use? Every lesson. 5. Hard-coded semantics? None.

## Design notes
- **Contradiction scan (L-03; changes allowed by AC8, DEC-211 (12)); list each file with its resolution in the summary:**
  - (a) Profile at the index (DEC-120 (8); IA §2 moves it to `/profile` when a second tab ships): the specs that open `/tutor/students/:sid`
    and expect Profile content there navigate to `/profile` and keep their assertions: `students-profile.spec.ts`, `students-guardians.spec.ts`,
    `students-learning-profile.spec.ts`, `students-account.spec.ts`, `students-focus.spec.ts`, `students-polish.spec.ts:50,71,100`,
    `students-ui-checks.spec.ts:60`, `settings-account.spec.ts:658` (the "Ngày thêm" region). The URL assertions
    `toHaveURL(…/${id}$)` at `students-profile.spec.ts:114`, `students-guardians.spec.ts:398` and `students-learning-profile.spec.ts:422`
    end in `/${id}/profile$` where the flow lands on Profile. One new test checks the index is the Overview.
  - (b) Unit tests rendering the workspace index as Profile: `StudentWorkspacePage.test.tsx`, `StudentProfileEdit.test.tsx`,
    `StudentGuardians.test.tsx`, `StudentLearningProfile.test.tsx`: render the `/profile` route (and the workspace test gains the tab bar);
    `web/src/test/server.ts` gains defaults for `GET /tutor/students/:sid/lessons` (empty) and `GET /tutor/students/:sid/notes` (empty page).
  - (c) `students-list.spec.ts:506` asserts the exact column headers `['Họ tên','Trạng thái','Email','Điện thoại']`: it gains
    'Buổi học tới' in its place. The specs asserting name order without a `sort` in the URL now pass `?sort=name`.
  - (d) `web/src/features/students/model/listParams.ts` and `listParams.test.ts`: `DEFAULT_VIEW.sort` becomes `'nextLesson'`; "the plain
    list is `/tutor/students`" stays true (the default is left out); `toListQuery` sends `nextLesson`, `fullName,asc` or `createdAt,desc`
    per design §7 instead of always `fullName,asc`; the tests change to these values.
  - (e) Re-run the grep before starting (`grep -rn "tutor/students/\${\|students/:sid\|Họ tên" e2e/tests web/src`): the list above came from
    a G0 grep and may miss an indirect use; an extra file is listed, not skipped.
- **Shortcut ledger:** `grep -rnE '(shortcut|ponytail):'` over the area this packet touches before starting; report any marker this work fires.
- Markdown renderer: `web/src/lib/markdown` (no dependency): paragraphs, `**bold**`, `*italic*`, `- ` and `1. ` lists, links written as `[text]` then the URL in parentheses, with
  `http`/`https`/`mailto` only (any other scheme renders as plain text); builds React elements; never `dangerouslySetInnerHTML`; unit tests
  with hostile inputs (`javascript:`, nested brackets, HTML tags shown as text, 10,000 characters in linear time).
- The note editor is `ui/TextArea` with a counter (1–10,000); unsaved-changes guard (`ui/UnsavedChangesGuard`) on edit.

## UI rules (DEC-131 (2))
- Tab bar: the existing `NavList` pattern as a tab list with `aria-current="page"`; on < 768 px it scrolls horizontally, never wraps.
- Lessons timeline rows: date and time (each never wraps inside; a break between them after the comma is allowed, DEC-222), status badge, summary (3-line clamp, full text in the detail), note excerpt in the
  tutor-only style (a distinct background and the label "Ghi chú riêng" / "Private note").
- Notes list: one column; a note shows the rendered body, the date, a pin marker, and Edit / Pin / Delete actions (an `IconButton` group with
  labels). Pinned notes first, a separator before the rest.
- Students list (amended by DEC-222, OQ-1: 20 % at ≥ 1024 px broke the kept T-M2.5 AC12 (t) checks at 768–1024 px): the Next lesson
  column takes 20 % at ≥ 1280 px (the others × 0.8); at 768–1279 px it is a labelled line in the name cell (T-M2.5's shares unchanged); below
  768 px a labelled line in the card. The time and the date each stay on one line; a break between them (after the comma) is allowed
  (DEC-222, T-M3.5 QA-1/QA-2; same for the Lessons timeline).
- Focus: after a note is deleted, focus moves to the next note's Edit button, else the previous one's, else the "Add note" button; after
  saving an edit, to the note's Edit button; after a tab switch, the tab panel heading.
- Layering: delete confirms with `ui/ConfirmDialog`; toasts only for success.
- Copy (vi): Thêm ghi chú (Add note), Lưu (Save), Ghim (Pin), Bỏ ghim (Unpin), Sửa (Edit), Xóa (Delete), Xem thêm (Load more), Vào lớp (Join),
  Buổi học tới (Next lesson).

## Acceptance criteria
- AC1 (IA §2, F3): the workspace shows the four tabs, Profile at `/profile` with every T-M2.14/15/17 behaviour unchanged, the Overview at the
  index with Next lesson and Last lesson from the sources of Scope 1, and the header actions; scheduling from the header's **Schedule lesson**
  takes ≤ 5 F3 steps (T-M3.3's form, the student preselected).
- AC2 (FR-LES-08): the Lessons tab shows upcoming then history newest first with status, summary and note excerpt; "Load more" pages; the
  previous lesson is one click from the student page.
- AC3 (FR-NOTE-01, 02): add, edit, pin/unpin and delete notes from the Notes tab and the lesson detail; pinned first; the link filter works.
- AC4 (FR-NOTE-03): the header's **Add note** opens the editor on the Notes tab in ≤ 2 steps from any workspace tab.
- AC5 (security.md §6): the Markdown renderer's unit tests pass on the hostile inputs of Design notes, and no `dangerouslySetInnerHTML`
  appears in `web/src` (a test greps for it).
- AC6 (FR-STU-02): the students list shows the next lesson per row in the account zone and sorts by it when the URL has no `sort`;
  `sort=name` and `sort=newest` give the name and newest orders, search, status filter and paging keep their T-M2.5 behaviour, and the URL
  values of Scope 4 round-trip (back/forward, shared link).
- AC7: axe, overflow and mid-word-break checks at 360/768/1280 on every new view; keyboard-only completion of the notes actions.
- AC8: `./scripts/gate.sh` green once on the final head and CI green; existing assertions kept (the changes of Design notes listed).
- AC9 (T-M3.9 (c)): every date on the lesson detail uses one format per locale, in vi and en (a unit or E2E assertion seen red on the
  mixed en page), with `-vi`/`-en` shots of the detail.
- A new check that finds a real defect outside this packet's allowed change: OQ at once; `test.fail` only until the LC rules (before G3; L-10).

## Test plan
- Implementation: unit (renderer, focus rules, list params, list column), component tests per state, E2E (workspace tabs, notes CRUD, the lesson-detail date format (AC9), list
  sort and URL, the header F3 path) at the 6 viewports; changed specs ×3 by the gate.
- Independent review (tier H): **SEC**: the renderer (hostile inputs, schemes, `rel`), every private-note surface stays tutor-only;
  **QA+UX**: "what did we do last time?" in one click; notes keyboard-only; a hostile note body; 360/768/1280.

## Evidence required
- `evidence/T-M3.5/summary.md` (self-check list, the changed-assertion list, the G3 cost table), one gate log on the final head + green CI,
  local screenshots (not committed); the SEC and QA+UX records on the records `docs/` branch.
- The gate AC reads: "`./scripts/gate.sh` green once on the final head and CI green; existing assertions kept".

## Docs to update
- `docs/05-frontend/information-architecture.md` (§2 as built), `ux-flows.md` (quick note; F3 from the header), `docs/04-backend/security.md`
  §6 (the renderer, as built); backlog; `progress.json`.

## Risks & assumptions
- The Profile move touches about ten specs: the largest E2E diff of the cluster; the gate's ×3 repeat covers them (budget ~15 min, handoff gotcha).

## Commands (reproducible)
```bash
source ~/.nvm/nvm.sh && nvm use 24.21.0; source scripts/env.sh
cd web && pnpm test --run && cd ..
./scripts/gate.sh
./scripts/check-path-ownership.sh feature/T-M3.5-workspace-lessons-notes origin/develop
```
