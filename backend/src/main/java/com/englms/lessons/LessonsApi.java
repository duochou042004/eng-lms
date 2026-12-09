package com.englms.lessons;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;

/** Read access to lessons for other modules (Today, T-M3.4; notes and activities later). */
public interface LessonsApi {

	/** Lessons with {@code from ≤ startsAt < to} in one of {@code statuses}, by {@code startsAt}, with student names. */
	List<LessonRow> inRange(Instant from, Instant to, Set<LessonStatus> statuses);

	/**
	 * @throws com.englms.shared.ProblemException 404 {@code NOT_FOUND} unless the lesson exists and is the student's
	 */
	LessonRow requireSessionOf(UUID studentId, UUID lessonId);

	/** A lesson row (m3-schedule-design §5 {@code LessonRow}). */
	@Schema(requiredProperties = { "id", "studentId", "studentName", "startsAt", "durationMinutes", "title", "mode",
			"meetingUrl", "location", "status" })
	record LessonRow(UUID id, UUID studentId, String studentName, Instant startsAt, int durationMinutes,
			@Schema(types = { "string", "null" }) String title, LessonMode mode,
			@Schema(types = { "string", "null" }) String meetingUrl,
			@Schema(types = { "string", "null" }) String location, LessonStatus status) {
	}

}
