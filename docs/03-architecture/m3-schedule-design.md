# M3 design: schedule, lessons and private notes (cluster T-M3.1–T-M3.5, T-M3.7)

> Status: design for the first M3 cluster (DEC-211). One shared design so the six packets (T-M3.1, T-M3.2, T-M3.3, T-M3.4, T-M3.5, T-M3.7)
> build against one contract instead of each other's code. It refines, and never contradicts, `domain-model.md` §4.2 and §5,
> `data-model.md` (lessons, notes), `api-catalog.md`, `validation-rules.md` (lessons, notes) and `module-boundaries.md`. Where the code proves a
> rule here wrong, the implementer stops, reports an OQ, and the LC amends this file and the affected packets with a delta review (DEC-211 (4));
> the packets never silently diverge. Each packet updates the authoritative docs (api-catalog, data-model, validation-rules) in its own PR.

## 1. Scope of the cluster

| Packet | Outcome | Role | Tier | FRs |
|---|---|---|---|---|
| T-M3.1 | Lessons backend: schema, state machine, tutor and student lesson APIs, overlap warning, students-list next lesson, isolation; T-M2.39 (a) | BE | H | FR-LES-02..05, 07, 08 (API), FR-STU-02 (next lesson) |
| T-M3.2 | Notes backend: schema, notes API, lesson-linked notes (create, on the detail, excerpts, the note at scheduling, the delete rule), note isolation scan | BE | H | FR-NOTE-01..03 (API), FR-LES-02 (note), FR-LES-05, 08 (notes parts) |
| T-M3.3 | Schedule UI: week agenda, month overview, schedule/edit lesson (F3), lesson detail, transitions; T-M2.39 (d), (f) | FE | M | FR-LES-02..05 |
| T-M3.4 | Today v1: the composition endpoint and the page (today's lessons, upcoming, summary line, quick actions) | BE+FE | H | FR-DASH-01 (M3 part) |
| T-M3.5 | Student workspace tabs (Overview, Lessons, Notes, Profile), notes UI and Markdown renderer, students-list next lesson | FE | H | FR-LES-08, FR-NOTE-01..03 (UI), FR-STU-02 (UI) |
| T-M3.7 | Student Lessons pages and the Home "Next lesson" card; T-M2.39 (b), (e) | FE | M | FR-LES-07, FR-DASH-03 (M3 part) |

Order (linear, one implementer at a time, one checkout, DEC-094): T-M3.1 → T-M3.2 → T-M3.3 → T-M3.4 → T-M3.5 → T-M3.7. Each packet becomes
`ready` only when its dependency has merged (G0 "dependencies merged"). T-M3.6 (duplicate to next week, OQ-13) is outside this cluster.

Not in M3 (no field, no column, no UI): lesson templates and attached materials (M4), wrap-up and homework (M5), attention, review queue and
recent work on Today (M5/M7), notes linked to activities (M5), recurrence (P2), drag and drop (DEC-023), the `/student/home` composition
endpoint (M5: in M3 the Home card reads `/student/lessons?scope=upcoming`).

## 2. Schema (one Flyway migration per module, forward-only)

`lesson_session` (T-M3.1) and `teacher_note` (T-M3.2) as in data-model.md, **minus the columns whose targets do not exist yet** (added by the
milestone that creates the target, expand-only):

- `lesson_session`: without `source_template_id` (M4); no `lesson_session_material` table (M4); no `idempotency_record` (M5, T-M5.4).
- `teacher_note`: without `activity_id` and `student_activity_id` (M5).
- Added check constraints: `ck_lesson_session__mode_fields` (`mode = 'OFFLINE'` → `meeting_url IS NULL`; `mode = 'ONLINE'` → `location IS NULL`;
  the API keeps it true, §4 "Mode fields"), `ck_lesson_session__completed_at` (`completed_at IS NOT NULL` ⇔ `status = 'COMPLETED'`),
  `ck_lesson_session__rescheduled` (`status = 'RESCHEDULED'` ⇒ `rescheduled_to_id IS NOT NULL` at write time; the FK's `ON DELETE SET NULL`
  cannot happen because §4 forbids deleting a reschedule target), `ck_teacher_note__body` (`char_length(body) BETWEEN 1 AND 10000`).
- **Read-only view** `lesson_scheduled_v (student_id, lesson_id, starts_at, ends_at)` (T-M3.1): every SCHEDULED lesson with
  `ends_at = starts_at + duration_minutes * interval '1 minute'`. It holds **no time filter**: the `students` list query picks, per student, the
  row with the smallest `starts_at` whose `ends_at > :now`, with `:now` bound from the `Clock` bean (testable with a fixed clock). Owned by
  `lessons`; read by `students` (§7). This is the one exception DEC-211 (6) adds to data-model §1's "read-only views owned by progress and
  dashboard" (it amends DEC-024, PO-approved).

## 3. Time (lessons-learned L-12)

- The API carries instants: requests send ISO-8601 with an offset (`2026-12-15T09:00:00+07:00`), responses send UTC (`…Z`). Stored as
  `timestamptz`. Instants in bodies and in query parameters are **bound as strings** and parsed with `OffsetDateTime.parse`, so a value without
  an offset (or unparsable) → 422 `VALIDATION_FAILED` with code `INVALID_FORMAT` on that field (not Jackson's 400 `MALFORMED_REQUEST`).
- The tutor enters wall-clock times in the **account's** time zone (`/auth/session` `timeZone`, T-M2.6), never the browser's: the client
  converts through `web/src/lib/time` (Intl, zone-aware). A wall time that does not exist (DST gap) is moved forward to the next valid minute by
  that helper; an ambiguous one takes the earlier offset (unit-tested in T-M3.3).
- Server-side day boundaries exist only on Today (T-M3.4): the tutor's local day and the next 7 days, computed in the account zone through a new
  `AccountApi.timeZoneOf(UUID userId)` (identity, added by T-M3.4; the stored `ZoneId`, default `Asia/Ho_Chi_Minh`). The "30 days" of the
  upcoming lists (§5, §6) is the instant range `[now, now + 30 days)`; no zone is needed.
- Range queries are half-open `[from, to)`: a missing bound → 422 code `REQUIRED`; `to ≤ from` or a span over 62 days → 422 code
  `INVALID_VALUE`; a bound more than 10 years from now → `INVALID_VALUE` on that bound (as built T-M3.1, SEC S4-3);
  `errors[].field` = `from`|`to` (api-conventions §4/§5). The week and month views ask for their visible range in the account zone.
- Validation (validation-rules "lessons"): a **new or moved** lesson's `startsAt` within one year before or after now.

## 4. Lesson state machine (domain-model §4.2, as API rules)

Every command sends the aggregate's `version`; a stale one → 409 `STALE_VERSION`. Refusals of an illegal transition → 409
`INVALID_STATE_TRANSITION` (existing code) with `detail` naming the state. `status_changed_at` is set on every transition.

Field groups: **schedule fields** = `startsAt`, `durationMinutes`, `mode`, `meetingUrl`, `location`; **record fields** = `title`,
`summaryForStudent`, `attendanceNote`.

| From \ action | complete | absent | cancel | reopen | reschedule | edit (PATCH) | delete |
|---|---|---|---|---|---|---|---|
| SCHEDULED | COMPLETED, `completed_at = now` (also before the start) | STUDENT_ABSENT | CANCELLED (`cancelReason` 0–500, optional) | 409 | RESCHEDULED + new SCHEDULED | 200, both groups | 204 if no links, else 409 `IN_USE` |
| COMPLETED | 409 | 409 | 409 | SCHEDULED within 7 days of `status_changed_at` (clears `completed_at`), else 409 | 409 | 200 for record fields; a schedule field → 409 | 409 |
| STUDENT_ABSENT | 409 | 409 | 409 | SCHEDULED within 7 days, else 409 | 409 | same as COMPLETED | 409 |
| CANCELLED | 409 | 409 | 409 | SCHEDULED within 7 days (clears `cancel_reason`), else 409 | 409 | same as COMPLETED | 409 |
| RESCHEDULED | 409 | 409 | 409 | 409 (terminal) | 409 | 409 | 409 |

- **Reschedule** body: `{version, startsAt, durationMinutes?, mode?, meetingUrl?, location?, title?, allowOverlap?}`. In one transaction: a new
  SCHEDULED lesson copies `student`, `title`, `durationMinutes`, `mode`, `meetingUrl`, `location` and the `body_html` column (then the body's fields
  override), and the original becomes RESCHEDULED with `rescheduled_to_id` = the new ID. Response **201: the new lesson** (`LessonView`).
- **Reopen** body: `{version, allowOverlap?}`; it runs the overlap check (below) because the slot may have been reused.
- **Archived student:** create, reschedule and reopen for an ARCHIVED student are refused (create: 422 `INVALID_VALUE` on `studentId`;
  reschedule and reopen: 409 `INVALID_STATE_TRANSITION`, `detail` "student archived"). Archiving touches no lesson: future SCHEDULED lessons stay
  until the tutor cancels them. A PAUSED student is treated like ACTIVE.
- **Mode fields:** a body whose `meetingUrl` is set with `mode = OFFLINE`, or `location` with `mode = ONLINE` (after merging with the stored
  values) → 422 `INVALID_VALUE` on the mismatched field; a PATCH or reschedule that changes `mode` clears the other mode's stored field. The DB
  check of §2 can then never fire from the API.
- **Links that block delete** (M3): a teacher note linked to the lesson (T-M3.2, through `NotesApi.countForLesson`), or another lesson whose
  `rescheduled_to_id` names it (T-M3.1). → 409 `IN_USE` (the existing code, api-conventions §5). M4/M5 add materials and homework.
  `LessonView.deletable` tells the client whether Delete is offered.
- `body_html` (the tutor's plan, DEC-026) has **no API field in M3**: there is no HTML sanitiser in the backend yet, and the plan's content
  arrives with M4 templates (copied from a template), which adds the sanitiser, the field and its tests. M3 creates the column only.
- **Overlap warning** (FR-LES-02): on create, on a PATCH that changes `startsAt` or `durationMinutes`, on reschedule and on reopen, any
  SCHEDULED lesson (any student) **other than the lesson itself and, on reschedule, the original** whose `[startsAt, startsAt + duration)`
  intersects the new interval → 409 `LESSON_OVERLAP` with `overlaps: [{id, startsAt, durationMinutes, studentName}]` (a problem extension
  member, at most 5, earliest first), unless the body has `allowOverlap: true`. It is a warning, not an invariant: two concurrent creates may both
  pass (accepted, no lock).
- Concurrency: optimistic `version` only; no lock spans an HTTP call.
- Audit: no lesson or note action is in the recorded list (security.md §8), so none is written in M3.
- Events: none published in M3 (no listener needs one; Today reads through `LessonsApi`).

## 5. Tutor API (lessons module unless noted; all `@Audience(TUTOR)`)

| Method | Path | Request | Response | Packet |
|---|---|---|---|---|
| GET | `/tutor/lessons?from=&to=&studentId=&status=` | §3 range; `studentId` optional; `status` repeatable, default all but RESCHEDULED | bounded array of `LessonRow` ordered by `startsAt` | T-M3.1 |
| POST | `/tutor/lessons` | `{studentId, startsAt, durationMinutes, title?, mode, meetingUrl?, location?, allowOverlap?}`; `note?` (1–10,000) from T-M3.2 | 201 `LessonView` | T-M3.1 (+ `note` T-M3.2) |
| GET | `/tutor/lessons/{id}` | | `LessonView` (`notes[]` from T-M3.2, via `NotesApi.forLesson`) | T-M3.1 |
| PATCH | `/tutor/lessons/{id}` | `{version, …changed fields}` (§4 edit column; `studentId` → 422 `INVALID_VALUE`) | 200 `LessonView` | T-M3.1 |
| DELETE | `/tutor/lessons/{id}?version=` | | 204 | T-M3.1 |
| POST | `/tutor/lessons/{id}/{complete\|absent\|cancel\|reopen\|reschedule}` | `{version}` (+ §4 bodies) | 200 `LessonView` (reschedule: 201, the new lesson) | T-M3.1 |
| GET | `/tutor/students/{sid}/lessons?scope=upcoming` | | bounded array of `StudentLessonRow`: §5.1 upcoming, ascending | T-M3.1 |
| GET | `/tutor/students/{sid}/lessons?scope=history&page=&size=` | | `PageResponse<StudentLessonRow>`: §5.1 history, `startsAt` desc | T-M3.1 (`noteExcerpt` T-M3.2) |
| POST | `/tutor/lessons/{id}/notes` | `{body, pinned?}` | 201 `NoteView` (lessons validates the lesson, calls `NotesApi.create`) | T-M3.2 |
| GET | `/tutor/students/{sid}/notes?link=all\|lesson\|none&lessonId=&page=&size=` (notes) | pinned first, then `createdAt` desc; `lessonId` of an unknown or other student's lesson → an empty page (`notes` cannot call `lessons`) | `PageResponse<NoteView>` | T-M3.2 |
| POST | `/tutor/students/{sid}/notes` (notes) | `{body, pinned?}` | 201 `NoteView` | T-M3.2 |
| PATCH / DELETE | `/tutor/notes/{id}` (notes) | `{version, body?, pinned?}` / `?version=` | 200 `NoteView` / 204 (hard delete) | T-M3.2 |

### 5.1 Upcoming and history (one rule for tutor and student lists)

`scope` is required on both the tutor and the student endpoint: missing → 422 `REQUIRED`, another value → 422 `INVALID_VALUE` (field `scope`).

With `end = startsAt + duration`:
- **Upcoming** = SCHEDULED ∧ `end > now` ∧ `startsAt < now + 30 days`, ascending. A lesson in progress stays upcoming until its end, so Join
  works until the end (FR-LES-07).
- **History** = not RESCHEDULED ∧ (status ≠ SCHEDULED ∨ `end ≤ now`), `startsAt` desc, then `id`.
- Every lesson that has started or starts within 30 days is in exactly one list; a SCHEDULED lesson further out is in neither (the schedule shows it).
- **Last lesson** (Overview, F3 defaults) = the first history row with `startsAt < now` (a CANCELLED lesson next week tops the history but is
  skipped). The client reads it from history page 1 (`size=20`); if page 1 has no such row, the card shows its empty line
  (`shortcut: page 1 only; upgrade to a server-side "last" query if a tutor reports it`).

DTOs (tutor):
- `LessonRow {id, studentId, studentName, startsAt, durationMinutes, title, mode, meetingUrl, location, status}`.
- `LessonView` = `LessonRow` + `{cancelReason, attendanceNote, summaryForStudent, completedAt, statusChangedAt, rescheduledToId,
  rescheduledFromId, reopenableUntil (null when not reopenable), deletable, notes: NoteView[] (empty until T-M3.2), version}`.
- `StudentLessonRow` = `LessonRow` + `{summaryForStudent, noteExcerpt}` (`noteExcerpt`: the newest note linked to the lesson, first 140
  characters, tutor only; null until T-M3.2, which fills it with one batch call `NotesApi.latestExcerpts(lessonIds)`).
- `NoteView {id, studentId, lessonId, body, pinned, createdAt, updatedAt, version}`.
- Names: `studentName` comes from `StudentDirectory.namesOf(ids)` (one batch call; no cross-module join).

A `studentId` naming an unknown or other-owner student → 404 (owner scope); an ARCHIVED student cannot get a **new** lesson (§4).

## 6. Student API (lessons module, `@Audience(STUDENT)`, `CurrentStudent` only, ADR-0016; T-M3.1)

| Method | Path | Response |
|---|---|---|
| GET | `/student/lessons?scope=upcoming` | bounded array of `StudentLessonResponse`: own §5.1 upcoming, ascending |
| GET | `/student/lessons?scope=history&page=&size=` | `PageResponse<StudentLessonResponse>`: own §5.1 history, newest first |
| GET | `/student/lessons/{id}` | `StudentLessonResponse`, or 404 when not own **or** RESCHEDULED |

`StudentLessonResponse {id, startsAt, durationMinutes, title, mode, meetingUrl, location, status, summaryForStudent}`:
`summaryForStudent` only when COMPLETED (else null); **never** `body_html`, `cancelReason`, `attendanceNote`, notes, note IDs or other students'
data. RESCHEDULED lessons never appear (the student sees the new one). Join: the client shows **Join** for ONLINE lessons from 15 minutes
before the start until the end (FR-LES-07), on the client clock. This replaces the catalog's `?from=&to=` for students (api-catalog updated
by T-M3.1).

Isolation (security.md §4): policy-registry entries for every new handler (anonymous 401, other role 403, owner 200, B-on-A 404), the
isolation scan over the fixture world, and `SECRET-*` fixtures that no student response may contain: `cancelReason` and `attendanceNote`
(T-M3.1), a note body **and the note IDs of student A's own notes** (T-M3.2; FR-NOTE AC "scans every student endpoint for note bodies and IDs").

## 7. Students list next lesson (T-M3.1 API, T-M3.5 UI; FR-STU-02, DEC-097 (5))

- `GET /tutor/students` rows gain `nextLesson: {id, startsAt} | null` (§2: from `lesson_scheduled_v` with `:now`).
- The `sort` allow-list gains `nextLesson` (`nextLesson` or `nextLesson,asc` only; `,desc` → 422 on `sort`): nulls last, then `fullName` asc,
  then `id`; **it becomes the default** when `sort` is absent. "Recently active" stays with T-M5.1/T-M7.7 (DEC-097 (5)).
- Web URL values (T-M3.5): no `sort` param = next lesson (sends `nextLesson`), `sort=name` (sends `fullName,asc`), `sort=newest` (sends
  `createdAt,desc`); an unknown value falls back to the default.

## 8. Today v1 (T-M3.4; dashboard module, read-only)

`GET /tutor/dashboard/today` → `{date (LocalDate in the tutor's zone), timeZone, summary: {activeStudents, lessonsToday},
todayLessons: LessonRow[] (SCHEDULED, COMPLETED, STUDENT_ABSENT and CANCELLED of the local day, by startsAt), upcoming: LessonRow[]
(SCHEDULED, from the next local midnight for 7 local days)}` through `LessonsApi.inRange(from, to, statuses)`, `StudentDirectory.countActive()`
and `AccountApi.timeZoneOf` (no cross-module SQL). `lessonsToday` counts the day's SCHEDULED, COMPLETED and STUDENT_ABSENT lessons (not
CANCELLED). The page shows: the greeting line with the date, the text summary line ("{n} active students · {m} lessons today"; no KPI tiles,
no charts), **Today's lessons** (time, student, topic, Join for ONLINE, Open), **Upcoming**, and quick actions **Add student** and **Schedule
lesson**. Sections of M5/M7 (Needs attention, Review queue, Recent work, Wrap up, New assignment) are not rendered at all (no dead sections).
p95 ≤ 500 ms is the NFR-PERF-01 target measured in M8. T-M3.4 bounds the queries: the SQL statements the handler issues (counted with
Hibernate statistics or a datasource proxy around the controller call, excluding the session and security filters) are the **same number with
1 and with 50 lessons** and at most 6.

## 9. UI routes and flows (T-M3.3, T-M3.5, T-M3.7)

- `/tutor/schedule?view=week|month&date=YYYY-MM-DD&student=:sid` (IA §5). Week: a list grouped by day (one list at every width, DEC-023),
  previous/next/"This week", filter by student. Month: a grid of day cells with counts at ≥ 768 px, a list of days with counts below; a day
  opens the week view at that day. Counts include every status except RESCHEDULED and CANCELLED.
- `/tutor/lessons/new?student=:sid` and `/tutor/lessons/:lid` (detail; edit in place on the detail page). F3 budget ≤ 5 steps
  (ux-flows F3). Defaults per FR-LES-02 from the student's **last lesson** (§5.1, `scope=history`): its duration (else 60), its mode and meeting
  link or location, the date of the next same weekday at its local time (else the next full hour today). An optional **private note** field
  (T-M3.3, sent as `note`; empty adds no step). The overlap 409 shows a warning listing the overlaps with **Schedule anyway** (resends with
  `allowOverlap: true`) and **Change time**.
- Transitions on the detail page: Complete, Mark absent, Cancel (optional reason), Reschedule (a form like create), Reopen (while
  `reopenableUntil`), Delete (only when `deletable`; confirm). Each shows its pending state and maps 409 `STALE_VERSION` to the existing
  reload-or-keep pattern (interaction-states).
- Workspace (T-M3.5): the tab bar appears (Overview · Lessons · Notes · Profile); Profile moves to `/profile`; the index becomes the Overview
  with **Next lesson** (Join, Open; the first item of `scope=upcoming`) and **Last lesson** (§5.1; summary + its private-note excerpt) (IA §2).
  Header: the next lesson with Join (same source), **Schedule lesson**, **Add note** (Assign work: M5).
- Notes UI (T-M3.5): a list (pinned first), add/edit inline, pin/unpin, delete with confirm; the body renders the Markdown subset (bold,
  italic, bulleted and numbered lists, links `http`/`https`/`mailto` only, with `rel="noopener noreferrer"`) through a small in-house renderer
  that builds React elements (no `dangerouslySetInnerHTML`, no new dependency; security.md §6). The same notes list shows on the lesson detail.
- Student (T-M3.7): `/student/lessons` (Upcoming, History with "Load more"), `/student/lessons/:lid`, and the Home **Next lesson** card (the
  first item of `/student/lessons?scope=upcoming`; `/student/home` stays M5).

## 10. Decisions and open points

The decisions are DEC-211 (1)–(13), in the same numbering: (1) cluster, split and order (§1); (2) schema subset (§2); (3) time contract (§3);
(4) gates unchanged; (5) overlap warning (§4); (6) `lesson_scheduled_v` and the default `nextLesson` sort (§2, §7; amends DEC-024);
(7) student scopes and the upcoming/history rule (§5.1, §6); (8) Today v1 without M5/M7 sections (§8); (9) the in-house Markdown renderer and
notes hard delete (§9); (10) no `body_html` API field in M3 (§4); (11) the transition table (§4: edit groups, reschedule 201, reopen overlap,
archived students, mode fields, delete links → `IN_USE`); (12) the kept-assertion changes the packets name; (13) the M2 G5 demo stays pending.

Open (no default needed for M3): none blocking. OQ-13 (duplicate lesson) stays with T-M3.6.
