package com.englms.lessons.internal.app;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.englms.lessons.LessonMode;
import com.englms.lessons.internal.app.LessonFields.ScheduleInput;
import com.englms.lessons.internal.domain.Lesson.Schedule;
import com.englms.shared.ProblemException.FieldProblem;

/** T-M3.1 AC1/AC2: the time contract (design §3), the URL rule and the mode-field merge (design §4). */
class LessonFieldsTest {

	static final Instant NOW = Instant.parse("2026-12-09T03:00:00Z");

	static final Schedule ONLINE = new Schedule(Instant.parse("2026-12-15T02:00:00Z"), 60, LessonMode.ONLINE,
			"https://meet.example.org/x", null);

	static final Schedule OFFLINE = new Schedule(Instant.parse("2026-12-15T02:00:00Z"), 60, LessonMode.OFFLINE, null,
			"Room 2");

	final List<FieldProblem> problems = new ArrayList<>();

	List<String> codes() {
		return problems.stream().map(p -> p.field() + ":" + p.code()).toList();
	}

	static ScheduleInput input(Optional<String> startsAt, Optional<Integer> duration, Optional<String> mode,
			Optional<String> url, Optional<String> location) {
		return new ScheduleInput(startsAt, duration, mode, url, location);
	}

	@Test
	void anInstantNeedsAnOffset() {
		assertThat(LessonFields.instant("2026-12-15T09:00:00+07:00", "startsAt", problems))
			.isEqualTo(Instant.parse("2026-12-15T02:00:00Z"));
		assertThat(LessonFields.instant("2026-12-15T02:00:00Z", "startsAt", problems))
			.isEqualTo(Instant.parse("2026-12-15T02:00:00Z"));
		assertThat(LessonFields.instant("2026-12-15T09:00:00", "startsAt", problems)).isNull();
		assertThat(LessonFields.instant("tomorrow", "startsAt", problems)).isNull();
		assertThat(LessonFields.instant(" ", "startsAt", problems)).isNull();
		assertThat(codes()).containsExactly("startsAt:INVALID_FORMAT", "startsAt:INVALID_FORMAT", "startsAt:REQUIRED");
	}

	@Test
	void aNewOrMovedStartLiesWithinOneYearOfNow() {
		assertThat(LessonFields.withinAYear(Instant.parse("2027-12-09T03:00:00Z"), NOW)).isTrue();
		assertThat(LessonFields.withinAYear(Instant.parse("2027-12-09T03:00:01Z"), NOW)).isFalse();
		assertThat(LessonFields.withinAYear(Instant.parse("2025-12-09T03:00:00Z"), NOW)).isTrue();
		assertThat(LessonFields.withinAYear(Instant.parse("2025-12-09T02:59:59Z"), NOW)).isFalse();

		Schedule old = new Schedule(Instant.parse("2025-01-01T00:00:00Z"), 60, LessonMode.ONLINE, null, null);
		// An unchanged start of an old lesson is not "moved": a PATCH of its duration passes.
		assertThat(LessonFields.schedule(input(null, Optional.of(45), null, null, null), old, NOW, problems)).isNotNull();
		assertThat(LessonFields.schedule(input(Optional.of("2025-01-02T00:00:00Z"), null, null, null, null), old, NOW,
				problems)).isNull();
		assertThat(codes()).containsExactly("startsAt:INVALID_VALUE");
	}

	@ParameterizedTest
	@ValueSource(strings = { "ftp://example.org/x", "javascript:alert(1)", "https://", "meet.example.org/x",
			"https://exa mple.org", "mailto:a@example.org", "https://example.org/\u202Eexe.pdf",
			"https://example.org/\u200Bx" })
	void aMeetingUrlIsHttpOrHttpsWithAHost(String url) {
		LessonFields.url(url, "meetingUrl", problems);
		assertThat(codes()).containsExactly("meetingUrl:INVALID_FORMAT");
	}

	@Test
	void aMeetingUrlOfHttpsPassesAndATooLongOneIsRefused() {
		assertThat(LessonFields.url(" HTTPS://meet.example.org/abc?x=1 ", "meetingUrl", problems))
			.isEqualTo("HTTPS://meet.example.org/abc?x=1");
		LessonFields.url("https://example.org/" + "a".repeat(2_048 - 20 + 1), "meetingUrl", problems);
		assertThat(codes()).containsExactly("meetingUrl:TOO_LONG");
	}

	@Test
	void aModeFieldAgainstTheMergedModeIsInvalidValue() {
		assertThat(LessonFields.schedule(input(null, null, null, null, Optional.of("Room 1")), ONLINE, NOW, problems))
			.isNull();
		assertThat(LessonFields.schedule(input(null, null, null, Optional.of("https://x.example"), null), OFFLINE, NOW,
				problems)).isNull();
		assertThat(LessonFields.schedule(input(Optional.of("2026-12-15T02:00:00Z"), Optional.of(60),
				Optional.of("OFFLINE"), Optional.of("https://x.example"), Optional.empty()), null, NOW, problems)).isNull();
		assertThat(codes()).containsExactly("location:INVALID_VALUE", "meetingUrl:INVALID_VALUE",
				"meetingUrl:INVALID_VALUE");
	}

	@Test
	void changingTheModeClearsTheOtherModesStoredField() {
		assertThat(LessonFields.schedule(input(null, null, Optional.of("OFFLINE"), null, null), ONLINE, NOW, problems))
			.isEqualTo(new Schedule(ONLINE.startsAt(), 60, LessonMode.OFFLINE, null, null));
		assertThat(LessonFields.schedule(input(null, null, Optional.of("ONLINE"), Optional.of("https://m.example/1"),
				null), OFFLINE, NOW, problems))
			.isEqualTo(new Schedule(OFFLINE.startsAt(), 60, LessonMode.ONLINE, "https://m.example/1", null));
		// The same mode keeps the stored field.
		assertThat(LessonFields.schedule(input(null, null, Optional.of("ONLINE"), null, null), ONLINE, NOW, problems))
			.isEqualTo(ONLINE);
		assertThat(problems).isEmpty();
	}

	@Test
	void aNewLessonNeedsStartDurationAndAKnownMode() {
		assertThat(LessonFields.schedule(input(Optional.empty(), Optional.of(4), Optional.of("PHONE"), Optional.empty(),
				Optional.empty()), null, NOW, problems)).isNull();
		assertThat(LessonFields.schedule(input(Optional.of("2026-12-15T02:00:00Z"), Optional.empty(), Optional.empty(),
				Optional.empty(), Optional.of("x".repeat(201))), null, NOW, problems)).isNull();
		assertThat(LessonFields.duration(601, problems)).isNull();
		assertThat(LessonFields.duration(5, problems)).isEqualTo(5);
		assertThat(codes()).containsExactly("startsAt:REQUIRED", "durationMinutes:INVALID_VALUE", "mode:INVALID_VALUE",
				"durationMinutes:REQUIRED", "mode:REQUIRED", "location:TOO_LONG", "durationMinutes:INVALID_VALUE");
	}

}
