-- T-M3.2: notes module (data-model.md §2 notes, m3-schedule-design.md §2). teacher_note without activity_id and
-- student_activity_id (M5, with their targets). Notes are hard-deleted (DEC-211 (9)); a linked note blocks its
-- lesson's delete through the API (design §4), so ON DELETE SET NULL never fires from the API.

CREATE TABLE app.teacher_note
(
    id                uuid        NOT NULL,
    student_id        uuid        NOT NULL,
    body              text        NOT NULL,
    pinned            boolean     NOT NULL DEFAULT false,
    lesson_session_id uuid        NULL,
    created_at        timestamptz NOT NULL,
    updated_at        timestamptz NOT NULL,
    created_by        uuid        NULL,
    updated_by        uuid        NULL,
    version           bigint      NOT NULL DEFAULT 0,
    CONSTRAINT pk_teacher_note PRIMARY KEY (id),
    CONSTRAINT fk_teacher_note__student_id FOREIGN KEY (student_id) REFERENCES app.student (id) ON DELETE CASCADE,
    CONSTRAINT fk_teacher_note__lesson_session_id FOREIGN KEY (lesson_session_id)
        REFERENCES app.lesson_session (id) ON DELETE SET NULL,
    CONSTRAINT ck_teacher_note__body CHECK (char_length(body) BETWEEN 1 AND 10000)
);

-- A student's notes list: pinned first, then newest.
CREATE INDEX ix_teacher_note__student_id_pinned_created_at ON app.teacher_note (student_id, pinned DESC, created_at DESC);
-- A lesson's notes, the newest one's excerpt, and "a linked note blocks the lesson's delete".
CREATE INDEX ix_teacher_note__lesson_session_id ON app.teacher_note (lesson_session_id, created_at DESC);
