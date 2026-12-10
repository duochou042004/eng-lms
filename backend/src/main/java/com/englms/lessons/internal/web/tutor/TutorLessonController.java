package com.englms.lessons.internal.web.tutor;

import static com.englms.shared.web.Audience.Kind.TUTOR;

import java.net.URI;
import java.security.Principal;
import java.util.List;
import java.util.UUID;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

import com.englms.lessons.LessonsApi.LessonRow;
import com.englms.lessons.internal.app.LessonRequests.CancelLessonRequest;
import com.englms.lessons.internal.app.LessonRequests.CreateLessonRequest;
import com.englms.lessons.internal.app.LessonRequests.LessonNoteRequest;
import com.englms.lessons.internal.app.LessonRequests.ReopenLessonRequest;
import com.englms.lessons.internal.app.LessonRequests.RescheduleLessonRequest;
import com.englms.lessons.internal.app.LessonRequests.UpdateLessonRequest;
import com.englms.lessons.internal.app.LessonRequests.VersionRequest;
import com.englms.lessons.internal.app.LessonScope;
import com.englms.lessons.internal.app.LessonService;
import com.englms.lessons.internal.app.LessonView;
import com.englms.lessons.internal.app.StudentLessonRow;
import com.englms.notes.NotesApi.NoteView;
import com.englms.shared.web.Audience;
import com.englms.shared.web.PageResponse;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The tutor's lesson endpoints (api-catalog.md "tutor: lessons"; m3-schedule-design §5; FR-LES-02..05, 08). */
@RestController
@Audience(TUTOR)
@RequestMapping(path = "/api/v1/tutor", produces = MediaType.APPLICATION_JSON_VALUE)
@Tag(name = "tutor: lessons")
class TutorLessonController {

	private static final String PROBLEM = "#/components/schemas/Problem";

	private final LessonService lessons;

	TutorLessonController(LessonService lessons) {
		this.lessons = lessons;
	}

	@GetMapping("/lessons")
	@Operation(summary = "The schedule range [from, to) by startsAt (instants with an offset, at most 62 days); "
			+ "studentId optional; status repeatable, default all but RESCHEDULED")
	@ApiResponse(responseCode = "200", description = "The lessons, ordered by startsAt")
	@ApiResponse(responseCode = "404", description = "NOT_FOUND: unknown studentId",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED: from, to (REQUIRED, INVALID_FORMAT, "
			+ "INVALID_VALUE) or status", content = @Content(mediaType = "application/problem+json",
					schema = @Schema(ref = PROBLEM)))
	List<LessonRow> range(@RequestParam(required = false) String from, @RequestParam(required = false) String to,
			@RequestParam(required = false) UUID studentId, @RequestParam(required = false) List<String> status) {
		return lessons.range(from, to, studentId, status);
	}

	@PostMapping(path = "/lessons", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Schedule a lesson (SCHEDULED)")
	@ApiResponse(responseCode = "201", description = "Created; Location names the lesson")
	@ApiResponse(responseCode = "404", description = "NOT_FOUND: unknown studentId",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "409", description = "LESSON_OVERLAP with overlaps[] (resend with allowOverlap: true)",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED with field codes (note: the note body rules)",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	ResponseEntity<LessonView> create(@RequestBody CreateLessonRequest body, Principal me) {
		return created(lessons.create(body, actor(me)));
	}

	@GetMapping("/lessons/{lid}")
	@Operation(summary = "A lesson's detail")
	@ApiResponse(responseCode = "200", description = "The lesson")
	@ApiResponse(responseCode = "404", description = "NOT_FOUND",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	LessonView get(@PathVariable UUID lid) {
		return lessons.get(lid);
	}

	@PatchMapping(path = "/lessons/{lid}", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Edit: schedule fields while SCHEDULED, record fields (title, summaryForStudent, "
			+ "attendanceNote) unless RESCHEDULED; version required")
	@ApiResponse(responseCode = "200", description = "The updated lesson")
	@ApiResponse(responseCode = "404", description = "NOT_FOUND",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "409", description = "STALE_VERSION, INVALID_STATE_TRANSITION or LESSON_OVERLAP",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED with field codes (studentId: INVALID_VALUE)",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	LessonView update(@PathVariable UUID lid, @RequestBody UpdateLessonRequest body, Principal me) {
		return lessons.update(lid, body, actor(me));
	}

	@DeleteMapping("/lessons/{lid}")
	@Operation(summary = "Delete a SCHEDULED lesson nothing links to; version required")
	@ApiResponse(responseCode = "204", description = "Deleted")
	@ApiResponse(responseCode = "404", description = "NOT_FOUND",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "409", description = "STALE_VERSION, INVALID_STATE_TRANSITION or IN_USE",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED: version",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	ResponseEntity<Void> delete(@PathVariable UUID lid, @RequestParam(required = false) Long version) {
		lessons.delete(lid, version);
		return ResponseEntity.noContent().build();
	}

	@PostMapping(path = "/lessons/{lid}/complete", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "SCHEDULED → COMPLETED")
	@ApiResponse(responseCode = "200", description = "The lesson")
	@ApiResponse(responseCode = "409", description = "STALE_VERSION or INVALID_STATE_TRANSITION",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	LessonView complete(@PathVariable UUID lid, @RequestBody VersionRequest body, Principal me) {
		return lessons.complete(lid, body.version(), actor(me));
	}

	@PostMapping(path = "/lessons/{lid}/absent", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "SCHEDULED → STUDENT_ABSENT")
	@ApiResponse(responseCode = "200", description = "The lesson")
	@ApiResponse(responseCode = "409", description = "STALE_VERSION or INVALID_STATE_TRANSITION",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	LessonView absent(@PathVariable UUID lid, @RequestBody VersionRequest body, Principal me) {
		return lessons.markAbsent(lid, body.version(), actor(me));
	}

	@PostMapping(path = "/lessons/{lid}/cancel", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "SCHEDULED → CANCELLED, with an optional reason (tutor only)")
	@ApiResponse(responseCode = "200", description = "The lesson")
	@ApiResponse(responseCode = "409", description = "STALE_VERSION or INVALID_STATE_TRANSITION",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	LessonView cancel(@PathVariable UUID lid, @RequestBody CancelLessonRequest body, Principal me) {
		return lessons.cancel(lid, body.version(), body.cancelReason(), actor(me));
	}

	@PostMapping(path = "/lessons/{lid}/reopen", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "COMPLETED, STUDENT_ABSENT or CANCELLED → SCHEDULED within 7 days of the status change")
	@ApiResponse(responseCode = "200", description = "The lesson")
	@ApiResponse(responseCode = "409", description = "STALE_VERSION, INVALID_STATE_TRANSITION or LESSON_OVERLAP",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	LessonView reopen(@PathVariable UUID lid, @RequestBody ReopenLessonRequest body, Principal me) {
		return lessons.reopen(lid, body.version(), body.allowOverlap(), actor(me));
	}

	@PostMapping(path = "/lessons/{lid}/reschedule", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "SCHEDULED → RESCHEDULED plus a new SCHEDULED copy at the new time; answers the copy")
	@ApiResponse(responseCode = "201", description = "The new lesson; Location names it")
	@ApiResponse(responseCode = "409", description = "STALE_VERSION, INVALID_STATE_TRANSITION or LESSON_OVERLAP",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED with field codes",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	ResponseEntity<LessonView> reschedule(@PathVariable UUID lid, @RequestBody RescheduleLessonRequest body,
			Principal me) {
		return created(lessons.reschedule(lid, body, actor(me)));
	}

	@PostMapping(path = "/lessons/{lid}/notes", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Add a private note linked to the lesson (of the lesson's student)")
	@ApiResponse(responseCode = "201", description = "Created; Location names the note")
	@ApiResponse(responseCode = "404", description = "NOT_FOUND",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED: body (REQUIRED, TOO_LONG, INVALID_FORMAT)",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	ResponseEntity<NoteView> addNote(@PathVariable UUID lid, @RequestBody LessonNoteRequest body, Principal me) {
		NoteView created = lessons.addNote(lid, body.body(), body.pinned(), actor(me));
		return ResponseEntity.created(URI.create("/api/v1/tutor/notes/" + created.id())).body(created);
	}

	@GetMapping("/students/{sid}/lessons")
	@Operation(summary = "A student's lessons: scope=upcoming (an array, ascending, the next 30 days) or "
			+ "scope=history (a page, newest first; page, size ≤ 100, default 20)")
	@ApiResponse(responseCode = "200", description = "upcoming: StudentLessonRow[]; history: a page of StudentLessonRow",
			content = @Content(mediaType = "application/json",
					schema = @Schema(oneOf = { StudentLessonRows.class, StudentLessonRowPage.class })))
	@ApiResponse(responseCode = "404", description = "NOT_FOUND",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED: scope, page or size",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	Object studentLessons(@PathVariable UUID sid, @RequestParam(required = false) String scope,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
		return switch (LessonScope.parse(scope)) {
			case UPCOMING -> lessons.upcomingOf(sid);
			case HISTORY -> PageResponse.of(lessons.historyOf(sid, page, size), row -> row);
		};
	}

	/** Contract-only types for the two shapes of {@code /students/{sid}/lessons}. */
	@ArraySchema(schema = @Schema(implementation = StudentLessonRow.class))
	interface StudentLessonRows {
	}

	@Schema(requiredProperties = { "items", "page", "size", "totalItems", "totalPages" })
	record StudentLessonRowPage(List<StudentLessonRow> items, int page, int size, long totalItems, int totalPages) {
	}

	private static ResponseEntity<LessonView> created(LessonView view) {
		return ResponseEntity.created(URI.create("/api/v1/tutor/lessons/" + view.id())).body(view);
	}

	private static UUID actor(Principal me) {
		return UUID.fromString(me.getName());
	}

}
