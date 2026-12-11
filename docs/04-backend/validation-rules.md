# Validation Rules

> Layering: api-conventions.md §8. Messages are i18n keys (`validation.<code>`). Strings are trimmed before validation; empty after
> trim = absent. Lengths count Unicode code points. Free text refuses C0 control characters other than tab, line feed and carriage
> return (`INVALID_FORMAT` on the field, e.g. a NUL; as built for students and the list `q`, T-M2.3 G3). "text" = plain, "html" = sanitised rich text (the limit applies to the sanitised output).

## Common

| Field type | Rule |
|---|---|
| Title / name | text, 1–200 |
| Description | text, 0–2,000 |
| Rich text (`*Html`) | html, 0–100,000 chars after sanitisation |
| Tag | text 1–40, no commas or control characters; ≤ 20 tags per item; case-insensitive deduplication |
| URL | http/https, ≤ 2,048, valid host |
| Email | RFC 5322 (pragmatic), ≤ 254 |
| Phone | 6–20 characters from `[0-9 +().-]` |
| Label/value lists (custom fields, contact handles, metadata) | label 1–60, value 0–500, ≤ 30 entries |
| Position lists (`order` PUT) | the full set of current child IDs, no duplicates |
| `version` | required on update, a JSON integer ≥ 0 (a fraction or string is 400 `MALFORMED_REQUEST`, T-M2.10). Exception (DEC-103, T-M2.9): the learning-profile `PUT` takes `version` `null` or absent as "first creation" (409 `STALE_VERSION` once a profile exists) |

## identity / students

| Field | Rule |
|---|---|
| username | 3–40, `^[a-z0-9._-]+$` after lowercasing, unique among normalised usernames (case- and accent-insensitive) |
| password (new) | 10–128; not in the common list; ≠ username; ≠ current |
| fullName | text 1–120 |
| student note | text 0–2,000 (T-M2.3; the "Description" limit) |
| student email / phone / contact handles | the "Common" rules (contact handles: label 1–60, value 0–500, ≤ 30 entries); field codes api-conventions §5 |
| student status transition | per domain-model §4.1 |
| guardian.name | 1–120 (cannot be cleared); relationship 0–40; phone / email the "Common" rules; notes 0–2,000 (Description) (T-M2.9) |
| guardians per student | ≤ 10 (DEC-103): an 11th `POST` → 422 `TOO_MANY` on `guardians`; at create, `guardians` ≤ 10, field paths `guardians[i].name` |
| learningProfile.currentLevel | 0–40 |
| learningProfile.learningNotes | 0–2,000 (Description) |
| strengths / weaknesses | the Tag rule (1–40, no commas and no control character of any kind, tab/LF/CR, DEL and C1 included; empty → `REQUIRED`, comma or control character → `INVALID_FORMAT`), deduplicated case-insensitively keeping the first spelling, then ≤ 30 each (`TOO_MANY`); a list of more than 120 entries → one `TOO_MANY` before deduplication (T-M2.9 SEC S4-2) |
| learningProfile.customFields | the label/value list rule (label 1–60, value 0–500, ≤ 30) |

## account (identity, `PATCH /auth/preferences`, T-M2.6)

Absent = unchanged. An empty body (none of the three) → 422 `REQUIRED` on `locale`. Every property's problem is reported in one 422.

| Field | Rule |
|---|---|
| locale | one of `englms.meta.locales` (`vi`, `en`), exact and not trimmed (`EN`, `""` → `INVALID_VALUE`); `null` → `REQUIRED` |
| timeZone | an ID in `java.time.ZoneId.getAvailableZoneIds()` of the running JDK, exact and case-sensitive, not trimmed; aliases (`Asia/Saigon`) are kept as given → else `INVALID_VALUE`; `null` → `REQUIRED` |
| displayName (account) | tutor only; the shared name rule (below, `shared.Names`, T-M2.33): a forbidden code point anywhere in the sent value → `INVALID_FORMAT`, stripped, 1–120 code points, longer → `TOO_LONG`; blank (empty after the strip, or only `\p{Z}`) or `null` clears it. From a student account, any present `displayName` (also `null`) → `INVALID_VALUE` (FR-STU-03: the name is the tutor's `fullName`) |

## workspace (settings, `PATCH /tutor/settings`, T-M2.35)

Absent = unchanged; nothing can be cleared. `version` is required (absent or `null` → `REQUIRED`, below 0 → `INVALID_VALUE`). None of the
three properties → 422 `REQUIRED` on `displayName`. Every problem is reported in one 422, before the version is compared (409 `STALE_VERSION`).

| Field | Rule |
|---|---|
| displayName (workspace) | the public one-line brand; the shared name rule (`shared.Names`, T-M2.33; DEC-191 SEC S4-1, DEC-194): a forbidden code point anywhere in the sent value → `INVALID_FORMAT`; stripped, 1–120 code points (the header note), longer → `TOO_LONG`; blank or `null` → `REQUIRED` (the configured name returns only by typing it) |
| name rule (both `displayName` rows) | **forbidden**: every `[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]` code point: controls (C0 with tab/LF/CR, DEL, C1), every format character (bidi marks, overrides and isolates, zero-width characters and joiners U+200B–U+200D, word joiner and invisible operators U+2060–U+2064, U+061C, U+00AD, U+180E, U+FEFF, tags U+E0001 and U+E0020–U+E007F), lone surrogates, U+2028, U+2029. The `INVALID_FORMAT` problem's developer `message` names the first one as `U+XXXX` (4–6 upper-case hex digits) and never the value. **Strip**: leading and trailing whitespace and `\p{Z}` (U+00A0, U+2007, U+202F, U+3000 …, which Java's `strip()` keeps and JS `trim()` removes). **Blank**: empty after the strip. Allowed: combining marks (U+0301), variation selectors (U+FE0F), interior spaces. Known gap: Hangul fillers (U+115F, U+1160, U+3164, U+FFA0) and U+2800 are letters/symbols and stay accepted. A stored name that breaks the rule (saved before T-M2.33) still reads; the rule applies when the name is next sent. The web forms apply the same rule (`web/src/lib/names`) |
| defaultLocale | the account `locale` rule: one of `englms.meta.locales`, exact → else `INVALID_VALUE`; `null` → `REQUIRED` |
| defaultTimeZone | the account `timeZone` rule: an ID in `ZoneId.getAvailableZoneIds()`, exact, aliases kept as given → else `INVALID_VALUE`; `null` → `REQUIRED` |

## goals

| Field | Rule |
|---|---|
| metric.valueType SCALE | `min < max`, both required |
| metric.decimals | 0–3 |
| goal.baseline / target | within the metric range (if a metric is set); `target ≠ baseline` |
| goal.targetDate | ≥ goal creation date (warning only if in the past on edit) |
| observation.value | within the metric range; decimals ≤ `metric.decimals` |
| observation.observedOn | ≤ today + 1 day (time-zone tolerance) |

## plans

| Field | Rule |
|---|---|
| phase and item title | 1–200 |
| item link | exactly the field matching `kind` is set (LESSON → lessonSessionId, …), and the target belongs to the **same student** as the plan |
| move | target phase must be in the same plan |

## library / files

| Field | Rule |
|---|---|
| folder.name | 1–80, unique among siblings (case-insensitive); no `/` |
| folder move | target ≠ self and ≠ descendant |
| material kind FILE | `fileId` refers to an unattached or same-owner file with purpose MATERIAL |
| material kind EMBED | URL parses to an allow-listed provider (security.md §6) |
| file upload | security.md §7 + files-and-storage.md §2 |

## lessons

| Field | Rule |
|---|---|
| startsAt | required (`REQUIRED`); an ISO-8601 instant **with an offset**, else `INVALID_FORMAT` (m3-schedule-design §3; bound as a string, never 400); a new or moved lesson's (create, reschedule, a PATCH changing it) within one year before or after now, else `INVALID_VALUE` (as built T-M3.1) |
| durationMinutes | 5–600 (`INVALID_VALUE`; missing `REQUIRED`) |
| mode | `ONLINE` or `OFFLINE` (`INVALID_VALUE`; missing `REQUIRED`) |
| title | text 0–200 (`TOO_LONG`) |
| meetingUrl | the Common "URL" rule: `http`/`https` with a host (`INVALID_FORMAT`), ≤ 2,048 (`TOO_LONG`) |
| location | text 0–200 |
| mode fields | after merging the body with the stored values, `meetingUrl` set on an OFFLINE lesson or `location` on an ONLINE one → `INVALID_VALUE` on that field; a PATCH or reschedule that changes `mode` clears the other mode's stored field (design §4; the DB check `ck_lesson_session__mode_fields` never fires from the API) |
| studentId | create: required, an unknown student → 404, an ARCHIVED one → `INVALID_VALUE`; PATCH: any value → `INVALID_VALUE` (a lesson's student never changes) |
| cancelReason | text 0–500 |
| attendanceNote | text 0–2,000 (tutor-private) |
| summaryForStudent | text 0–5,000 (plain text; shown to the student only when COMPLETED) |
| range `from` / `to` | both required (`REQUIRED`), with an offset (`INVALID_FORMAT`); `to ≤ from` or more than 62 days → `INVALID_VALUE` on `to`; a bound more than 10 years from now → `INVALID_VALUE` on that bound; `status` values → `INVALID_VALUE` |
| `scope` (per-student lists) | required (`REQUIRED`), `upcoming` or `history` (`INVALID_VALUE`); `page` ≥ 0, `size` 1–100 (default 20) |
| transition | per domain-model §4.2 and m3-schedule-design §4; the reopen window is 7 days from `statusChangedAt` (server `Clock`) |
| wrap-up | status ∈ {COMPLETED, STUDENT_ABSENT, CANCELLED}; homework `dueAt` > now; next lesson validated like a new lesson |

## questions

| Field | Rule |
|---|---|
| type | a registered and **enabled** extension ID (for create) |
| content | JSON Schema of the type + `validateContent` |
| defaultPoints | 0.5–1,000, step 0.5 |
| promptHtml | html 1–20,000 |

## activities

| Field | Rule |
|---|---|
| sections (ASSESSMENT) | 1–20 sections; items per activity ≤ 300 |
| sections (ASSIGNMENT) | exactly 1 (implicit); the UI hides section chrome |
| item points override | 0.5–1,000, step 0.5 |
| settings.timeLimitMinutes | 1–600 or null |
| settings.maxAttempts | 1–10 |
| settings.passMarkPercent | 0–100 or null |
| settings.responseModes (ASSIGNMENT) | at least one of TEXT, FILE, QUESTIONS |
| rubric | ≤ 12 criteria; name 1–60; maxPoints 1–100 |
| recordResultAs.metricId | an existing, non-archived metric |
| assignment dueAt | > availableFrom (if both are set) |
| grade score | 0 ≤ score ≤ item max; step 0.5 (policy `grading.step`, default 0.5) |
| feedback comment anchor | ≤ 40 characters |
| feedback body | text ≤ 10,000 |

## notes

| Field | Rule |
|---|---|
| body | text 1–10,000 (Markdown subset) |
| links | the linked lesson or student activity belongs to the note's student |

As built (T-M3.2, rules unchanged): `body` is trimmed, then 1–10,000 code points (also `ck_teacher_note__body`); missing, `null` or blank →
`REQUIRED`, longer → `TOO_LONG`, a C0 control other than tab/LF/CR → `INVALID_FORMAT`; stored as plain text (the web renders the subset).
**Blank (T-M3.4 AC10):** a body with no code point left after removing whitespace, `\p{Z}` and `\p{Cf}` (e.g. only U+00A0, U+200B, U+3000,
U+FEFF or U+200D) → `REQUIRED`, the stored body unchanged; tab, LF, CR and U+200D beside other text stay valid and are stored as sent. On
`POST /tutor/lessons` the same rules apply to `note` (field `note`; blank or absent = no note). `PATCH /tutor/notes/{id}`: `version` per
"Common"; `body` or `pinned` absent or `null` = unchanged (the body cannot be cleared); `pinned` defaults to `false` on create. The list's
`link` is `all` (default), `lesson` or `none` (else `INVALID_VALUE`); `page` ≥ 0, `size` 1–100 (default 20). The lesson link is set only by
`lessons` (`POST /tutor/lessons/{id}/notes`, the lesson create), always to a lesson of the note's student, and never changes.
