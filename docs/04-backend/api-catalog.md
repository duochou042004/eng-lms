# API Catalogue (MVP design)

> Design-level list. The authoritative contract is `api/openapi.json` once generated. Each packet that adds endpoints updates this file.
> Prefix `/api/v1` omitted. **M** = milestone. Audience: T = tutor, S = student, P = public, A = any authenticated.
> `/auth/**` is open at the URL gate and each handler decides (security.md §4); there is no registration route (`/auth/register` → 404, FR-AUTH-01).
> Every handler carries `@Audience` (the column "Aud") and a policy-registry entry (security.md §4). Registered since T-M2.2: the four auth endpoints and `GET /meta`;
> since T-M2.3 the eight live "tutor: students" endpoints below (all `@Audience(TUTOR)`); since T-M2.9 the six guardian and learning-profile endpoints (also `@Audience(TUTOR)`); since T-M2.35 `GET` / `PATCH /tutor/settings` (`@Audience(TUTOR)`);
> since T-M3.1 the eleven "tutor: lessons" handlers (`@Audience(TUTOR)`) and the two "student: lessons" handlers (`@Audience(STUDENT)`). Lesson paths name the lesson `{lid}`.

## auth, meta (identity, settings)

| Method | Path | Aud | Purpose | FR | M |
|---|---|---|---|---|---|
| GET | `/meta` | P | `{name, version, locales, displayName}`: `name`, `version`, `locales` from `englms.meta.*` config, locales `["vi","en"]` (DEC-039); `displayName` is the workspace store's effective name (the stored one, else `englms.meta.display-name`; T-M2.35), one primary-key read per call, a database failure is a 500 without detail. `HEAD` is public too. **Live** (T-M1.2, `api/openapi.json`) | — | M1 |
| GET | `/auth/session` | P | `{userId, username, role, displayName, locale, timeZone, mustChangePassword}` or 401 (`UNAUTHENTICATED` without a session cookie, `SESSION_EXPIRED` when the cookie names no live session). Also primes the `XSRF-TOKEN` cookie, for anonymous callers too. Passes the must-change gate. **Live** (T-M2.1) | FR-AUTH-03 | M2 |
| POST | `/auth/login` | P | `{username, password, rememberMe}` → 200 with the session body; rotates the session ID; `rememberMe` sets the 30-day `ENGLMS_REMEMBER_ME` cookie. One generic 401 `UNAUTHENTICATED` for every credential failure (also while locked, DEC-089 (6)); a body with a wrong JSON type (e.g. a numeric `password`, a non-boolean `rememberMe`) is 400 `MALFORMED_REQUEST` before the throttle and the credential check (T-M2.33, DEC-200); 429 `RATE_LIMITED` + `Retry-After` past the per-IP throttle; no redirect target (T18). CSRF required. **Live** (T-M2.1) | FR-AUTH-03 | M2 |
| POST | `/auth/logout` | P | 204; ends this session and this device's remember-me token, expires both cookies; idempotent for anonymous callers. CSRF required; passes the must-change gate. **Live** (T-M2.1) | FR-AUTH-04 | M2 |
| POST | `/auth/password` | A (handler: 401 otherwise) | `{currentPassword, newPassword}` → 204; rotates the session ID, ends every other session and remember-me token. 422 `VALIDATION_FAILED` with `errors[]` field codes (`CURRENT_PASSWORD_INCORRECT`, `PASSWORD_TOO_SHORT`, `PASSWORD_TOO_LONG`, `PASSWORD_TOO_COMMON`, `PASSWORD_EQUALS_USERNAME`, `PASSWORD_UNCHANGED`). CSRF required; passes the must-change gate. **Live** (T-M2.1) | FR-AUTH-05, 06 | M2 |
| PATCH | `/auth/preferences` | A (handler: 401 otherwise) | `{locale?, timeZone?, displayName?}`, absent = unchanged (validation-rules "account"); at least one property, else 422 `REQUIRED` on `locale`; a student's `displayName` → 422 `INVALID_VALUE`. 200 with the `/auth/session` body. CSRF required; behind the must-change gate (403 `PASSWORD_CHANGE_REQUIRED`). No `version`: last write wins per property (DEC-190, api-conventions §6). No event, no audit entry. **Live** (T-M2.6) | FR-SET-02 | M2 |

## tutor: students, goals, plans

| Method | Path | Purpose | FR | M |
|---|---|---|---|---|
| GET | `/tutor/students` | List, search, filter, sort. `q` (accent- and case-insensitive substring of the full name, username, email, phone or a handle value; `%`, `_`, `\` match literally), `status` (repeatable: `ACTIVE`, `PAUSED`, `ARCHIVED`; default `ACTIVE`+`PAUSED`), `page`, `size` (≤ 100), `sort` = `nextLesson` (**the default** since T-M3.1; `nextLesson` or `nextLesson,asc` only, `,desc` → 422: nulls last, then `fullName` asc), `fullName` or `createdAt` with `,asc`/`,desc`; `id` breaks ties. Rows `{id, fullName, username, status, email, phone, createdAt, nextLesson}` in the page envelope (api-conventions §4); `nextLesson` = `{id, startsAt}` of the earliest SCHEDULED lesson whose end is after now (the `Clock`), or `null` (T-M3.1, from lessons' view `lesson_scheduled_v`, one query with the page). Unknown `status`/`sort` or out-of-range `page`/`size` → 422 naming the field. The "recently active" sort and the other row signals: T-M5.1, T-M7.7 (DEC-097 (5)). **Live** (T-M2.3; next lesson T-M3.1) | FR-STU-02 | M2 |
| POST | `/tutor/students` | Create student + account: `{fullName, username, password?, email?, phone?, contactHandles?: [{label, value}], note?}`. Without `password` the server generates one (≥ 14 characters, DEC-097 (2)/DEC-098); a supplied one must pass the policy (422 `password` field codes). The account is `STUDENT`, `mustChangePassword=true`, temporary password valid 7 days (A-021). `201` + `Location` with `{student: <student DTO>, credentials: {username, temporaryPassword, expiresAt}}`: the credentials appear **only** here. 409 `USERNAME_TAKEN` (`errors[0].field = "username"`, also when two creates race); 422 field codes. Optional `guardians: [{name, relationship?, phone?, email?, notes?}]` (≤ 10; same rules as `POST …/guardians`, field paths `guardians[i].name`; created in the same transaction, so an invalid one leaves no account, student or guardian; the response does not embed them, T-M2.9); the first goal (FR-GOAL-02): T-M7.1 (DEC-102). `Idempotency-Key` (api-conventions §6): not built yet. **Live** (T-M2.3) | FR-STU-01 | M2 |
| GET | `/tutor/usernames/suggestion?fullName=` | `{username}`: the full name lowercased without accents and other characters (≤ 36), `student` when shorter than 3, then the first free of `base`, `base2`, … **Live** (T-M2.3) | FR-STU-01 | M2 |
| GET | `/tutor/usernames/availability?username=` | `{username, available, reason}` with `reason` `INVALID`, `TAKEN` or `null`. **Live** (T-M2.3) | FR-STU-01 | M2 |
| GET / PATCH | `/tutor/students/{sid}` | Profile and contacts. `GET` → the student DTO `{id, fullName, username, status, email, phone, contactHandles, note, createdAt, updatedAt, version}`. `PATCH` `{version, fullName?, username?, email?, phone?, contactHandles?, note?}`: absent = unchanged, `null` clears (not `fullName`/`username`); stale `version` → 409 `STALE_VERSION`; a username change keeps the student's sessions (409 `USERNAME_TAKEN`; audit `USERNAME_CHANGED`) and bumps `version` like any other change (DEC-187; a PATCH that changes nothing keeps it). Unknown `sid` → 404. Guardians: the rows below (T-M2.9). **Live** (T-M2.3) | FR-STU-03 | M2 |
| GET / PUT | `/tutor/students/{sid}/learning-profile` | Tutor-private learning profile (A-008; `@TutorPrivate` types, never in a student DTO). `GET` (**addition**, T-M2.9: the profile screen of T-M2.14 needs a read (T-M2.5 split, DEC-120)) → `{currentLevel, learningNotes, strengths, weaknesses, customFields: [{label, value}], updatedAt, version}`; a student never edited answers the empty profile (`null`s, empty lists, `updatedAt` and `version` `null`). `PUT` takes the full object plus `version`, every absent value cleared: `version` `null` (or absent) creates the profile, 409 `STALE_VERSION` if one exists already (another tab or request); a number must match (else 409). Strengths/weaknesses deduplicated case-insensitively. 200 with the new state; 422 field codes (validation-rules); unknown `sid` → 404; any student status. **Live** (T-M2.9) | FR-STU-04 | M2 |
| GET / POST | `/tutor/students/{sid}/guardians` | `GET` (**addition**, T-M2.9: the profile screen needs a read) → the guardians in insertion order `[{id, name, relationship, phone, email, notes, version}]`. `POST` `{name, relationship?, phone?, email?, notes?}` → 201 + `Location: /api/v1/tutor/guardians/{gid}` with the guardian; at most 10 per student (an 11th → 422 `TOO_MANY` on `guardians`; concurrent appends are serialised by a lock on the student row). Contact values only: no account, login or notification (A-005). Unknown `sid` → 404; any student status. **Live** (T-M2.9) | FR-STU-03 | M2 |
| PATCH / DELETE | `/tutor/guardians/{gid}` | `PATCH` `{version, name?, relationship?, phone?, email?, notes?}`: absent = unchanged, `null` clears (not `name`); stale → 409 `STALE_VERSION` → 200 with the guardian. `DELETE` → 204 (positions are not compacted). Unknown `gid` → 404. **Live** (T-M2.9) | FR-STU-03 | M2 |
| POST | `/tutor/students/{sid}/status` | `{status, version}` → the student DTO. `ACTIVE ⇄ PAUSED`, `ACTIVE\|PAUSED → ARCHIVED` (disables the account: every session and remember-me token ends, sign-in answers the generic 401), `ARCHIVED → ACTIVE` (re-enables; `mustChangePassword` unchanged); others → 409 `INVALID_STATE_TRANSITION`; stale → 409 `STALE_VERSION`; audit `STUDENT_STATUS_CHANGED {from, to}`. **Live** (T-M2.3) | FR-STU-05 | M2 |
| POST | `/tutor/students/{sid}/password-reset` | New temporary password (once): `200 {username, temporaryPassword, expiresAt}`; must change, 7-day expiry, lockout cleared, all sessions and remember-me tokens ended; audit `PASSWORD_RESET_BY_TUTOR` (actor = tutor). An `ARCHIVED` student → 409 `INVALID_STATE_TRANSITION`. **Live** (T-M2.3) | FR-AUTH-07 | M2 |
| GET | `/tutor/students/{sid}/overview` | Workspace header + overview composition | FR-STU-06 | M2+ |
| GET / POST | `/tutor/metrics` · PATCH `/tutor/metrics/{id}` · POST `/tutor/metrics/{id}/archive` | Metric definitions | FR-GOAL-01 | M7 |
| GET / POST | `/tutor/students/{sid}/goals` · PATCH/DELETE `/tutor/goals/{id}` · PUT `/tutor/students/{sid}/goals/order` | Goals | FR-GOAL-02 | M7 |
| GET / POST | `/tutor/students/{sid}/observations` · PATCH/DELETE `/tutor/observations/{id}` | Observations | FR-GOAL-03 | M7 |
| GET / POST | `/tutor/students/{sid}/plans` · GET/PATCH/DELETE `/tutor/plans/{pid}` · POST `/tutor/plans/{pid}/status` | Plans | FR-PLAN-01, 04 | M7 |
| POST | `/tutor/plans/{pid}/phases` · PATCH/DELETE `/tutor/phases/{id}` · PUT `/tutor/plans/{pid}/phases/order` | Phases | FR-PLAN-02 | M7 |
| POST | `/tutor/phases/{id}/items` · PATCH/DELETE `/tutor/plan-items/{id}` · PUT `/tutor/phases/{id}/items/order` · POST `/tutor/plan-items/{id}/move` | Items | FR-PLAN-03 | M7 |

## tutor: library, files, lessons, notes

| Method | Path | Purpose | FR | M |
|---|---|---|---|---|
| GET | `/tutor/library/folders` | Whole tree (bounded) | FR-LIB-01 | M4 |
| POST · PATCH · DELETE | `/tutor/library/folders[/{id}]` · POST `/…/{id}/move` · PUT `/…/{id}/children/order` | Folder operations | FR-LIB-01 | M4 |
| GET / POST | `/tutor/materials` · GET/PATCH/DELETE `/tutor/materials/{id}` · POST `/…/{id}/archive` `/unarchive` | Materials | FR-LIB-02, 03 | M4 |
| POST / DELETE | `/tutor/materials/{id}/shares` (`{studentIds, note}`) · `/tutor/materials/{id}/shares/{sid}` | Sharing | FR-LIB-04 | M4 |
| GET | `/tutor/students/{sid}/materials` | What a student can see | FR-LIB-05 | M4 |
| GET | `/tutor/tags?scope=material\|question\|activity\|lesson-template&prefix=` | Tag suggestions | FR-LIB-06 | M4 |
| POST | `/tutor/files` (multipart; `purpose`) | Upload | FR-FILE-01 | M4 |
| GET | `/tutor/files/{id}` · `/tutor/files/{id}/content` | Metadata · stream (Range) | FR-FILE-02 | M4 |
| GET | `/tutor/storage/usage` | Usage | FR-FILE-04 | M4 |
| GET / POST | `/tutor/lesson-templates` · GET/PATCH/DELETE `/…/{id}` · archive | Lesson templates | FR-LES-01 | M4 |
| GET | `/tutor/lessons?from=&to=&studentId=&status=` | Schedule range (m3-schedule-design §3): `from`, `to` instants **with an offset** (a `+` must be sent as `%2B`), half-open `[from, to)` on `startsAt`; a missing bound → 422 `REQUIRED`, an offset-less or unparsable one `INVALID_FORMAT`, `to ≤ from` or more than 62 days → `INVALID_VALUE` on `to`; a bound more than 10 years from now → `INVALID_VALUE` on that bound; `studentId` optional (unknown → 404); `status` repeatable (unknown → 422 `INVALID_VALUE`), default every status but `RESCHEDULED`. 200: an array of `LessonRow {id, studentId, studentName, startsAt, durationMinutes, title, mode, meetingUrl, location, status}` by `startsAt`, then `id`; instants in UTC. **Live** (T-M3.1) | FR-LES-04 | M3 |
| POST | `/tutor/lessons` | Schedule a lesson: `{studentId, startsAt, durationMinutes, title?, mode, meetingUrl?, location?, allowOverlap?}` (validation-rules "lessons"; `note` arrives with T-M3.2). 201 + `Location` with `LessonView` (SCHEDULED, `version` 0). Unknown `studentId` → 404; an ARCHIVED student → 422 `INVALID_VALUE` on `studentId` (PAUSED is like ACTIVE). Another SCHEDULED lesson (any student) intersecting `[startsAt, startsAt + duration)` → 409 `LESSON_OVERLAP` with `overlaps: [{id, startsAt, durationMinutes, studentName}]` (≤ 5, earliest first) unless `allowOverlap: true` (a warning, no lock). No idempotency in M3; no audit entry. **Live** (T-M3.1) | FR-LES-02 | M3 |
| GET / PATCH / DELETE | `/tutor/lessons/{lid}` | `GET` → `LessonView` = `LessonRow` + `{cancelReason, attendanceNote, summaryForStudent, completedAt, statusChangedAt, rescheduledToId, rescheduledFromId, reopenableUntil, deletable, notes, version}` (`notes` `[]` until T-M3.2; `reopenableUntil` `null` when not reopenable now, also for an ARCHIVED student; `cancelReason`, `attendanceNote` tutor-private). `PATCH` `{version, …}`: absent = unchanged, `null` clears (not `startsAt`, `durationMinutes`, `mode`: `REQUIRED`); schedule fields (`startsAt`, `durationMinutes`, `mode`, `meetingUrl`, `location`) only while SCHEDULED (else 409 `INVALID_STATE_TRANSITION`), record fields (`title`, `summaryForStudent`, `attendanceNote`) in every state but RESCHEDULED; a changed `mode` clears the other mode's field; `studentId` → 422 `INVALID_VALUE`; a changed `startsAt`/`durationMinutes` runs the overlap check (`allowOverlap`). `DELETE ?version=`: a SCHEDULED lesson only (else 409 `INVALID_STATE_TRANSITION`), 409 `IN_USE` when another lesson was rescheduled into it; 204. Stale `version` → 409 `STALE_VERSION`. **Live** (T-M3.1) | FR-LES-05 | M3 |
| POST | `/tutor/lessons/{lid}/{complete\|absent\|cancel\|reopen\|reschedule}` | Transitions (m3-schedule-design §4 table): body `{version}`; `cancel` + `cancelReason?` (0–500); `reopen` + `allowOverlap?` (COMPLETED, STUDENT_ABSENT, CANCELLED → SCHEDULED within 7 days of `statusChangedAt`, clears `completedAt` and `cancelReason`, runs the overlap check); `reschedule` `{version, startsAt, durationMinutes?, mode?, meetingUrl?, location?, title?, allowOverlap?}` → **201** with the new SCHEDULED lesson (copies the student, title, duration, mode fields and plan, then the body's fields; the original becomes RESCHEDULED with `rescheduledToId`; the overlap check ignores the original). Others 200 `LessonView`. A refused cell → 409 `INVALID_STATE_TRANSITION` (`detail` names the state); reschedule or reopen of an ARCHIVED student's lesson → 409 `INVALID_STATE_TRANSITION`, `detail` "student archived". **Live** (T-M3.1) | FR-LES-03 | M3 |
| POST | `/tutor/lessons/{id}/materials` · DELETE `/…/materials/{mid}` | Attach materials | FR-LES-05 | M4 |
| POST | `/tutor/lessons/{id}/notes` | Note linked to a lesson | FR-NOTE-01 | M3 |
| POST | `/tutor/lessons/{id}/wrap-up` | **Composite after-lesson command** (Idempotency-Key) | FR-LES-06 | M5 |
| GET | `/tutor/students/{sid}/lessons?scope=upcoming\|history&page=&size=` | A student's lessons (m3-schedule-design §5.1, `end = startsAt + duration`): `scope=upcoming` → an array of `StudentLessonRow` (`LessonRow` + `{summaryForStudent, noteExcerpt}`; `noteExcerpt` `null` until T-M3.2): SCHEDULED, `end > now`, `startsAt < now + 30 days`, ascending (a lesson in progress stays until its end); `scope=history` → a page (`size` default 20, ≤ 100): not RESCHEDULED and (closed or `end ≤ now`), `startsAt` desc, then `id`. `scope` missing → 422 `REQUIRED`, another value → `INVALID_VALUE`; unknown `sid` → 404. **Live** (T-M3.1) | FR-LES-08 | M3 |
| GET / POST | `/tutor/students/{sid}/notes` · PATCH/DELETE `/tutor/notes/{id}` | Notes | FR-NOTE-01..03 | M3 |

## tutor: questions, activities, grading

| Method | Path | Purpose | FR | M |
|---|---|---|---|---|
| GET | `/tutor/question-types` | Enabled types + JSON schemas | FR-QB-01, FR-EXT-02 | M6 |
| GET / POST | `/tutor/questions` · GET/PATCH/DELETE `/tutor/questions/{id}` | Bank CRUD + search | FR-QB-01..03 | M6 |
| POST | `/tutor/questions/{id}/{duplicate\|archive\|unarchive}` · POST `/tutor/questions/bulk` | Operations | FR-QB-02, 03 | M6 |
| GET | `/tutor/questions/{id}/preview` | Student-view rendering data | FR-QB-04 | M6 |
| GET / POST | `/tutor/activities?kind=&q=&tag=&archived=` · GET/PUT/DELETE `/tutor/activities/{id}` | Definitions (PUT = full document) | FR-ACT-01..03 | M5–M6 |
| POST | `/tutor/activities/{id}/{duplicate\|archive\|unarchive\|promote}` | Operations (promote an ad-hoc activity to the library) | FR-ACT-04, 07 | M5 |
| GET | `/tutor/activities/{id}/preview` | Student view | FR-ACT-03 | M6 |
| POST | `/tutor/activities/{id}/assignments` | `{students:[{studentId, availableFrom?, dueAt?}]}` → StudentActivities | FR-ACT-05 | M5 |
| POST | `/tutor/students/{sid}/quick-assignment` | Create ad-hoc + assign in one step (also used by wrap-up) | FR-ACT-04 | M5 |
| GET | `/tutor/student-activities?studentId=&status=&kind=` · GET `/…/{id}` | Work items (tutor view incl. attempts) | FR-ACT-06 | M5 |
| PATCH | `/tutor/student-activities/{id}` | Dates, extra attempts | FR-ACT-06 | M5 |
| POST | `/tutor/student-activities/{id}/{excuse\|unexcuse\|withdraw\|reopen}` | Management | FR-ACT-06 | M5 |
| POST | `/tutor/student-activities/{id}/notes` | Note linked to work | FR-NOTE-01 | M5 |
| GET | `/tutor/review-queue` | Pending review | FR-GRD-02 | M5 |
| GET | `/tutor/attempts/{id}` | Attempt + responses + snapshot (with keys) | FR-GRD-03 | M5 |
| PUT | `/tutor/attempts/{id}/grades` | `{responses:[{itemKey, score, comment?}], rubric:[{key, score}]}` | FR-GRD-03, 04 | M5–M6 |
| POST / DELETE | `/tutor/responses/{id}/comments[/{cid}]` | Anchored comments | FR-GRD-05 | M6 |
| PUT | `/tutor/attempts/{id}/feedback` | Draft feedback body | FR-GRD-06 | M5 |
| POST | `/tutor/attempts/{id}/{publish\|unpublish}` | Release | FR-GRD-06 | M5 |

## tutor: dashboards, progress, settings

| Method | Path | Purpose | FR | M |
|---|---|---|---|---|
| GET | `/tutor/dashboard/today` | Today composition | FR-DASH-01, 02 | M3+ |
| GET | `/tutor/progress/students` | Overview table | FR-PROG-03 | M7 |
| GET | `/tutor/students/{sid}/progress` | Per-student progress | FR-PROG-01 | M7 |
| PUT | `/tutor/students/{sid}/progress/metrics` | Displayed metrics | FR-PROG-04 | M7 |
| GET / PATCH | `/tutor/settings` | Workspace settings (`@Audience(TUTOR)`). `GET` → `{displayName, defaultLocale, defaultTimeZone, version, updatedAt}` (`displayName` the effective name: stored, else the configured one). `PATCH` `{version, displayName?, defaultLocale?, defaultTimeZone?}`: absent = unchanged, no property can be cleared; `version` required (absent/`null` → 422 `REQUIRED`, below 0 → `INVALID_VALUE`); none of the three → 422 `REQUIRED` on `displayName`; field rules: validation-rules "workspace"; object/array values → 400 `MALFORMED_REQUEST`. Order: 422 (every problem at once) → a `version` other than the stored one → 409 `STALE_VERSION` (also with unchanged values; a lost race at flush too) → apply. Values equal to the stored document write nothing (`version`, `updatedAt` stay). 200 with the `GET` body. New student accounts take the defaults; existing accounts never change. CSRF required; behind the must-change gate. No event, no audit entry. **Live** (T-M2.35) | FR-SET-01 | M2 |
| GET · PATCH | `/tutor/extensions` · `/tutor/extensions/{id}` | Catalogue, enable or disable | FR-EXT-02 | M6 |
| GET | `/tutor/audit-events?action=&page=` | Security log | FR-SET-03 | M8 |

## student (all scoped to the authenticated student; never a `studentId` parameter)

| Method | Path | Purpose | FR | M |
|---|---|---|---|---|
| GET | `/student/home` | Home composition | FR-DASH-03 | M2+ |
| GET | `/student/account` | Own name and username: 200 `{fullName, username}`, exactly these two properties (the student's `fullName` as the tutor stored it, the account's username), owner-scoped by `CurrentStudent` (no ID, query or body; `StudentAccountController` in `students.internal.web.student`, DTO `StudentAccountResponse`). Anonymous 401 `UNAUTHENTICATED`, tutor 403 `FORBIDDEN_ROLE`, behind the must-change gate (403 `PASSWORD_CHANGE_REQUIRED`); ACTIVE and PAUSED students 200; an archived student's old session 401 `SESSION_EXPIRED`. No event, no audit entry; `Cache-Control: no-store`. **Live** (T-M2.7) | FR-SET-02 | M2 |
| GET | `/student/goals` · `/student/progress` | Visible goals, progress | FR-PROG-02 | M7 |
| GET | `/student/plans` · `/student/plans/{pid}` | Visible plans | FR-PLAN-06 | M7 |
| GET | `/student/lessons?scope=upcoming\|history&page=&size=` · `/student/lessons/{lid}` | Own lessons (replaces the designed `?from=&to=`, DEC-211 (7)): the §5.1 rule of the tutor's per-student lists over the caller's own lessons (`CurrentStudent`; `StudentLessonController` in `lessons.internal.web.student`); `upcoming` an array, `history` a page. DTO `StudentLessonResponse {id, startsAt, durationMinutes, title, mode, meetingUrl, location, status, summaryForStudent}`, exactly these: `summaryForStudent` only when COMPLETED (else `null`); never the plan, `cancelReason`, `attendanceNote` or notes. `{lid}` of another student or a RESCHEDULED lesson → 404. Anonymous 401, tutor 403, must-change gate 403. **Live** (T-M3.1) | FR-LES-07 | M3 |
| GET | `/student/materials` · `/student/materials/{id}` | Visible materials | FR-LIB-05 | M4 |
| GET | `/student/files/{id}/content` | Stream if resolvable (Range) | FR-FILE-02 | M4 |
| POST | `/student/files` | Upload for a response (`purpose=SUBMISSION`) | FR-ATT-03 | M5 |
| GET | `/student/work?group=` · `/student/work/{saId}` | My work, work detail (redacted snapshot) | FR-ATT-01 | M5 |
| POST | `/student/work/{saId}/attempts` | Start attempt | FR-ATT-02 | M5 |
| GET | `/student/attempts/{id}` | Attempt state (+ server time, deadline) | FR-ATT-02, 04 | M5 |
| PUT | `/student/attempts/{id}/responses/{itemKey}` | Autosave response | FR-ATT-02 | M5 |
| POST | `/student/attempts/{id}/submit` | Submit (Idempotency-Key) | FR-ATT-02 | M5 |
| GET | `/student/attempts/{id}/result` | Released result + feedback | FR-ATT-07 | M5 |
