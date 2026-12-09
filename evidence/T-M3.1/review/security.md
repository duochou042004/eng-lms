# T-M3.1-G3-sec (LC copy of the reviewer report)

SEC-REVIEW T-M3.1 (security-reviewer, PR #268 at c6ba10d; 100,899 tokens, 11.2 min incl. its test wait)
Verdict: SEC-REVIEW T-M3.1: APPROVED. No S1/S2.
S3-1 the SECRET-* scan never requested GET /student/lessons?scope=upcoming (PolicyRegistry.java:135) -> LC fix: second registry sample for scope=upcoming (student and tutor).
S4-1 prod logging guard: JDBC bind loggers (org.hibernate.orm.jdbc.bind, org.hibernate.SQL, org.springframework.jdbc) outside WATCHED; runtime change via an exposed actuator `loggers` endpoint -> LC fix: the three added to WATCHED (tests); the actuator limit recorded in security.md §10.
S4-2 bidi/format characters (U+202E, U+200B) accepted in meetingUrl -> LC fix: \p{Cf} refused in url() (INVALID_FORMAT, tests). Free-text fields: tutor-authored, left as is; web shows link text with bidi isolation (T-M3.3/T-M3.5 note).
S4-3 range bounds without a year limit (likely 500 from PostgreSQL) -> LC fix: from/to within 10 years of now, else INVALID_VALUE (test).
S4-4 noteExcerpt not @TutorPrivate -> LC fix: marked. LessonsApi.requireSessionOf resolves RESCHEDULED: note for T-M3.2 / future student callers.
Checklist security.md §11 1-8 passed (see the PR review text); D3 and D7 reviewed: fine.
