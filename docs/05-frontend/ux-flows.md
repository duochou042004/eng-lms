# Critical UX Flows (with step budgets)

> Trace: SPEC §28, §29, §48–§50, §60.F; NFR-UX-01. A **step** = one deliberate user action: a click or tap that changes the view or state,
> or a completed field entry. Typing inside one field counts as one step. Budgets are measured by E2E step counters
> (`e2e/support/steps.ts`) and are part of the acceptance criteria. Each flow is validated at 360, 768 and 1280 px.

## F0 Sign in (FR-AUTH-03, T-M2.4): budget ≤ 3 steps, one screen

```text
[1] Username   [2] Password   [3] Sign in (or Enter)   → the role home, or the safe ?next= of the role (security.md T18)
```

"Remember me on this device" is optional and unticked by default (shared-device hint, DEC-093). A first sign-in with a temporary password adds the
forced change on `/change-password` (current, new, repeat, submit). Measured by `e2e/tests/auth.spec.ts` (`steps-login` record).

## Shell flows (T-M2.11, DEC-112 (5))

- **Log out** (FR-AUTH-04): ≤ 2 steps from any shell page at every viewport: open the account section (the account menu button, the tutor's
  menu button below 1024 px, or the student's More tab below 768 px), then Log out → `/login`. Measured by `e2e/tests/shells.spec.ts`
  (`steps-logout-*`). A failed call (offline, an error answer) keeps the page and the open account section and says the user is still signed in;
  pressing Log out again is the retry (T-M2.13, DEC-155).
- **Switch the language:** 1 step on the public pages (the switcher in their toolbar row); ≤ 2 from a shell page (open the account section,
  pick a language). Was 1 step everywhere (T-M1.9) until the shell's switcher moved into the account section. Measured by
  `e2e/tests/route-focus.spec.ts` (`steps-switch-language`).

## F1 After-lesson wrap-up (SPEC §48): budget ≤ 7 steps, ≤ 60 s

Entry points: Today → lesson row → **Wrap up**; or the lesson detail → **Wrap up**; or the student workspace → the last lesson card.

```text
[1] Tap "Wrap up" on today's 19:00 lesson (Nguyễn A)
    Sheet (mobile) / side panel (desktop) opens, prefilled: Status = Completed ✓
[2] Type summary for student ("Present perfect vs past simple; practised 20 sentences")
[3] Type private note ("Still confuses have/has")                      (optional)
[4] Materials: search "present perfect" → pick "Grammar - Present Perfect.pdf"    (or drop a file)
[5] Homework: pick existing "Present Perfect #3"  – or –  Quick assignment: title + instructions (due defaults to the next lesson)
[6] (optional) "Schedule next lesson" toggle — prefilled Thu 19:00, 90 min, same link
[7] Save  →  toast "Lesson wrapped up · Open lesson" (every part stays editable from the lesson detail; there is no composite undo, DEC-027)
```

Design rules: a single scroll area; sections are collapsed until used, with chips showing what is filled; keyboard `Ctrl/⌘+Enter` saves; the Save
button is sticky at the bottom on mobile; the unsaved-changes guard is on. Failure: the error summary stays in place, nothing is half-saved (atomic command).

## F2 Add student (SPEC §49): budget ≤ 6 steps, ≤ 90 s

```text
[1] Students → "+ Add student"   (or "+ New → Student")
[2] Full name "Nguyễn Văn An"  → username suggestion "nguyenvanan" (✓ available); the password is generated on Create and shown on the credentials card
[3] (optional) expand "Contact" → phone / Zalo
[4] (optional) expand "First goal" → title "TOEIC 650", metric (or create inline), current 570, target 650   (from M7: T-M7.2, DEC-102)
[5] Create
[6] Credentials card → "Copy message" (paste into Zalo) → "Open workspace"
```

Step 2 (DEC-097 (2), confirmed DEC-098): the server generates the password on Create unless the tutor types one; "regenerate" later is the
password-reset action (no password-suggestion endpoint). The template step (SPEC §49 step 7) is P2 (OQ-04). Nothing else is required, and the student is usable immediately (NFR-UX-02).

**Implemented (T-M2.5, DEC-120):** Students → **Add student** (the list's primary action; "+ New" arrives later) → Full name (the username
follows the name until edited; "Available" / "Taken" / "Not a valid username") → optional collapsed Password, Contact (email, phone, up to 30
handles), Guardians (T-M2.15: 0–10 rows of name, relationship, phone, email and notes; an all-empty row is left out) and Note → **Create** →
the credentials card (focus on "Student created") → **Copy message** → **Open workspace**. The Guardians section is optional and collapsed, so
F2 without guardians keeps its steps; no first goal until T-M7.2 (DEC-102). Measured by `e2e/tests/students-list.spec.ts` (`steps-f2` record): 6 counted steps at
360, 768 and 1280 px, with ux-flows step [3] "expand Contact → phone" counted as one step as listed above (strictly, the expand click and the
phone entry are two actions); the wall time is reported, not asserted (DEC-093). Keyboard-only F2: `keyboard-f2` record.

## F3 Schedule a lesson: budget ≤ 5 steps

```text
[1] "+ New → Lesson" (or student header "Schedule lesson": the student is prefilled)
[2] Student (combobox; recent students first)  [3] Date + time (smart defaults: next free slot on the same weekday as the last lesson)
[4] (optional) template / meeting link (defaults to the student's last link)     [5] Save
```

**As built (T-M3.3):** no "+ New" menu exists in M3, so the entry is the Schedule page's **Schedule lesson** button or
`/tutor/lessons/new?student=:sid` (the student header link is T-M3.5). Choosing the student fills, in the fields not yet
changed, the defaults of m3-schedule-design §9 from that student's last lesson (§5.1): its duration (else 60), mode and link
or place, and the next same weekday at its local time that is still ahead (else the next full hour today). Date and time are
the account's time zone (the page names the zone when it differs from the browser's). The optional private note adds no
step when empty. Measured by `e2e/tests/lessons.spec.ts`: from the button **3 steps** (Schedule lesson → student → Schedule;
`steps-f3-button`), from `?student=` with a typed date, time and note **5 steps** (`steps-f3-url`). An overlap adds the
warning: **Schedule anyway** (1 step) or **Change time** (focus back to the time).

**As built (T-M3.5): from the student header.** Every workspace tab shows **Schedule lesson** in the header; it opens
`/tutor/lessons/new?student=:sid` with the student preselected and the defaults applied. Measured by `e2e/tests/workspace.spec.ts`
(`steps-f3-header`): Schedule lesson → date → Schedule, **3 steps**.

## F4 Create an assessment (SPEC §50): budget ≤ 12 steps for 2 sections × 5 picked questions (excluding typing question content)

```text
Library → Assessments → "+ New" → name → [Section 1: title] → "Add questions" panel (search/filter bank, multi-select, Add)
→ "+ Section" → pick questions → Settings (time limit, pass mark, attempts, result policy) → Save → "Assign" (students, due) → Assign
```

Builder layout: at ≥ 1024 px, the structure outline sits on the left (drag or keyboard reorder), the item editor or preview in the centre, and the question-bank
panel on the right as a drawer. At < 1024 px, the outline becomes a collapsible list and the bank opens as a full-screen sheet. Autosave draft every 10 s.

## F5 Grade a submission: budget ≤ 4 steps per auto+manual attempt

```text
[1] Review → first item   [2] For each manual response: score (keyboard: digits, Tab)   [3] Overall comment (optional)
[4] "Publish & next" (or "Save draft")
```

The layout shows the student's response and the answer key or rubric side by side at ≥ 1024 px, stacked below that. Audio has a waveform-less player with ±5 s buttons
and timestamp insertion into a comment (`[00:12]` button).

## F6 Assign existing work to a student: budget ≤ 4 steps

Student header "Assign work" → search the library activity → due date (default +7 days) → Assign.

## F7 Edit a learning plan: budget ≤ 3 steps per common operation

Add an item (`+` in the phase → title → Enter). Reorder (drag, or keyboard: focus the handle → Space → arrows → Space). Move to another phase (`⋯` → Move to…).
Change status (click the status chip → choose).

## F8 Student does homework (SPEC §29): budget ≤ 5 steps from login to submit (excluding answering)

Login → Home "To do" → item → Start → (answer; autosave) → Submit → confirmation → result or "waiting for review".

## F9 Student checks progress and feedback: ≤ 2 steps from Home

Home → "Recent results" item → the result page with feedback. Or More → Progress.

## F10 Reset a student's password (FR-AUTH-07, T-M2.14): budget ≤ 3 steps

From the student's workspace page, Account section: **Reset password** → the confirmation names the student and the consequences
(signed out everywhere, a new password at the next sign-in, 7-day expiry) → **Reset password** (danger) → the credentials card replaces the
Account actions (focus on "New temporary password") → **Copy message** (the same localised message as F2). **Done** closes the card (focus
back to Reset password); it is not counted. E2E: `e2e/tests/students-account.spec.ts` (step log `evidence/T-M2.14/records/<project>/steps-f10.json`,
3 steps at 360, 768 and 1280).

## F11 Add a guardian (FR-STU-03, T-M2.15): budget ≤ 3 steps

From the student's Profile view, Guardians section: **Add guardian** (the form opens after the list, focus on Name) → type the name →
**Save** (the guardian is appended, "Guardian added" toasts, focus on its **Edit**). Relationship, phone, email and notes are optional and not
counted. E2E: `e2e/tests/students-guardians.spec.ts` (step log `evidence/T-M2.15/records/<project>/steps-f11.json`, 3 steps at 360, 768 and 1280).

## F12 Update a learning profile (FR-STU-04, T-M2.17): budget ≤ 3 steps

From the student's Profile view, Learning profile section: **Edit learning profile** (the form opens in place, focus on Current level) →
type a weakness and press Enter (the chip is added, focus stays in the input) → **Save** ("Learning profile saved" toasts, focus on **Edit
learning profile**). Text left in a tag input is committed by Save. E2E: `e2e/tests/students-learning-profile.spec.ts` (step log
`evidence/T-M2.17/records/<project>/steps-f12.json`, 3 steps at 360, 768 and 1280).

## Quick note (FR-NOTE-03, T-M3.5): budget ≤ 2 steps to the open editor

From any workspace tab, the header's **Add note** opens the Notes tab (`/notes?new=1`) with the new-note editor open and focused (the
link's history state names the field as route focus target); then type and **Save note** (focus back on **Add note**, "Note added"
toasts). Cancel or Save drops `?new=1` in place, so Back never reopens it. Measured by `e2e/tests/workspace.spec.ts`
(`steps-quick-note`): **1 step** to the focused editor, keyboard only (Tab to Add note, Enter). The Notes tab's own **Add note** and the
lesson detail's notes section open the same editor in place.

## Flow review checklist (UX reviewer)

- [ ] The budget is met at all 3 viewports (E2E counter evidence).
- [ ] Defaults are smart (dates, times, durations, links, due dates) and every default is visible and editable.
- [ ] No mandatory field beyond the documented minimum.
- [ ] The flow can be completed with the keyboard only; focus lands logically after each step.
- [ ] Failure at any step keeps the user's input.
- [ ] Success feedback says what happened and offers the next logical action.
