package com.englms.dashboard.internal.app;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import com.englms.dashboard.internal.app.Today.Summary;
import com.englms.dashboard.internal.app.Today.TodayLesson;
import com.englms.identity.AccountApi;
import com.englms.lessons.LessonStatus;
import com.englms.lessons.LessonsApi;
import com.englms.lessons.LessonsApi.LessonRow;
import com.englms.students.StudentDirectory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Today v1 (FR-DASH-01 M3 part, m3-schedule-design §3, §8): day boundaries in the tutor's account zone, so a 23 h or
 * 25 h local day keeps its real length. One lessons read covers the day and the next 7 days, so the statements do not
 * grow with the number of lessons (design §8: constant, at most 6).
 */
@Service
public class TodayService {

	static final int UPCOMING_DAYS = 7;

	private static final Set<LessonStatus> SHOWN = EnumSet.complementOf(EnumSet.of(LessonStatus.RESCHEDULED));

	private final LessonsApi lessons;

	private final StudentDirectory students;

	private final AccountApi accounts;

	private final Clock clock;

	TodayService(LessonsApi lessons, StudentDirectory students, AccountApi accounts, Clock clock) {
		this.lessons = lessons;
		this.students = students;
		this.accounts = accounts;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public Today today(UUID tutorUserId) {
		ZoneId zone = accounts.timeZoneOf(tutorUserId);
		LocalDate date = clock.instant().atZone(zone).toLocalDate();
		Instant tomorrow = date.plusDays(1).atStartOfDay(zone).toInstant();
		List<LessonRow> rows = lessons.inRange(date.atStartOfDay(zone).toInstant(),
				date.plusDays(1 + UPCOMING_DAYS).atStartOfDay(zone).toInstant(), SHOWN);
		List<TodayLesson> today = rows.stream()
			.filter(row -> row.startsAt().isBefore(tomorrow))
			.map(TodayLesson::of)
			.toList();
		List<TodayLesson> upcoming = rows.stream()
			.filter(row -> !row.startsAt().isBefore(tomorrow) && row.status() == LessonStatus.SCHEDULED)
			.map(TodayLesson::of)
			.toList();
		long lessonsToday = today.stream().filter(lesson -> lesson.status() != LessonStatus.CANCELLED).count();
		return new Today(date, zone.getId(), new Summary(students.countActive(), lessonsToday), today, upcoming);
	}

}
