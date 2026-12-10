package com.englms.lessons.internal.app;

import java.util.Optional;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * The tutor's lesson request bodies (m3-schedule-design §4, §5). Instants are strings, parsed by {@link LessonFields}
 * (an offset-less value is 422 {@code INVALID_FORMAT}, not 400); {@code mode} is a string for the same reason.
 */
public final class LessonRequests {

	private LessonRequests() {
	}

	private static final String INSTANT = "An ISO-8601 date-time with an offset, e.g. 2026-12-15T09:00:00+07:00";

	@Schema(requiredProperties = { "studentId", "startsAt", "durationMinutes", "mode" })
	public record CreateLessonRequest(UUID studentId, @Schema(description = INSTANT) String startsAt,
			Integer durationMinutes, String title, @Schema(allowableValues = { "ONLINE", "OFFLINE" }) String mode,
			String meetingUrl, String location,
			@Schema(description = "true: schedule even when it overlaps another SCHEDULED lesson") Boolean allowOverlap,
			@Schema(description = "Optional private note (1-10,000) linked to the new lesson, created in the same "
					+ "transaction; blank = none") String note) {

		@Override
		public String toString() {
			return "CreateLessonRequest[studentId=" + studentId + "]";
		}

	}

	/** A note linked to a lesson (T-M3.2): the notes module's body rules. */
	@Schema(requiredProperties = { "body" })
	public record LessonNoteRequest(@Schema(description = "1-10,000 characters") String body,
			@Schema(description = "Default false") Boolean pinned) {

		@Override
		public String toString() {
			return "LessonNoteRequest[]";
		}

	}

	@Schema(requiredProperties = { "version" })
	public record VersionRequest(Long version) {
	}

	@Schema(requiredProperties = { "version" })
	public record CancelLessonRequest(Long version, @Schema(description = "Optional, 0-500") String cancelReason) {

		@Override
		public String toString() {
			return "CancelLessonRequest[version=" + version + "]";
		}

	}

	@Schema(requiredProperties = { "version" })
	public record ReopenLessonRequest(Long version, Boolean allowOverlap) {
	}

	/** Absent fields are copied from the original; {@code startsAt} is required. */
	@Schema(requiredProperties = { "version", "startsAt" })
	public record RescheduleLessonRequest(Long version, @Schema(description = INSTANT) String startsAt,
			Integer durationMinutes, @Schema(allowableValues = { "ONLINE", "OFFLINE" }) String mode, String meetingUrl,
			String location, String title, Boolean allowOverlap) {
	}

	/**
	 * PATCH (api-conventions §3): an absent field is unchanged, {@code null} clears it ({@code startsAt},
	 * {@code durationMinutes} and {@code mode} cannot be cleared). Jackson calls a setter only for a present property,
	 * so each field is {@code null} while absent and an {@link Optional} once present. {@code studentId} is accepted
	 * only to be refused (422 {@code INVALID_VALUE}: a lesson's student never changes).
	 */
	@Schema(requiredProperties = { "version" })
	public static final class UpdateLessonRequest {

		private Long version;

		private Optional<String> startsAt;

		private Optional<Integer> durationMinutes;

		private Optional<String> mode;

		private Optional<String> meetingUrl;

		private Optional<String> location;

		private Optional<String> title;

		private Optional<String> summaryForStudent;

		private Optional<String> attendanceNote;

		private Boolean allowOverlap;

		private boolean studentIdSent;

		public Long getVersion() {
			return version;
		}

		public void setVersion(Long version) {
			this.version = version;
		}

		@Schema(description = INSTANT)
		public String getStartsAt() {
			return value(startsAt);
		}

		public void setStartsAt(String startsAt) {
			this.startsAt = Optional.ofNullable(startsAt);
		}

		public Integer getDurationMinutes() {
			return value(durationMinutes);
		}

		public void setDurationMinutes(Integer durationMinutes) {
			this.durationMinutes = Optional.ofNullable(durationMinutes);
		}

		@Schema(allowableValues = { "ONLINE", "OFFLINE" })
		public String getMode() {
			return value(mode);
		}

		public void setMode(String mode) {
			this.mode = Optional.ofNullable(mode);
		}

		@Schema(types = { "string", "null" })
		public String getMeetingUrl() {
			return value(meetingUrl);
		}

		public void setMeetingUrl(String meetingUrl) {
			this.meetingUrl = Optional.ofNullable(meetingUrl);
		}

		@Schema(types = { "string", "null" })
		public String getLocation() {
			return value(location);
		}

		public void setLocation(String location) {
			this.location = Optional.ofNullable(location);
		}

		@Schema(types = { "string", "null" })
		public String getTitle() {
			return value(title);
		}

		public void setTitle(String title) {
			this.title = Optional.ofNullable(title);
		}

		@Schema(types = { "string", "null" })
		public String getSummaryForStudent() {
			return value(summaryForStudent);
		}

		public void setSummaryForStudent(String summaryForStudent) {
			this.summaryForStudent = Optional.ofNullable(summaryForStudent);
		}

		@Schema(types = { "string", "null" })
		public String getAttendanceNote() {
			return value(attendanceNote);
		}

		public void setAttendanceNote(String attendanceNote) {
			this.attendanceNote = Optional.ofNullable(attendanceNote);
		}

		public Boolean getAllowOverlap() {
			return allowOverlap;
		}

		public void setAllowOverlap(Boolean allowOverlap) {
			this.allowOverlap = allowOverlap;
		}

		/** Write-only: any value is refused. Not in the contract. */
		@Schema(hidden = true)
		public void setStudentId(Object studentId) {
			this.studentIdSent = true;
		}

		LessonFields.ScheduleInput schedule() {
			return new LessonFields.ScheduleInput(startsAt, durationMinutes, mode, meetingUrl, location);
		}

		Optional<String> title() {
			return title;
		}

		Optional<String> summaryForStudent() {
			return summaryForStudent;
		}

		Optional<String> attendanceNote() {
			return attendanceNote;
		}

		boolean studentIdSent() {
			return studentIdSent;
		}

		private static <T> T value(Optional<T> field) {
			return (field != null) ? field.orElse(null) : null;
		}

	}

}
