# T-M3.5: Workspace Lessons and Notes, students-list next lesson, student Lessons and Home (T-M2.39 (b), (e))

| Field | Value |
|---|---|
| Milestone | M3 |
| Status | draft (G0 with the cluster, DEC-211) |
| Owner role | FE |
| Branch | `feature/T-M3.5-workspace-student-lessons` (from `develop`) |
| Depends on | T-M3.1 (merged), T-M3.3 (merged: lesson detail, `lib/time` helpers, the lesson row) |
| Estimate | 2 agent-days |
| Risk tier | **M**: UI over existing endpoints; private notes render only on tutor pages (the API already isolates them, T-M3.1) → one combined QA+UX reviewer whose brief includes "no note text on any student page" |
| Trace | SPEC §22, §24, §26, §28, §41, §46, §47, §55; FR-LES-07, 08, FR-NOTE-01..03, FR-STU-02, FR-DASH-03 (M3 part); IA §2, §3; security.md §6; DEC-120 (8), DEC-206 (T-M2.39 (b), (e)), DEC-211 |

## Goal
From a student's page the tutor answers "what did we do last time?" in one click and keeps private notes; the students list shows and sorts
by the next lesson; the student sees their upcoming lessons, history and next lesson on Home.

## Scope
- In:
  1. Workspace (design §9, IA §2): the tab bar **Overview · Lessons · Notes · Profile**; Profile moves to `/tutor/students/:sid/profile` (the
     index becomes the Overview: **Next lesson** with Join/Open, **Last lesson** with its summary and note excerpt); header: next lesson (Join),
     **Schedule lesson** (→ `/tutor/lessons/new?student=:sid`), **Add note** (→ the Notes tab with the editor open).
  2. Lessons tab (FR-LES-08): Upcoming, then the history timeline (newest first, status, summary, note excerpt; "Load more" paging).
  3. Notes tab and the notes list on the lesson detail of T-M3.3 (FR-NOTE-01..03): add (quick note from the header), edit inline, pin/unpin,
     delete with confirm, the `link` filter (all / linked to a lesson / not linked), pinned first; the Markdown subset renderer (design §9).
  4. Students list (FR-STU-02): a "Next lesson" column (date and time in the account zone, or "—"), the `nextLesson` sort as the default
     option, the sort control and the URL state as T-M2.5 built them.
  5. Student (FR-LES-07, FR-DASH-03): `/student/lessons` (Upcoming; History with "Load more"), `/student/lessons/:lid` (date, time, mode,
     Join in the window, status, summary when completed), the Lessons item in the student nav (IA §3), the Home **Next lesson** card
     (or its empty line) in place of that part of the empty state.
  6. **T-M2.39 (b)** (QA-1): student Home content held to the 40 rem column at ≥ 768 px; **T-M2.39 (e)**: `student-home-account.spec.ts:256`
     waits for the page to see itself offline before the click (L-05).
- Out of scope (explicit): any backend change (a missing behaviour → OQ to the LC); Plan, Work, Materials, Progress tabs (later milestones;
  no dead tabs); notes on activities (M5); materials and homework on lessons (M4/M5); "recently active" sort (T-M5.1/T-M7.7); T-M2.39 (c)
  (waits for the PO's copy).

## Guardrail answers (scope.md §6)
1. Trace: FR-LES-07, 08, FR-NOTE, FR-STU-02, FR-DASH-03. 2. Drifts toward excluded scope? No: no messaging (notes are private, one-way).
3. Mandatory setup? None. 4. Weekly use? Every lesson. 5. Hard-coded semantics? None.

## Design notes
- **Contradiction scan (L-03):** (a) the workspace index today **is** the Profile view with no tab bar (DEC-120 (8)); `students-profile.spec.ts`,
  `students-guardians.spec.ts`, `students-learning-profile.spec.ts`, `students-account.spec.ts`, `students-focus.spec.ts` and their unit tests
  open `/tutor/students/:sid` and expect the Profile content there. IA §2 already says the Profile moves to `/profile` when a second tab ships:
  those tests navigate to `/profile` (allowed by this AC, meaning kept) and one new test checks the index is the Overview; list each changed
  file in the summary. (b) `students-list.spec.ts` assertions on the default sort follow T-M3.1's change (name order only with `sort=fullName`).
  (c) The student Home empty state (`StudentHome.test.tsx`, `student-home-account.spec.ts`) loses its "Next lesson" part to the card.
- Markdown renderer: `web/src/lib/markdown` (no dependency): paragraphs, `**bold**`, `*italic*`, `- ` and `1. ` lists, links written as `[text]` then the URL in parentheses, with
  `http`/`https`/`mailto` only (any other scheme renders as plain text); builds React elements; never `dangerouslySetInnerHTML`; unit tests
  with hostile inputs (`javascript:`, nested brackets, HTML tags shown as text, 10,000 characters in linear time).
- The note editor is `ui/TextArea` with a counter (1–10,000); unsaved-changes guard (`ui/UnsavedChangesGuard`) on edit.

## UI rules (DEC-131 (2))
- Tab bar: the existing `NavList` pattern as a tab list with `aria-current="page"`; on < 768 px it scrolls horizontally, never wraps.
- Lessons timeline rows: date and time (never wrap), status badge, summary (3-line clamp, full text in the detail), note excerpt in the
  tutor-only style (a distinct background and the label "Ghi chú riêng" / "Private note").
- Notes list: one column; a note shows the rendered body, the date, a pin marker, and Edit / Pin / Delete actions (an `IconButton` group with
  labels). Pinned notes first, a separator before the rest.
- Students list: the Next lesson column takes 20 % at ≥ 1024 px (the others scaled from T-M2.5's shares), is a line in the card below 768 px;
  the date never breaks.
- Focus: after a note is deleted, focus moves to the next note's Edit button, else the previous one's, else the "Add note" button; after
  saving an edit, to the note's Edit button; after a tab switch, the tab panel heading.
- Layering: delete confirms with `ui/ConfirmDialog`; toasts only for success.
- Copy (vi): Thêm ghi chú (Add note), Lưu (Save), Ghim (Pin), Bỏ ghim (Unpin), Sửa (Edit), Xóa (Delete), Xem thêm (Load more), Vào lớp (Join).

## Acceptance criteria
- AC1 (IA §2): the workspace shows the four tabs, Profile at `/profile` with every T-M2.14/15/17 behaviour unchanged, the Overview at the
  index with Next lesson and Last lesson, and the header actions.
- AC2 (FR-LES-08): the Lessons tab shows upcoming then history newest first with status, summary and note excerpt; "Load more" pages.
- AC3 (FR-NOTE-01, 02): add, edit, pin/unpin and delete notes from the Notes tab and the lesson detail; pinned first; the link filter works.
- AC4 (FR-NOTE-03): the header's **Add note** opens the editor on the Notes tab in ≤ 2 steps from any workspace tab.
- AC5 (security.md §6): the Markdown renderer's unit tests pass on the hostile inputs of Design notes, and no `dangerouslySetInnerHTML`
  appears in `web/src` (a test greps for it).
- AC6 (FR-STU-02): the students list shows the next lesson per row in the account zone and sorts by it by default; the other sorts and the
  URL state work as before.
- AC7 (FR-LES-07): the student sees Upcoming (30 days) and History, opens a lesson, sees Join only in the window and the summary only for
  completed lessons; an E2E checks that a planted note body and cancel reason never appear on any student page.
- AC8 (FR-DASH-03, T-M2.39 (b)): student Home shows the Next lesson card (or its empty line), and its content stays within 40 rem at ≥ 768 px.
- AC9 (T-M2.39 (e)): the offline test waits for the offline state before acting and passes ×20 locally (QA ×20, DEC-131 (7)).
- AC10: axe, overflow and mid-word-break checks at 360/768/1280 on every new view; `./scripts/gate.sh` green once on the final head and CI
  green; existing assertions kept (the moves of Design notes listed).
- A new check that finds a real defect outside this packet's allowed change: OQ at once; `test.fail` only until the LC rules (before G3; L-10).

## Test plan
- Implementation: unit (renderer, focus rules, list column), component tests per state, E2E (workspace tabs, notes CRUD, list sort, student
  lessons, the no-private-text check) at the 6 viewports; changed specs ×3 by the gate.
- Independent QA+UX (tier M): "what did we do last time?" in one click; notes keyboard-only; a hostile note body; student pages show no note
  text; 360/768/1280.

## Evidence required
- `evidence/T-M3.5/summary.md` (self-check list, the moved-assertion list, the G3 cost table), one gate log on the final head + green CI,
  local screenshots (not committed); the QA+UX record on the records `docs/` branch.
- The gate AC reads: "`./scripts/gate.sh` green once on the final head and CI green; existing assertions kept".

## Docs to update
- `docs/05-frontend/information-architecture.md` (§2 as built, §3 Lessons), `ux-flows.md` (quick note), `docs/04-backend/security.md` §6
  (the renderer, as built); backlog; `progress.json`.

## Risks & assumptions
- The Profile move touches five specs: the largest E2E diff of the cluster; the gate's ×3 repeat covers them (budget ~15 min, handoff gotcha).
- Size: at the limit (2 agent-days, 10 ACs). If the implementer reports more, the LC splits the student part (Scope 5, AC7, AC8) into its
  own PR before G3, not after.

## Commands (reproducible)
```bash
source ~/.nvm/nvm.sh && nvm use 24.21.0; source scripts/env.sh
cd web && pnpm test --run && cd ..
./scripts/gate.sh
./scripts/check-path-ownership.sh feature/T-M3.5-workspace-student-lessons origin/develop
```
