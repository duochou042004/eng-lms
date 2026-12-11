package com.englms.dashboard.internal.app;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;

import com.englms.lessons.LessonMode;
import com.englms.lessons.LessonStatus;
import com.englms.lessons.LessonsApi.LessonRow;

/**
 * {@code GET /tutor/dashboard/today} (m3-schedule-design §8): {@code date} is the local date in {@code timeZone} (the
 * tutor's account zone); {@code todayLessons} every lesson of that local day but RESCHEDULED, {@code upcoming} the
 * SCHEDULED lessons of the next 7 local days; both by {@code startsAt}.
 */
@Schema(name = "TodayResponse",
		requiredProperties = { "date", "timeZone", "summary", "todayLessons", "upcoming" })
public record Today(LocalDate date, String timeZone, Summary summary, List<TodayLesson> todayLessons,
		List<TodayLesson> upcoming) {

	/** The text summary line: ACTIVE students, and the day's lessons but CANCELLED (and RESCHEDULED). */
	@Schema(name = "TodaySummary", requiredProperties = { "activeStudents", "lessonsToday" })
	public record Summary(long activeStudents, long lessonsToday) {
	}

	/** The dashboard's copy of design §5 {@code LessonRow} (no DTO shared across modules' web layers). */
	@Schema(name = "TodayLesson", requiredProperties = { "id", "studentId", "studentName", "startsAt",
			"durationMinutes", "title", "mode", "meetingUrl", "location", "status" })
	public record TodayLesson(UUID id, UUID studentId, String studentName, Instant startsAt, int durationMinutes,
			@Schema(types = { "string", "null" }) String title, LessonMode mode,
			@Schema(types = { "string", "null" }) String meetingUrl,
			@Schema(types = { "string", "null" }) String location, LessonStatus status) {

		static TodayLesson of(LessonRow row) {
			return new TodayLesson(row.id(), row.studentId(), row.studentName(), row.startsAt(), row.durationMinutes(),
					row.title(), row.mode(), row.meetingUrl(), row.location(), row.status());
		}

	}

}
