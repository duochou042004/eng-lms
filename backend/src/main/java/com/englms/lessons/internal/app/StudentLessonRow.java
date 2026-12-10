package com.englms.lessons.internal.app;

import java.time.Instant;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;

import com.englms.lessons.LessonMode;
import com.englms.lessons.LessonStatus;
import com.englms.shared.web.TutorPrivate;

/**
 * A row of the tutor's per-student lists (m3-schedule-design §5 {@code StudentLessonRow}): {@code LessonRow} plus
 * {@code summaryForStudent} and {@code noteExcerpt} (tutor only: the newest linked note's first 140 characters, or {@code null}; T-M3.2).
 */
@Schema(requiredProperties = { "id", "studentId", "studentName", "startsAt", "durationMinutes", "title", "mode",
		"meetingUrl", "location", "status", "summaryForStudent", "noteExcerpt" })
public record StudentLessonRow(UUID id, UUID studentId, String studentName, Instant startsAt, int durationMinutes,
		@Schema(types = { "string", "null" }) String title, LessonMode mode,
		@Schema(types = { "string", "null" }) String meetingUrl, @Schema(types = { "string", "null" }) String location,
		LessonStatus status, @Schema(types = { "string", "null" }) String summaryForStudent,
		@TutorPrivate @Schema(types = { "string", "null" },
				description = "The newest linked note's first 140 characters, or null") String noteExcerpt) {
}
