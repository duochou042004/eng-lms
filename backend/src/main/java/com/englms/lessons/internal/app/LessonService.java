package com.englms.lessons.internal.app;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import com.englms.lessons.LessonStatus;
import com.englms.lessons.LessonsApi;
import com.englms.lessons.internal.app.LessonFields.ScheduleInput;
import com.englms.lessons.internal.app.LessonRequests.CreateLessonRequest;
import com.englms.lessons.internal.app.LessonRequests.RescheduleLessonRequest;
import com.englms.lessons.internal.app.LessonRequests.UpdateLessonRequest;
import com.englms.lessons.internal.domain.Lesson;
import com.englms.lessons.internal.domain.Lesson.Schedule;
import com.englms.lessons.internal.persistence.LessonRepository;
import com.englms.notes.NotesApi;
import com.englms.notes.NotesApi.NoteView;
import com.englms.shared.Ids;
import com.englms.shared.ProblemCodes;
import com.englms.shared.ProblemException;
import com.englms.shared.ProblemException.FieldProblem;
import com.englms.students.StudentDirectory;
import com.englms.students.StudentDirectory.StudentRef;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The lessons use cases (T-M3.1; FR-LES-02..05, 07, 08): m3-schedule-design §3–§6. One transaction per command;
 * optimistic {@code version} only (stale → 409 {@code STALE_VERSION}); the overlap check is a warning, not a lock.
 */
@Service
public class LessonService implements LessonsApi {

	/** The upcoming lists end 30 days from now (design §5.1). */
	static final Duration UPCOMING_SPAN = Duration.ofDays(30);

	/** The longest schedule range (design §3). */
	static final Duration MAX_RANGE = Duration.ofDays(62);

	static final Duration MAX_BOUND = Duration.ofDays(3653);

	private static final Set<LessonStatus> DEFAULT_RANGE_STATUSES = EnumSet.complementOf(
			EnumSet.of(LessonStatus.RESCHEDULED));

	private final LessonRepository lessons;

	private final StudentDirectory students;

	private final NotesApi notes;

	private final Ids ids;

	private final Clock clock;

	LessonService(LessonRepository lessons, StudentDirectory students, NotesApi notes, Ids ids, Clock clock) {
		this.lessons = lessons;
		this.students = students;
		this.notes = notes;
		this.ids = ids;
		this.clock = clock;
	}

	// ---- tutor commands ------------------------------------------------------------------------------------------

	/**
	 * FR-LES-02: a SCHEDULED lesson; an archived student → 422 on {@code studentId}, unknown → 404. A non-blank
	 * {@code note} becomes a linked note in this transaction: an invalid one (422 on {@code note}) rolls the lesson back.
	 */
	@Transactional
	public LessonView create(CreateLessonRequest body, UUID actor) {
		Instant now = now();
		List<FieldProblem> problems = new ArrayList<>();
		if (body.studentId() == null) {
			problems.add(LessonFields.problem("studentId", ProblemCodes.REQUIRED, "Required"));
		}
		else if (students.require(body.studentId()).archived()) {
			problems.add(LessonFields.problem("studentId", ProblemCodes.INVALID_VALUE, "The student is archived"));
		}
		Schedule schedule = LessonFields.schedule(
				new ScheduleInput(Optional.ofNullable(body.startsAt()), Optional.ofNullable(body.durationMinutes()),
						Optional.ofNullable(body.mode()), Optional.ofNullable(body.meetingUrl()),
						Optional.ofNullable(body.location())),
				null, now, problems);
		String title = LessonFields.optionalText(body.title(), "title", LessonFields.TITLE_MAX, problems);
		throwIfAny(problems);
		UUID id = ids.newId();
		checkOverlap(schedule, List.of(id), body.allowOverlap());
		Lesson lesson = lessons.saveAndFlush(new Lesson(id, body.studentId(), schedule, title, actor, now));
		if (body.note() != null && !NotesApi.isBlank(body.note())) {
			notes.create(lesson.studentId(), id, body.note(), false, actor, "note");
		}
		return view(lesson, now);
	}

	/**
	 * FR-LES-05, design §4 "edit": schedule fields only while SCHEDULED (else 409), record fields in every state but
	 * RESCHEDULED; a changed {@code startsAt} or {@code durationMinutes} runs the overlap check.
	 */
	@Transactional
	public LessonView update(UUID id, UpdateLessonRequest body, UUID actor) {
		List<FieldProblem> problems = new ArrayList<>();
		if (body.studentIdSent()) {
			problems.add(LessonFields.problem("studentId", ProblemCodes.INVALID_VALUE, "A lesson's student never changes"));
		}
		LessonFields.version(body.getVersion(), problems);
		throwIfAny(problems);
		Instant now = now();
		Lesson lesson = load(id);
		checkVersion(lesson, body.getVersion());
		lesson.requireEditable();
		ScheduleInput input = body.schedule();
		Schedule current = lesson.schedule();
		Schedule schedule = current;
		if (input.any()) {
			lesson.requireScheduled("change the schedule of");
			schedule = LessonFields.schedule(input, current, now, problems);
		}
		String title = (body.title() == null) ? lesson.title()
				: LessonFields.optionalText(body.title().orElse(null), "title", LessonFields.TITLE_MAX, problems);
		String summary = (body.summaryForStudent() == null) ? lesson.summaryForStudent()
				: LessonFields.optionalText(body.summaryForStudent().orElse(null), "summaryForStudent",
						LessonFields.SUMMARY_MAX, problems);
		String attendance = (body.attendanceNote() == null) ? lesson.attendanceNote()
				: LessonFields.optionalText(body.attendanceNote().orElse(null), "attendanceNote",
						LessonFields.ATTENDANCE_NOTE_MAX, problems);
		throwIfAny(problems);
		if (!schedule.startsAt().equals(current.startsAt()) || schedule.durationMinutes() != current.durationMinutes()) {
			checkOverlap(schedule, List.of(id), body.getAllowOverlap());
		}
		if (!schedule.equals(current)) {
			lesson.changeSchedule(schedule, actor, now);
		}
		if (!Objects.equals(title, lesson.title())
				|| !Objects.equals(summary, lesson.summaryForStudent())
				|| !Objects.equals(attendance, lesson.attendanceNote())) {
			lesson.record(title, summary, attendance, actor, now);
		}
		lessons.flush();
		return view(lesson, now);
	}

	/** Only a SCHEDULED lesson that nothing links to (design §4 "Links that block delete"). */
	@Transactional
	public void delete(UUID id, Long version) {
		List<FieldProblem> problems = new ArrayList<>();
		LessonFields.version(version, problems);
		throwIfAny(problems);
		// Locked before the link checks: a note added concurrently is either seen (409) or refused (404), never unlinked.
		Lesson lesson = lessons.findForUpdateById(id).orElseThrow(LessonService::notFound);
		checkVersion(lesson, version);
		lesson.requireDeletable();
		if (lessons.findRescheduledFromId(id).isPresent()) {
			throw new ProblemException(HttpStatus.CONFLICT, ProblemCodes.IN_USE, "A lesson was rescheduled into this one",
					Map.of());
		}
		if (notes.countForLesson(id) > 0) {
			throw new ProblemException(HttpStatus.CONFLICT, ProblemCodes.IN_USE, "A note is linked to this lesson",
					Map.of());
		}
		lessons.delete(lesson);
		lessons.flush();
	}

	@Transactional
	public LessonView complete(UUID id, Long version, UUID actor) {
		Instant now = now();
		Lesson lesson = loadVersioned(id, version);
		lesson.complete(actor, now);
		lessons.flush();
		return view(lesson, now);
	}

	@Transactional
	public LessonView markAbsent(UUID id, Long version, UUID actor) {
		Instant now = now();
		Lesson lesson = loadVersioned(id, version);
		lesson.markAbsent(actor, now);
		lessons.flush();
		return view(lesson, now);
	}

	@Transactional
	public LessonView cancel(UUID id, Long version, String reason, UUID actor) {
		List<FieldProblem> problems = new ArrayList<>();
		LessonFields.version(version, problems);
		String cancelReason = LessonFields.optionalText(reason, "cancelReason", LessonFields.CANCEL_REASON_MAX,
				problems);
		throwIfAny(problems);
		Instant now = now();
		Lesson lesson = load(id);
		checkVersion(lesson, version);
		lesson.cancel(cancelReason, actor, now);
		lessons.flush();
		return view(lesson, now);
	}

	/** Within 7 days of the last status change; an archived student's lesson → 409; the slot may have been reused. */
	@Transactional
	public LessonView reopen(UUID id, Long version, Boolean allowOverlap, UUID actor) {
		Instant now = now();
		Lesson lesson = loadVersioned(id, version);
		if (lesson.reopenableUntil(now) != null) {
			requireNotArchived(lesson);
			checkOverlap(lesson.schedule(), List.of(id), allowOverlap);
		}
		lesson.reopen(actor, now);
		lessons.flush();
		return view(lesson, now);
	}

	/**
	 * FR-LES-03: in one transaction a SCHEDULED copy (student, title, mode fields and plan copied, then the body's
	 * fields) and the original RESCHEDULED, pointing at it. The overlap check ignores the original.
	 * @return the new lesson
	 */
	@Transactional
	public LessonView reschedule(UUID id, RescheduleLessonRequest body, UUID actor) {
		Instant now = now();
		Lesson original = loadVersioned(id, body.version());
		original.requireScheduled("reschedule");
		requireNotArchived(original);
		List<FieldProblem> problems = new ArrayList<>();
		Schedule schedule = LessonFields.schedule(new ScheduleInput(Optional.ofNullable(body.startsAt()),
				present(body.durationMinutes()), present(body.mode()), present(body.meetingUrl()),
				present(body.location())), original.schedule(), now, problems);
		String title = (body.title() == null) ? original.title()
				: LessonFields.optionalText(body.title(), "title", LessonFields.TITLE_MAX, problems);
		throwIfAny(problems);
		UUID copyId = ids.newId();
		checkOverlap(schedule, List.of(id, copyId), body.allowOverlap());
		Lesson copy = lessons.save(original.rescheduledCopy(copyId, schedule, title, actor, now));
		lessons.flush();
		original.markRescheduled(copyId, actor, now);
		lessons.flush();
		return view(copy, now);
	}

	/**
	 * FR-NOTE-01: a note linked to the lesson, of the lesson's student; an unknown lesson → 404, also when a concurrent
	 * delete commits first (the share lock waits for it; T-M3.4 AC8).
	 */
	@Transactional
	public NoteView addNote(UUID id, String body, Boolean pinned, UUID actor) {
		Lesson lesson = lessons.findForShareById(id).orElseThrow(LessonService::notFound);
		return notes.create(lesson.studentId(), lesson.id(), body, pinned, actor, "body");
	}

	// ---- tutor reads ---------------------------------------------------------------------------------------------

	@Transactional(readOnly = true)
	public LessonView get(UUID id) {
		return view(load(id), now());
	}

	/**
	 * FR-LES-04: the half-open range {@code [from, to)} (design §3): a missing bound → {@code REQUIRED},
	 * {@code to ≤ from} or a span over 62 days → {@code INVALID_VALUE}; default statuses all but RESCHEDULED.
	 */
	@Transactional(readOnly = true)
	public List<LessonRow> range(String from, String to, UUID studentId, List<String> statuses) {
		List<FieldProblem> problems = new ArrayList<>();
		Instant start = LessonFields.instant(from, "from", problems);
		Instant end = LessonFields.instant(to, "to", problems);
		if (start != null && end != null && !end.isAfter(start)) {
			problems.add(LessonFields.problem("to", ProblemCodes.INVALID_VALUE, "After from"));
		}
		else if (start != null && end != null && Duration.between(start, end).compareTo(MAX_RANGE) > 0) {
			problems.add(LessonFields.problem("to", ProblemCodes.INVALID_VALUE, "At most 62 days after from"));
		}
		Instant now = now();
		// PostgreSQL's timestamptz would fail on far-out years with a 500 (T-M3.1 SEC S4-3).
		if (start != null && Duration.between(start, now).abs().compareTo(MAX_BOUND) > 0) {
			problems.add(LessonFields.problem("from", ProblemCodes.INVALID_VALUE, "Within 10 years of now"));
		}
		if (end != null && Duration.between(end, now).abs().compareTo(MAX_BOUND) > 0) {
			problems.add(LessonFields.problem("to", ProblemCodes.INVALID_VALUE, "Within 10 years of now"));
		}
		Set<LessonStatus> wanted = statuses(statuses, problems);
		throwIfAny(problems);
		if (studentId != null) {
			students.require(studentId);
		}
		return rows(lessons.findInRange(start, end, wanted, studentId));
	}

	/** FR-LES-08, design §5.1 upcoming: SCHEDULED, not ended, starting within 30 days; ascending. */
	@Transactional(readOnly = true)
	public List<StudentLessonRow> upcomingOf(UUID studentId) {
		String name = students.require(studentId).fullName();
		Instant now = now();
		List<Lesson> found = lessons.findUpcoming(studentId, now, now.plus(UPCOMING_SPAN));
		Map<UUID, String> excerpts = notes.latestExcerpts(studentId, found.stream().map(Lesson::id).toList());
		return found.stream().map(lesson -> studentRow(lesson, name, excerpts)).toList();
	}

	/** Design §5.1 history: not RESCHEDULED, closed or ended; {@code startsAt} desc, then {@code id}. */
	@Transactional(readOnly = true)
	public Page<StudentLessonRow> historyOf(UUID studentId, int page, int size) {
		checkPage(page, size);
		String name = students.require(studentId).fullName();
		Page<Lesson> found = lessons.findHistory(studentId, now(), PageRequest.of(page, size));
		Map<UUID, String> excerpts = notes.latestExcerpts(studentId, found.getContent().stream().map(Lesson::id).toList());
		return found.map(lesson -> studentRow(lesson, name, excerpts));
	}

	// ---- student reads (CurrentStudent only, ADR-0016) ----------------------------------------------------------

	@Transactional(readOnly = true)
	public List<OwnLesson> ownUpcoming(UUID studentId) {
		Instant now = now();
		return lessons.findUpcoming(studentId, now, now.plus(UPCOMING_SPAN))
			.stream()
			.map(LessonService::own)
			.toList();
	}

	@Transactional(readOnly = true)
	public Page<OwnLesson> ownHistory(UUID studentId, int page, int size) {
		checkPage(page, size);
		return lessons.findHistory(studentId, now(), PageRequest.of(page, size)).map(LessonService::own);
	}

	/** Not the caller's, or RESCHEDULED (the student sees the new one) → 404. */
	@Transactional(readOnly = true)
	public OwnLesson own(UUID studentId, UUID id) {
		return lessons.findByIdAndStudentId(id, studentId)
			.filter(lesson -> lesson.status() != LessonStatus.RESCHEDULED)
			.map(LessonService::own)
			.orElseThrow(LessonService::notFound);
	}

	// ---- LessonsApi ----------------------------------------------------------------------------------------------

	@Override
	@Transactional(readOnly = true)
	public List<LessonRow> inRange(Instant from, Instant to, Set<LessonStatus> statuses) {
		return rows(lessons.findInRange(from, to, statuses, null));
	}

	@Override
	@Transactional(readOnly = true)
	public LessonRow requireSessionOf(UUID studentId, UUID lessonId) {
		return rows(List.of(lessons.findByIdAndStudentId(lessonId, studentId).orElseThrow(LessonService::notFound)))
			.getFirst();
	}

	// ---- helpers -------------------------------------------------------------------------------------------------

	private void checkOverlap(Schedule schedule, Collection<UUID> excluded, Boolean allowOverlap) {
		if (Boolean.TRUE.equals(allowOverlap)) {
			return;
		}
		List<Lesson> found = lessons.findOverlapping(schedule.startsAt(), schedule.endsAt(), excluded);
		if (found.isEmpty()) {
			return;
		}
		Map<UUID, String> names = students.namesOf(found.stream().map(Lesson::studentId).toList());
		List<Overlap> overlaps = found.stream()
			.map(l -> new Overlap(l.id(), l.startsAt(), l.durationMinutes(), names.get(l.studentId())))
			.toList();
		throw new ProblemException(HttpStatus.CONFLICT, ProblemCodes.LESSON_OVERLAP, null, Map.of("overlaps", overlaps));
	}

	private void requireNotArchived(Lesson lesson) {
		if (students.require(lesson.studentId()).archived()) {
			throw new ProblemException(HttpStatus.CONFLICT, ProblemCodes.INVALID_STATE_TRANSITION, "student archived",
					Map.of());
		}
	}

	private LessonView view(Lesson lesson, Instant now) {
		StudentRef student = students.require(lesson.studentId());
		UUID from = lessons.findRescheduledFromId(lesson.id()).orElse(null);
		Instant reopenableUntil = student.archived() ? null : lesson.reopenableUntil(now);
		List<NoteView> linked = notes.forLesson(lesson.id());
		return new LessonView(lesson.id(), lesson.studentId(), student.fullName(), lesson.startsAt(),
				lesson.durationMinutes(), lesson.title(), lesson.mode(), lesson.meetingUrl(), lesson.location(),
				lesson.status(), lesson.cancelReason(), lesson.attendanceNote(), lesson.summaryForStudent(),
				lesson.completedAt(), lesson.statusChangedAt(), lesson.rescheduledToId(), from, reopenableUntil,
				lesson.status() == LessonStatus.SCHEDULED && from == null && linked.isEmpty(), linked, lesson.version());
	}

	private List<LessonRow> rows(List<Lesson> found) {
		Map<UUID, String> names = students.namesOf(found.stream().map(Lesson::studentId).toList());
		return found.stream()
			.map(l -> new LessonRow(l.id(), l.studentId(), names.get(l.studentId()), l.startsAt(), l.durationMinutes(),
					l.title(), l.mode(), l.meetingUrl(), l.location(), l.status()))
			.toList();
	}

	private static StudentLessonRow studentRow(Lesson l, String name, Map<UUID, String> excerpts) {
		return new StudentLessonRow(l.id(), l.studentId(), name, l.startsAt(), l.durationMinutes(), l.title(), l.mode(),
				l.meetingUrl(), l.location(), l.status(), l.summaryForStudent(), excerpts.get(l.id()));
	}

	private static OwnLesson own(Lesson l) {
		return new OwnLesson(l.id(), l.startsAt(), l.durationMinutes(), l.title(), l.mode(), l.meetingUrl(),
				l.location(), l.status(), (l.status() == LessonStatus.COMPLETED) ? l.summaryForStudent() : null);
	}

	private static Set<LessonStatus> statuses(List<String> values, List<FieldProblem> problems) {
		if (values == null || values.isEmpty()) {
			return DEFAULT_RANGE_STATUSES;
		}
		Set<LessonStatus> statuses = EnumSet.noneOf(LessonStatus.class);
		for (String value : values) {
			try {
				statuses.add(LessonStatus.valueOf(value));
			}
			catch (IllegalArgumentException ex) {
				problems.add(LessonFields.problem("status", ProblemCodes.INVALID_VALUE,
						"One of SCHEDULED, COMPLETED, STUDENT_ABSENT, CANCELLED, RESCHEDULED"));
			}
		}
		return statuses;
	}

	private static void checkPage(int page, int size) {
		List<FieldProblem> problems = new ArrayList<>();
		LessonFields.page(page, size, problems);
		throwIfAny(problems);
	}

	private Lesson loadVersioned(UUID id, Long version) {
		List<FieldProblem> problems = new ArrayList<>();
		LessonFields.version(version, problems);
		throwIfAny(problems);
		Lesson lesson = load(id);
		checkVersion(lesson, version);
		return lesson;
	}

	private Lesson load(UUID id) {
		return lessons.findById(id).orElseThrow(LessonService::notFound);
	}

	private static void checkVersion(Lesson lesson, long version) {
		if (lesson.version() != version) {
			throw new ProblemException(HttpStatus.CONFLICT, ProblemCodes.STALE_VERSION);
		}
	}

	private static ProblemException notFound() {
		return new ProblemException(HttpStatus.NOT_FOUND, ProblemCodes.NOT_FOUND);
	}

	private static void throwIfAny(List<FieldProblem> problems) {
		if (!problems.isEmpty()) {
			throw ProblemException.validation(problems);
		}
	}

	private static <T> Optional<T> present(T value) {
		return (value == null) ? null : Optional.of(value);
	}

	private Instant now() {
		return clock.instant().truncatedTo(ChronoUnit.MICROS);
	}

}
