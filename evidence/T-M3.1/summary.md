# T-M3.1 summary: Lessons backend (T-M2.39 (a))

Packet `docs/tasks/T-M3.1-lessons-backend.md`; design `docs/03-architecture/m3-schedule-design.md`; DEC-211. Implemented by the
backend-implementer (one agent, no subagents); recorded by the LC from the implementer's report (its harness refused the evidence write, L-07).

Commits: `716e407` (lessons module, migration and view, students-list next lesson, prod logging guard, tests, `api/openapi.json`, docs),
`f1d24ec` (regenerated `web/src/lib/api/schema.d.ts`; `IN_USE` and `LESSON_OVERLAP` in the exhaustive `PROBLEM_CODES` map of
`web/src/lib/api/problem.ts`), `679516b` (gate log).

Gate: **PASS** on `f1d24ec`, 13 steps, 1110 s (`gate-20261209T155455Z.log`; two podman-compose ESC bytes written as `<ESC>`).

## AC → proof

| AC | Proof |
|---|---|
| AC1 | `LessonsApiIntegrationTest`: `createSchedulesALessonFromAnOffsetInstantAndAnswersTheView`, `anUnknownStudentIs404AndAnArchivedOneIs422OnStudentId` (PAUSED → 201), `eachInvalidFieldGivesItsValidationRulesCode` (REQUIRED, offset-less → `INVALID_FORMAT`, ±1-year edges, duration, mode, title, location, URL, both mode mismatches, NUL), `anIntersectingScheduledLessonIs409WithOverlapsUnlessAllowed`; `LessonFieldsTest` (12) |
| AC2 | `LessonTransitionsTest`: one table, 5 states × 8 actions (40 cells, size-checked), 409 with `detail` naming the state, 7-day edges (6 d 23 h ok, 7 d 1 min refused). API: every transition, reopen on a reused slot, reschedule (201 with the copy, links, `deletable` false, `IN_USE`, RESCHEDULED terminal, no warning against the original), delete, PATCH groups and mode clearing, `studentId` → 422, PATCH overlap, archived → 409 "student archived", stale → 409. `twoConcurrentUpdatesFromOneVersionGiveOne200AndOne409` (10 rounds) |
| AC3 | `theRangeIsHalfOpenOrderedByStartAndFiltersByStudentAndStatus`, `theRangeRefusesMissingInvertedOrTooLongBounds` (62 d → 200, 62 d + 1 s → 422), `theLessonsApiServesTheRangeAndOwnerScopedLookups` |
| AC4 | `aStudentSeesOnlyOwnLessonsWithoutPrivateFieldsAndTheSummaryOnlyWhenCompleted`; `IsolationTest` + `LessonsWorldContributor` (`SECRET-*` in `cancel_reason`, `attendance_note`, `body_html`); mutation 1 below |
| AC5 | `theTutorsStudentListsSplitByLessonEnd` (in progress, future CANCELLED tops history, > 30 days in neither, clock past the end) |
| AC6 | `StudentsApiIntegrationTest.rowsCarryTheNextLessonTheDefaultSortNullsLastThenNameAndTheClockMovesItOn`; `sort=nextLesson,desc` → 422 |
| AC7 | 13 `PolicyRegistry` entries; `AuthzMatrixTest` (147), `IsolationTest` (37), `HarnessDetectionTest`, `StudentIsolationRulesTest`, `ArchitectureRulesTest`, `ModularityTests` green (`lessons` → `shared`, `students` only); equal statement counts for 5 list endpoints at 2 and 14 lessons (≤ 4) |
| AC8 | `ProductionLoggingGuardTest` (root, `org.springframework.web`, `com.englms` and children refused at DEBUG/TRACE naming the logger; INFO+ and other loggers/profiles pass); `StartupScenariosTest.aWebLoggerBelowInfoStopsAProdStartNamingItAndTheDefaultsStart`; mutation 2 below |
| AC9 | Gate PASS on `f1d24ec`; CI on the PR |

## Kept-assertion changes (extensions only; DEC-211 (12))
- (a) `StudentsApiIntegrationTest` 422 sort test: `sort=nextLesson` → `sort=recentlyActive`; `sort=nextLesson,desc` added.
- (b) Kept `/tutor/students` calls without `sort`: unchanged (their students have no lessons, so nulls-last-then-name is name order).
- (b') `theListShowsActiveAndPausedByDefaultAndArchivedOnlyWhenAsked` row shape gains `nextLesson`.
- (c) `FlywayMigrationTest` inventory (not named in the packet; a direct consequence of a new migration): version list, 6 → 7 migrations
  (latest `202612090001`), table list gains `lesson_session` and `lesson_scheduled_v`.
- (d) The security harness also resolves `{key}` placeholders in sample bodies; no existing entry affected.

## Mutations (each red once, then reverted)
1. `cancelReason` added to `OwnLesson`/`StudentLessonResponse` → `IsolationTest [35]`: `GET /api/v1/student/lessons as student A (status 200) leaks … SECRET-LESSON-CANCEL-A`.
2. The guard's `check(logging)` call removed → `StartupScenariosTest …:198 Expecting code to raise a throwable.`

## Shortcut ledger
The same 3 backend markers before and after (`UsernameSuggestions`, `LoginThrottle`, `AccountStatusFilter`); none about lessons or time,
none fired, none added.

## Deviations and LC rulings
- D1 `web/` paths (`f1d24ec`): the regenerated contract types and the exhaustive problem-code map; required by the gate's contract-drift and
  web typecheck; no UI change. **LC: accepted** (a mechanical consequence of the API change; path ownership passes).
- D2 `IN_USE` was documented but missing from `shared.ProblemCodes`: added. **LC: accepted.**
- D3 shared kernel: `ProblemException` gains an optional `detail` and extension members (typed errors only); `shared.ProductionLoggingGuard`.
  **LC: accepted; SEC reviews it** (module-boundaries: shared-kernel additions).
- D4 matrix: tutor `reopen` on the SCHEDULED sample expects 409; the 200 is in the API test. **LC: accepted.**
- D5 lesson paths use `{lid}`; catalog updated. **LC: accepted.**
- D6 readings of the design: a schedule field sent to a closed lesson → 409 even if equal to the stored value; `reopenableUntil` null for an
  archived student's lesson; unknown `studentId` in the range filter → 404; range 422s (`to ≤ from`, span) on `to`; absent/null reschedule fields
  copied from the original; history ties by `id` desc. **LC: accepted** (consistent with design §4, §5.1).
- D7 students list: one native `LEFT JOIN LATERAL` query over the view instead of a JPA Specification; filters, tie-break, statement counts
  unchanged. **LC: accepted.**
- D8 not built: `LessonsApi.upcomingFor`/`historyFor` (no consumer; Today uses `inRange`). **LC: accepted.**
- No defect found outside the packet (L-10).

## Self-check
`students` layout; Modulith verification; table-driven transition test; concurrency test; time only from `Clock`; migration and checks tested;
student handlers take only `CurrentStudent`, owner-scoped, 404 for foreign lessons; private fields `@TutorPrivate`; registry and isolation entries
with a mutation; statement-count tests; contract regenerated; packet docs updated; no exam identifiers; no new dependency.

## G3 (tier H: SEC + QA, one at a time)

| Review | Agent | Head | Tokens | Wall clock | Verdict | Findings → resolution |
|---|---|---|---|---|---|---|
| SEC | security-reviewer | `c6ba10d` | 100,899 | 11.2 min | **APPROVED** | S3-1 the isolation scan never read `scope=upcoming` → second registry sample (student and tutor); S4-1 JDBC loggers outside the guard → `org.hibernate.SQL`, `org.hibernate.orm.jdbc.bind`, `org.springframework.jdbc` watched, the actuator `loggers` limit recorded in security.md §10; S4-2 `\p{Cf}` in `meetingUrl` → refused (`INVALID_FORMAT`), bidi isolation noted for T-M3.3; S4-3 far-year range bounds (likely 500) → within 10 years of now (`INVALID_VALUE`); S4-4 `noteExcerpt` → `@TutorPrivate`, `requireSessionOf` note in T-M3.2. All in `153e372` (LC) |
| QA | qa-evaluator (API-level black box, throwaway DB) | `153e372` | 141,748 | 12.5 min | **PASS WITH MINOR** | QA-1 the 10-year bound missing from api-catalog and validation-rules; QA-2 deployment.md's guarded-logger list → both fixed in `8bb6e57` (LC). Notes: PATCH moves an archived student's lesson (spec-consistent); pre-existing outside the packet: `DELETE /tutor/guardians/{gid}?version=abc` → 204 (backlog OQ candidate) |

Agents for the task: 1 implementer + 2 reviewers (the cluster G0: 2 docs-reviewer runs). The LC fixed every finding; no new round (quality-gates G3).
Final gate: **PASS** on `8bb6e57`, 13 steps, 1104 s (`gate-20261209T165856Z.log`).

## PO-5 measurement (DEC-160 (7); T-M2.22 baseline §2 and §6)

The first task after T-M2.26 (scope `enforce`). Measured on PR #267 (packet, text-only), PR #268 (implementation) and PR #266 (T-M2.26 records).

| Measure | Baseline (T-M2.22) | Measured now |
|---|---|---|
| CI wait of a docs-only PR (critical path) | `e2e-smoke` 16.0 min p50 on every PR | `docs-check` 3.2–3.8 min; the other six checks fast-path in 10–40 s (#267 heads `9d62bf5`, `de5cee9`, `f3d8f54`; #266) |
| A records PR, opened → merged | #138: 39 min; union per task 43–77 min (§6) | #266: 6 min |
| Packet PR, opened → merged | (incl. G0) | #267: 65 min, two G0 rounds and a confirmation; CI was never the wait |
| Implementation PR CI | `e2e-smoke` 16.0 / 17.7 min | full run (code changes): unchanged by design |

Reading: the scope switch removed the browser run from text-only PRs, so a second records PR now costs about 6 minutes and one extra
merge, not 17–40. PO-5 (one records PR per task instead of two) is the PO's call: the saving is now small; the gain is one fewer PR per task.

## Not verified by the implementer
CI; any UI effect (the web still sends `fullName,asc`). Untracked E2E run records under `evidence/T-M3.1/records/` are not committed.
