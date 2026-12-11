package com.englms.notes;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;

import com.englms.shared.web.TutorPrivate;
import org.springframework.data.domain.Page;

/**
 * The tutor's private notes for other modules (T-M3.2, m3-schedule-design §5). Tutor audience only: no method serves
 * a student, and {@link NoteView} is {@code @TutorPrivate} (no {@code ..web.student..} class may use it).
 */
public interface NotesApi {

	/**
	 * A note of {@code studentId}, linked to {@code lessonId} when not null (the caller has checked that the lesson is
	 * the student's). Joins the caller's transaction. {@code bodyField} names the body in a 422 ({@code body}, or
	 * {@code note} on a lesson create).
	 * @throws com.englms.shared.ProblemException 404 for an unknown student, 422 for an invalid body
	 */
	NoteView create(UUID studentId, UUID lessonId, String body, Boolean pinned, UUID actor, String bodyField);

	/** The notes linked to the lesson, pinned first, then newest. */
	List<NoteView> forLesson(UUID lessonId);

	long countForLesson(UUID lessonId);

	/**
	 * Per lesson that has a linked note of {@code studentId}: the newest one's first 140 characters, in one query (a
	 * note of another student is never an excerpt, T-M3.4 AC9).
	 */
	Map<UUID, String> latestExcerpts(UUID studentId, Collection<UUID> lessonIds);

	/**
	 * A page of the student's notes, pinned first, then newest; {@code link} {@code all} (null), {@code lesson} or
	 * {@code none}; {@code lessonId} keeps the notes linked to it (another student's or an unknown lesson: none).
	 * @throws com.englms.shared.ProblemException 404 for an unknown student, 422 for {@code link}, {@code page} or {@code size}
	 */
	Page<NoteView> notesFor(UUID studentId, String link, UUID lessonId, int page, int size);

	/**
	 * A blank body (validation-rules "notes", T-M3.4 AC10): only whitespace, {@code \p{Z}} and {@code \p{Cf}} code
	 * points (e.g. U+00A0, U+200B), or empty. Tab, LF, CR and U+200D beside other text keep a body non-blank.
	 */
	static boolean isBlank(String body) {
		return body.codePoints()
			.allMatch(cp -> Character.isWhitespace(cp) || Character.isSpaceChar(cp)
					|| Character.getType(cp) == Character.FORMAT);
	}

	/** A note (m3-schedule-design §5 {@code NoteView}); {@link #toString()} omits the body. */
	@TutorPrivate
	@Schema(requiredProperties = { "id", "studentId", "lessonId", "body", "pinned", "createdAt", "updatedAt",
			"version" })
	record NoteView(UUID id, UUID studentId, @Schema(types = { "string", "null" }, format = "uuid") UUID lessonId,
			String body, boolean pinned, Instant createdAt, Instant updatedAt, long version) {

		@Override
		public String toString() {
			return "NoteView[id=" + id + "]";
		}

	}

}
