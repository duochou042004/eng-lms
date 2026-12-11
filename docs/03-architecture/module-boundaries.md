# Module Boundaries and Contracts

> Enforced by Spring Modulith `ApplicationModules.of(EngLmsApplication.class).verify()` and ArchUnit rules (test-strategy.md §4).
> Package convention per module `com.englms.<module>`:
>
> | Package | Visibility | Contents |
> |---|---|---|
> | `<module>` (root) | **Public API** | `*Api` interfaces/facades, API records (IDs, views), enums used across modules |
> | `<module>.events` | **Public** (`@NamedInterface("events")`) | Immutable event records |
> | `<module>.internal.domain` | internal | Aggregates, entities, value objects, domain services |
> | `<module>.internal.app` | internal | Application services (`@Transactional`), command handlers |
> | `<module>.internal.persistence` | internal | Spring Data repositories, JPA converters |
> | `<module>.internal.web.tutor` / `.web.student` | internal | REST controllers + request/response DTOs, split by audience |
>
> Rules: (1) no module touches another module's `internal` package or tables; (2) no JPA associations across modules, only
> IDs (`UUID` value types); (3) cross-module reads go through the API, never shared repositories; (4) DB foreign keys across
> modules **are allowed** for integrity (DEC-024), but queries must not join another module's tables (exceptions: the read-only
> `progress` and `dashboard` modules may use SQL views declared in their own migrations and documented here; and `students` reads lessons'
> view `lesson_scheduled_v` in its list query, DEC-211 (6), T-M3.1).

## identity
- **Owns:** `user_account`, Spring Session tables, `persistent_logins`, login throttling state.
- **API:** `AccountApi.createStudentAccount(username, rawTempPassword, locale)`, `resetPassword(userId)`, `disable/enable(userId)`,
  `changeUsername`, `CurrentUser` (principal accessor: `userId`, `role`, `studentId?`), `SessionTerminator.endAllSessions(userId)`.
- **Events:** `LoginSucceeded`, `LoginFailed`, `AccountLocked`, `PasswordChanged`, `PasswordReset`, `TutorBootstrapped`, `AccountDisabled`.
- **Depends on:** shared, settings.
- **As built (T-M2.1):** public API `AccountApi.disable/enable(userId)` (the create/reset/username methods arrive with T-M2.3), `CurrentUser` (record
  `{userId, role, mustChangePassword}`, the Spring Security principal; its name is the user ID), `Role {TUTOR, STUDENT}`, `SessionTerminator` (`endAllSessions`,
  `endOtherSessions`), `Usernames.normalize` (`lower(unaccent(trim))`, for `students`). Events in `identity.events` (`@NamedInterface("events")`, with `ClientInfo {ip, userAgent}`):
  the seven above; `PasswordReset` carries the actor (`OPERATOR` or `TUTOR`). Internal packages: `internal.domain` (`UserAccount`, `PasswordPolicy`,
  `TemporaryPasswordGenerator`), `internal.persistence`, `internal.app` (`AuthenticationService`, `AccountService`), `internal.security` (Spring Security
  configuration, remember-me, throttle, must-change gate), `internal.web` (`AuthController`), `internal.bootstrap` (`TutorBootstrap`), `internal.cli`
  (`ResetTutorPasswordCommand`). Allowed dependencies as built: `shared` only until T-M2.35, then `shared, settings`. **Identity never calls `audit`.**
- **As built (T-M2.3):** `AccountApi` gains `createStudentAccount(username, password?)` (joins the caller's transaction; `STUDENT`, `ACTIVE`, must change,
  temporary password valid 7 days; a generated password when absent; 409 `USERNAME_TAKEN` also from the unique index), `changeUsername(userId, username)`,
  `resetPasswordByTutor(userId, tutorUserId)` (publishes `PasswordReset(TUTOR, tutorUserId)`), `checkUsername` (`AVAILABLE`/`INVALID`/`TAKEN`),
  `passwordProblems`, `usernames(userIds)` (one query) and `studentUserIdsWithUsernameContaining(fragment)` (escaped `LIKE`); the record
  `AccountApi.TemporaryCredentials {userId, username, temporaryPassword, expiresAt}` (its `toString` omits the password). `internal.security.AccountStatusFilter`
  re-reads the account status on every authenticated `/api/**` request (SEC S4-1, security.md §4).
- **As built (T-M2.6):** `internal.web.AuthController` serves `PATCH /api/v1/auth/preferences` (FR-SET-02) through
  `internal.app.AccountService.updatePreferences(userId, PreferencesCommand)` (validation-rules "account"; the row lock orders concurrent writes, no
  version, DEC-190) and `UserAccount.changePreferences(locale, timeZone, displayName, now)` (no write when nothing changed). The allowed locales are read
  from the `englms.meta.locales` property (no `settings` dependency); no event, no audit entry. Not in the public API: only identity's own controller calls it.
- **As built (T-M2.35):** `AccountService.createStudentAccount` reads `SettingsApi.accountDefaults()` in its transaction and
  `UserAccount.newStudent(…, locale, timeZone, now)` takes the two values: a new student account starts with the workspace's default language and
  time zone; existing accounts and the tutor's are never changed by a workspace change. `allowedDependencies = {"shared", "settings"}` (Modulith-verified).
- **As built (T-M3.4):** `AccountApi.timeZoneOf(userId) → ZoneId` (the stored zone, one primary-key read; unknown account → 404), for
  `dashboard`'s day boundaries (m3-schedule-design §3).

## students
- **Owns:** `student`, `student_guardian`, `student_learning_profile`.
- **API:** `StudentDirectory.require(studentId)`, `summary(studentId)`, `findActive()`, `studentIdForUser(userId)`; create/update commands.
- **Events:** `StudentCreated`, `StudentStatusChanged`.
- **Depends on:** identity, shared.
- **As built (T-M2.3):** `@ApplicationModule(allowedDependencies = {"shared", "identity"})`. Owns `student`, `student_guardian` and `student_learning_profile` (the last two since T-M2.9).
  Public API `StudentDirectory` (`require(studentId)` → `StudentRef {studentId, userId, fullName}` or 404, `studentIdForUser(userId)`); `summary` and
  `findActive` arrive with their first consumer. Events in `students.events` (`@NamedInterface("events")`): `StudentCreated {studentId, userId, actorUserId}`,
  `StudentStatusChanged {studentId, userId, from, to, actorUserId}` (status names), `StudentUsernameChanged {studentId, userId, actorUserId}`; IDs and
  status names only. `internal.domain` (`Student`, `StudentStatus` with the §4.1 transitions, `StudentProfile`, `ContactHandle`, `UsernameSuggestions`),
  `internal.persistence` (`StudentRepository`), `internal.app` (`StudentService`: the use cases, also the `StudentDirectory` and the shared
  `StudentPrincipals` implementation), `internal.web.tutor` (`TutorStudentController`, tutor DTOs).
  **T-M2.9:** `internal.domain` `Guardian`, `GuardianDetails`, `LearningProfile`, `LearningProfileDetails`, `CustomField` (the profile types are
  `@TutorPrivate`); `internal.persistence` `GuardianRepository`, `LearningProfileRepository` (`insertEmptyIfAbsent`: `INSERT … ON CONFLICT DO NOTHING`),
  `StudentRepository.findForUpdateById` (row lock for guardian appends); `internal.app` `GuardianService`, `LearningProfileService`;
  `internal.web.tutor` `TutorGuardianController`, `TutorLearningProfileController`. No new API, event or dependency. Usernames, passwords and account status go through
  `AccountApi` in the same transaction; queries never join `user_account`.
  **T-M2.7:** `internal.web.student` (`StudentAccountController`, the first `..web.student..` package: `GET /api/v1/student/account`, DTO `StudentAccountResponse {fullName, username}`), served by `StudentService.account(studentId)` (`CurrentStudent`'s own row; the username through `AccountApi`). No new API, event or dependency.
  **T-M3.1:** `StudentDirectory.StudentRef` gains `status` (the status name, `archived()`), and `namesOf(Collection<UUID>) → Map<UUID, String>`
  (one query; unknown IDs absent) for lessons' rows. The list query moves from a JPA `Specification` to the repository fragment
  `internal.persistence.StudentListQuery` (native SQL, one statement per page) that reads **lessons' view `lesson_scheduled_v`** for each row's
  `nextLesson` and the `nextLesson` sort (the DEC-211 (6) exception; an SQL view, no Java dependency on `lessons`, so no module cycle).
  **T-M3.4:** `StudentDirectory.countActive()` (the number of ACTIVE students, one count query; Today's summary line).

## goals
- **Owns:** `metric_definition`, `learning_goal`, `metric_observation`.
- **API:** `GoalsApi.goalsFor(studentId, audience)`, `observationsFor(...)`, `latestValue(studentId, metricId)`,
  `MetricsApi.requireMetric(metricId)` (validation), `ObservationRecorder.upsertFromSource(studentId, metricId, value, sourceRef)` /
  `removeBySource(sourceRef)` (idempotent by `sourceRef`).
- **Depends on:** students, shared. It knows nothing about activities. The activities module calls the recorder synchronously inside
  the publish/unpublish transaction (DEC-025), so there is no event round-trip and no cycle.

## plans
- **Owns:** `learning_plan`, `plan_phase`, `plan_item`, `plan_goal` (P2: `plan_template*`).
- **API:** `PlansApi.plansFor(studentId, audience)`, `progressSummary(studentId)`.
- **Depends on:** students, goals (goal IDs), lessons / activities / library (validating link targets and resolving titles and statuses via APIs).

## library
- **Owns:** `library_folder`, `material`, `material_share`, and tag suggestion views.
- **API:** `LibraryApi.requireMaterial`, `materialsVisibleTo(studentId)`, `attach/validate material refs`, `FolderApi`, `TagSuggestions`.
- **Provides:** a `FileAccessResolver` implementation (material files are readable by students with a share).
- **Depends on:** files, students, shared.

## files
- **Owns:** `stored_file`, and the storage volume.
- **API:** `FilesApi.store(stream, meta, purpose, owner)`, `open(fileId)`, `markAttached(fileId)`, `delete`. SPI: `FileAccessResolver`
  (each module answers "may student S read file F?"; the files module denies unless some resolver grants).
- **Depends on:** shared only (it is at the bottom of the graph).

## lessons
- **Owns:** `lesson_template`, `lesson_template_material`, `lesson_template_homework`, `lesson_session`, `lesson_session_material`, `idempotency_record` (shared table, owned here first; may move to shared).
- **API:** `LessonsApi.upcomingFor(studentId)`, `historyFor`, `requireSessionOf(studentId, sessionId)`; the `WrapUpService` orchestration.
- **Provides:** a `FileAccessResolver` (files of materials attached to a student's lessons).
- **Depends on:** students, library, activities (assign), notes (create note), files, shared.
- **As built (T-M3.1):** `@ApplicationModule(allowedDependencies = {"shared", "students"})` (Modulith-verified; `notes` joins with T-M3.2,
  library/activities/files with M4/M5). Owns `lesson_session` and the read-only view `lesson_scheduled_v` (read by `students`, DEC-211 (6)).
  Public API (root): `LessonsApi.inRange(from, to, statuses) → List<LessonRow>` (with `studentName`, for Today, T-M3.4) and
  `requireSessionOf(studentId, lessonId)` (404 unless the student's), records `LessonsApi.LessonRow`, enums `LessonStatus`, `LessonMode`.
  `upcomingFor`/`historyFor` are not built: the per-student lists are this module's own endpoints. `internal.domain` (`Lesson`: the §4 state
  machine), `internal.persistence` (`LessonRepository`: owner-scoped `findByIdAndStudentId`, native queries for the lesson end), `internal.app`
  (`LessonService`, `LessonFields`, `LessonRequests`, the views `LessonView`, `StudentLessonRow`, `OwnLesson`, `Overlap`, `LessonScope`),
  `internal.web.tutor` (`TutorLessonController`), `internal.web.student` (`StudentLessonController`, DTO `StudentLessonResponse`). Names via
  `StudentDirectory.namesOf` (no join); the tutor's user ID from the request principal's name (no `identity` dependency). No events, no audit.
  **T-M3.2:** `allowedDependencies = {"shared", "students", "notes"}` (the `lessons` → `notes` edge). `TutorLessonController` serves
  `POST /tutor/lessons/{lid}/notes` (`LessonService.addNote`: loads the lesson, 404 when unknown, then `NotesApi.create` for its student);
  the lesson create passes `note` to `NotesApi.create` in its transaction; `LessonView.notes` = `NotesApi.forLesson`, `deletable` is false
  while a note links to it, the delete refuses with 409 `IN_USE` through `NotesApi.countForLesson`; the per-student lists fill
  `StudentLessonRow.noteExcerpt` with one `NotesApi.latestExcerpts` call per page. The student endpoints never call `NotesApi`.
  **T-M3.4 (AC8):** `addNote` reads the lesson with `LessonRepository.findForShareById` (`FOR SHARE`) and the delete with
  `findForUpdateById` (`FOR UPDATE`) before its link checks: a note racing a delete is a 404 or blocks the delete (409 `IN_USE`). A blank
  `note` at create is no note by `NotesApi.isBlank` (AC10).

## notes
- **Owns:** `teacher_note`.
- **API:** `NotesApi.create(...)`, `notesFor(studentId, filter)`. **There is no student-audience method, by design.**
- **Depends on:** students, shared **only**. `lessons` calls `notes` (wrap-up), so `notes` must not depend on `lessons` or
  `activities`. Link targets (lesson or activity IDs) are stored as plain IDs. The module that **owns the link target**
  validates it and calls `NotesApi`: `POST /tutor/lessons/{id}/notes` lives in `lessons`,
  `POST /tutor/student-activities/{id}/notes` lives in `activities`. The `notes` module itself only exposes
  student-level endpoints (`/tutor/students/{sid}/notes`) and edit or delete by note ID.
- **As built (T-M3.2):** `@ApplicationModule(allowedDependencies = {"shared", "students"})` (Modulith-verified). Owns `teacher_note`.
  Public API (root): `NotesApi.create(studentId, lessonId?, body, pinned?, actor, bodyField)` (joins the caller's transaction; 404 for an
  unknown student, 422 on `bodyField`), `forLesson(lessonId)`, `countForLesson(lessonId)`, `latestExcerpts(Collection<UUID> lessonIds)`
  (one native `DISTINCT ON` query: per lesson the newest linked note's first 140 characters) and `notesFor(studentId, link, lessonId?, page,
  size)`; record `NotesApi.NoteView` (`@TutorPrivate`). `internal.domain` (`Note`), `internal.persistence` (`NoteRepository`),
  `internal.app` (`NoteService`, which implements `NotesApi`), `internal.web.tutor` (`TutorNoteController`). The `lessonId` filter matches
  only this student's notes, so an unknown or another student's lesson is an empty page (no call to `lessons`). No events, no audit.
  **T-M3.4:** `latestExcerpts(studentId, lessonIds)` is student-scoped (`AND n.student_id = :studentId`, AC9); the static
  `NotesApi.isBlank(body)` is the blank rule (whitespace, `\p{Z}`, `\p{Cf}`; validation-rules "notes", AC10).

## questions
- **Owns:** `question`, `question_attachment`.
- **API:** `QuestionsApi.snapshotOf(questionIds)` (content + answer key, for building activity snapshots), `search`, `QuestionTypeRegistry`.
- **Extension point:** `QuestionTypeHandler` (plugin-store-spec §4.1).
- **Depends on:** library (folder IDs), files, shared.

## activities
- **Owns:** `activity`, `activity_section`, `activity_item`, `activity_attachment`, `student_activity`, `attempt`, `response`,
  `feedback`, `feedback_comment`, `grade_audit`.
- **API:** `ActivitiesApi.assign(activityId, students, dates)`, `quickCreateAndAssign(...)`, `workFor(studentId, audience)`,
  `resultsSummary(studentId)`, `reviewQueue()`.
- **Events:** `AttemptSubmitted`, `ResultPublished`, `ResultUnpublished`, `GradeOverridden`.
- **Provides:** a `FileAccessResolver` (attachments of a student's work; the student's own response files).
- **Depends on:** questions, library, files, students, goals (metric validation and result → observation), notes (notes linked to work), shared.

## progress (read-only)
- **Owns:** SQL views only (`v_student_work_stats`, …) declared in its own migrations.
- **API:** `ProgressApi.forStudent(studentId, audience)`, `overview()`.
- **Depends on:** students, goals, plans, lessons, activities (APIs), shared.

## dashboard (read-only)
- **Owns:** nothing persistent (attention thresholds are read from settings).
- **API/web:** Today (tutor), Home (student). `AttentionRules` are pure functions over data fetched through the APIs.
- **Depends on:** progress, lessons, activities, goals, students, settings, shared.
- **As built (T-M3.4):** `@ApplicationModule(allowedDependencies = {"shared", "lessons", "students", "identity"})` (Modulith-verified; the
  `dashboard → identity` edge is new, DEC-211 (6); progress, activities, goals and settings join with M5/M7). No public API, no event, no
  table, no SQL. `internal.app` (`TodayService`: one `LessonsApi.inRange` call over the local day and the next 7 local days, split in
  memory; `StudentDirectory.countActive`; `AccountApi.timeZoneOf`; the response record `Today` with `Summary` and the dashboard's own
  `TodayLesson` copy of `LessonRow`), `internal.web.tutor` (`TutorDashboardController`: `GET /tutor/dashboard/today`). Home (student): M5.

## settings
- **Owns:** `workspace_setting` (typed key/value), `extension_state`.
- **API:** `SettingsApi.get(Key<T>)`, `ExtensionStateApi.isEnabled(extensionId)`.
- **Depends on:** shared.
- **As built (T-M2.35):** public API `SettingsApi.accountDefaults()` → `AccountDefaults {locale, timeZone}` (the generic `get(Key<T>)` is not
  built: one caller, YAGNI). `internal`: `WorkspaceSetting` (entity of `workspace_setting`), `WorkspaceSettingRepository`, `WorkspaceDocument`,
  `WorkspaceSettingsService` (implements `SettingsApi`; read, validate, version check, write), `MetaProperties`; `internal.web`: `MetaController`
  (`GET /meta`, `displayName` from the store) and `TutorSettingsController` (`GET/PATCH /tutor/settings`). Never reads `identity` (the tutor's user
  ID comes from the request principal's name). `extension_state` and `ExtensionStateApi`: M6.

## audit
- **Owns:** `audit_event` (append-only).
- **API:** `AuditApi.record(...)` (for synchronous security events such as login), `recent(filter)`.
- **Listens:** security and content events from the other modules.
- **Depends on:** shared (and `*.events` packages).
- **As built (T-M2.1):** `AuditApi.record(AuditEntry)` (writes in its own transaction, `REQUIRES_NEW`), `AuditAction`, `AuditEntry`; `recent` is not built (no audit UI in M2).
  `internal.IdentityEventsListener` records `identity.events` in a **synchronous** `@EventListener` (not after commit), so a failed-login row survives the failed request;
  `internal.AuditRetentionJob` purges rows older than 365 days daily. Allowed dependencies: `shared`, `identity :: events` (Modulith-verified; no `identity → audit` edge).
- **As built (T-M2.3):** allowed dependencies add `students :: events`. `internal.StudentEventsListener` records the students events with a
  **synchronous `@TransactionalEventListener` (phase `AFTER_COMMIT`)** calling `AuditApi.record` (`REQUIRES_NEW`): a rolled-back create or status change
  leaves no row (tested). Not `@ApplicationModuleListener` (asynchronous; tests stay deterministic, DEC-093). The identity `PasswordReset(TUTOR)` stays
  with the plain `@EventListener` of the other identity events (`PASSWORD_RESET_BY_TUTOR`). Spring Modulith's event publication registry also tracks
  these transactional listeners: each event leaves one completed `event_publication` row (default completion mode; no purge yet).

## shared (kernel, `@ApplicationModule(type = OPEN)` or a shared module per the Spring Modulith docs)
- IDs (`StudentId`, `UserId`, … as records wrapping UUIDs), `Clock` provider, `ProblemCodes`, paging types, `HtmlSanitizer`,
  `Audience {TUTOR, STUDENT, PUBLIC, AUTHENTICATED}`, `CurrentStudent` argument resolver, and the `extension` registry core (`ExtensionPoint`, `ExtensionManifest`).
- **As built (T-M2.2):** `shared.web.Audience` (annotation, nested enum `Audience.Kind` with the four values; on the handler method or its class, the
  method wins), `shared.web.TutorPrivate` (type and field marker for private tutor data, NFR-SEC-02; read by the ArchUnit rule 4) and
  `shared.web.AudienceVerifier` (the L2 startup check, security.md §4; servlet applications only). It reads only Spring MVC metadata. Modules that
  annotate handlers declare `allowedDependencies = "shared"` (settings did so in T-M2.2).
- **As built (T-M2.3):** `shared.web.CurrentStudent` (record `{studentId, userId}`), `shared.web.CurrentStudentResolver` (Spring MVC argument resolver,
  registers itself as a `WebMvcConfigurer`) and the one-method SPI `shared.web.StudentPrincipals.studentIdForUser(userId) → Optional<UUID>`, which
  `students` implements (the `FileAccessResolver` pattern), so `files`/`settings` can serve `CurrentStudent` handlers without depending on `students`.
  The resolver reads Spring Security's `Authentication` (name = user ID, authority `ROLE_STUDENT`) and never an identity type (no cycle) or a request
  parameter. Also `shared.Like` (escaped `LIKE` patterns), `shared.web.PageResponse` (the list envelope, api-conventions §4) and the new
  `ProblemCodes` (`USERNAME_TAKEN`, `STALE_VERSION`, `INVALID_STATE_TRANSITION`; field codes `REQUIRED`, `TOO_LONG`, `TOO_MANY`, `INVALID_FORMAT`,
  `INVALID_VALUE`, `USERNAME_INVALID`); `ProblemDetailsAdvice` maps an optimistic-locking failure to 409 `STALE_VERSION`.
- **Rule:** shared contains **no business rules** of any module. Additions need LC review.

## Allowed dependency graph (checked in CI)

```text
dashboard → progress, lessons, activities, goals, students, settings
dashboard → lessons, students, identity   (as built in T-M3.4; identity for AccountApi.timeZoneOf, DEC-211 (6))
progress  → students, goals, plans, lessons, activities
plans     → students, goals, lessons, activities, library
lessons   → students, library, activities, notes, files
activities→ questions, library, files, students, goals, notes
questions → library, files
goals     → students
notes     → students
library   → files, students
lessons   → students          (as built in T-M3.1; the rest of the line above arrives with T-M3.2, M4, M5)
students  → identity          (as built in T-M2.3; reads lessons' view lesson_scheduled_v in SQL, no Java edge, DEC-211 (6))
identity  → settings          (as built in T-M2.35: SettingsApi.accountDefaults)
audit     → (events only)     (as built: identity :: events, students :: events)
all       → shared
```
