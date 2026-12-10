package com.englms.notes.internal.web.tutor;

import static com.englms.shared.web.Audience.Kind.TUTOR;

import java.net.URI;
import java.security.Principal;
import java.util.UUID;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

import com.englms.notes.NotesApi.NoteView;
import com.englms.notes.internal.app.NoteService;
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

/**
 * The tutor's private notes per student (api-catalog.md "tutor: notes"; m3-schedule-design §5; FR-NOTE-01..03).
 * Lesson-linked notes are created by {@code lessons} ({@code POST /tutor/lessons/{lid}/notes}).
 */
@RestController
@Audience(TUTOR)
@RequestMapping(path = "/api/v1/tutor", produces = MediaType.APPLICATION_JSON_VALUE)
@Tag(name = "tutor: notes")
class TutorNoteController {

	private static final String PROBLEM = "#/components/schemas/Problem";

	private final NoteService notes;

	TutorNoteController(NoteService notes) {
		this.notes = notes;
	}

	@GetMapping("/students/{sid}/notes")
	@Operation(summary = "A student's notes, pinned first, then newest; link=all|lesson|none (default all); lessonId "
			+ "keeps the notes linked to that lesson (an unknown or another student's lesson: an empty page); "
			+ "page, size ≤ 100, default 20")
	@ApiResponse(responseCode = "200", description = "A page of notes")
	@ApiResponse(responseCode = "404", description = "NOT_FOUND: unknown sid",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED: link, page or size",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	PageResponse<NoteView> list(@PathVariable UUID sid, @RequestParam(required = false) String link,
			@RequestParam(required = false) UUID lessonId, @RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size) {
		return PageResponse.of(notes.notesFor(sid, link, lessonId, page, size), note -> note);
	}

	@PostMapping(path = "/students/{sid}/notes", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Add a private note (not linked to a lesson)")
	@ApiResponse(responseCode = "201", description = "Created; Location names the note")
	@ApiResponse(responseCode = "404", description = "NOT_FOUND: unknown sid",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED: body (REQUIRED, TOO_LONG, INVALID_FORMAT)",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	ResponseEntity<NoteView> create(@PathVariable UUID sid, @RequestBody NoteRequest body, Principal me) {
		NoteView created = notes.create(sid, null, body.body(), body.pinned(), UUID.fromString(me.getName()), "body");
		return ResponseEntity.created(URI.create("/api/v1/tutor/notes/" + created.id())).body(created);
	}

	@PatchMapping(path = "/notes/{nid}", consumes = MediaType.APPLICATION_JSON_VALUE)
	@Operation(summary = "Edit or pin/unpin a note; version required; body or pinned absent (or null) = unchanged")
	@ApiResponse(responseCode = "200", description = "The note")
	@ApiResponse(responseCode = "404", description = "NOT_FOUND",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "409", description = "STALE_VERSION",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED: version, body",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	NoteView update(@PathVariable UUID nid, @RequestBody UpdateNoteRequest body, Principal me) {
		return notes.update(nid, body.version(), body.body(), body.pinned(), UUID.fromString(me.getName()));
	}

	@DeleteMapping("/notes/{nid}")
	@Operation(summary = "Delete a note for good; version required")
	@ApiResponse(responseCode = "204", description = "Deleted")
	@ApiResponse(responseCode = "404", description = "NOT_FOUND",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "409", description = "STALE_VERSION",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	@ApiResponse(responseCode = "422", description = "VALIDATION_FAILED: version",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(ref = PROBLEM)))
	ResponseEntity<Void> delete(@PathVariable UUID nid, @RequestParam(required = false) Long version) {
		notes.delete(nid, version);
		return ResponseEntity.noContent().build();
	}

	@Schema(requiredProperties = { "body" })
	record NoteRequest(@Schema(description = "1-10,000 characters (Markdown subset, stored as plain text)") String body,
			@Schema(description = "Default false") Boolean pinned) {

		@Override
		public String toString() {
			return "NoteRequest[]";
		}

	}

	@Schema(requiredProperties = { "version" })
	record UpdateNoteRequest(Long version, String body, Boolean pinned) {

		@Override
		public String toString() {
			return "UpdateNoteRequest[version=" + version + "]";
		}

	}

}
