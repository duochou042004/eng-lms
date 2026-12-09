package com.englms.lessons.internal.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import com.englms.lessons.LessonMode;
import com.englms.lessons.LessonStatus;
import com.englms.shared.ProblemCodes;
import com.englms.shared.ProblemException;
import com.englms.shared.web.TutorPrivate;
import org.springframework.http.HttpStatus;

/**
 * A lesson session (data-model.md §2 lessons, domain-model.md §4.2). The transition table is m3-schedule-design.md
 * §4: each refused cell throws 409 {@code INVALID_STATE_TRANSITION} with a {@code detail} naming the state.
 * {@link #toString()} carries no tutor-private text.
 */
@Entity
@Table(name = "lesson_session")
public class Lesson {

	/** A closed lesson can be reopened until this long after its last status change. */
	public static final Duration REOPEN_WINDOW = Duration.ofDays(7);

	@Id
	private UUID id;

	@Column(updatable = false)
	private UUID studentId;

	private String title;

	private Instant startsAt;

	private int durationMinutes;

	@Enumerated(EnumType.STRING)
	private LessonMode mode;

	private String meetingUrl;

	private String location;

	@Enumerated(EnumType.STRING)
	private LessonStatus status;

	private Instant statusChangedAt;

	@TutorPrivate
	private String cancelReason;

	@TutorPrivate
	private String attendanceNote;

	private UUID rescheduledToId;

	/** The tutor's plan (DEC-026): no API field in M3, copied on reschedule. */
	@TutorPrivate
	private String bodyHtml;

	private String summaryForStudent;

	private Instant completedAt;

	@Column(updatable = false)
	private Instant createdAt;

	private Instant updatedAt;

	@Column(updatable = false)
	private UUID createdBy;

	private UUID updatedBy;

	@Version
	private long version;

	protected Lesson() {
	}

	/** A new SCHEDULED lesson; the schedule fields are already validated (mode fields consistent). */
	public Lesson(UUID id, UUID studentId, Schedule schedule, String title, UUID actor, Instant now) {
		this.id = id;
		this.studentId = studentId;
		this.title = title;
		this.status = LessonStatus.SCHEDULED;
		this.createdAt = now;
		this.createdBy = actor;
		this.updatedAt = now;
		this.updatedBy = actor;
		apply(schedule);
	}

	/** The schedule fields of design §4. */
	public record Schedule(Instant startsAt, int durationMinutes, LessonMode mode, String meetingUrl, String location) {

		public Instant endsAt() {
			return startsAt.plus(Duration.ofMinutes(durationMinutes));
		}

	}

	/** The SCHEDULED copy of a reschedule: student, title and plan copied; the schedule is the new one. */
	public Lesson rescheduledCopy(UUID newId, Schedule schedule, String newTitle, UUID actor, Instant now) {
		Lesson copy = new Lesson(newId, studentId, schedule, newTitle, actor, now);
		copy.bodyHtml = bodyHtml;
		return copy;
	}

	public void complete(UUID actor, Instant now) {
		requireScheduled("complete");
		completedAt = now;
		changeStatus(LessonStatus.COMPLETED, actor, now);
	}

	public void markAbsent(UUID actor, Instant now) {
		requireScheduled("mark absent");
		changeStatus(LessonStatus.STUDENT_ABSENT, actor, now);
	}

	public void cancel(String reason, UUID actor, Instant now) {
		requireScheduled("cancel");
		cancelReason = reason;
		changeStatus(LessonStatus.CANCELLED, actor, now);
	}

	/** The original of a reschedule becomes RESCHEDULED (terminal), pointing at its copy. */
	public void markRescheduled(UUID copyId, UUID actor, Instant now) {
		requireScheduled("reschedule");
		rescheduledToId = copyId;
		changeStatus(LessonStatus.RESCHEDULED, actor, now);
	}

	/** COMPLETED, STUDENT_ABSENT or CANCELLED → SCHEDULED within {@link #REOPEN_WINDOW} of the last status change. */
	public void reopen(UUID actor, Instant now) {
		if (reopenableUntil(now) == null) {
			throw refused(isClosed() ? status + " lesson: the 7-day reopen window has passed"
					: status + " lesson cannot be reopened");
		}
		completedAt = null;
		cancelReason = null;
		changeStatus(LessonStatus.SCHEDULED, actor, now);
	}

	/** The end of the reopen window, or {@code null} when the lesson is not reopenable at {@code now}. */
	public Instant reopenableUntil(Instant now) {
		if (!isClosed()) {
			return null;
		}
		Instant until = statusChangedAt.plus(REOPEN_WINDOW);
		return now.isAfter(until) ? null : until;
	}

	/** Schedule fields (PATCH): only while SCHEDULED. */
	public void changeSchedule(Schedule schedule, UUID actor, Instant now) {
		requireScheduled("change the schedule of");
		apply(schedule);
		touch(actor, now);
	}

	/** Record fields: in every state but RESCHEDULED. */
	public void record(String title, String summaryForStudent, String attendanceNote, UUID actor, Instant now) {
		requireEditable();
		this.title = title;
		this.summaryForStudent = summaryForStudent;
		this.attendanceNote = attendanceNote;
		touch(actor, now);
	}

	/** Delete: only a SCHEDULED lesson (the service checks the links). */
	public void requireDeletable() {
		requireScheduled("delete");
	}

	public void requireEditable() {
		if (status == LessonStatus.RESCHEDULED) {
			throw refused("RESCHEDULED lesson cannot be edited");
		}
	}

	private boolean isClosed() {
		return status == LessonStatus.COMPLETED || status == LessonStatus.STUDENT_ABSENT
				|| status == LessonStatus.CANCELLED;
	}

	/** 409 {@code INVALID_STATE_TRANSITION} unless SCHEDULED; {@code action} names it in the detail. */
	public void requireScheduled(String action) {
		if (status != LessonStatus.SCHEDULED) {
			throw refused(status + " lesson: cannot " + action);
		}
	}

	private static ProblemException refused(String detail) {
		return new ProblemException(HttpStatus.CONFLICT, ProblemCodes.INVALID_STATE_TRANSITION, detail,
				Map.of());
	}

	private void changeStatus(LessonStatus target, UUID actor, Instant now) {
		status = target;
		statusChangedAt = now;
		touch(actor, now);
	}

	private void apply(Schedule schedule) {
		startsAt = schedule.startsAt();
		durationMinutes = schedule.durationMinutes();
		mode = schedule.mode();
		meetingUrl = schedule.meetingUrl();
		location = schedule.location();
	}

	private void touch(UUID actor, Instant now) {
		updatedAt = now;
		updatedBy = actor;
	}

	public Schedule schedule() {
		return new Schedule(startsAt, durationMinutes, mode, meetingUrl, location);
	}

	public UUID id() {
		return id;
	}

	public UUID studentId() {
		return studentId;
	}

	public String title() {
		return title;
	}

	public Instant startsAt() {
		return startsAt;
	}

	public int durationMinutes() {
		return durationMinutes;
	}

	public LessonMode mode() {
		return mode;
	}

	public String meetingUrl() {
		return meetingUrl;
	}

	public String location() {
		return location;
	}

	public LessonStatus status() {
		return status;
	}

	public Instant statusChangedAt() {
		return statusChangedAt;
	}

	public String cancelReason() {
		return cancelReason;
	}

	public String attendanceNote() {
		return attendanceNote;
	}

	public UUID rescheduledToId() {
		return rescheduledToId;
	}

	public String summaryForStudent() {
		return summaryForStudent;
	}

	public Instant completedAt() {
		return completedAt;
	}

	public long version() {
		return version;
	}

	@Override
	public String toString() {
		return "Lesson[id=" + id + ", status=" + status + "]";
	}

}
