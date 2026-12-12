# Information Architecture

> Trace: SPEC §41 (adjustable), §40, §55, §56; DEC-010, DEC-011. Principle: **navigation mirrors the tutor's tasks, not the database.**
> Every screen must answer one of the 8 daily questions (product-brief §2) or support a critical flow (ux-flows.md).

## 1. Tutor navigation (MVP)

| Nav item | Route | Answers or does | Replaces SPEC §41 item |
|---|---|---|---|
| **Today** | `/tutor/today` | Who am I teaching today? What needs attention? What is pending? | Dashboard |
| **Students** | `/tutor/students` | Find a student and open their workspace | Students (+ Learning Plans and Progress per student) |
| **Schedule** | `/tutor/schedule` | Week agenda, month overview, schedule a lesson | Lessons / Calendar |
| **Review** | `/tutor/review` | Grade and publish submissions (badge = count) | (new; from SPEC §27 "Pending submissions") |
| **Library** | `/tutor/library/*` | Materials · Lesson templates · Questions · Assignments · Assessments | Content, Question Bank, Assignments, Assessments |
| **Progress** | `/tutor/progress` | Overview across students | Progress |
| **Settings** | `/tutor/settings/*` | Workspace, account, metrics, question types, security log, storage | Settings |

Rationale: this is 7 items instead of 10. Everything reusable sits under **Library** (SPEC §56 groups it as CONTENT), and all per-student
work sits in the **Student workspace** (SPEC §6). A top-level "Learning Plans" item returns in P2 if templates need a home (OQ-04).

**Global elements:** a quick-find command palette (`Ctrl/⌘+K`: students, lessons, library items) and a "+ New" menu (Student, Lesson,
Assignment, Assessment, Material, Question). The account menu (language, password, logout) sits top right on desktop and in the drawer footer on mobile.

Implemented in T-M2.11 (DEC-112): the tutor shell (`app/shells/TutorShell.tsx`) takes its items from one list (label key, icon, route) and lists
only routes that exist (no dead items): **Today**, **Students** (T-M2.5: icon `Users`, `/tutor/students`, current on every students page)
and **Settings** (T-M2.6: icon `Settings`, `/tutor/settings`, current on every `/tutor/settings/*` page); the rest add a row with their task. At ≥ 1024 px
(`lg`) a persistent sidebar (`NavList`) under a top bar with the workspace name (the home link) and the account menu button top right; below
1024 px the top bar has a menu button that opens the navigation drawer (a start-edge `Sheet`) with the items and, in its footer, the account
section. The account section (`AccountSection`: who is signed in, the language switcher, "Change password", "Log out" in the same visual kind) is
one component for the account popover, the drawer footer and the student's More sheet. The command palette and "+ New" arrive with their first
targets. Unknown paths under `/tutor/…` show the 404 inside the shell.

**Schedule as built (T-M3.3; FR-LES-02..05):** the nav item **Schedule** (icon `CalendarDays`, `/tutor/schedule`, after Students).
`/tutor/schedule` (`features/lessons/routes/SchedulePage.tsx`): the `h1` with **Schedule lesson** (to `/tutor/lessons/new`, with
`?student=` while filtered), a Week/Month `SegmentedControl`, the student filter (`ComboBox`, "All students" first), and the period
navigation (Previous, This week/month, Next, the period label). `view`, `date` and `student` live in the URL (Back and Forward
restore them; an invalid value falls back to week, today, all). Week: an `h2` per day (Monday first, the account's zone), its
lessons as row links (time, student, topic, mode icon and status; ≥ 768 px one line with 18/32/35/15 % shares) or "No lessons".
Month: ≥ 768 px a 7-column grid of day links with counts (every status but Rescheduled and Cancelled), below 768 px the list of
days that have lessons; a day opens its week with focus on that day's heading. Empty: first use (Schedule lesson) and filtered
(Clear filter); loading: a skeleton; error: an `InlineAlert` with Try again. `/tutor/lessons/new` is F3 (ux-flows). The detail
`/tutor/lessons/:lid`: the `h1` (the topic, else "Lesson with {name}"), the status, the actions of the lesson's state (Complete
primary; Mark absent, Reschedule, Edit lesson, Cancel lesson; Reopen while `reopenableUntil`; Delete apart, only when `deletable`),
then the details (student link, time, duration, format, link with **Join** in a new tab or place, topic, summary for the student,
attendance note, cancellation reason, the reschedule links both ways). Edit lesson and, at ≥ 768 px, Reschedule open in place;
below 768 px Reschedule is a bottom `Sheet`. Cancel and Delete confirm in a `ConfirmDialog`.

**Today as built (T-M3.4; FR-DASH-01 M3 part, m3-schedule-design §8):** `/tutor/today` (`features/lessons/routes/TodayPage.tsx`,
its own lazy chunk, loaded like the shells since it is the tutor's start page; data `GET /tutor/dashboard/today`, key
`['lessons','today']`, so every lessons write refreshes it). One column at every width: the `h1` greeting with the day in the account's
zone ("Hôm nay, Thứ Hai 15/12", from the answer's `date`; the session zone's day while it loads; the document title stays "Hôm nay"),
the summary line as the header's text ("{n} active students · {m} lessons today", non-breaking spaces in the counts; no tiles, no
charts), the zone note when the account's zone is not the browser's, and the quick actions **Add student** (`/tutor/students/new`, F2)
and **Schedule lesson** (primary, `/tutor/lessons/new`, F3) in the header (beside the greeting at ≥ 768 px, under the summary line
below). Then **Today's lessons** (`h2`; every status but Rescheduled, by start) and **Upcoming** (`h2`; the next 7 days' scheduled
lessons, an `h3` per day). A lesson row has the agenda's cells (time, never wrapping; student and topic breaking at spaces, the topic
clamped to two lines; mode icon and status) and two links: **Join** (primary, only for a scheduled online lesson with a link, from 15
minutes before the start to the end on the client clock, re-evaluated at each minute; a new tab, `rel="noopener noreferrer"`) and
**Open** (`/tutor/lessons/:lid`); each link's name adds the lesson (time and student) for assistive technology. Below 768 px the
cells stack and the links sit on the last line; at ≥ 768 px one line per lesson whose columns line up across the list (time, status
and links as wide as their content, student and topic sharing the rest 32:35). States: a busy skeleton while loading, an
`InlineAlert` with Try again on a failed load (focus to the `h1`), "No lessons today" (an `h3` empty state) and "No lessons in the
next 7 days". Needs attention, Review queue, Recent work, Wrap up and New assignment are not rendered (M5/M7).

**Settings as built (T-M2.6, T-M2.35; FR-SET-01, FR-SET-02):** `/tutor/settings` redirects to `/tutor/settings/workspace` (the first tab;
tabs **Workspace**, **Account**). The layout (`app/routes/settings/SettingsLayout.tsx`) is the `h1` "Settings" over a tab list of the existing tabs: a
horizontal `NavList` named "Settings sections" (router links, the current tab `aria-current="page"`), in a wrapper that scrolls sideways if it
ever outgrows the column; a task adds a tab by adding a row. **Account** (`AccountSettingsPage.tsx`, one column of at most 40rem): an `h2`
"Account", the Language row (the shell's `LanguageSwitcher` itself: it saves at once), then a form with **Display name** (`TextField`; empty
clears it and the shell shows the username) and **Time zone** (`ComboBox` over `Intl.supportedValuesOf('timeZone')` plus the current zone when
the engine does not list it) and **Save** (focusable but `aria-disabled` while nothing changed; it sends only the changed properties; success:
toast "Saved", focus stays on Save), and a "Change password" link to `/change-password`. The page reads the session again on arrival and on
window focus (another tab's change shows; the fields being edited are kept); a failed read shows a warning `InlineAlert` with Try again over
the cached values.
The Account tab's Language row has a visible "Language" label naming the switcher group (`SegmentedControl` `labelVisible`, T-M2.35 scope 8).
**Workspace** (`WorkspaceSettingsPage.tsx`, T-M2.35, the same column): an `h2` "Workspace", then one form with **Workspace name** (required;
hint: shown on the sign-in page and in the menus; the brand in `GET /meta` and the shells), **Default language** (a `SegmentedControl` with a
visible label, options from `GET /meta` `locales`) and **Default time zone** (the Account tab's `ComboBox` options rule), a hint that the two
defaults apply to students added from now on, and **Save** (`aria-disabled` while unchanged; sends `version` and only the changed properties).
Success: the settings query takes the answer and the `/meta` cache only its `displayName` (the shells show the new name at once), toast
"Saved", focus stays on Save. A 422 marks the fields and focuses the `ErrorSummary`; a 409 `STALE_VERSION` opens the conflict dialog
(`ConfirmDialog`, `settings` strings: **Reload** focuses Save afterwards, **Keep editing** the field last edited); other failures and offline
show an `InlineAlert` with Try again (never replayed). Loading: a skeleton; a failed read: an `InlineAlert` with Try again.

## 2. Student workspace (tutor view): `/tutor/students/:studentId/*`

```text
Header: Name · status · next lesson (Join) · [Schedule lesson] [Assign work] [Add note] · contact links
Tabs:   Overview | Plan | Lessons | Work | Materials | Progress | Notes | Profile
        (a tab appears when its module ships; no dead tabs; the Overview answers "what does this student need?")
```

| Tab | Route suffix | Content | M |
|---|---|---|---|
| Overview | (index) | Attention reasons, goals summary, current plan phase, last lesson summary + private note, open work, recent results (M3: Next lesson and Last lesson, T-M3.5; until then the index showed the Profile view, DEC-120 (8)) | M3→M7 |
| Plan | `/plan` | Plans (phases and items, reorderable) | M7 |
| Lessons | `/lessons` | History timeline + upcoming | M3 |
| Work | `/work` | Student activities grouped by status; assign | M5 |
| Materials | `/materials` | Shared and attached materials; share more | M4 |
| Progress | `/progress` | FR-PROG-01 | M7 |
| Notes | `/notes` | Private notes timeline | M3 |
| Profile | `/profile` | Personal info, contacts, guardians, learning profile, account (reset password, status) | M2 |

**Implemented (T-M2.5, DEC-120 (3), (8)):** `/tutor/students/:studentId` shows the header (name `h1`, status, `@username`, the contact quick
links that pass `contactHref`) and the **Profile view at the index** (personal information, contacts, note; read-only), with **no tab bar**
while Profile is the only content, no quick actions and no next lesson. When a second tab ships (M3), the Profile moves to `/profile` and the
index becomes the Overview, whose first content arrives with M3. A malformed or unknown `:studentId` shows the feature's own not-found view
inside the shell. Editing, status and reset password: T-M2.14; guardians: T-M2.15; the learning profile: T-M2.17 (DEC-124, DEC-128).

**Implemented (T-M2.14, DEC-124):** the Profile view has one **Edit profile** button in the "Personal information" heading row (under the
heading below 768 px, at the row's end from 768 px). It turns Personal information, Contacts and Note into one form in place (fields as the
add form, contacts and note expanded, "Added on" read-only, Save / Cancel); the header keeps the saved values while editing. The Personal
information list no longer shows the status: the last section **Account** (`h2`) shows it with the actions for it (Active: Pause, Archive,
Reset password; Paused: Resume, Archive, Reset password; Archived: Reactivate and a hint) and, after a reset, the one-time credentials card in
place of the actions. One form at a time: the Account actions are disabled while the profile form is open, Edit profile while a status or
reset request runs or the card is shown. Guardians: T-M2.15; the learning profile: T-M2.17 (DEC-128).

**Implemented (T-M2.15, DEC-128):** a section **Guardians** (`h2`) between Note and Account (after the profile form while it is open) lists
the student's guardians in insertion order, each with its name (`h3`), Relationship, Phone, Email (links as on the Profile view), Notes (line
breaks kept) and **Edit** / **Remove** (accessible names include the guardian's name); **Add guardian** under the list, replaced at 10 by
"Up to 10 guardians. Remove one to add another."; "No guardians added." when there are none. Loading and error states stay inside the
section. Add and Edit open one guardian form in place (Name, Relationship, Phone, Email, Notes); Remove asks first (irreversible). One form at
a time on the page: the profile form, the add-guardian form or one guardian's edit form; the others' triggers and the Account actions are
disabled meanwhile. Add student has an optional, collapsed **Guardians** section (0–10 rows). The learning profile: T-M2.17.

**Implemented (T-M2.17, DEC-140):** a section **Learning profile** (`h2`, "Hồ sơ học tập") between Guardians and Account, tutor-only
(A-008). Read view: Current level, Strengths and Weaknesses (read-only tag chips in order), Learning notes (line breaks kept) and one row
per custom field (label · value), "Not added" for empty values; values are plain text (never links or markup). Loading and error (**Try
again**, focus to the `h2`) stay inside the section; **Edit learning profile** shows once the profile has loaded. The form in place: Current
level, Strengths and Weaknesses (`TagInput`), Learning notes (counter), Custom fields (0–30 rows "Field {n}": Label, Value, Remove field
{n}; **Add field**, hidden at 30), Save / Cancel; Save sends the whole profile with its `version` (`null` before the first save) and
nothing when unchanged; a stale save opens the conflict dialog. One form at a time extends to it: while it is open every other trigger and
the Account actions are disabled (Guardians and Account hints); while another form is open, Edit learning profile is disabled with the
same hint in its section. Status and reset requests do not lock it.

**Implemented (T-M3.5, DEC-211):** the tab bar ships: **Overview · Lessons · Notes · Profile** (a horizontal `NavList` of router links
with `aria-current="page"`, `orientation="tabs"`: one row that scrolls inside its own box below the width it needs, never wraps; Plan,
Work, Materials and Progress appear with their milestones). A tab switch moves focus to the panel's first heading (the link's history
state `{ focusId }`, honoured by route focus; Back and Forward too). **Profile moved to `/profile`** with every T-M2.14/15/17 behaviour
unchanged; the **index is the Overview**: **Next lesson** (the first item of `GET …/lessons?scope=upcoming`: date and time, topic, Join
inside its window, Open) and **Last lesson** (m3-schedule-design §5.1: the first history row of page 1 that has started: date and time,
status, topic, the summary for the student and the private note's excerpt in the tutor-only style, Open: the previous lesson is one click
from the student page). The header adds the next lesson (a link to it, with Join inside its window; "No upcoming lesson" without one),
**Schedule lesson** (primary, → `/tutor/lessons/new?student=:sid`) and **Add note** (→ `/notes?new=1`, the editor open and focused); the
contact quick links stay under it. **Lessons** (`/lessons`): Upcoming, then the history newest first (date and time never wrapping, status,
topic, a 3-line summary, the note excerpt labelled "Private note"), "Load more" by pages of 20 (focus to the first new lesson). **Notes**
(`/notes`): the private notes (tutor-only), the link filter All / Linked to a lesson / Not linked (`?link=lesson|none`), Add note, pinned
first then a separator ("Other notes"), each note its date, a pin marker, the rendered Markdown body (security.md §6), a link to its lesson
and Edit / Pin / Delete (one editor at a time, unsaved guard, delete confirmed; focus rules in the T-M3.5 UI rules), "Load more". The
lesson detail shows the lesson's notes the same way (without the filter; read-only on a rescheduled lesson). The router composes the
features (the lessons header line into the students layout, the notes section into the lesson page); no feature imports another.
**Students list (T-M3.5, FR-STU-02):** the next lesson ("14:00, 15/12/2026" in the account zone, the time and the date never
breaking): a **Next lesson** column at ≥ 1280 px (20 %, the other shares × 0.8; "—" without one), a labelled line of the name cell from
768 to 1279 px (T-M2.5's four columns need the whole 736–752 px table there: AC12 (t); ruled by DEC-222, OQ-1; "—" without one) and a labelled line of the card below 768 px; and the sort **Next lesson** (the default: no `sort`
param, sends `nextLesson`) · **Name** (`sort=name`, `fullName,asc`) · **Newest** (`sort=newest`, `createdAt,desc`); an unknown value is
the default.

## 3. Student navigation (mobile-first)

| Item | Route | Content |
|---|---|---|
| **Home** | `/student/home` | Goals, To do, Next lesson, Recent results |
| **Work** | `/student/work` | To do / Submitted / Done; opens `/student/work/:id` → attempt `/student/attempts/:id` → result `/student/attempts/:id/result` |
| **Lessons** | `/student/lessons` | Upcoming + history; detail `/student/lessons/:id` |
| **Plan** | `/student/plan` | Visible plans (M7) |
| **More** | sheet | Materials `/student/materials`, Progress `/student/progress` (M7), Account `/student/account`, Log out |

At < 768 px: a bottom tab bar (Home, Work, Lessons, Plan, More), with labels always visible. At ≥ 768 px: a top bar with the same items (More is expanded inline).

Implemented in T-M2.11 (DEC-112): the student shell lists only routes that exist (**Home** for now, plus More). Below 768 px the bottom tabs
(`BottomTabs`: Home, More; safe-area padding; the page is padded so nothing sits behind them) and **More** opens a bottom `Sheet` with the account
section (language, Change password, Log out; Account `/student/account` joins with T-M2.7). At ≥ 768 px "More expanded inline" means: the items
in the top bar, and More's account items in the **account menu** (the button with the user's name, top right), as for the tutor at ≥ 1024 px.
Unknown paths under `/student/…` show the 404 inside the shell.
**Built in T-M2.7 (DEC-204, DEC-205):** **Home v0** (`/student/home`): the `h1` Home, under it one paragraph greeting by the time of day in the
account's time zone (04:00–11:59 morning, 12:00–17:59 afternoon, else evening) with the student's full name from `GET /student/account` (no name
while it loads or when it fails, no alert), then the empty state (Goals, To do, Next lesson, Recent results arrive with M3, M5, M7). **Account**
(`/student/account`, a lazy chunk): the `h1` Account, Name and Username (a description list; a skeleton while loading; a failed read shows its
alert with Retry in that block only), the Language switcher, Time zone with Save (the tutor's Account form without Display name), and Change
password. The account section (More sheet below 768 px, account menu at ≥ 768 px) shows an **Account** link above Change password for a student
only; the nav items stay Home (and More). The student shell now holds the toast region, above the bottom tabs below 768 px.
**Lessons as built (T-M3.7; FR-LES-07, FR-DASH-03 M3 part, m3-schedule-design §5.1, §6, §9):** the nav item **Lessons** ("Buổi học",
icon `CalendarDays`, `/student/lessons`, after Home; the bottom tabs are Home, Lessons, More). `/student/lessons`
(`features/lessons/routes/StudentLessonsPage.tsx`, its own chunk; read-only, no booking): one column within 40rem at every width, the `h1`
Lessons (the zone note when the account's zone is not the browser's), then **Upcoming** ("Sắp tới", `h2`; `GET /student/lessons?scope=upcoming`:
the next 30 days, a lesson in progress until its end) and **History** ("Đã học", `h2`; `scope=history`, newest first, pages of 20 with
**Load more** "Xem thêm": focus stays on it while pages remain, then moves to the first new lesson's link). A row: the date and time
(the link to the lesson, a 44 px target, each part never wrapping), the status, the topic (breaking at spaces; "No topic" when empty),
the format, and **Join** ("Vào lớp", a new tab, `rel="noopener noreferrer"`) only for a scheduled online lesson with a link from 15 minutes
before the start to its end on the client clock, re-evaluated each minute (the T-M3.4 helper; a focused Join stays until it loses focus).
States: a skeleton per section, an `InlineAlert` with Try again per section (focus to the section heading), "No lessons in the next 30
days" and the History first-use empty state. `/student/lessons/:lid` (`StudentLessonPage.tsx`): the `h1` (the topic, else "Lesson
{day}"), the status and Join (header action, in its window only), then Time, Format (with "Join appears 15 minutes before the start" for an
online lesson before its window; the meeting link itself is not shown), Place (in person) and **Lesson summary** (COMPLETED only). Another
student's, a rescheduled, an unknown or a malformed id: the not-found view with "Back to lessons". Only `StudentLessonResponse` fields
are shown: never a cancel reason, an attendance note or a private note (ADR-0016; E2E-checked on every student page). **Home:** the
**Next lesson** card ("Buổi học tới", `h2`; the first `scope=upcoming` lesson as a row with Join, or "No lessons in the next 30 days")
between the greeting and the empty state (now "Your tasks and results will appear here"). Home itself stays in the student shell's chunk;
the card is the lessons feature's own chunk, which the router hands to Home as a loader and Home loads only while online (the shell's
first visit loads no lessons code, and Home still renders offline after any student page). Offline the card shows its loading line
(or its last answer) and never an alert; nothing is requested until the network is back. Home's content is one column within 40rem
(T-M2.39 (b)).
**During an attempt** the navigation is hidden: a focused header shows the title, timer, save status and Exit (autosaved).

## 4. Public routes

`/login` · `/change-password` (forced, or from account) · `/` → redirect by role · `*` → 404 page (with a link home) · `/forbidden` (403).

Implemented in T-M2.4: `/` has no page (the M1 landing page is gone): it redirects a `TUTOR` to `/tutor/today`, a `STUDENT` to `/student/home`, a
session that must change its password to `/change-password` and an anonymous visitor to `/login`. `/login`, `/change-password` and `/forbidden`
share the public frame (a toolbar with the workspace name and the language switcher, then one 400 px column; the workspace name since
T-M2.11, with a full-text tooltip). At ≥ 768 px (`md`) the toolbar is one row (the name at the start, truncated to one line; the switcher at the end);
below 768 px it is two fixed rows in every state (AC11 (a), (j), DEC-114): a full-width name row, two lines tall (the name or the compact error
wraps to at most two lines; the loading skeleton sits in the same box, so the `h1` never moves), then the end-aligned switcher row. "Change password" and "Log out" are in the shells' account
section (T-M2.11). The top-level `*` 404 is for paths outside the shells; `/tutor/*` and `/student/*` unknown paths render the 404 inside their
shell, after the role guard.

## 5. Full route inventory

```text
/tutor/today
/tutor/students                     /tutor/students/new
/tutor/students/:sid                /tutor/students/:sid/{plan|lessons|work|materials|progress|notes|profile}
/tutor/schedule?view=week|month&date=YYYY-MM-DD&student=:sid
/tutor/lessons/new?student=:sid     /tutor/lessons/:lid     /tutor/lessons/:lid/wrap-up
/tutor/review                       /tutor/review/:attemptId
/tutor/library                      → redirect /tutor/library/materials
/tutor/library/materials?folder=&q=&kind=&tag=      /tutor/library/materials/:mid
/tutor/library/lesson-templates     /tutor/library/lesson-templates/:ltid
/tutor/library/questions?q=&type=&tag=&difficulty=  /tutor/library/questions/new?type=  /tutor/library/questions/:qid
/tutor/library/assignments          /tutor/library/assignments/new   /tutor/library/assignments/:aid
/tutor/library/assessments          /tutor/library/assessments/new   /tutor/library/assessments/:aid
/tutor/progress
/tutor/settings/{workspace|account|metrics|question-types|security|storage}
/student/home  /student/work  /student/work/:saId  /student/attempts/:atId  /student/attempts/:atId/result
/student/lessons  /student/lessons/:lid  /student/plan  /student/materials  /student/materials/:mid  /student/progress  /student/account
```

URL rules: filters, tabs and views live in the URL (shareable, and Back works). IDs appear in the path, never in query strings, and never with personal data.

## 6. Page anatomy (all pages)

```text
┌ App shell (nav) ──────────────────────────────────────────────────────────────┐
│ PageHeader: [breadcrumb (≤2 levels)]  H1 title   context line   [primary action] [⋯ secondary]
│ (optional) Tabs / FilterBar
│ Content: one primary column (max 1200 px); an optional secondary column ≥ 1280 px only
└───────────────────────────────────────────────────────────────────────────────┘
```

Exactly **one** primary action per page. Destructive actions sit in the `⋯` menu or at the end of forms, never next to the primary action.
