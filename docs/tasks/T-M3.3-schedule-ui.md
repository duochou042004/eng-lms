# T-M3.3: Schedule UI (week, month, schedule/edit, lesson detail, transitions; T-M2.39 (d), (f))

| Field | Value |
|---|---|
| Milestone | M3 |
| Status | in review (PR #273; G3 tier M: combined QA+UX) |
| Owner role | FE |
| Branch | `feature/T-M3.3-schedule-ui` (from `develop`) |
| Depends on | T-M3.1 and T-M3.2 (merged: the API of design §4–§5, incl. `note` on create) |
| Estimate | 2 agent-days |
| Risk tier | **M**: UI and behaviour, no new endpoint → one combined QA+UX reviewer |
| Trace | SPEC §22, §23, §27; FR-LES-02..05; ux-flows F3; IA §1, §5; DEC-023, DEC-131, DEC-206 (T-M2.39 (d), (f)), DEC-211; lessons-learned L-02, L-05, L-12 |

## Goal
The tutor plans the week from `/tutor/schedule`: sees the week as a day-grouped agenda and the month as counts per day, schedules a lesson
in at most 5 steps, opens a lesson, edits it and moves it through its states, all in the account's time zone, at 360, 768 and 1280 px.

## Scope
- In:
  1. `/tutor/schedule` (design §9): week agenda and month overview in the URL (`view`, `date`, `student`), previous/next/"This week"/"This
     month", student filter (`ui/ComboBox`), empty, loading and error states; the Schedule nav item (IA §1: only routes that exist).
  2. `/tutor/lessons/new?student=:sid`: the F3 form with the defaults of design §9 (from the student's last lesson, design §5.1), the
     optional private note (`note`), and the overlap warning (Schedule anyway / Change time).
  3. `/tutor/lessons/:lid`: detail (student link, time in the account zone, mode with **Join** opening the URL in a new tab, status, title,
     summary for student, attendance note, the reschedule links both ways; the notes list on the detail is T-M3.5), edit in place,
     and the transitions of design §4 with their confirmations and pending states; 409 `STALE_VERSION` handled as interaction-states says.
  4. `web/src/lib/time`: `zonedWallTimeToInstant(date, time, zone)` and `instantToZonedParts(iso, zone)` (Intl-based, DST gap → next valid
     minute, ambiguous → earlier offset), `startOfWeek`/`startOfMonth` in a zone (week starts Monday), unit-tested incl. the DST cases.
  5. The Schedule page's **Schedule lesson** button (no global "+ New" menu exists in M3; the student header link is T-M3.5).
  6. vi + en strings; E2E specs for F3 within budget, the transitions, the week/month navigation, the overlap warning, at the 6 viewports.
  7. **T-M2.39 (d)** (QA-2): after a shell chunk fails, the error page's start-page link loads the start page (not the failed chunk);
     **T-M2.39 (f)**: `web/src/dev/DevUiPage.test.tsx:188` reads the four ComboBox values through `waitFor` (L-05).
- Out of scope (explicit): notes editing and the workspace tabs (T-M3.5); Today (T-M3.4); wrap-up (M5); templates/materials (M4); drag and
  drop (DEC-023); recurrence; duplicate (T-M3.6); any backend change (a missing API behaviour → OQ to the LC).

## Guardrail answers (scope.md §6)
1. Trace: FR-LES-02..05, F3. 2. Drifts toward excluded scope? No: no booking by students, no calendar sync. 3. Mandatory setup? None.
4. Weekly use? Daily. 5. Hard-coded semantics? None.

## Design notes
- **Contradiction scan (L-03):** grep `navigation.spec.ts`, `shells.spec.ts` and the nav unit tests for assertions on the tutor nav item list
  (today Today and Students only, "no dead items"): adding Schedule changes them as the IA says (allowed by this AC, meaning kept: every listed
  item is a live route). List them in the summary.
- **Shortcut ledger:** `grep -rnE '(shortcut|ponytail):'` over the area this packet touches before starting; report any marker this work fires.
- Date and time inputs: native `type="date"` and `type="time"` through `ui/TextField` (extend its `type` prop; no new dependency, no new
  picker). Durations: a number field (5–600) with presets 30/45/60/90 as a `ui/SegmentedControl`.
- Data: TanStack Query keys `['lessons', 'range', from, to, studentId]` and `['lessons', id]`; a mutation invalidates both families.
  Mutations the tutor waits on use `networkMode: 'always'` (handoff gotcha).
- Month counts are computed on the client from the range response (≤ 62 days, design §3); they count every status except RESCHEDULED and
  CANCELLED (design §9). Rows are `LessonRow` (design §5), which T-M3.4 reuses.
- Delete is offered only when `LessonView.deletable` (design §4).

## UI rules (DEC-131 (2))
- Week agenda: one column at every width; a day heading (`h2`, "Thứ Hai, 15/12" / "Monday 15 Dec") then rows: time range (never wraps,
  `white-space: nowrap`), student name (breaks at spaces), title (breaks at spaces, 2-line clamp with the full text in the detail), mode icon
  + status badge. At ≥ 768 px a row is one line with shares 18 % time, 32 % student, 35 % title, 15 % status (`table-layout: fixed` or a grid
  with the same fractions); below, time on its own line. Days without lessons show "Không có buổi học" / "No lessons".
- Month: ≥ 768 px a 7-column grid (equal shares), each cell the day number and a count ("3 buổi"); below 768 px a list of days that have
  lessons. A cell or row is a link to the week view at that day.
- Focus: after a transition the focus stays on the detail page heading; after delete it moves to the schedule page's `h1`; after Cancel
  in a dialog it returns to the button that opened it; the overlap warning takes focus on appear (an `InlineAlert` with role alert) and its
  first button follows.
- Layering: confirmations use `ui/ConfirmDialog`; on < 768 px the reschedule form opens as `ui/Sheet`; toasts only for success, never errors.
- Validation: validation-rules "lessons" (T-M3.1 rows); errors in `ErrorSummary` + field messages; `meetingUrl` `http`/`https` only.
- A shown meeting link or free text sits in a bidi-isolated element (`dir="auto"` or `<bdi>`; T-M3.1 SEC S4-2).
- Copy (vi verbs): Lên lịch (Schedule), Lưu (Save), Hoàn thành (Complete), Vắng mặt (Mark absent), Hủy buổi (Cancel lesson),
  Dời lịch (Reschedule), Mở lại (Reopen), Xóa (Delete), Vào lớp (Join), Vẫn lên lịch (Schedule anyway), Đổi giờ (Change time).
- Every value is shown in the account time zone; the page shows the zone name once when it differs from the browser's.

## Acceptance criteria
- AC1 (FR-LES-04): the week agenda lists the week's lessons by day in the account zone, navigates by week and to "This week", filters by
  student, keeps `view`, `date`, `student` in the URL (back/forward work), and shows empty, loading and error states.
- AC2 (FR-LES-04): the month overview shows counts per day for the visible month and a day opens the week view at that day.
- AC3 (FR-LES-02, F3): scheduling a lesson from the Schedule page's button or from `/tutor/lessons/new?student=:sid` takes ≤ 5 steps with
  the defaults of design §9 (a filled private note adds none); times are
  entered in the account zone and stored as the right instant (an E2E with the account zone ≠ the browser zone checks the stored `startsAt`).
- AC4 (FR-LES-02): an overlap shows the warning with the overlapping lessons; **Schedule anyway** saves, **Change time** returns to the time field.
- AC5 (FR-LES-05): the detail shows every field of Scope 3; **Join** opens the meeting URL in a new tab (`rel="noopener noreferrer"`).
- AC6 (FR-LES-03): each transition of design §4 is offered only where legal (Reopen only until `reopenableUntil`, Delete only when `deletable`),
  confirms where destructive, shows its pending state, and a stale version shows the reload-or-keep choice.
- AC7 (lib/time): the conversion helpers pass unit tests for `Asia/Ho_Chi_Minh`, `Europe/London` (both DST changes: gap and overlap) and
  `America/New_York`.
- AC8 (T-M2.39 (d), (f)): the start-page link after a chunk failure lands on a working start page (E2E with a routed chunk failure); the
  DevUiPage ComboBox assertions poll (the test fails if made a single read and the value is delayed).
- AC9: every new screen passes the axe check (`expectSettledAccessible`), the overflow and mid-word-break helpers at 360/768/1280, keyboard-only
  completion of F3 and of each transition.
- AC10: `./scripts/gate.sh` green once on the final head and CI green; existing assertions kept (the nav list changes of Design notes listed).
- AC11 (G3 round 1, DEC-088): **QA-1 (S2)** the student pickers (F3 form and schedule filter) offer every student, not only the 100
  newest (every page of the list is read); **QA-2 (S3)** Edit moves focus to the edit form's heading. Each with a unit test seen failing
  without the fix. UX-2 (S4, a one-line fix): a space before the "today" tag in the day heading's name. The other S4s go to the polish row.
- A new check that finds a real defect outside this packet's allowed change: OQ at once; `test.fail` only until the LC rules (before G3; L-10).

## Test plan
- Implementation: unit (lib/time, form defaults, transition availability), component tests per page state, E2E (F3 budget, overlap,
  transitions, navigation, zone ≠ browser zone) at the 6 viewports; changed specs ×3 by the gate.
- Independent QA+UX (tier M): F3 step count by hand (from the Schedule button and the `?student=` URL), keyboard and screen-reader pass on week/month/detail, 360/768/1280 screenshots, a DST
  week in `Europe/London`, a lesson near midnight in the account zone.

## Evidence required
- `evidence/T-M3.3/summary.md` (self-check list, UX step counts, the nav assertion list, the G3 cost table), one gate log on the final head +
  green CI, local screenshots (phone-small, tablet, laptop; not committed) of week, month, new, detail, overlap warning; the QA+UX record on
  the records `docs/` branch.
- The gate AC reads: "`./scripts/gate.sh` green once on the final head and CI green; existing assertions kept".

## Docs to update
- `docs/05-frontend/ux-flows.md` F3 (as built, step count), `information-architecture.md` (Schedule as built), `interaction-states.md` if a
  new state pattern appears; `docs/tasks/backlog.md`; `progress.json`.

## Risks & assumptions
- Native date/time inputs render differently per engine; the WebKit smoke in the `regression` workflow covers Safari at the M3 G5.
- `Intl`-based zone math is correct for the IANA zones the browser knows; the account zone list already comes from `Intl.supportedValuesOf`.

## Commands (reproducible)
```bash
source ~/.nvm/nvm.sh && nvm use 24.21.0; source scripts/env.sh
cd web && pnpm test --run && cd ..
./scripts/gate.sh
./scripts/check-path-ownership.sh feature/T-M3.3-schedule-ui origin/develop
```
