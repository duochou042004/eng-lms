package com.englms.lessons.internal.app;

import java.time.Instant;
import java.util.UUID;

import com.englms.lessons.LessonMode;
import com.englms.lessons.LessonStatus;

/**
 * A lesson as its own student may see it (m3-schedule-design §6): {@code summaryForStudent} only when COMPLETED;
 * never the plan, the cancel reason, the attendance note or notes.
 */
public record OwnLesson(UUID id, Instant startsAt, int durationMinutes, String title, LessonMode mode,
		String meetingUrl, String location, LessonStatus status, String summaryForStudent) {
}
