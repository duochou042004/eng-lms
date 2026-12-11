# T-M3.5 security review

Reviewer: security-reviewer agent (fresh context, read-only), PR #289, head `0797adb`. Returned as text; recorded by the LC (L-06).
56,759 tokens, 13 tool uses, 1.5 min.

**Verdict: `SEC-REVIEW T-M3.5: APPROVED`.** No S1–S3. S4-1 and S4-2 fixed by the LC (`2593d4d`) before the QA+UX review.

## Record (LC copy of the returned report)
- Renderer tests pass (`pnpm test --run src/lib/markdown`: 2 files, 18 tests); no backend verify (no backend change); the link rule
  checked separately with the browser's URL parser.
- (1) `web/src/lib/markdown`: React elements only; every input character ends as text (`<script>`, `<img onerror>`, entities shown as
  typed); no raw-HTML prop, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `DOMParser` or `srcdoc` in `web/src`.
  `safeHref.ts` parses first, then checks the scheme against http/https/mailto, so parser clean-up cannot smuggle a scheme: mixed case,
  tab or LF in the scheme, a leading U+0001 or U+0000, `javascript&#58;`, `javascript&colon;`, `%6Aavascript:`, `data:`, `vbscript:`,
  `file:`, protocol-relative `//` and relative URLs all render as text. a link `[x]` followed by `(javascript:alert(1))` stops at the first `)`, refused; whitespace
  inside the parentheses stops a link; links get `target="_blank"` and `rel="noopener noreferrer"`, link text is plain text. Linear time:
  closing markers looked up in a per-line table, one-character advance on a failed match, nesting depth 2, no backtracking; the two
  line regexes cannot backtrack badly.
- (2) Notes stay tutor-only: notes and `noteExcerpt` only in `features/notes`, `features/lessons` (`WorkspaceLessons.tsx:64-71`,
  `LessonDetailPage`) and `app/router.tsx`, all under `/tutor` (tutor role); the `/student` branch (`router.tsx:183-210`) has only home
  and account; every API call goes to `/api/v1/tutor/**`; no note text in URLs (`?new=1`, `?link=`, ids), titles, toasts, aria labels,
  the students list or logs.
- (3) No change under `backend/` or `api/`; the `nextLesson` cast is web typing only (T-M3.12, DEC-222 OQ-2).
- (4) `routeAnnouncement.ts:36-38` takes a string id, `getElementById`, `.focus()`; producers are fixed ids
  (`StudentWorkspacePage.tsx:109-112, 156`); links from server-issued ids under `/tutor/...` (`NotesList.tsx:189`,
  `WorkspaceOverviewTab.tsx:46,70`); `listSearch` re-encoded into `/tutor/students` search params only.
- S4-1 `noRawHtml.test.ts:4-5,193-196`: the text search misses a computed prop name (`{...{['dangerously'+'SetInnerHTML']: …}}`) and the
  DOM HTML writers; oxlint `react/no-danger` was off. Fix: enable it and search the writers.
- S4-2 `Markdown.test.tsx:43-52,110-114`: the hostile list lacked a leading control character, the entity forms and `%6Aavascript:`
  (refused today). Fix: add them.
- Not done: E2E, the app, the gate, backend suites; linear time beyond the unit test rests on reading the code.
