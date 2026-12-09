-- T-M3.1: lessons module (data-model.md §2 lessons, m3-schedule-design.md §2). lesson_session without
-- source_template_id (M4, with lesson_template); no lesson_session_material (M4) or idempotency_record (M5).
-- body_html (the tutor's plan, DEC-026) has no API field in M3: the column exists, nothing writes it yet.

CREATE TABLE app.lesson_session
(
    id                  uuid        NOT NULL,
    student_id          uuid        NOT NULL,
    title               text        NULL,
    starts_at           timestamptz NOT NULL,
    duration_minutes    integer     NOT NULL,
    mode                text        NOT NULL,
    meeting_url         text        NULL,
    location            text        NULL,
    status              text        NOT NULL,
    status_changed_at   timestamptz NULL,
    cancel_reason       text        NULL,
    attendance_note     text        NULL,
    rescheduled_to_id   uuid        NULL,
    body_html           text        NULL,
    summary_for_student text        NULL,
    completed_at        timestamptz NULL,
    created_at          timestamptz NOT NULL,
    updated_at          timestamptz NOT NULL,
    created_by          uuid        NULL,
    updated_by          uuid        NULL,
    version             bigint      NOT NULL DEFAULT 0,
    CONSTRAINT pk_lesson_session PRIMARY KEY (id),
    CONSTRAINT fk_lesson_session__student_id FOREIGN KEY (student_id) REFERENCES app.student (id) ON DELETE CASCADE,
    -- SET NULL never fires through the API: a reschedule target cannot be deleted (design §4).
    CONSTRAINT fk_lesson_session__rescheduled_to_id FOREIGN KEY (rescheduled_to_id)
        REFERENCES app.lesson_session (id) ON DELETE SET NULL,
    CONSTRAINT ck_lesson_session__duration_minutes CHECK (duration_minutes BETWEEN 5 AND 600),
    CONSTRAINT ck_lesson_session__mode CHECK (mode IN ('ONLINE', 'OFFLINE')),
    CONSTRAINT ck_lesson_session__status
        CHECK (status IN ('SCHEDULED', 'COMPLETED', 'STUDENT_ABSENT', 'CANCELLED', 'RESCHEDULED')),
    CONSTRAINT ck_lesson_session__mode_fields
        CHECK ((mode <> 'OFFLINE' OR meeting_url IS NULL) AND (mode <> 'ONLINE' OR location IS NULL)),
    CONSTRAINT ck_lesson_session__completed_at CHECK ((completed_at IS NOT NULL) = (status = 'COMPLETED')),
    CONSTRAINT ck_lesson_session__rescheduled CHECK (status <> 'RESCHEDULED' OR rescheduled_to_id IS NOT NULL)
);

-- Range queries (schedule, Today) by start.
CREATE INDEX ix_lesson_session__starts_at ON app.lesson_session (starts_at);
-- A student's upcoming and history lists, and the students list's next lesson (through lesson_scheduled_v).
CREATE INDEX ix_lesson_session__student_id_starts_at ON app.lesson_session (student_id, starts_at);
CREATE INDEX ix_lesson_session__status_starts_at ON app.lesson_session (status, starts_at);
-- One original per rescheduled copy; also the lookup behind "a lesson rescheduled into this one blocks its delete".
CREATE UNIQUE INDEX ux_lesson_session__rescheduled_to_id ON app.lesson_session (rescheduled_to_id);

-- Read-only view owned by lessons, read by the students list query (the DEC-211 (6) exception to "no cross-module
-- joins"). No time filter: the reader binds :now from the Clock bean and keeps rows with ends_at > :now.
CREATE VIEW app.lesson_scheduled_v AS
SELECT student_id,
       id                                                AS lesson_id,
       starts_at,
       starts_at + duration_minutes * interval '1 minute' AS ends_at
FROM app.lesson_session
WHERE status = 'SCHEDULED';
