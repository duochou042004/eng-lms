package com.englms.lessons.internal.app;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;

import com.englms.lessons.LessonMode;
import com.englms.lessons.LessonStatus;
import com.englms.notes.NotesApi.NoteView;
import com.englms.shared.web.TutorPrivate;

/**
 * The tutor's lesson detail (m3-schedule-design §5 {@code LessonView}): the row plus the record fields, the links and
 * {@code reopenableUntil} ({@code null} when not reopenable now), {@code deletable} (false while a note links to it), and {@code notes}
 * (the linked notes, pinned first, then newest; T-M3.2). Tutor audience only: {@code cancelReason} and {@code attendanceNote} are private.
 */
@Schema(requiredProperties = { "id", "studentId", "studentName", "startsAt", "durationMinutes", "title", "mode",
		"meetingUrl", "location", "status", "cancelReason", "attendanceNote", "summaryForStudent", "completedAt",
		"statusChangedAt", "rescheduledToId", "rescheduledFromId", "reopenableUntil", "deletable", "notes", "version" })
public record LessonView(UUID id, UUID studentId, String studentName, Instant startsAt, int durationMinutes,
		@Schema(types = { "string", "null" }) String title, LessonMode mode,
		@Schema(types = { "string", "null" }) String meetingUrl, @Schema(types = { "string", "null" }) String location,
		LessonStatus status, @TutorPrivate @Schema(types = { "string", "null" }) String cancelReason,
		@TutorPrivate @Schema(types = { "string", "null" }) String attendanceNote,
		@Schema(types = { "string", "null" }) String summaryForStudent,
		@Schema(types = { "string", "null" }, format = "date-time") Instant completedAt,
		@Schema(types = { "string", "null" }, format = "date-time") Instant statusChangedAt,
		@Schema(types = { "string", "null" }, format = "uuid") UUID rescheduledToId,
		@Schema(types = { "string", "null" }, format = "uuid") UUID rescheduledFromId,
		@Schema(types = { "string", "null" }, format = "date-time") Instant reopenableUntil, boolean deletable,
		@Schema(description = "The notes linked to the lesson, pinned first, then newest") List<NoteView> notes, long version) {
}
