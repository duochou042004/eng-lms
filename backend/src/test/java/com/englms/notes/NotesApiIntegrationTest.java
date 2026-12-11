package com.englms.notes;

import static com.englms.identity.Browser.quote;
import static com.englms.identity.IdentityFixtures.PASSWORD;
import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.Statement;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import javax.sql.DataSource;

import jakarta.persistence.EntityManagerFactory;

import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

import com.englms.MutableClockConfiguration;
import com.englms.MutableClockConfiguration.MutableClock;
import com.englms.TestcontainersConfiguration;
import com.englms.identity.Browser;
import com.englms.identity.Browser.Response;
import com.englms.identity.IdentityFixtures;
import com.englms.identity.Role;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/**
 * T-M3.2 AC1–AC5 over HTTP on the real port (m3-schedule-design §4, §5): notes CRUD, the list's order and filters,
 * lesson-linked notes (on the lesson, at scheduling, on the detail, the excerpts) and the delete rule; T-M3.4 AC8–AC10
 * (T-M3.8: the concurrent delete, the student-scoped excerpt, blank bodies). Same context as LessonsApiIntegrationTest.
 */
@Tag("container")
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT,
		properties = { "management.server.port=0", "englms.security.login-throttle.max-attempts=100000",
				"spring.jpa.properties.hibernate.generate_statistics=true" })
@Import({ TestcontainersConfiguration.class, MutableClockConfiguration.class })
class NotesApiIntegrationTest {

	static final Instant NOW = Instant.parse("2026-12-09T03:00:00Z");

	static final String LESSONS = "/api/v1/tutor/lessons";

	static final String NOTES = "/api/v1/tutor/notes";

	@LocalServerPort
	int port;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	MutableClock clock;

	@Autowired
	EntityManagerFactory entityManagerFactory;

	@Autowired
	DataSource dataSource;

	Browser tutor;

	@BeforeEach
	void setUp() {
		clock.set(NOW);
		IdentityFixtures.reset(jdbc);
		IdentityFixtures.insert(jdbc, "tutor.one", PASSWORD, Role.TUTOR, false);
		tutor = new Browser(port);
		assertThat(tutor.login("tutor.one", PASSWORD, false).status()).isEqualTo(200);
	}

	String student(String name) {
		UUID userId = IdentityFixtures.insert(jdbc, name.toLowerCase(), PASSWORD, Role.STUDENT, false);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO student (id, user_id, full_name, search_text, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, 'ACTIVE', now(), now())""", id, userId, name, name.toLowerCase());
		return id.toString();
	}

	static String notesOf(String sid) {
		return "/api/v1/tutor/students/" + sid + "/notes";
	}

	Response createLesson(String sid, String startsAt, String extra) {
		return tutor.post(LESSONS, "{\"studentId\":\"" + sid + "\",\"startsAt\":\"" + startsAt
				+ "\",\"durationMinutes\":60,\"mode\":\"ONLINE\",\"allowOverlap\":true" + extra + "}");
	}

	String lesson(String sid, String startsAt) {
		Response created = createLesson(sid, startsAt, "");
		assertThat(created.status()).as(created.body()).isEqualTo(201);
		return created.json().path("id").asString();
	}

	/** A note created one second after the previous one (createdAt orders the list). */
	JsonNode note(String url, String body, boolean pinned) {
		clock.advance(Duration.ofSeconds(1));
		Response created = tutor.post(url, "{\"body\":" + quote(body) + ",\"pinned\":" + pinned + "}");
		assertThat(created.status()).as(created.body()).isEqualTo(201);
		return created.json();
	}

	Response patch(String id, String json) {
		return tutor.send("PATCH", NOTES + "/" + id, json, true);
	}

	Response delete(String url) {
		return tutor.send("DELETE", url, null, true);
	}

	static List<String> fieldCodes(Response response) {
		List<String> codes = new ArrayList<>();
		response.json().path("errors").forEach(e -> codes.add(e.path("field").asString() + ":" + e.path("code").asString()));
		return codes;
	}

	static List<String> bodies(JsonNode array) {
		List<String> bodies = new ArrayList<>();
		array.forEach(item -> bodies.add(item.path("body").asString()));
		return bodies;
	}

	long statementsOf(String url) {
		Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
		statistics.clear();
		Response response = tutor.get(url);
		assertThat(response.status()).as(response.body()).isEqualTo(200);
		return statistics.getPrepareStatementCount();
	}

	// ---- AC1: create, edit, pin, delete ----------------------------------------------------------------------

	@Test
	void theTutorCreatesEditsPinsAndHardDeletesANote() {
		String sid = student("Mai");
		Response created = tutor.post(notesOf(sid), "{\"body\":\"  **Past simple**: irregular verbs  \"}");

		assertThat(created.status()).as(created.body()).isEqualTo(201);
		JsonNode note = created.json();
		String id = note.path("id").asString();
		assertThat(created.header("Location")).isEqualTo(NOTES + "/" + id);
		assertThat(note.propertyNames()).containsExactlyInAnyOrder("id", "studentId", "lessonId", "body", "pinned",
				"createdAt", "updatedAt", "version");
		assertThat(note.path("studentId").asString()).isEqualTo(sid);
		assertThat(note.path("lessonId").isNull()).isTrue();
		assertThat(note.path("body").asString()).isEqualTo("**Past simple**: irregular verbs");
		assertThat(note.path("pinned").asBoolean()).isFalse();
		assertThat(note.path("createdAt").asString()).isEqualTo("2026-12-09T03:00:00Z");
		assertThat(note.path("version").asLong()).isZero();

		clock.advance(Duration.ofMinutes(5));
		Response edited = patch(id, "{\"version\":0,\"body\":\"Irregular verbs: drill\"}");
		assertThat(edited.status()).as(edited.body()).isEqualTo(200);
		assertThat(edited.json().path("body").asString()).isEqualTo("Irregular verbs: drill");
		assertThat(edited.json().path("pinned").asBoolean()).isFalse();
		assertThat(edited.json().path("updatedAt").asString()).isEqualTo("2026-12-09T03:05:00Z");
		assertThat(edited.json().path("version").asLong()).isOne();

		Response pinned = patch(id, "{\"version\":1,\"pinned\":true}");
		assertThat(pinned.json().path("pinned").asBoolean()).isTrue();
		assertThat(pinned.json().path("body").asString()).as("absent = unchanged").isEqualTo("Irregular verbs: drill");
		assertThat(pinned.json().path("version").asLong()).isEqualTo(2);
		assertThat(patch(id, "{\"version\":2,\"pinned\":true,\"body\":null}").json().path("version").asLong())
			.as("nothing changed: no write").isEqualTo(2);
		assertThat(patch(id, "{\"version\":2,\"pinned\":false}").json().path("pinned").asBoolean()).isFalse();

		Response stale = patch(id, "{\"version\":1,\"pinned\":true}");
		assertThat(stale.status()).isEqualTo(409);
		assertThat(stale.code()).isEqualTo("STALE_VERSION");
		assertThat(delete(NOTES + "/" + id + "?version=1").code()).isEqualTo("STALE_VERSION");
		assertThat(fieldCodes(delete(NOTES + "/" + id))).containsExactly("version:REQUIRED");

		assertThat(delete(NOTES + "/" + id + "?version=3").status()).isEqualTo(204);
		assertThat(jdbc.queryForObject("SELECT count(*) FROM teacher_note", Integer.class)).as("hard delete").isZero();
		assertThat(patch(id, "{\"version\":3,\"pinned\":true}").status()).isEqualTo(404);
		assertThat(delete(NOTES + "/" + id + "?version=3").status()).isEqualTo(404);
	}

	@Test
	void eachInvalidFieldGivesItsValidationRulesCode() {
		String sid = student("Mai");
		String url = notesOf(sid);
		assertThat(fieldCodes(tutor.post(url, "{}"))).containsExactly("body:REQUIRED");
		assertThat(fieldCodes(tutor.post(url, "{\"body\":\" \\n \"}"))).containsExactly("body:REQUIRED");
		assertThat(fieldCodes(tutor.post(url, "{\"body\":" + quote("x".repeat(10_001)) + "}")))
			.containsExactly("body:TOO_LONG");
		assertThat(fieldCodes(tutor.post(url, "{\"body\":\"a\\u0000b\"}"))).containsExactly("body:INVALID_FORMAT");
		// 10,000 code points (an emoji is two UTF-16 units), tab and line breaks are fine.
		assertThat(tutor.post(url, "{\"body\":" + quote("x".repeat(9_999) + "\uD83D\uDE00") + "}").status())
			.isEqualTo(201);
		String id = note(url, "Line one\n\tLine two", false).path("id").asString();

		assertThat(fieldCodes(patch(id, "{\"body\":\"New\"}"))).containsExactly("version:REQUIRED");
		assertThat(fieldCodes(patch(id, "{\"version\":-1}"))).containsExactly("version:INVALID_VALUE");
		assertThat(fieldCodes(patch(id, "{\"version\":0,\"body\":\"\"}"))).containsExactly("body:REQUIRED");
		assertThat(fieldCodes(patch(id, "{\"version\":0,\"body\":" + quote("x".repeat(10_001)) + "}")))
			.containsExactly("body:TOO_LONG");
		assertThat(fieldCodes(patch(id, "{\"version\":0,\"body\":\"\\u0007\"}"))).containsExactly("body:INVALID_FORMAT");
		assertThat(fieldCodes(delete(NOTES + "/" + id + "?version=-1"))).containsExactly("version:INVALID_VALUE");

		assertThat(tutor.post(notesOf(UUID.randomUUID().toString()), "{\"body\":\"x\"}").status()).isEqualTo(404);
		assertThat(tutor.get(notesOf(UUID.randomUUID().toString())).status()).isEqualTo(404);
		assertThat(patch(UUID.randomUUID().toString(), "{\"version\":0}").status()).isEqualTo(404);
	}

	@Test
	void twoConcurrentUpdatesFromOneVersionGiveOne200AndOne409() throws Exception {
		String url = notesOf(student("Mai"));
		ExecutorService pool = Executors.newFixedThreadPool(2);
		try {
			for (int round = 0; round < 10; round++) {
				String id = note(url, "Round " + round, false).path("id").asString();
				CountDownLatch start = new CountDownLatch(1);
				List<CompletableFuture<Response>> calls = new ArrayList<>();
				for (String body : List.of("First", "Second")) {
					calls.add(CompletableFuture.supplyAsync(() -> {
						try {
							start.await();
						}
						catch (InterruptedException ex) {
							Thread.currentThread().interrupt();
						}
						return patch(id, "{\"version\":0,\"body\":\"" + body + "\"}");
					}, pool));
				}
				start.countDown();
				List<Response> responses = calls.stream().map(CompletableFuture::join).toList();
				assertThat(responses.stream().map(Response::status).sorted().toList()).as("round %d", round)
					.containsExactly(200, 409);
				assertThat(responses.stream().filter(r -> r.status() == 409).findFirst().orElseThrow().code())
					.isEqualTo("STALE_VERSION");
				assertThat(jdbc.queryForObject("SELECT version FROM teacher_note WHERE id = ?::uuid", Long.class, id))
					.isOne();
			}
		}
		finally {
			pool.shutdownNow();
		}
	}

	// ---- AC2: order and filters ------------------------------------------------------------------------------

	@Test
	void theListPutsPinnedFirstThenNewestAndFiltersByLink() {
		String mai = student("Mai");
		String binh = student("Binh");
		String maisLesson = lesson(mai, "2026-12-10T02:00:00Z");
		String binhsLesson = lesson(binh, "2026-12-10T05:00:00Z");
		note(notesOf(mai), "old plain", false);
		note(notesOf(mai), "old pinned", true);
		note(LESSONS + "/" + maisLesson + "/notes", "linked", false);
		note(notesOf(mai), "new plain", false);
		note(notesOf(mai), "new pinned", true);
		note(notesOf(binh), "Binh's", false);
		note(LESSONS + "/" + binhsLesson + "/notes", "Binh's linked", false);

		JsonNode all = tutor.get(notesOf(mai)).json();
		assertThat(bodies(all.path("items"))).containsExactly("new pinned", "old pinned", "new plain", "linked",
				"old plain");
		assertThat(all.path("totalItems").asLong()).isEqualTo(5);
		assertThat(all.path("size").asInt()).isEqualTo(20);
		assertThat(bodies(tutor.get(notesOf(mai) + "?link=all&size=2&page=1").json().path("items")))
			.containsExactly("new plain", "linked");
		assertThat(bodies(tutor.get(notesOf(mai) + "?link=lesson").json().path("items"))).containsExactly("linked");
		assertThat(bodies(tutor.get(notesOf(mai) + "?link=none").json().path("items"))).containsExactly("new pinned",
				"old pinned", "new plain", "old plain");
		assertThat(bodies(tutor.get(notesOf(mai) + "?lessonId=" + maisLesson).json().path("items")))
			.containsExactly("linked");

		// notes cannot ask lessons: another student's or an unknown lesson is an empty page, never a 404 (api-catalog).
		for (String other : List.of(binhsLesson, UUID.randomUUID().toString())) {
			Response empty = tutor.get(notesOf(mai) + "?lessonId=" + other);
			assertThat(empty.status()).isEqualTo(200);
			assertThat(empty.json().path("items").isEmpty()).isTrue();
			assertThat(empty.json().path("totalItems").asLong()).isZero();
		}
		assertThat(tutor.get(notesOf(mai) + "?link=none&lessonId=" + maisLesson).json().path("items").isEmpty())
			.isTrue();

		assertThat(fieldCodes(tutor.get(notesOf(mai) + "?link=pinned"))).containsExactly("link:INVALID_VALUE");
		assertThat(fieldCodes(tutor.get(notesOf(mai) + "?size=101"))).containsExactly("size:INVALID_VALUE");
		assertThat(fieldCodes(tutor.get(notesOf(mai) + "?page=-1"))).containsExactly("page:INVALID_VALUE");
	}

	// ---- AC3: lesson-linked notes ----------------------------------------------------------------------------

	@Test
	void aNoteOnALessonIsLinkedToItAndToItsStudent() {
		String mai = student("Mai");
		String lid = lesson(mai, "2026-12-10T02:00:00Z");
		Response created = tutor.post(LESSONS + "/" + lid + "/notes", "{\"body\":\"Bring the workbook\",\"pinned\":true}");

		assertThat(created.status()).as(created.body()).isEqualTo(201);
		assertThat(created.header("Location")).isEqualTo(NOTES + "/" + created.json().path("id").asString());
		assertThat(created.json().path("lessonId").asString()).isEqualTo(lid);
		assertThat(created.json().path("studentId").asString()).isEqualTo(mai);
		assertThat(created.json().path("pinned").asBoolean()).isTrue();

		assertThat(tutor.post(LESSONS + "/" + UUID.randomUUID() + "/notes", "{\"body\":\"x\"}").status()).isEqualTo(404);
		assertThat(fieldCodes(tutor.post(LESSONS + "/" + lid + "/notes", "{\"body\":\"\"}")))
			.containsExactly("body:REQUIRED");
	}

	@Test
	void aNoteAtSchedulingIsCreatedWithTheLessonAndAFailingNoteRollsTheLessonBack() {
		String mai = student("Mai");
		Response created = createLesson(mai, "2026-12-10T02:00:00Z", ",\"note\":\" Focus: listening \"");
		assertThat(created.status()).as(created.body()).isEqualTo(201);
		JsonNode notes = created.json().path("notes");
		assertThat(bodies(notes)).containsExactly("Focus: listening");
		assertThat(notes.get(0).path("lessonId").asString()).isEqualTo(created.json().path("id").asString());
		assertThat(notes.get(0).path("pinned").asBoolean()).isFalse();
		assertThat(created.json().path("deletable").asBoolean()).isFalse();

		assertThat(createLesson(mai, "2026-12-11T02:00:00Z", ",\"note\":\"  \"").json().path("notes").isEmpty())
			.as("a blank note is none")
			.isTrue();

		Integer lessonsBefore = jdbc.queryForObject("SELECT count(*) FROM lesson_session", Integer.class);
		// The note is checked after the lesson row is written (NotesApi.create in the same transaction).
		Response failed = createLesson(mai, "2026-12-12T02:00:00Z", ",\"note\":" + quote("x".repeat(10_001)));
		assertThat(fieldCodes(failed)).containsExactly("note:TOO_LONG");
		assertThat(jdbc.queryForObject("SELECT count(*) FROM lesson_session", Integer.class)).isEqualTo(lessonsBefore);
		assertThat(fieldCodes(createLesson(mai, "2026-12-12T02:00:00Z", ",\"note\":\"a\\u0001\"")))
			.containsExactly("note:INVALID_FORMAT");
		assertThat(jdbc.queryForObject("SELECT count(*) FROM lesson_session", Integer.class)).isEqualTo(lessonsBefore);
		assertThat(jdbc.queryForObject("SELECT count(*) FROM teacher_note", Integer.class)).isOne();
	}

	// ---- AC4: notes on the detail, excerpts ------------------------------------------------------------------

	@Test
	void theDetailListsTheLinkedNotesAndTheRowsCarryTheNewestOnesExcerpt() {
		String mai = student("Mai");
		String past = lesson(mai, "2026-12-01T02:00:00Z");
		String next = lesson(mai, "2026-12-10T02:00:00Z");
		String bare = lesson(mai, "2026-12-11T02:00:00Z");
		note(LESSONS + "/" + past + "/notes", "Older note", true);
		String longBody = "\uD83D\uDE00" + "y".repeat(200);
		note(LESSONS + "/" + past + "/notes", longBody, false);
		note(LESSONS + "/" + next + "/notes", "Next one", false);
		note(notesOf(mai), "Not linked", false);

		JsonNode detail = tutor.get(LESSONS + "/" + past).json();
		assertThat(bodies(detail.path("notes"))).containsExactly("Older note", longBody);
		assertThat(tutor.get(LESSONS + "/" + bare).json().path("notes").isEmpty()).isTrue();

		JsonNode history = tutor.get("/api/v1/tutor/students/" + mai + "/lessons?scope=history").json().path("items");
		assertThat(history.get(0).path("id").asString()).isEqualTo(past);
		// The newest linked note (not the pinned one), its first 140 code points.
		assertThat(history.get(0).path("noteExcerpt").asString())
			.isEqualTo("\uD83D\uDE00" + "y".repeat(139));
		JsonNode upcoming = tutor.get("/api/v1/tutor/students/" + mai + "/lessons?scope=upcoming").json();
		assertThat(upcoming.get(0).path("noteExcerpt").asString()).isEqualTo("Next one");
		assertThat(upcoming.get(1).path("noteExcerpt").isNull()).isTrue();
	}

	@Test
	void theStudentListsMakeOneExcerptQueryWhateverTheNumberOfRows() {
		String mai = student("Mai");
		note(LESSONS + "/" + lesson(mai, "2026-12-10T02:00:00Z") + "/notes", "Upcoming", false);
		note(LESSONS + "/" + lesson(mai, "2026-11-01T02:00:00Z") + "/notes", "History", false);
		String base = "/api/v1/tutor/students/" + mai + "/lessons?scope=";
		// A full history page in both measurements, so Spring Data runs its count query both times.
		List<Long> one = List.of(statementsOf(base + "upcoming"), statementsOf(base + "history&size=1"));
		List<String> urls = List.of(base + "upcoming", base + "history&size=20");

		for (int i = 1; i < 20; i++) {
			String day = String.format("%02d", i);
			note(LESSONS + "/" + lesson(mai, "2026-12-" + (i + 10) + "T02:00:00Z") + "/notes", "U" + i, false);
			note(LESSONS + "/" + lesson(mai, "2026-11-" + day + "T05:00:00Z") + "/notes", "H" + i, false);
		}
		assertThat(tutor.get(urls.get(0)).json().size()).isEqualTo(20);
		JsonNode history = tutor.get(urls.get(1)).json().path("items");
		assertThat(history.size()).isEqualTo(20);
		history.forEach(row -> assertThat(row.path("noteExcerpt").isNull()).isFalse());
		assertThat(urls.stream().map(this::statementsOf).toList()).isEqualTo(one);
		assertThat(one).allSatisfy(count -> assertThat(count).isLessThanOrEqualTo(5));
	}

	// ---- AC5: the delete rule --------------------------------------------------------------------------------

	@Test
	void aLinkedNoteBlocksTheLessonsDeleteUntilTheNoteIsDeleted() {
		String mai = student("Mai");
		String lid = lesson(mai, "2026-12-10T02:00:00Z");
		JsonNode note = note(LESSONS + "/" + lid + "/notes", "Linked", false);

		assertThat(tutor.get(LESSONS + "/" + lid).json().path("deletable").asBoolean()).isFalse();
		Response refused = delete(LESSONS + "/" + lid + "?version=0");
		assertThat(refused.status()).isEqualTo(409);
		assertThat(refused.code()).isEqualTo("IN_USE");

		assertThat(delete(NOTES + "/" + note.path("id").asString() + "?version=0").status()).isEqualTo(204);
		assertThat(tutor.get(LESSONS + "/" + lid).json().path("deletable").asBoolean()).isTrue();
		assertThat(delete(LESSONS + "/" + lid + "?version=0").status()).isEqualTo(204);
	}

	// ---- T-M3.4 AC8: a note against a concurrent lesson delete -----------------------------------------------

	/** Polls PostgreSQL until a backend of this database waits on a row lock (the request under test). */
	void waitUntilARequestWaitsOnALock() throws InterruptedException {
		for (int i = 0; i < 3000; i++) {
			Integer waiting = jdbc.queryForObject("SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() "
					+ "AND wait_event_type = 'Lock'", Integer.class);
			if (waiting > 0) {
				return;
			}
			Thread.sleep(20);
		}
		throw new AssertionError("the request never waited on the open transaction");
	}

	/** Runs {@code request} while {@code sql} holds its locks in an open transaction, then commits it. */
	Response whileOpen(java.util.function.Supplier<Response> request, String... sql) throws Exception {
		ExecutorService pool = Executors.newSingleThreadExecutor();
		try (Connection connection = dataSource.getConnection()) {
			connection.setAutoCommit(false);
			try (Statement statement = connection.createStatement()) {
				for (String each : sql) {
					statement.execute(each);
				}
			}
			CompletableFuture<Response> pending = CompletableFuture.supplyAsync(request, pool);
			waitUntilARequestWaitsOnALock();
			connection.commit();
			return pending.get(60, TimeUnit.SECONDS);
		}
		finally {
			pool.shutdownNow();
		}
	}

	@Test
	void aNoteAddedWhileItsLessonIsBeingDeletedIs404AndLeavesNoNote() throws Exception {
		String lid = lesson(student("Mai"), "2026-12-10T02:00:00Z");

		Response added = whileOpen(() -> tutor.post(LESSONS + "/" + lid + "/notes", "{\"body\":\"Late note\"}"),
				"DELETE FROM lesson_session WHERE id = '" + lid + "'");

		assertThat(added.status()).as(added.body()).isEqualTo(404);
		assertThat(added.code()).isEqualTo("NOT_FOUND");
		assertThat(jdbc.queryForObject("SELECT count(*) FROM teacher_note", Integer.class)).isZero();
	}

	@Test
	void aDeleteWhileANoteIsBeingAddedIs409AndTheNoteStaysLinked() throws Exception {
		String mai = student("Mai");
		String lid = lesson(mai, "2026-12-10T02:00:00Z");
		String nid = UUID.randomUUID().toString();

		// The open transaction is an addNote between its share lock and its commit.
		Response deleted = whileOpen(() -> delete(LESSONS + "/" + lid + "?version=0"),
				"SELECT id FROM lesson_session WHERE id = '" + lid + "' FOR SHARE",
				"INSERT INTO teacher_note (id, student_id, lesson_session_id, body, created_at, updated_at) VALUES ('"
						+ nid + "', '" + mai + "', '" + lid + "', 'Linked', now(), now())");

		assertThat(deleted.status()).as(deleted.body()).isEqualTo(409);
		assertThat(deleted.code()).isEqualTo("IN_USE");
		assertThat(jdbc.queryForObject("SELECT lesson_session_id::text FROM teacher_note WHERE id = ?::uuid",
				String.class, nid)).isEqualTo(lid);
	}

	// ---- T-M3.4 AC9: the excerpt is the student's own ------------------------------------------------------

	@Test
	void anotherStudentsNoteOnTheSameLessonIdIsNeverAnExcerpt() {
		String mai = student("Mai");
		String binh = student("Binh");
		String linked = lesson(mai, "2026-12-10T02:00:00Z");
		String foreignOnly = lesson(mai, "2026-12-11T02:00:00Z");
		note(LESSONS + "/" + linked + "/notes", "Mai's note", false);
		// Rows no API writes (a lesson's note is always of the lesson's student): Binh's, newer, on Mai's lessons.
		for (String lid : List.of(linked, foreignOnly)) {
			jdbc.update("""
					INSERT INTO teacher_note (id, student_id, lesson_session_id, body, created_at, updated_at)
					VALUES (?::uuid, ?::uuid, ?::uuid, 'Binh secret', now() + interval '1 day', now())""",
					UUID.randomUUID().toString(), binh, lid);
		}

		JsonNode upcoming = tutor.get("/api/v1/tutor/students/" + mai + "/lessons?scope=upcoming").json();
		assertThat(upcoming.get(0).path("noteExcerpt").asString()).isEqualTo("Mai's note");
		assertThat(upcoming.get(1).path("noteExcerpt").isNull()).isTrue();
		clock.set(Instant.parse("2026-12-12T00:00:00Z"));
		JsonNode history = tutor.get("/api/v1/tutor/students/" + mai + "/lessons?scope=history").json().path("items");
		assertThat(history.get(1).path("noteExcerpt").asString()).isEqualTo("Mai's note");
		assertThat(history.get(0).path("noteExcerpt").isNull()).isTrue();
	}

	// ---- T-M3.4 AC10: a body of only space separators and format characters is blank --------------------------

	@Test
	void aBodyBlankAfterSpaceSeparatorsAndFormatCharactersIsRequired() {
		String mai = student("Mai");
		String url = notesOf(mai);
		String lid = lesson(mai, "2026-12-10T02:00:00Z");
		// NBSP, ZWSP, ideographic space, line separator, BOM, ZWJ alone, and a mix with a tab.
		for (String blank : List.of("\u00A0", "\u200B", "\u3000", "\u2028", "\uFEFF", "\u200D",
				"\t\u00A0\u200B \n")) {
			String json = "{\"body\":" + quote(blank) + "}";
			assertThat(fieldCodes(tutor.post(url, json))).as(json).containsExactly("body:REQUIRED");
			assertThat(fieldCodes(tutor.post(LESSONS + "/" + lid + "/notes", json))).as(json)
				.containsExactly("body:REQUIRED");
		}
		JsonNode note = note(url, "Keep me", false);
		String id = note.path("id").asString();
		assertThat(fieldCodes(patch(id, "{\"version\":0,\"body\":" + quote("\u00A0\u200B") + "}")))
			.containsExactly("body:REQUIRED");
		assertThat(jdbc.queryForObject("SELECT body FROM teacher_note WHERE id = ?::uuid", String.class, id))
			.isEqualTo("Keep me");

		// Tab, LF, CR and ZWJ inside text stay valid and are stored as sent.
		String inside = "a\tb\nc\rd e\u200Df";
		assertThat(note(url, inside, false).path("body").asString()).isEqualTo(inside);
		// At scheduling, a blank note is no note (validation-rules "notes").
		Response scheduled = createLesson(mai, "2026-12-11T02:00:00Z", ",\"note\":" + quote("\u00A0\u200B"));
		assertThat(scheduled.status()).as(scheduled.body()).isEqualTo(201);
		assertThat(scheduled.json().path("notes").isEmpty()).isTrue();
	}

}
