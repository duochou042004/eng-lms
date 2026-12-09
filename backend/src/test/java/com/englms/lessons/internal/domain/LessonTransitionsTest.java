package com.englms.lessons.internal.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import java.util.function.BiConsumer;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import com.englms.lessons.LessonMode;
import com.englms.lessons.LessonStatus;
import com.englms.lessons.internal.domain.Lesson.Schedule;
import com.englms.shared.ProblemCodes;
import com.englms.shared.ProblemException;

/**
 * T-M3.1 AC2 (L-04): every (state × action) cell of m3-schedule-design §4, legal and illegal, in one table; the reopen
 * window's edges (6 d 23 h reopens, 7 d 1 min is refused). Archived students, links and overlaps are service rules
 * (LessonsApiIntegrationTest).
 */
class LessonTransitionsTest {

	static final Instant CLOSED_AT = Instant.parse("2026-12-01T10:00:00Z");

	static final UUID ACTOR = UUID.randomUUID();

	static final Schedule SCHEDULE = new Schedule(Instant.parse("2026-12-01T09:00:00Z"), 60, LessonMode.ONLINE,
			"https://meet.example.org/a", null);

	static final Schedule MOVED = new Schedule(Instant.parse("2026-12-02T09:00:00Z"), 45, LessonMode.ONLINE, null, null);

	enum Action {

		COMPLETE((l, now) -> l.complete(ACTOR, now)),
		ABSENT((l, now) -> l.markAbsent(ACTOR, now)),
		CANCEL((l, now) -> l.cancel("Ill", ACTOR, now)),
		REOPEN((l, now) -> l.reopen(ACTOR, now)),
		RESCHEDULE((l, now) -> l.markRescheduled(UUID.randomUUID(), ACTOR, now)),
		EDIT_SCHEDULE((l, now) -> l.changeSchedule(MOVED, ACTOR, now)),
		EDIT_RECORD((l, now) -> l.record("Topic", "We read a story", "On time", ACTOR, now)),
		DELETE((l, now) -> l.requireDeletable());

		final BiConsumer<Lesson, Instant> run;

		Action(BiConsumer<Lesson, Instant> run) {
			this.run = run;
		}

	}

	/** A lesson in {@code state}, its status changed at {@link #CLOSED_AT}. */
	static Lesson in(LessonStatus state) {
		Lesson lesson = new Lesson(UUID.randomUUID(), UUID.randomUUID(), SCHEDULE, "Unit 1", ACTOR,
				CLOSED_AT.minus(Duration.ofDays(2)));
		switch (state) {
			case SCHEDULED -> {
			}
			case COMPLETED -> lesson.complete(ACTOR, CLOSED_AT);
			case STUDENT_ABSENT -> lesson.markAbsent(ACTOR, CLOSED_AT);
			case CANCELLED -> lesson.cancel("Holiday", ACTOR, CLOSED_AT);
			case RESCHEDULED -> lesson.markRescheduled(UUID.randomUUID(), ACTOR, CLOSED_AT);
		}
		return lesson;
	}

	/** {@code null}: refused with 409 INVALID_STATE_TRANSITION; otherwise the status after the action. */
	static Stream<Arguments> table() {
		LessonStatus S = LessonStatus.SCHEDULED;
		LessonStatus C = LessonStatus.COMPLETED;
		LessonStatus A = LessonStatus.STUDENT_ABSENT;
		LessonStatus X = LessonStatus.CANCELLED;
		LessonStatus R = LessonStatus.RESCHEDULED;
		return Stream.of(
				// SCHEDULED: complete, absent, cancel, reschedule, both edit groups, delete; reopen refused.
				Arguments.of(S, Action.COMPLETE, C), Arguments.of(S, Action.ABSENT, A), Arguments.of(S, Action.CANCEL, X),
				Arguments.of(S, Action.REOPEN, null), Arguments.of(S, Action.RESCHEDULE, R),
				Arguments.of(S, Action.EDIT_SCHEDULE, S), Arguments.of(S, Action.EDIT_RECORD, S),
				Arguments.of(S, Action.DELETE, S),
				// COMPLETED, STUDENT_ABSENT, CANCELLED: reopen (within 7 days) and record fields only.
				Arguments.of(C, Action.COMPLETE, null), Arguments.of(C, Action.ABSENT, null),
				Arguments.of(C, Action.CANCEL, null), Arguments.of(C, Action.REOPEN, S),
				Arguments.of(C, Action.RESCHEDULE, null), Arguments.of(C, Action.EDIT_SCHEDULE, null),
				Arguments.of(C, Action.EDIT_RECORD, C), Arguments.of(C, Action.DELETE, null),
				Arguments.of(A, Action.COMPLETE, null), Arguments.of(A, Action.ABSENT, null),
				Arguments.of(A, Action.CANCEL, null), Arguments.of(A, Action.REOPEN, S),
				Arguments.of(A, Action.RESCHEDULE, null), Arguments.of(A, Action.EDIT_SCHEDULE, null),
				Arguments.of(A, Action.EDIT_RECORD, A), Arguments.of(A, Action.DELETE, null),
				Arguments.of(X, Action.COMPLETE, null), Arguments.of(X, Action.ABSENT, null),
				Arguments.of(X, Action.CANCEL, null), Arguments.of(X, Action.REOPEN, S),
				Arguments.of(X, Action.RESCHEDULE, null), Arguments.of(X, Action.EDIT_SCHEDULE, null),
				Arguments.of(X, Action.EDIT_RECORD, X), Arguments.of(X, Action.DELETE, null),
				// RESCHEDULED: terminal.
				Arguments.of(R, Action.COMPLETE, null), Arguments.of(R, Action.ABSENT, null),
				Arguments.of(R, Action.CANCEL, null), Arguments.of(R, Action.REOPEN, null),
				Arguments.of(R, Action.RESCHEDULE, null), Arguments.of(R, Action.EDIT_SCHEDULE, null),
				Arguments.of(R, Action.EDIT_RECORD, null), Arguments.of(R, Action.DELETE, null));
	}

	@Test
	void theTableCoversEveryStateTimesEveryAction() {
		assertThat(table()).hasSize(LessonStatus.values().length * Action.values().length);
	}

	@ParameterizedTest(name = "{0} {1} → {2}")
	@MethodSource("table")
	void everyCellBehavesAsDesigned(LessonStatus state, Action action, LessonStatus expected) {
		Lesson lesson = in(state);
		Instant now = CLOSED_AT.plus(Duration.ofDays(1));
		if (expected == null) {
			assertThatThrownBy(() -> action.run.accept(lesson, now)).isInstanceOfSatisfying(ProblemException.class, ex -> {
				assertThat(ex.status().value()).isEqualTo(409);
				assertThat(ex.code()).isEqualTo(ProblemCodes.INVALID_STATE_TRANSITION);
				assertThat(ex.detail()).as("detail names the state").startsWith(state.name());
			});
			assertThat(lesson.status()).isEqualTo(state);
			return;
		}
		action.run.accept(lesson, now);
		assertThat(lesson.status()).isEqualTo(expected);
		if (expected != state) {
			assertThat(lesson.statusChangedAt()).isEqualTo(now);
		}
	}

	@Test
	void completeSetsCompletedAtEvenBeforeTheStartAndReopenClearsItAndTheCancelReason() {
		Lesson early = in(LessonStatus.SCHEDULED);
		Instant beforeStart = SCHEDULE.startsAt().minus(Duration.ofHours(1));
		early.complete(ACTOR, beforeStart);
		assertThat(early.completedAt()).isEqualTo(beforeStart);
		early.reopen(ACTOR, beforeStart.plusSeconds(60));
		assertThat(early.completedAt()).isNull();

		Lesson cancelled = in(LessonStatus.CANCELLED);
		assertThat(cancelled.cancelReason()).isEqualTo("Holiday");
		cancelled.reopen(ACTOR, CLOSED_AT.plusSeconds(60));
		assertThat(cancelled.cancelReason()).isNull();
	}

	@Test
	void theReopenWindowIsSevenDaysFromTheStatusChange() {
		for (LessonStatus closed : new LessonStatus[] { LessonStatus.COMPLETED, LessonStatus.STUDENT_ABSENT,
				LessonStatus.CANCELLED }) {
			Lesson inside = in(closed);
			Instant sixDays23Hours = CLOSED_AT.plus(Duration.ofDays(6).plusHours(23));
			assertThat(inside.reopenableUntil(sixDays23Hours)).isEqualTo(CLOSED_AT.plus(Duration.ofDays(7)));
			inside.reopen(ACTOR, sixDays23Hours);
			assertThat(inside.status()).isEqualTo(LessonStatus.SCHEDULED);

			Lesson outside = in(closed);
			Instant sevenDays1Minute = CLOSED_AT.plus(Duration.ofDays(7).plusMinutes(1));
			assertThat(outside.reopenableUntil(sevenDays1Minute)).isNull();
			assertThatThrownBy(() -> outside.reopen(ACTOR, sevenDays1Minute))
				.isInstanceOfSatisfying(ProblemException.class, ex -> {
					assertThat(ex.code()).isEqualTo(ProblemCodes.INVALID_STATE_TRANSITION);
					assertThat(ex.detail()).contains("7-day");
				});
		}
		assertThat(in(LessonStatus.SCHEDULED).reopenableUntil(CLOSED_AT)).isNull();
		assertThat(in(LessonStatus.RESCHEDULED).reopenableUntil(CLOSED_AT)).isNull();
	}

	@Test
	void aRescheduledCopyIsScheduledForTheSameStudentWithThePlan() {
		Lesson original = in(LessonStatus.SCHEDULED);
		Lesson copy = original.rescheduledCopy(UUID.randomUUID(), MOVED, "Unit 1", ACTOR, CLOSED_AT);
		assertThat(copy.status()).isEqualTo(LessonStatus.SCHEDULED);
		assertThat(copy.studentId()).isEqualTo(original.studentId());
		assertThat(copy.schedule()).isEqualTo(MOVED);
		assertThat(copy.toString()).doesNotContain("Unit 1");
	}

}
