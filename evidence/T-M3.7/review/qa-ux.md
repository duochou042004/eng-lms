# T-M3.7 — combined QA + UX review (tier M)

QA-VERDICT T-M3.7: PASS WITH MINOR
UX-REVIEW T-M3.7: APPROVED

Reviewer: qa-evaluator (fresh context, following the qa-evaluator and ux-reviewer definitions) · PR #291 · product code `2f6099f`, head
`64f8b42` · 2026-12-12 · 140,122 tokens, 10.7 min agent time. LC record of the reviewer's text report.

## Environment
Packaged app on its own E2E database (`./scripts/e2e-run.sh`; the PO's dev DB untouched). A scratch spec using roles and visible text only
(`e2e/tests/zz-qa-m37.spec.ts`, deleted after), Chromium at phone-small 360×740, tablet 768×1024, laptop 1280×800. Data planted through the
tutor API: student A with 11 named lessons and 22 older fillers (in progress with a 125-character Vietnamese title and a private note; +10 min;
+3 h; offline in 3 days; +29 days; +31 days; completed with a summary, two private notes and an attendance note; cancelled in the past with a
reason; cancelled next week with a reason; absent with an attendance note; a past SCHEDULED lesson titled with a 64-character word); student B
one lesson; C none; D 45 history lessons. Verdict drafted before reading the diff. Clean-up: scratch spec deleted, `git checkout --
evidence/T-M3.7`, `git status` clean except the untracked `evidence/*/records/`. Screenshots local only.

## AC results
| AC | Scenario | Viewports | Result |
|---|---|---|---|
| AC1 Upcoming | In-progress first with Join; +10 min Join; +3 h no Join; offline lesson shows a location, no Join; +29 days listed; +31 days absent; next week's cancelled lesson in History, not Upcoming. | 3 × vi/en | Pass |
| AC1 History / Load more | Newest first. 27 rows: the button disappears, focus to the first new row's link. 45 rows: after the first Load more focus stays on "Xem thêm" (40 rows); after the second, to the first new row. | 3 | Pass |
| AC1 Join window (client clock) | `page.clock` stepped every 30 s: no Join at −16:30 to −15:00; shown at −14:28; still at +59:00 and +60:00; gone at +60:31 and after a reload past the end, on detail and list. | 3 | Pass (minute tick, as specified) |
| AC1 Summary | Only the COMPLETED detail shows "Tóm tắt buổi học" / "Lesson summary"; cancelled, absent, past-SCHEDULED none. | 3 × vi/en | Pass |
| AC1 Isolation | A opening B's lesson URL, a random UUID or `abc`: "Không tìm thấy buổi học" / "Lesson not found" with "Back to lessons" (API 404). | 3 × vi/en | Pass |
| AC2 Privacy | No `SECRET-NOTE*`, `SECRET-CANCEL*`, `SECRET-ATT*` in page text or DOM of any student page (Lessons populated and after Load more; join/upcoming/completed/cancelled/absent/past details; Home; empty pages). None of the 62 `/api/v1/student/**` responses held them, nor the keys `cancelReason`, `attendanceNote`, `noteExcerpt`, `notes`; completed and cancelled bodies hold only id, startsAt, durationMinutes, title, mode, meetingUrl, location, status, summaryForStudent. | 3 | Pass |
| AC3 Home card | "Buổi học tới" with the in-progress lesson and Join; C sees "Chưa có buổi học nào trong 30 ngày tới."; content within 40 rem (no content element wider than 641 px at 768 and 1280). | 3 × vi/en | Pass |
| AC3 Offline Home | Loaded /student/lessons, offline, Home tab: greeting without the name (T-M2.7), the card's loading bar, the empty state, 0 alerts; back to Lessons offline shows the cached list. | 3 × vi/en | Pass (UX-1) |
| AC5 | axe (WCAG 2.2 AA tags) 0 violations in every state, language, viewport; no horizontal scroll (incl. the 64-character word at 360); no mid-word break on the long title (row, detail h1); date links 44 px; Tab order skip link, brand, Home, Lessons, account, row links; Load more and Try again reached by Tab. | 3 × vi/en | Pass |
| AC6 / scope | Backend diff empty. One assertion replaced (`["Trang chủ"]` → `["Trang chủ", "Buổi học"]`, scan (a)) and its unit twin; the offline spec only gains assertions; no test weakened; old empty-state copy unreferenced; no new shortcut marker, existing ones do not fire; no untraced feature. | n/a | Pass |

## Findings
| ID | Sev | Summary | Steps | Expected | Actual | Evidence |
|---|---|---|---|---|---|---|
| UX-1 | S4 | Offline, the Home card shows a loading bar with no "Buổi học tới" heading. | Load /student/lessons online, go offline, tap Home. | Allowed by the packet ("keeps the last data or its loading line"); ideally the section keeps its heading and could show the upcoming data cached from Lessons. | An unlabelled grey bar between the greeting and the empty state (the heading lives in the lazily loaded card code, loaded only online); the bar's `output` is named "Đang tải buổi học tới". | `laptop/student-home-offline-vi.png` / `-en` |
| UX-2 | S4 | When both lists fail, two identical alerts, each with a "Thử lại" / "Try again" button of the same accessible name. | `/student/lessons?*` → 500, open /student/lessons. | One alert, or retry names that say which list. | Two identical alerts under "Sắp tới" and "Đã học". | `phone-small/student-lessons-error-vi.png` |
| QA-1 | S4 (note) | At 360 px the date link can break between the time and the date ("09:38–10:38," / "Wednesday 2 Dec 2026"). | en History at phone-small. | Date and time never wrap. | Each part stays whole; the break only between them, which meets the rule (DEC-222 ruling). | `phone-small/student-lessons-populated-en.png` |

No S1, S2, S3 or SCOPE findings.

## UX checklist
Hierarchy: one h1 per page, h2 for Sắp tới / Đã học and Buổi học tới, one column; Join only in its window. System: `ui/` and tokens only
(`var(--size-reading-max)`, `var(--space-*)`, no raw values); status badges with icons. States: loading skeletons, first-use and no-upcoming
empty states, error with Try again in vi/en, offline, populated, not found; no layout shift seen. Responsive: bottom tabs Trang chủ / Buổi học /
Thêm below 768 px, top bar from 768 px; long Vietnamese titles wrap at spaces. Copy: vi labels match the packet; both languages read naturally.
An empty Upcoming is a line, an empty History an EmptyState box: deliberate, fine.

## Rulings on the implementer's deviations
1. Two sections instead of tabs: accepted (IA §3 "Upcoming + history", one column, no tab control named).
2. Meeting link text hidden on the detail: accepted (Join is the only way in and respects the window; the pre-window line explains it; the URL
   stays in the student DTO as the API intends).
3. No summary on rows: accepted (FR-LES-07 / AC1 met on the detail).
4. Shared-component changes: accepted (`LessonWhen` updated at its tutor caller `TimelineRow`; `useFocusWhenLoaded` moved unchanged;
   `JoinLink` widens its prop type); tutor pages not re-run here (gate and CI cover them).

## Coverage (each cell: vi and en, axe, overflow, 40 rem at ≥ 768 px, privacy scan)
| Screen-state | 360 | 768 | 1280 |
|---|---|---|---|
| student-lessons-populated / -more / -empty / -loading / -error / -offline | vi+en | vi+en | vi+en |
| student-lesson-join / -upcoming / -completed / -cancelled / -absent / -pastscheduled / -offline(mode) | vi+en | vi+en | vi+en |
| student-lesson-not-found (B's lesson, random UUID, malformed id) | vi+en | vi+en | vi+en |
| student-home-next / -next-none / -loading / -error / -offline | vi+en | vi+en | vi+en |

Join-clock, Load-more focus and Tab order ran at all three viewports in vi only (behaviour checks; each state they reach has an en shot).

## Not verified
No hands-on Browser-pane session (scripted Playwright Chromium with planted data plus screenshot review); focus-ring visibility; ×20 repeats;
WebKit and the phone, tablet-land, desktop projects; screen reader beyond accessible names; tutor screens after the shared-component changes
(gate and CI cover them).
