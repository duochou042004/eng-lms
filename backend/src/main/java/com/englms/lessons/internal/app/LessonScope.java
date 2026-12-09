package com.englms.lessons.internal.app;

import java.util.List;

import com.englms.shared.ProblemCodes;
import com.englms.shared.ProblemException;

/** The required {@code scope} of the per-student lesson lists (m3-schedule-design §5.1): missing → 422 REQUIRED. */
public enum LessonScope {

	UPCOMING, HISTORY;

	public static LessonScope parse(String raw) {
		if (raw == null || raw.isEmpty()) {
			throw ProblemException.validation(
					List.of(LessonFields.problem("scope", ProblemCodes.REQUIRED, "upcoming or history")));
		}
		return switch (raw) {
			case "upcoming" -> UPCOMING;
			case "history" -> HISTORY;
			default -> throw ProblemException.validation(
					List.of(LessonFields.problem("scope", ProblemCodes.INVALID_VALUE, "upcoming or history")));
		};
	}

}
