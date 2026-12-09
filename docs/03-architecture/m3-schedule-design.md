# M3 design: schedule, lessons and private notes (cluster T-M3.1–T-M3.5)

> Status: design for the first M3 cluster (DEC-211). One shared design so the four packets (T-M3.1, T-M3.3, T-M3.4, T-M3.5) build against
> one contract instead of each other's code. It refines, and never contradicts, `domain-model.md` §4.2 and §5, `data-model.md` (lessons,
> notes), `api-catalog.md`, `validation-rules.md` (lessons, notes) and `module-boundaries.md`. Where the code proves a rule here wrong, the
> implementer stops, reports an OQ, and the LC amends this file and the affected packets with a delta review (DEC-211 (4)); the packets
> never silently diverge. Each packet updates the authoritative docs (api-catalog, data-model, validation-rules) in its own PR.

## 1. Scope of the cluster

| Packet | Outcome | Role | Tier | FRs |
|---|---|---|---|---|
| T-M3.1 (absorbs T-M3.2) | Lessons and notes backend: schema, state machine, tutor and student APIs, overlap warning, next-lesson view, isolation | BE | H | FR-LES-02..05, 07, 08 (API), FR-NOTE-01..03 (API), FR-STU-02 (next lesson) |
| T-M3.3 | Schedule UI: week agenda, month overview, schedule/edit lesson (F3), lesson detail, transitions | FE | M | FR-LES-02..05 |
| T-M3.4 | Today v1: the composition endpoint and the page (today's lessons, upcoming, summary line, quick actions) | BE+FE | M | FR-DASH-01 (M3 part) |
| T-M3.5 | Student workspace tabs (Overview, Lessons, Notes), notes UI, students-list next lesson, student Lessons pages and Home "Next lesson" | FE | M | FR-LES-07, 08, FR-NOTE-01..03 (UI), FR-STU-02 (UI), FR-DASH-03 (M3 part) |

Order: T-M3.1 → (T-M3.3 ∥ T-M3.4) → T-M3.5. T-M3.3 and T-M3.4 touch different routes and may be planned back to back, but run one
implementer at a time (one checkout, DEC-094). T-M3.6 (duplicate to next week, OQ-13) is outside this cluster.

Not in M3 (no field, no column, no UI): lesson templates and attached materials (M4), wrap-up and homework (M5), attention, review queue and
recent work on Today (M5/M7), notes linked to activities (M5), recurrence (P2), drag and drop (DEC-023).

## 2. Schema (T-M3.1, one Flyway migration per module, forward-only)

`lesson_session` and `teacher_note` as in data-model.md, **minus the columns whose targets do not exist yet** (added by the milestone that
creates the target, expand-only):

- `lesson_session`: without `source_template_id` (M4); no `lesson_session_material` table (M4); no `idempotency_record` (M5, T-M5.4).
- `teacher_note`: without `activity_id` and `student_activity_id` (M5).
- Added check constraints: `ck_lesson_session__mode_fields` (`mode = 'OFFLINE'` → `meeting_url IS NULL`; `mode = 'ONLINE'` → `location IS NULL`),
  `ck_lesson_session__completed_at` (`completed_at IS NOT NULL` ⇔ `status = 'COMPLETED'`), `ck_lesson_session__rescheduled`
  (`status = 'RESCHEDULED'` ⇒ `rescheduled_to_id IS NOT NULL` at write time; the FK's `ON DELETE SET NULL` cannot happen because §4 forbids
  deleting a reschedule target), `ck_teacher_note__body` (`char_length(body) BETWEEN 1 AND 10000`).
- **Read-only view** `lesson_next_v (student_id, lesson_id, starts_at)`: per student, the SCHEDULED lesson with the smallest `starts_at` whose
  end (`starts_at + duration`) is after `now()`. Owned by `lessons`; the `students` list query left-joins it (§7). This extends the
  data-model §1 exception "read-only views owned by progress and dashboard" to this one view (DEC-211 (6)).

## 3. Time (lessons-learned L-12)

- The API carries instants: requests send ISO-8601 with an offset (`2026-12-15T09:00:00+07:00`), responses send UTC (`…Z`). Stored as
  `timestamptz`. A request without an offset → 422 `INVALID_FORMAT`.
- The tutor enters wall-clock times in the **account's** time zone (`/auth/session` `timeZone`, T-M2.6), never the browser's: the client
  converts through `web/src/lib/time` (Intl, zone-aware). A wall time that does not exist (DST gap) is moved forward to the next valid minute by
  that helper; an ambiguous one takes the earlier offset (unit-tested in T-M3.3).
- Server-side day boundaries (Today, "upcoming 7 days", "next 30 days") are computed in the tutor's or the student's account zone through
  a new `AccountApi.timeZoneOf(UUID userId)` (identity; returns the stored `ZoneId`, default `Asia/Ho_Chi_Minh` as today's default).
- Range queries are half-open `[from, to)`, both required, `to > from`, span ≤ 62 days, else 422 `VALIDATION_FAILED`, `errors[].field` =
  `from`|`to`, code `INVALID_VALUE` (api-conventions §4 style). The week and month views ask for their visible range in the account zone.
- Validation (validation-rules "lessons"): a **new or moved** lesson's `startsAt` within one year before or after now.

## 4. Lesson state machine (domain-model §4.2, as API rules)

Every command sends the aggregate's `version`; a stale one → 409 `STALE_VERSION`. Refusals of an illegal transition → 409
`INVALID_STATE_TRANSITION` (existing code) with `detail` naming the state. `status_changed_at` is set on every transition.

| From \ action | complete | absent | cancel | reopen | reschedule | edit (PATCH) | delete |
|---|---|---|---|---|---|---|---|
| SCHEDULED | COMPLETED, `completed_at = now` | STUDENT_ABSENT | CANCELLED (`cancelReason` 0–500, optional) | 409 | RESCHEDULED + new SCHEDULED | 200 | 204 if no links, else 409 `LESSON_HAS_LINKS` |
| COMPLETED | 409 | 409 | 409 | SCHEDULED within 7 days of `status_changed_at` (clears `completed_at`), else 409 | 409 | 200 for `title`, `summaryForStudent`, `attendanceNote`; time/mode fields 409 | 409 |
| STUDENT_ABSENT | 409 | 409 | 409 | SCHEDULED within 7 days, else 409 | 409 | same as COMPLETED | 409 |
| CANCELLED | 409 | 409 | 409 | SCHEDULED within 7 days (clears `cancel_reason`), else 409 | 409 | same as COMPLETED | 409 |
| RESCHEDULED | 409 | 409 | 409 | 409 (terminal) | 409 | 409 | 409 |

- **Reschedule** body: `{version, startsAt, durationMinutes?, mode?, meetingUrl?, location?, title?, allowOverlap?}`. In one transaction: a new
  SCHEDULED lesson copies `student`, `title`, `durationMinutes`, `mode`, `meetingUrl`, `location` and the `body_html` column (then the body's fields
  override), and the original becomes RESCHEDULED with `rescheduled_to_id` = the new ID. Response 201: the **new** lesson.
- **Links that block delete** (M3): a teacher note linked to the lesson, or another lesson whose `rescheduled_to_id` names it. M4/M5 add
  materials and homework to this rule.
- `body_html` (the tutor's plan, DEC-026) has **no API field in M3**: there is no HTML sanitiser in the backend yet, and the plan's content
  arrives with M4 templates (copied from a template), which adds the sanitiser, the field and its tests. M3 creates the column only.
- **Overlap warning** (FR-LES-02): on create, on a PATCH that changes time or duration, and on reschedule, any **other** SCHEDULED lesson (any
  student) whose `[startsAt, startsAt + duration)` intersects the new interval → 409 `LESSON_OVERLAP` with
  `overlaps: [{id, startsAt, durationMinutes, studentName}]` (at most 5, earliest first), unless the body has `allowOverlap: true`. It is a
  warning, not an invariant: two concurrent creates may both pass (accepted, no lock).
- Concurrency: optimistic `version` only; no lock spans an HTTP call or a sanitiser run.
- Audit: no lesson or note action is in the recorded list (security.md §8), so none is written in M3.
- Events: none published in M3 (no listener needs one; Today reads through `LessonsApi`).

## 5. Tutor API (lessons module unless noted; all `@Audience(TUTOR)`)

| Method | Path | Request | Response |
|---|---|---|---|
| GET | `/tutor/lessons?from=&to=&studentId=&status=` | §3 range; `studentId` optional; `status` repeatable, default all but RESCHEDULED | bounded array of `LessonSummary` ordered by `startsAt` |
| POST | `/tutor/lessons` | `{studentId, startsAt, durationMinutes, title?, mode, meetingUrl?, location?, allowOverlap?}` | 201 `LessonView` |
| GET | `/tutor/lessons/{id}` | | `LessonView` incl. `notes[]` (via `NotesApi.forLesson`) |
| PATCH | `/tutor/lessons/{id}` | `{version, …changed fields}` (§4 edit column) | 200 `LessonView` |
| DELETE | `/tutor/lessons/{id}?version=` | | 204 |
| POST | `/tutor/lessons/{id}/{complete\|absent\|cancel\|reopen\|reschedule}` | `{version}` (+ §4 bodies) | 200 `LessonView` (reschedule: 201, the new lesson) |
| POST | `/tutor/lessons/{id}/notes` | `{body, pinned?}` | 201 `NoteView` (lessons validates the lesson, calls `NotesApi.create`) |
| GET | `/tutor/students/{sid}/lessons?scope=upcoming\|history&page=&size=` | upcoming: bounded, next 30 days in the tutor's zone, ascending; history: paged, `startsAt < now` or not SCHEDULED, newest first, RESCHEDULED excluded | array / `PageResponse` of `StudentLessonRow` |
| GET | `/tutor/students/{sid}/notes?link=all\|lesson\|none&lessonId=&page=&size=` (notes) | pinned first, then `createdAt` desc | `PageResponse<NoteView>` |
| POST | `/tutor/students/{sid}/notes` (notes) | `{body, pinned?}` | 201 `NoteView` |
| PATCH / DELETE | `/tutor/notes/{id}` (notes) | `{version, body?, pinned?}` / `?version=` | 200 `NoteView` / 204 (hard delete) |

DTOs (tutor):
- `LessonSummary {id, studentId, studentName, startsAt, durationMinutes, title, mode, status}`.
- `LessonView` = `LessonSummary` + `{meetingUrl, location, cancelReason, attendanceNote, summaryForStudent, completedAt,
  statusChangedAt, rescheduledToId, rescheduledFromId, reopenableUntil (null when not reopenable), notes: NoteView[], version}`.
- `StudentLessonRow` = `LessonSummary` + `{summaryForStudent, noteExcerpt}` (`noteExcerpt`: the newest note linked to the lesson, first 140
  characters, tutor only).
- `NoteView {id, studentId, lessonId, body, pinned, createdAt, updatedAt, version}`.

A `studentId` naming an unknown or other-owner student → 404 (owner scope); an ARCHIVED student cannot get a **new** lesson (422
`INVALID_VALUE` on `studentId`); a PAUSED one can.

## 6. Student API (lessons module, `@Audience(STUDENT)`, `CurrentStudent` only, ADR-0016)

| Method | Path | Response |
|---|---|---|
| GET | `/student/lessons?scope=upcoming` | bounded array: own SCHEDULED lessons from now to 30 days ahead (student's zone), ascending |
| GET | `/student/lessons?scope=history&page=&size=` | `PageResponse`: own lessons that ended or are COMPLETED/STUDENT_ABSENT/CANCELLED, newest first |
| GET | `/student/lessons/{id}` | `StudentLessonResponse`, or 404 when not own **or** RESCHEDULED |

`StudentLessonResponse {id, startsAt, durationMinutes, title, mode, meetingUrl, location, status, summaryForStudent}`:
`summaryForStudent` only when COMPLETED (else null); **never** `body_html`, `cancelReason`, `attendanceNote`, notes, note IDs or other students'
data. RESCHEDULED lessons never appear (the student sees the new one). Join: the client shows **Join** for ONLINE lessons from 15 minutes
before the start until the end (FR-LES-07), on the client clock. This replaces the catalog's `?from=&to=` for students (api-catalog updated
by T-M3.1).

Isolation (security.md §4): policy-registry entries for every new handler (anonymous 401, other role 403, owner 200, B-on-A 404), the
isolation scan over the fixture world, and `SECRET-*` fixtures in a note body, `cancelReason` and `attendanceNote` that no
student response may contain (FR-NOTE AC "automated test scans every student endpoint").

## 7. Students list next lesson (T-M3.1 API, T-M3.5 UI; FR-STU-02, DEC-097 (5))

- `GET /tutor/students` rows gain `nextLesson: {id, startsAt} | null` from `lesson_next_v`.
- The `sort` allow-list gains `nextLesson` (nulls last, then `fullName` asc, then `id`), and **it becomes the default** when `sort` is absent.
  "Recently active" stays with T-M5.1/T-M7.7 (DEC-097 (5)).

## 8. Today v1 (T-M3.4; dashboard module, read-only)

`GET /tutor/dashboard/today` → `{date (LocalDate in the tutor's zone), timeZone, summary: {activeStudents, lessonsToday},
todayLessons: LessonSummary[] (SCHEDULED, COMPLETED, STUDENT_ABSENT and CANCELLED of the local day, by startsAt), upcoming: LessonSummary[]
(SCHEDULED, after today, next 7 days)}` through `LessonsApi` and `StudentsApi` (no cross-module SQL). The page shows: the greeting line with
the date, the text summary line ("{n} active students · {m} lessons today"; no KPI tiles, no charts), **Today's lessons** (time, student,
topic, Join for ONLINE, Open), **Upcoming**, and quick actions **Add student** and **Schedule lesson**. Sections of M5/M7 (Needs attention,
Review queue, Recent work, Wrap up, New assignment) are not rendered at all (no dead sections). p95 ≤ 500 ms is the NFR-PERF-01 target
measured in M8; T-M3.4 keeps it to a bounded number of queries (≤ 4) tested by a query-count assertion.

## 9. UI routes and flows (T-M3.3, T-M3.5)

- `/tutor/schedule?view=week|month&date=YYYY-MM-DD&student=:sid` (IA §5). Week: a list grouped by day (all widths; ≥ 1024 px two columns
  of days is **not** required: one list, DEC-023), previous/next/"This week", filter by student. Month: a grid of day cells with counts at
  ≥ 768 px, a list of days with counts below; a day opens the week view at that day.
- `/tutor/lessons/new?student=:sid` and `/tutor/lessons/:lid` (detail; edit in place on the detail page). F3 budget ≤ 5 steps
  (ux-flows F3): defaults per FR-LES-02 (the student's last duration or 60; the student's last meeting link; the date of the next same
  weekday as the student's last lesson at its time, else the next full hour today). The overlap 409 shows a warning listing the overlaps
  with **Schedule anyway** (resends with `allowOverlap: true`) and **Change time**.
- Transitions on the detail page: Complete, Mark absent, Cancel (optional reason), Reschedule (a form like create), Reopen (while
  `reopenableUntil`), Delete (only when allowed; confirm). Each shows its pending state and maps 409 `STALE_VERSION` to the existing
  reload-or-keep pattern (interaction-states).
- Workspace (T-M3.5): the tab bar appears (Overview · Lessons · Notes · Profile); Profile moves to `/profile`; the index becomes the Overview
  with **Next lesson** (Join, Open) and **Last lesson** (summary + its private-note excerpt) (IA §2). Header actions: **Schedule lesson**,
  **Add note** (Assign work: M5).
- Notes UI: a list (pinned first), add/edit inline, pin/unpin, delete with confirm; the body renders the Markdown subset (bold, italic,
  bulleted and numbered lists, links `http`/`https`/`mailto` only, with `rel="noopener noreferrer"`) through a small in-house renderer that
  builds React elements (no `dangerouslySetInnerHTML`, no new dependency; security.md §6). The same notes list shows on the lesson detail.
- Student (T-M3.5): `/student/lessons` (Upcoming, History with "Load more"), `/student/lessons/:lid`, and the Home **Next lesson** card.

## 10. Decisions and open points

Decided here (DEC-211): (1) the cluster and the task merge; (2) the M3 schema subset (§2); (3) the time contract (§3); (4) the overlap
warning as 409 + `allowOverlap`; (5) the transition table (§4) incl. delete links and the reschedule response; (6) `lesson_next_v` and the
default `nextLesson` sort (§7); (7) the student scopes replacing `?from=&to=` (§6); (8) Today v1 without M5/M7 sections (§8); (9) the in-house
Markdown renderer (§9); (10) notes hard delete.

Open (no default needed for M3): none blocking. OQ-13 (duplicate lesson) stays with T-M3.6.
