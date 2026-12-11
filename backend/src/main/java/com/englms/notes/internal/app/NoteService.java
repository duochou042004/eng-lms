package com.englms.notes.internal.app;

import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

import com.englms.notes.NotesApi;
import com.englms.notes.internal.domain.Note;
import com.englms.notes.internal.persistence.NoteRepository;
import com.englms.shared.Ids;
import com.englms.shared.ProblemCodes;
import com.englms.shared.ProblemException;
import com.englms.shared.ProblemException.FieldProblem;
import com.englms.students.StudentDirectory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The notes use cases (T-M3.2; FR-NOTE-01..03): validation-rules "notes" (body text 1–10,000, trimmed, no C0 control
 * other than tab/LF/CR). One transaction per command; optimistic {@code version} (stale → 409 {@code STALE_VERSION});
 * hard delete (DEC-211 (9)). No audit entry, no event.
 */
@Service
public class NoteService implements NotesApi {

	static final int BODY_MAX = 10_000;

	static final int EXCERPT_LENGTH = 140;

	static final int MAX_PAGE_SIZE = 100;

	private static final Pattern CONTROL = Pattern.compile("[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F]");

	private final NoteRepository notes;

	private final StudentDirectory students;

	private final Ids ids;

	private final Clock clock;

	NoteService(NoteRepository notes, StudentDirectory students, Ids ids, Clock clock) {
		this.notes = notes;
		this.students = students;
		this.ids = ids;
		this.clock = clock;
	}

	@Override
	@Transactional
	public NoteView create(UUID studentId, UUID lessonId, String body, Boolean pinned, UUID actor, String bodyField) {
		students.require(studentId);
		List<FieldProblem> problems = new ArrayList<>();
		String text = body(body, bodyField, problems);
		throwIfAny(problems);
		Note note = new Note(ids.newId(), studentId, lessonId, text, Boolean.TRUE.equals(pinned), actor, now());
		return view(notes.saveAndFlush(note));
	}

	/** PATCH: {@code body} or {@code pinned} absent (or null) = unchanged; the body cannot be cleared. */
	@Transactional
	public NoteView update(UUID id, Long version, String body, Boolean pinned, UUID actor) {
		List<FieldProblem> problems = new ArrayList<>();
		version(version, problems);
		String text = (body == null) ? null : body(body, "body", problems);
		throwIfAny(problems);
		Note note = load(id, version);
		note.edit((text == null) ? note.body() : text, (pinned == null) ? note.pinned() : pinned, actor, now());
		notes.flush();
		return view(note);
	}

	@Transactional
	public void delete(UUID id, Long version) {
		List<FieldProblem> problems = new ArrayList<>();
		version(version, problems);
		throwIfAny(problems);
		notes.delete(load(id, version));
		notes.flush();
	}

	@Override
	@Transactional(readOnly = true)
	public Page<NoteView> notesFor(UUID studentId, String link, UUID lessonId, int page, int size) {
		List<FieldProblem> problems = new ArrayList<>();
		Boolean linked = switch ((link == null) ? "all" : link) {
			case "all" -> null;
			case "lesson" -> true;
			case "none" -> false;
			default -> {
				problems.add(new FieldProblem("link", ProblemCodes.INVALID_VALUE, "all, lesson or none"));
				yield null;
			}
		};
		if (page < 0) {
			problems.add(new FieldProblem("page", ProblemCodes.INVALID_VALUE, "0 or more"));
		}
		if (size < 1 || size > MAX_PAGE_SIZE) {
			problems.add(new FieldProblem("size", ProblemCodes.INVALID_VALUE, "1 to " + MAX_PAGE_SIZE));
		}
		else if (page > Integer.MAX_VALUE / size) {
			problems.add(new FieldProblem("page", ProblemCodes.INVALID_VALUE, "page * size beyond the last possible row"));
		}
		throwIfAny(problems);
		students.require(studentId);
		return notes.findOfStudent(studentId, linked, lessonId, PageRequest.of(page, size)).map(NoteService::view);
	}

	@Override
	@Transactional(readOnly = true)
	public List<NoteView> forLesson(UUID lessonId) {
		return notes.findOfLesson(lessonId).stream().map(NoteService::view).toList();
	}

	@Override
	@Transactional(readOnly = true)
	public long countForLesson(UUID lessonId) {
		return notes.countByLessonId(lessonId);
	}

	@Override
	@Transactional(readOnly = true)
	public Map<UUID, String> latestExcerpts(UUID studentId, Collection<UUID> lessonIds) {
		Map<UUID, String> excerpts = new HashMap<>();
		if (!lessonIds.isEmpty()) {
			notes.findLatestExcerpts(studentId, lessonIds, EXCERPT_LENGTH).forEach(row -> excerpts.put((UUID) row[0], (String) row[1]));
		}
		return excerpts;
	}

	private Note load(UUID id, long version) {
		Note note = notes.findById(id).orElseThrow(() -> new ProblemException(HttpStatus.NOT_FOUND, ProblemCodes.NOT_FOUND));
		if (note.version() != version) {
			throw new ProblemException(HttpStatus.CONFLICT, ProblemCodes.STALE_VERSION);
		}
		return note;
	}

	/**
	 * validation-rules "notes" body: required, 1–10,000 code points after the trim, no C0 control but tab/LF/CR; blank
	 * (only whitespace, {@code \p{Z}} and {@code \p{Cf}}, e.g. U+00A0 or U+200B) → {@code REQUIRED} (T-M3.4 AC10).
	 */
	static String body(String raw, String field, List<FieldProblem> problems) {
		if (raw != null && CONTROL.matcher(raw).find()) {
			problems.add(new FieldProblem(field, ProblemCodes.INVALID_FORMAT, "Control characters are not allowed"));
			return null;
		}
		String value = (raw == null) ? "" : raw.strip();
		if (NotesApi.isBlank(value)) {
			problems.add(new FieldProblem(field, ProblemCodes.REQUIRED, "Required"));
			return null;
		}
		if (value.codePointCount(0, value.length()) > BODY_MAX) {
			problems.add(new FieldProblem(field, ProblemCodes.TOO_LONG, "At most " + BODY_MAX + " characters"));
			return null;
		}
		return value;
	}

	private static void version(Long version, List<FieldProblem> problems) {
		if (version == null) {
			problems.add(new FieldProblem("version", ProblemCodes.REQUIRED, "The version read with the note"));
		}
		else if (version < 0) {
			problems.add(new FieldProblem("version", ProblemCodes.INVALID_VALUE, "0 or more"));
		}
	}

	private static NoteView view(Note n) {
		return new NoteView(n.id(), n.studentId(), n.lessonId(), n.body(), n.pinned(), n.createdAt(), n.updatedAt(),
				n.version());
	}

	private static void throwIfAny(List<FieldProblem> problems) {
		if (!problems.isEmpty()) {
			throw ProblemException.validation(problems);
		}
	}

	private Instant now() {
		return clock.instant().truncatedTo(ChronoUnit.MICROS);
	}

}
