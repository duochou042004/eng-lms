package com.englms.lessons.internal.app;

import java.net.URI;
import java.net.URISyntaxException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

import com.englms.lessons.LessonMode;
import com.englms.lessons.internal.domain.Lesson.Schedule;
import com.englms.shared.ProblemCodes;
import com.englms.shared.ProblemException.FieldProblem;

/**
 * Field rules of validation-rules.md ("Common", "lessons") and the time contract of m3-schedule-design §3: strings are
 * trimmed, empty after trim is absent, lengths count code points, C0 controls other than tab/LF/CR are refused.
 */
final class LessonFields {

	static final int TITLE_MAX = 200;

	static final int LOCATION_MAX = 200;

	static final int URL_MAX = 2_048;

	static final int CANCEL_REASON_MAX = 500;

	static final int ATTENDANCE_NOTE_MAX = 2_000;

	static final int SUMMARY_MAX = 5_000;

	static final int DURATION_MIN = 5;

	static final int DURATION_MAX = 600;

	static final int MAX_PAGE_SIZE = 100;

	// Bidi and invisible format characters (U+202E, U+200B, …) could disguise a link (T-M3.1 SEC S4-2).
	private static final Pattern FORMAT = Pattern.compile("\\p{Cf}");

	private static final Pattern CONTROL = Pattern.compile("[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F]");

	private LessonFields() {
	}

	/**
	 * The schedule fields of a create, PATCH or reschedule merged over {@code base} (null on create). A field of
	 * {@code input} that is {@code null} is absent (keeps the base value); an empty {@code Optional} is an explicit
	 * null. A changed {@code mode} clears the other mode's stored field; a field set against the merged mode is
	 * {@code INVALID_VALUE} (design §4 "Mode fields"). A new or moved {@code startsAt} lies within one year of
	 * {@code now} (design §3).
	 * @return the merged schedule, or {@code null} when a problem was added
	 */
	static Schedule schedule(ScheduleInput input, Schedule base, Instant now, List<FieldProblem> problems) {
		int before = problems.size();
		Instant startsAt = (input.startsAt() == null) ? base.startsAt()
				: instant(input.startsAt().orElse(null), "startsAt", problems);
		if (startsAt != null && input.startsAt() != null && (base == null || !startsAt.equals(base.startsAt()))
				&& !withinAYear(startsAt, now)) {
			problems.add(problem("startsAt", ProblemCodes.INVALID_VALUE, "Within one year before or after now"));
		}
		Integer duration = (input.durationMinutes() == null) ? Integer.valueOf(base.durationMinutes())
				: duration(input.durationMinutes().orElse(null), problems);
		LessonMode mode = (input.mode() == null) ? base.mode() : mode(input.mode().orElse(null), problems);
		boolean modeChanged = base != null && mode != null && mode != base.mode();
		String meetingUrl = (input.meetingUrl() == null) ? (modeChanged ? null : base.meetingUrl())
				: url(input.meetingUrl().orElse(null), "meetingUrl", problems);
		String location = (input.location() == null) ? (modeChanged ? null : base.location())
				: optionalText(input.location().orElse(null), "location", LOCATION_MAX, problems);
		if (mode == LessonMode.OFFLINE && meetingUrl != null) {
			problems.add(problem("meetingUrl", ProblemCodes.INVALID_VALUE, "An OFFLINE lesson has no meeting URL"));
		}
		if (mode == LessonMode.ONLINE && location != null) {
			problems.add(problem("location", ProblemCodes.INVALID_VALUE, "An ONLINE lesson has no location"));
		}
		return (problems.size() > before) ? null : new Schedule(startsAt, duration, mode, meetingUrl, location);
	}

	/** The schedule part of a request; each field {@code null} = absent, empty = explicit null. */
	record ScheduleInput(Optional<String> startsAt, Optional<Integer> durationMinutes, Optional<String> mode,
			Optional<String> meetingUrl, Optional<String> location) {

		boolean any() {
			return startsAt != null || durationMinutes != null || mode != null || meetingUrl != null
					|| location != null;
		}

	}

	static boolean withinAYear(Instant instant, Instant now) {
		OffsetDateTime utc = now.atOffset(ZoneOffset.UTC);
		return !instant.isBefore(utc.minusYears(1).toInstant()) && !instant.isAfter(utc.plusYears(1).toInstant());
	}

	/** An ISO-8601 instant <b>with</b> an offset; without one (or unparsable) → {@code INVALID_FORMAT} (design §3). */
	static Instant instant(String raw, String field, List<FieldProblem> problems) {
		if (raw == null || raw.isBlank()) {
			problems.add(problem(field, ProblemCodes.REQUIRED, "Required"));
			return null;
		}
		try {
			return OffsetDateTime.parse(raw.strip()).toInstant();
		}
		catch (DateTimeParseException ex) {
			problems.add(problem(field, ProblemCodes.INVALID_FORMAT,
					"An ISO-8601 date-time with an offset, e.g. 2026-12-15T09:00:00+07:00"));
			return null;
		}
	}

	static Integer duration(Integer value, List<FieldProblem> problems) {
		if (value == null) {
			problems.add(problem("durationMinutes", ProblemCodes.REQUIRED, "Required"));
			return null;
		}
		if (value < DURATION_MIN || value > DURATION_MAX) {
			problems.add(problem("durationMinutes", ProblemCodes.INVALID_VALUE,
					DURATION_MIN + " to " + DURATION_MAX + " minutes"));
			return null;
		}
		return value;
	}

	static LessonMode mode(String raw, List<FieldProblem> problems) {
		if (raw == null) {
			problems.add(problem("mode", ProblemCodes.REQUIRED, "Required"));
			return null;
		}
		for (LessonMode mode : LessonMode.values()) {
			if (mode.name().equals(raw)) {
				return mode;
			}
		}
		problems.add(problem("mode", ProblemCodes.INVALID_VALUE, "ONLINE or OFFLINE"));
		return null;
	}

	/** validation-rules "Common" URL: {@code http}/{@code https}, at most 2,048 characters, a host. */
	static String url(String raw, String field, List<FieldProblem> problems) {
		String value = text(raw, field, problems);
		if (value == null) {
			return null;
		}
		if (tooLong(value, URL_MAX)) {
			problems.add(problem(field, ProblemCodes.TOO_LONG, "At most " + URL_MAX + " characters"));
			return value;
		}
		if (FORMAT.matcher(value).find()) {
			problems.add(problem(field, ProblemCodes.INVALID_FORMAT, "An http or https URL with a host"));
			return value;
		}
		try {
			URI uri = new URI(value);
			String scheme = (uri.getScheme() != null) ? uri.getScheme().toLowerCase(Locale.ROOT) : "";
			if ((scheme.equals("http") || scheme.equals("https")) && uri.getHost() != null && !uri.getHost().isEmpty()) {
				return value;
			}
		}
		catch (URISyntaxException ex) {
			// falls through to INVALID_FORMAT
		}
		problems.add(problem(field, ProblemCodes.INVALID_FORMAT, "An http or https URL with a host"));
		return value;
	}

	/** Free text 0–{@code max}: trimmed, empty → null, no control characters. */
	static String optionalText(String raw, String field, int max, List<FieldProblem> problems) {
		String value = text(raw, field, problems);
		if (value != null && tooLong(value, max)) {
			problems.add(problem(field, ProblemCodes.TOO_LONG, "At most " + max + " characters"));
		}
		return value;
	}

	static void version(Long version, List<FieldProblem> problems) {
		if (version == null) {
			problems.add(problem("version", ProblemCodes.REQUIRED, "The version read with the lesson"));
		}
		else if (version < 0) {
			problems.add(problem("version", ProblemCodes.INVALID_VALUE, "0 or more"));
		}
	}

	/** api-conventions §4 paging: {@code page} ≥ 0, {@code size} 1–100, {@code page * size} fits an int. */
	static void page(int page, int size, List<FieldProblem> problems) {
		if (page < 0) {
			problems.add(problem("page", ProblemCodes.INVALID_VALUE, "0 or more"));
		}
		if (size < 1 || size > MAX_PAGE_SIZE) {
			problems.add(problem("size", ProblemCodes.INVALID_VALUE, "1 to " + MAX_PAGE_SIZE));
		}
		else if (page > Integer.MAX_VALUE / size) {
			problems.add(problem("page", ProblemCodes.INVALID_VALUE, "page * size beyond the last possible row"));
		}
	}

	private static String text(String raw, String field, List<FieldProblem> problems) {
		if (raw != null && CONTROL.matcher(raw).find()) {
			problems.add(problem(field, ProblemCodes.INVALID_FORMAT, "Control characters are not allowed"));
		}
		if (raw == null) {
			return null;
		}
		String stripped = raw.strip();
		return stripped.isEmpty() ? null : stripped;
	}

	static FieldProblem problem(String field, ProblemCodes code, String message) {
		return new FieldProblem(field, code, message);
	}

	private static boolean tooLong(String value, int max) {
		return value.codePointCount(0, value.length()) > max;
	}

}
