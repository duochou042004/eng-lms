package com.englms.lessons.internal.web.student;

import static com.englms.shared.web.Audience.Kind.STUDENT;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

import com.englms.lessons.LessonMode;
import com.englms.lessons.LessonStatus;
import com.englms.lessons.internal.app.LessonScope;
import com.englms.lessons.internal.app.LessonService;
import com.englms.lessons.internal.app.OwnLesson;
import com.englms.shared.web.Audience;
import com.englms.shared.web.CurrentStudent;
import com.englms.shared.web.PageResponse;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The student's own lessons (api-catalog.md "student: lessons"; m3-schedule-design §6; FR-LES-07). Owner-scoped by
 * {@link CurrentStudent} only (ADR-0016): no student ID in the path, query or body; another student's lesson → 404.
 */
@RestController
@Audience(STUDENT)
@RequestMapping(path = "/api/v1/student", produces = MediaType.APPLICATION_JSON_VALUE)
@Tag(name = "student: lessons")
class StudentLessonController {

	private static final String PROBLEM = "#/components/schemas/Problem";

	private final LessonService lessons;

	StudentLessonController(LessonService lessons) {
		this.lessons = lessons;
	}

	@GetMapping("/lessons")
	@Operation(summary = "Own lessons: scope=upcoming (an array, ascending, the next 30 days) or scope=history "
			+ "(a page, newest first; page, size ≤ 100, default 20)")
	@ApiResponse(responseCode = "200", description = "upcoming: StudentLessonResponse[]; history: a page",
			content = @Content(mediaType = "application/json",
					schema = @Schema(oneOf = { StudentLessonResponses.class, StudentLessonResponsePage.class })))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED: scope, page or size",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	Object list(CurrentStudent me, @RequestParam(required = false) String scope,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
		return switch (LessonScope.parse(scope)) {
			case UPCOMING -> lessons.ownUpcoming(me.studentId()).stream().map(StudentLessonResponse::of).toList();
			case HISTORY -> PageResponse.of(lessons.ownHistory(me.studentId(), page, size), StudentLessonResponse::of);
		};
	}

	@GetMapping("/lessons/{lid}")
	@Operation(summary = "One own lesson; another student's or a RESCHEDULED one → 404")
	@ApiResponse(responseCode = "200", description = "The lesson")
	@ApiResponse(responseCode = "404", description = "NOT_FOUND",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	StudentLessonResponse get(CurrentStudent me, @PathVariable UUID lid) {
		return StudentLessonResponse.of(lessons.own(me.studentId(), lid));
	}

	/**
	 * The student-audience DTO: {@code summaryForStudent} only when COMPLETED; never the plan, the cancel reason, the
	 * attendance note or notes.
	 */
	@Schema(requiredProperties = { "id", "startsAt", "durationMinutes", "title", "mode", "meetingUrl", "location",
			"status", "summaryForStudent" })
	record StudentLessonResponse(UUID id, Instant startsAt, int durationMinutes,
			@Schema(types = { "string", "null" }) String title, LessonMode mode,
			@Schema(types = { "string", "null" }) String meetingUrl,
			@Schema(types = { "string", "null" }) String location, LessonStatus status,
			@Schema(types = { "string", "null" }) String summaryForStudent) {

		static StudentLessonResponse of(OwnLesson lesson) {
			return new StudentLessonResponse(lesson.id(), lesson.startsAt(), lesson.durationMinutes(), lesson.title(),
					lesson.mode(), lesson.meetingUrl(), lesson.location(), lesson.status(), lesson.summaryForStudent());
		}

	}

	@ArraySchema(schema = @Schema(implementation = StudentLessonResponse.class))
	interface StudentLessonResponses {
	}

	@Schema(requiredProperties = { "items", "page", "size", "totalItems", "totalPages" })
	record StudentLessonResponsePage(List<StudentLessonResponse> items, int page, int size, long totalItems,
			int totalPages) {
	}

}
