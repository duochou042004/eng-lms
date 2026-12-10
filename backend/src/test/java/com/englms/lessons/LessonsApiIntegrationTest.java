package com.englms.lessons;

import static com.englms.identity.IdentityFixtures.PASSWORD;
import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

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
import com.englms.shared.ProblemException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/**
 * T-M3.1 AC1–AC5 over HTTP on the real port (m3-schedule-design §3–§6), with a controllable clock and Hibernate
 * statistics (statement counts of the list endpoints). Same context as StudentsApiIntegrationTest.
 */
@Tag("container")
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT,
		properties = { "management.server.port=0", "englms.security.login-throttle.max-attempts=100000",
				"spring.jpa.properties.hibernate.generate_statistics=true" })
@Import({ TestcontainersConfiguration.class, MutableClockConfiguration.class })
class LessonsApiIntegrationTest {

	/** A Wednesday, 10:00 in Asia/Ho_Chi_Minh. */
	static final Instant NOW = Instant.parse("2026-12-09T03:00:00Z");

	static final String LESSONS = "/api/v1/tutor/lessons";

	@LocalServerPort
	int port;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	MutableClock clock;

	@Autowired
	EntityManagerFactory entityManagerFactory;

	@Autowired
	LessonsApi lessonsApi;

	Browser tutor;

	@BeforeEach
	void setUp() {
		clock.set(NOW);
		IdentityFixtures.reset(jdbc);
		IdentityFixtures.insert(jdbc, "tutor.one", PASSWORD, Role.TUTOR, false);
		tutor = signedIn("tutor.one");
	}

	Browser signedIn(String username) {
		Browser browser = new Browser(port);
		assertThat(browser.login(username, PASSWORD, false).status()).as("sign-in of %s", username).isEqualTo(200);
		return browser;
	}

	/** A student who can sign in (no must-change); the username is the name, lowercased. */
	String student(String name, String status) {
		UUID userId = IdentityFixtures.insert(jdbc, name.toLowerCase(), PASSWORD, Role.STUDENT, false);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO student (id, user_id, full_name, search_text, status, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, now(), now())""", id, userId, name, name.toLowerCase(), status);
		return id.toString();
	}

	String student(String name) {
		return student(name, "ACTIVE");
	}

	Response create(String sid, String startsAt, int minutes, String extra) {
		return tutor.post(LESSONS, "{\"studentId\":\"" + sid + "\",\"startsAt\":\"" + startsAt
				+ "\",\"durationMinutes\":" + minutes + ",\"mode\":\"ONLINE\"" + extra + "}");
	}

	/** An ONLINE lesson (overlaps allowed); returns its ID. */
	String lesson(String sid, String startsAt, int minutes) {
		Response created = create(sid, startsAt, minutes, ",\"allowOverlap\":true");
		assertThat(created.status()).as(created.body()).isEqualTo(201);
		return created.json().path("id").asString();
	}

	JsonNode get(String id) {
		Response read = tutor.get(LESSONS + "/" + id);
		assertThat(read.status()).as(read.body()).isEqualTo(200);
		return read.json();
	}

	long version(String id) {
		return get(id).path("version").asLong();
	}

	Response action(String id, String action, String extra) {
		return tutor.post(LESSONS + "/" + id + "/" + action, "{\"version\":" + version(id) + extra + "}");
	}

	Response patch(String id, String json) {
		return tutor.send("PATCH", LESSONS + "/" + id, json, true);
	}

	static List<String> fieldCodes(Response response) {
		List<String> codes = new ArrayList<>();
		response.json().path("errors").forEach(e -> codes.add(e.path("field").asString() + ":" + e.path("code").asString()));
		return codes;
	}

	static List<String> ids(JsonNode array) {
		List<String> ids = new ArrayList<>();
		array.forEach(item -> ids.add(item.path("id").asString()));
		return ids;
	}

	long statementsOf(Browser browser, String url) {
		Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
		statistics.clear();
		Response response = browser.get(url);
		assertThat(response.status()).as(response.body()).isEqualTo(200);
		return statistics.getPrepareStatementCount();
	}

	// ---- AC1: create ------------------------------------------------------------------------------------------

	@Test
	void createSchedulesALessonFromAnOffsetInstantAndAnswersTheView() {
		String sid = student("Mai");
		Response created = create(sid, "2026-12-15T09:00:00+07:00", 60,
				",\"title\":\" Unit 3 \",\"meetingUrl\":\"https://meet.example.org/abc\"");

		assertThat(created.status()).as(created.body()).isEqualTo(201);
		JsonNode view = created.json();
		assertThat(created.header("Location")).isEqualTo(LESSONS + "/" + view.path("id").asString());
		assertThat(view.propertyNames()).containsExactlyInAnyOrder("id", "studentId", "studentName", "startsAt",
				"durationMinutes", "title", "mode", "meetingUrl", "location", "status", "cancelReason", "attendanceNote",
				"summaryForStudent", "completedAt", "statusChangedAt", "rescheduledToId", "rescheduledFromId",
				"reopenableUntil", "deletable", "notes", "version");
		assertThat(view.path("startsAt").asString()).isEqualTo("2026-12-15T02:00:00Z");
		assertThat(view.path("status").asString()).isEqualTo("SCHEDULED");
		assertThat(view.path("studentName").asString()).isEqualTo("Mai");
		assertThat(view.path("title").asString()).isEqualTo("Unit 3");
		assertThat(view.path("deletable").asBoolean()).isTrue();
		assertThat(view.path("reopenableUntil").isNull()).isTrue();
		assertThat(view.path("notes").isArray() && view.path("notes").isEmpty()).isTrue();
		assertThat(view.path("version").asLong()).isZero();
		assertThat(get(view.path("id").asString()).path("meetingUrl").asString()).isEqualTo("https://meet.example.org/abc");
	}

	@Test
	void anUnknownStudentIs404AndAnArchivedOneIs422OnStudentId() {
		Response unknown = create(UUID.randomUUID().toString(), "2026-12-15T02:00:00Z", 60, "");
		assertThat(unknown.status()).isEqualTo(404);
		assertThat(unknown.code()).isEqualTo("NOT_FOUND");

		Response archived = create(student("Old", "ARCHIVED"), "2026-12-15T02:00:00Z", 60, "");
		assertThat(archived.status()).isEqualTo(422);
		assertThat(fieldCodes(archived)).containsExactly("studentId:INVALID_VALUE");
		// A paused student is treated like an active one.
		assertThat(create(student("Paused", "PAUSED"), "2026-12-15T02:00:00Z", 60, "").status()).isEqualTo(201);
	}

	@Test
	void eachInvalidFieldGivesItsValidationRulesCode() {
		String sid = student("Mai");
		assertThat(fieldCodes(tutor.post(LESSONS, "{}"))).containsExactly("studentId:REQUIRED", "startsAt:REQUIRED",
				"durationMinutes:REQUIRED", "mode:REQUIRED");
		assertThat(fieldCodes(create(sid, "2026-12-15T09:00:00", 60, ""))).containsExactly("startsAt:INVALID_FORMAT");
		assertThat(fieldCodes(create(sid, "2027-12-09T03:00:01Z", 60, ""))).containsExactly("startsAt:INVALID_VALUE");
		assertThat(fieldCodes(create(sid, "2025-12-09T02:59:59Z", 60, ""))).containsExactly("startsAt:INVALID_VALUE");
		assertThat(create(sid, "2027-12-09T03:00:00Z", 60, "").status()).isEqualTo(201);
		assertThat(fieldCodes(create(sid, "2026-12-15T02:00:00Z", 4, ",\"title\":\"" + "t".repeat(201)
				+ "\",\"meetingUrl\":\"ftp://files.example.org\""))).containsExactly("durationMinutes:INVALID_VALUE",
						"meetingUrl:INVALID_FORMAT", "title:TOO_LONG");
		assertThat(fieldCodes(tutor.post(LESSONS, "{\"studentId\":\"" + sid + "\",\"startsAt\":\"2026-12-15T02:00:00Z\","
				+ "\"durationMinutes\":601,\"mode\":\"PHONE\",\"location\":\"" + "l".repeat(201) + "\"}")))
			.containsExactly("durationMinutes:INVALID_VALUE", "mode:INVALID_VALUE", "location:TOO_LONG");
		// Mode fields: a meeting URL on an OFFLINE lesson, a location on an ONLINE one.
		assertThat(fieldCodes(tutor.post(LESSONS, "{\"studentId\":\"" + sid + "\",\"startsAt\":\"2026-12-15T02:00:00Z\","
				+ "\"durationMinutes\":60,\"mode\":\"OFFLINE\",\"meetingUrl\":\"https://m.example.org\"}")))
			.containsExactly("meetingUrl:INVALID_VALUE");
		assertThat(fieldCodes(create(sid, "2026-12-15T02:00:00Z", 60, ",\"location\":\"Room 1\"")))
			.containsExactly("location:INVALID_VALUE");
		assertThat(fieldCodes(create(sid, "2026-12-15T02:00:00Z", 60, ",\"title\":\"a\\u0000b\"")))
			.containsExactly("title:INVALID_FORMAT");
	}

	@Test
	void anIntersectingScheduledLessonIs409WithOverlapsUnlessAllowed() {
		String mai = student("Mai");
		String binh = student("Binh");
		String first = lesson(mai, "2026-12-15T02:00:00Z", 60);

		Response overlap = create(binh, "2026-12-15T02:30:00Z", 60, "");
		assertThat(overlap.status()).isEqualTo(409);
		assertThat(overlap.code()).isEqualTo("LESSON_OVERLAP");
		JsonNode overlaps = overlap.json().path("overlaps");
		assertThat(overlaps).hasSize(1);
		assertThat(overlaps.get(0).path("id").asString()).isEqualTo(first);
		assertThat(overlaps.get(0).path("startsAt").asString()).isEqualTo("2026-12-15T02:00:00Z");
		assertThat(overlaps.get(0).path("durationMinutes").asInt()).isEqualTo(60);
		assertThat(overlaps.get(0).path("studentName").asString()).isEqualTo("Mai");
		assertThat(count("lesson_session")).isEqualTo(1);

		assertThat(create(binh, "2026-12-15T02:30:00Z", 60, ",\"allowOverlap\":true").status()).isEqualTo(201);
		// Half-open intervals: back to back is no overlap.
		assertThat(create(binh, "2026-12-15T03:30:00Z", 30, "").status()).isEqualTo(201);
		assertThat(create(binh, "2026-12-15T01:30:00Z", 30, "").status()).isEqualTo(201);
		// At most 5, earliest first; only SCHEDULED lessons count.
		for (int i = 0; i < 6; i++) {
			lesson(mai, "2026-12-16T02:0" + i + ":00Z", 60);
		}
		Response many = create(binh, "2026-12-16T02:30:00Z", 10, "");
		assertThat(many.json().path("overlaps")).hasSize(5);
		assertThat(many.json().path("overlaps").get(0).path("startsAt").asString()).isEqualTo("2026-12-16T02:00:00Z");
		assertThat(action(first, "cancel", "").status()).isEqualTo(200);
		assertThat(create(binh, "2026-12-15T02:00:00Z", 15, "").status()).isNotEqualTo(409);
	}

	int count(String table) {
		return jdbc.queryForObject("SELECT count(*) FROM " + table, Integer.class);
	}

	// ---- AC2: transitions --------------------------------------------------------------------------------------

	@Test
	void completeAbsentAndCancelCloseAScheduledLessonOnceAndReopenWithinSevenDays() {
		String sid = student("Mai");
		String done = lesson(sid, "2026-12-10T02:00:00Z", 60);
		Response completed = action(done, "complete", "");
		assertThat(completed.status()).isEqualTo(200);
		assertThat(completed.json().path("status").asString()).isEqualTo("COMPLETED");
		assertThat(completed.json().path("completedAt").asString()).as("also before the start")
			.isEqualTo("2026-12-09T03:00:00Z");
		assertThat(completed.json().path("statusChangedAt").asString()).isEqualTo("2026-12-09T03:00:00Z");
		assertThat(completed.json().path("reopenableUntil").asString()).isEqualTo("2026-12-16T03:00:00Z");
		assertThat(completed.json().path("deletable").asBoolean()).isFalse();
		Response twice = action(done, "complete", "");
		assertThat(twice.status()).isEqualTo(409);
		assertThat(twice.code()).isEqualTo("INVALID_STATE_TRANSITION");
		assertThat(twice.json().path("detail").asString()).startsWith("COMPLETED");

		String absent = lesson(sid, "2026-12-10T05:00:00Z", 60);
		assertThat(action(absent, "absent", "").json().path("status").asString()).isEqualTo("STUDENT_ABSENT");
		String cancelled = lesson(sid, "2026-12-10T08:00:00Z", 60);
		Response cancel = action(cancelled, "cancel", ",\"cancelReason\":\" Holiday \"");
		assertThat(cancel.json().path("status").asString()).isEqualTo("CANCELLED");
		assertThat(cancel.json().path("cancelReason").asString()).isEqualTo("Holiday");
		assertThat(fieldCodes(action(lesson(sid, "2026-12-11T02:00:00Z", 60), "cancel",
				",\"cancelReason\":\"" + "r".repeat(501) + "\""))).containsExactly("cancelReason:TOO_LONG");

		clock.advance(Duration.ofDays(6).plusHours(23));
		Response reopened = action(cancelled, "reopen", "");
		assertThat(reopened.status()).isEqualTo(200);
		assertThat(reopened.json().path("status").asString()).isEqualTo("SCHEDULED");
		assertThat(reopened.json().path("cancelReason").isNull()).isTrue();
		assertThat(action(done, "reopen", "").json().path("completedAt").isNull()).isTrue();

		clock.advance(Duration.ofHours(1).plusMinutes(1));
		assertThat(get(absent).path("reopenableUntil").isNull()).isTrue();
		Response late = action(absent, "reopen", "");
		assertThat(late.status()).isEqualTo(409);
		assertThat(late.code()).isEqualTo("INVALID_STATE_TRANSITION");
	}

	@Test
	void reopenWarnsWhenTheSlotWasReused() {
		String mai = student("Mai");
		String binh = student("Binh");
		String closed = lesson(mai, "2026-12-15T02:00:00Z", 60);
		action(closed, "cancel", "");
		String reused = lesson(binh, "2026-12-15T02:30:00Z", 60);

		Response warned = action(closed, "reopen", "");
		assertThat(warned.status()).isEqualTo(409);
		assertThat(warned.code()).isEqualTo("LESSON_OVERLAP");
		assertThat(ids(warned.json().path("overlaps"))).containsExactly(reused);
		assertThat(get(closed).path("status").asString()).isEqualTo("CANCELLED");

		Response allowed = action(closed, "reopen", ",\"allowOverlap\":true");
		assertThat(allowed.status()).isEqualTo(200);
		assertThat(allowed.json().path("status").asString()).isEqualTo("SCHEDULED");
	}

	@Test
	void rescheduleCreatesTheLinkedCopyAnswers201WithItAndNeverWarnsAgainstTheOriginal() {
		String sid = student("Mai");
		Response created = create(sid, "2026-12-15T02:00:00Z", 60,
				",\"title\":\"Unit 4\",\"meetingUrl\":\"https://meet.example.org/u4\"");
		String original = created.json().path("id").asString();

		// 30 minutes later still intersects the original's own slot: no warning against it.
		Response moved = tutor.post(LESSONS + "/" + original + "/reschedule",
				"{\"version\":0,\"startsAt\":\"2026-12-15T09:30:00+07:00\"}");
		assertThat(moved.status()).as(moved.body()).isEqualTo(201);
		JsonNode copy = moved.json();
		String copyId = copy.path("id").asString();
		assertThat(moved.header("Location")).isEqualTo(LESSONS + "/" + copyId);
		assertThat(copy.path("status").asString()).isEqualTo("SCHEDULED");
		assertThat(copy.path("startsAt").asString()).isEqualTo("2026-12-15T02:30:00Z");
		assertThat(copy.path("title").asString()).isEqualTo("Unit 4");
		assertThat(copy.path("durationMinutes").asInt()).isEqualTo(60);
		assertThat(copy.path("meetingUrl").asString()).isEqualTo("https://meet.example.org/u4");
		assertThat(copy.path("rescheduledFromId").asString()).isEqualTo(original);
		assertThat(copy.path("deletable").asBoolean()).as("a reschedule target").isFalse();

		JsonNode old = get(original);
		assertThat(old.path("status").asString()).isEqualTo("RESCHEDULED");
		assertThat(old.path("rescheduledToId").asString()).isEqualTo(copyId);

		Response refused = tutor.send("DELETE", LESSONS + "/" + copyId + "?version=0", null, true);
		assertThat(refused.status()).isEqualTo(409);
		assertThat(refused.code()).isEqualTo("IN_USE");
		// RESCHEDULED is terminal.
		for (String act : List.of("complete", "absent", "cancel", "reopen", "reschedule")) {
			assertThat(tutor.post(LESSONS + "/" + original + "/" + act,
					"{\"version\":" + old.path("version").asLong() + ",\"startsAt\":\"2026-12-20T02:00:00Z\"}").code())
				.as(act)
				.isEqualTo("INVALID_STATE_TRANSITION");
		}
		assertThat(patch(original, "{\"version\":" + old.path("version").asLong() + ",\"title\":\"x\"}").code())
			.isEqualTo("INVALID_STATE_TRANSITION");

		// The body's fields override the copy; another lesson in the new slot warns.
		lesson(student("Binh"), "2026-12-18T02:00:00Z", 60);
		Response warned = tutor.post(LESSONS + "/" + copyId + "/reschedule",
				"{\"version\":0,\"startsAt\":\"2026-12-18T02:15:00Z\",\"mode\":\"OFFLINE\",\"location\":\"Room 2\"}");
		assertThat(warned.code()).isEqualTo("LESSON_OVERLAP");
		Response offline = tutor.post(LESSONS + "/" + copyId + "/reschedule", "{\"version\":0,\"startsAt\":"
				+ "\"2026-12-18T02:15:00Z\",\"mode\":\"OFFLINE\",\"location\":\"Room 2\",\"allowOverlap\":true}");
		assertThat(offline.status()).isEqualTo(201);
		assertThat(offline.json().path("meetingUrl").isNull()).as("the changed mode clears the URL").isTrue();
		assertThat(offline.json().path("location").asString()).isEqualTo("Room 2");
		assertThat(fieldCodes(tutor.post(LESSONS + "/" + offline.json().path("id").asString() + "/reschedule",
				"{\"version\":0}"))).containsExactly("startsAt:REQUIRED");
	}

	@Test
	void deleteRemovesAScheduledLessonOnlyAndNeedsTheVersion() {
		String sid = student("Mai");
		String free = lesson(sid, "2026-12-15T02:00:00Z", 60);
		assertThat(fieldCodes(tutor.send("DELETE", LESSONS + "/" + free, null, true))).containsExactly("version:REQUIRED");
		assertThat(tutor.send("DELETE", LESSONS + "/" + free + "?version=3", null, true).code()).isEqualTo("STALE_VERSION");
		assertThat(tutor.send("DELETE", LESSONS + "/" + free + "?version=0", null, true).status()).isEqualTo(204);
		assertThat(tutor.get(LESSONS + "/" + free).status()).isEqualTo(404);

		String done = lesson(sid, "2026-12-15T05:00:00Z", 60);
		action(done, "complete", "");
		Response refused = tutor.send("DELETE", LESSONS + "/" + done + "?version=1", null, true);
		assertThat(refused.status()).isEqualTo(409);
		assertThat(refused.code()).isEqualTo("INVALID_STATE_TRANSITION");
	}

	@Test
	void patchEditsBothGroupsWhileScheduledAndOnlyRecordFieldsOnceClosed() {
		String sid = student("Mai");
		String id = lesson(sid, "2026-12-15T02:00:00Z", 60);
		action(id, "cancel", "");
		JsonNode online = tutor.post(LESSONS + "/" + id + "/reopen", "{\"version\":1}").json();
		assertThat(online.path("status").asString()).isEqualTo("SCHEDULED");
		long v = online.path("version").asLong();

		Response withUrl = patch(id, "{\"version\":" + v + ",\"meetingUrl\":\"https://m.example.org/1\","
				+ "\"title\":\"Unit 5\",\"summaryForStudent\":\"We read.\",\"attendanceNote\":\"Late 5 min\"}");
		assertThat(withUrl.status()).as(withUrl.body()).isEqualTo(200);
		assertThat(withUrl.json().path("attendanceNote").asString()).isEqualTo("Late 5 min");
		v = withUrl.json().path("version").asLong();

		// Changing the mode clears the other mode's stored field; setting it against the mode is 422.
		Response offline = patch(id, "{\"version\":" + v + ",\"mode\":\"OFFLINE\"}");
		assertThat(offline.json().path("meetingUrl").isNull()).isTrue();
		v = offline.json().path("version").asLong();
		assertThat(fieldCodes(patch(id, "{\"version\":" + v + ",\"meetingUrl\":\"https://m.example.org/2\"}")))
			.containsExactly("meetingUrl:INVALID_VALUE");
		assertThat(fieldCodes(patch(id, "{\"version\":" + v + ",\"studentId\":\"" + sid + "\"}")))
			.containsExactly("studentId:INVALID_VALUE");
		assertThat(fieldCodes(patch(id, "{\"title\":\"x\"}"))).containsExactly("version:REQUIRED");
		assertThat(fieldCodes(patch(id, "{\"version\":" + v + ",\"startsAt\":null,\"durationMinutes\":null}")))
			.containsExactly("startsAt:REQUIRED", "durationMinutes:REQUIRED");
		assertThat(fieldCodes(patch(id, "{\"version\":" + v + ",\"summaryForStudent\":\"" + "s".repeat(5_001)
				+ "\",\"attendanceNote\":\"" + "a".repeat(2_001) + "\"}")))
			.containsExactly("summaryForStudent:TOO_LONG", "attendanceNote:TOO_LONG");
		Response cleared = patch(id, "{\"version\":" + v + ",\"title\":null,\"location\":\"Room 3\"}");
		assertThat(cleared.json().path("title").isNull()).isTrue();
		assertThat(cleared.json().path("location").asString()).isEqualTo("Room 3");
		v = cleared.json().path("version").asLong();
		assertThat(patch(id, "{\"version\":" + (v - 1) + ",\"title\":\"late\"}").code()).isEqualTo("STALE_VERSION");

		JsonNode completed = action(id, "complete", "").json();
		v = completed.path("version").asLong();
		Response schedule = patch(id, "{\"version\":" + v + ",\"durationMinutes\":45}");
		assertThat(schedule.status()).isEqualTo(409);
		assertThat(schedule.code()).isEqualTo("INVALID_STATE_TRANSITION");
		Response record = patch(id, "{\"version\":" + v + ",\"summaryForStudent\":\"Past simple\"}");
		assertThat(record.status()).isEqualTo(200);
		assertThat(record.json().path("summaryForStudent").asString()).isEqualTo("Past simple");
		assertThat(record.json().path("status").asString()).isEqualTo("COMPLETED");
	}

	@Test
	void aPatchMovingTheLessonRunsTheOverlapCheckButNotAgainstItself() {
		String sid = student("Mai");
		String id = lesson(sid, "2026-12-15T02:00:00Z", 60);
		String other = lesson(student("Binh"), "2026-12-15T04:00:00Z", 60);

		assertThat(patch(id, "{\"version\":0,\"durationMinutes\":90}").status()).as("only itself").isEqualTo(200);
		Response warned = patch(id, "{\"version\":1,\"startsAt\":\"2026-12-15T10:30:00+07:00\"}");
		assertThat(warned.code()).isEqualTo("LESSON_OVERLAP");
		assertThat(ids(warned.json().path("overlaps"))).containsExactly(other);
		assertThat(patch(id, "{\"version\":1,\"startsAt\":\"2026-12-15T10:30:00+07:00\",\"allowOverlap\":true}").status())
			.isEqualTo(200);
		assertThat(fieldCodes(patch(id, "{\"version\":2,\"startsAt\":\"2028-01-01T00:00:00Z\"}")))
			.containsExactly("startsAt:INVALID_VALUE");
	}

	@Test
	void anArchivedStudentsLessonCannotBeRescheduledOrReopenedButCanBeClosed() {
		String sid = student("Mai");
		String scheduled = lesson(sid, "2026-12-15T02:00:00Z", 60);
		String done = lesson(sid, "2026-12-16T02:00:00Z", 60);
		action(done, "complete", "");
		jdbc.update("UPDATE student SET status = 'ARCHIVED' WHERE id = ?::uuid", sid);

		Response reschedule = tutor.post(LESSONS + "/" + scheduled + "/reschedule",
				"{\"version\":0,\"startsAt\":\"2026-12-17T02:00:00Z\"}");
		assertThat(reschedule.status()).isEqualTo(409);
		assertThat(reschedule.code()).isEqualTo("INVALID_STATE_TRANSITION");
		assertThat(reschedule.json().path("detail").asString()).isEqualTo("student archived");
		assertThat(get(done).path("reopenableUntil").isNull()).isTrue();
		Response reopen = action(done, "reopen", "");
		assertThat(reopen.status()).isEqualTo(409);
		assertThat(reopen.json().path("detail").asString()).isEqualTo("student archived");
		// Archiving touches no lesson; the tutor can still cancel it.
		assertThat(action(scheduled, "cancel", "").status()).isEqualTo(200);
	}

	@Test
	void twoConcurrentUpdatesFromOneVersionGiveOne200AndOne409() throws Exception {
		String sid = student("Mai");
		ExecutorService pool = Executors.newFixedThreadPool(2);
		try {
			for (int round = 0; round < 10; round++) {
				String id = lesson(sid, "2026-12-15T0" + (round % 10) + ":00:00Z", 30);
				CountDownLatch start = new CountDownLatch(1);
				List<CompletableFuture<Response>> calls = new ArrayList<>();
				for (String title : List.of("First", "Second")) {
					calls.add(CompletableFuture.supplyAsync(() -> {
						try {
							start.await();
						}
						catch (InterruptedException ex) {
							Thread.currentThread().interrupt();
						}
						return patch(id, "{\"version\":0,\"title\":\"" + title + "\"}");
					}, pool));
				}
				start.countDown();
				List<Integer> statuses = calls.stream().map(CompletableFuture::join).map(Response::status).sorted().toList();
				assertThat(statuses).as("round %d", round).containsExactly(200, 409);
				assertThat(calls.stream().map(CompletableFuture::join).filter(r -> r.status() == 409).findFirst().orElseThrow()
					.code()).isEqualTo("STALE_VERSION");
				assertThat(get(id).path("version").asLong()).isEqualTo(1);
			}
		}
		finally {
			pool.shutdownNow();
		}
	}

	// ---- AC3: range and detail ---------------------------------------------------------------------------------

	@Test
	void theRangeIsHalfOpenOrderedByStartAndFiltersByStudentAndStatus() {
		String mai = student("Mai");
		String binh = student("Binh");
		String atFrom = lesson(mai, "2026-12-14T00:00:00Z", 60);
		String later = lesson(binh, "2026-12-16T00:00:00Z", 60);
		String middle = lesson(mai, "2026-12-15T00:00:00Z", 60);
		lesson(mai, "2026-12-21T00:00:00Z", 60);
		String before = lesson(mai, "2026-12-13T23:59:00Z", 60);
		String moved = lesson(mai, "2026-12-17T00:00:00Z", 60);
		String copy = tutor.post(LESSONS + "/" + moved + "/reschedule", "{\"version\":0,\"startsAt\":\"2026-12-18T00:00:00Z\"}")
			.json()
			.path("id")
			.asString();
		action(middle, "cancel", "");
		String range = LESSONS + "?from=2026-12-14T07:00:00%2B07:00&to=2026-12-21T00:00:00Z";

		JsonNode all = tutor.get(range).json();
		assertThat(ids(all)).containsExactly(atFrom, middle, later, copy);
		assertThat(all.get(0).propertyNames()).containsExactlyInAnyOrder("id", "studentId", "studentName", "startsAt",
				"durationMinutes", "title", "mode", "meetingUrl", "location", "status");
		assertThat(all.get(2).path("studentName").asString()).isEqualTo("Binh");
		assertThat(ids(tutor.get(range + "&studentId=" + mai).json())).containsExactly(atFrom, middle, copy);
		assertThat(ids(tutor.get(range + "&status=CANCELLED&status=RESCHEDULED").json())).containsExactly(middle, moved);
		assertThat(ids(tutor.get(LESSONS + "?from=2026-12-13T00:00:00Z&to=2026-12-14T00:00:00Z").json()))
			.containsExactly(before);
		assertThat(tutor.get(range + "&studentId=" + UUID.randomUUID()).status()).isEqualTo(404);
	}

	@Test
	void theRangeRefusesMissingInvertedOrTooLongBounds() {
		assertThat(fieldCodes(tutor.get(LESSONS))).containsExactly("from:REQUIRED", "to:REQUIRED");
		assertThat(fieldCodes(tutor.get(LESSONS + "?from=2026-12-14T00:00:00Z"))).containsExactly("to:REQUIRED");
		assertThat(fieldCodes(tutor.get(LESSONS + "?from=2026-12-14T00:00:00&to=2026-12-15T00:00:00Z")))
			.containsExactly("from:INVALID_FORMAT");
		assertThat(fieldCodes(tutor.get(LESSONS + "?from=2026-12-14T00:00:00Z&to=2026-12-14T00:00:00Z")))
			.containsExactly("to:INVALID_VALUE");
		assertThat(fieldCodes(tutor.get(LESSONS + "?from=2026-12-14T00:00:00Z&to=2026-12-13T00:00:00Z")))
			.containsExactly("to:INVALID_VALUE");
		assertThat(tutor.get(LESSONS + "?from=2026-12-01T00:00:00Z&to=2027-02-01T00:00:00Z").status()).isEqualTo(200);
		assertThat(fieldCodes(tutor.get(LESSONS + "?from=2026-12-01T00:00:00Z&to=2027-02-01T00:00:01Z")))
			.containsExactly("to:INVALID_VALUE");
		assertThat(fieldCodes(tutor.get(LESSONS + "?from=2026-12-01T00:00:00Z&to=2026-12-02T00:00:00Z&status=DONE")))
			.containsExactly("status:INVALID_VALUE");
		assertThat(fieldCodes(tutor.get(LESSONS + "?from=%2B300000-01-01T00:00:00Z&to=%2B300000-01-02T00:00:00Z")))
			.containsExactly("from:INVALID_VALUE", "to:INVALID_VALUE");
		assertThat(tutor.get(LESSONS + "/" + UUID.randomUUID()).status()).isEqualTo(404);
	}

	@Test
	void theLessonsApiServesTheRangeAndOwnerScopedLookups() {
		String mai = student("Mai");
		String binh = student("Binh");
		String a = lesson(mai, "2026-12-15T00:00:00Z", 60);
		String b = lesson(binh, "2026-12-15T02:00:00Z", 60);
		action(b, "complete", "");

		assertThat(lessonsApi.inRange(Instant.parse("2026-12-15T00:00:00Z"), Instant.parse("2026-12-16T00:00:00Z"),
				EnumSet.of(LessonStatus.SCHEDULED, LessonStatus.COMPLETED)))
			.extracting(LessonsApi.LessonRow::id, LessonsApi.LessonRow::studentName)
			.containsExactly(org.assertj.core.groups.Tuple.tuple(UUID.fromString(a), "Mai"),
					org.assertj.core.groups.Tuple.tuple(UUID.fromString(b), "Binh"));
		assertThat(lessonsApi.inRange(Instant.parse("2026-12-15T00:00:00Z"), Instant.parse("2026-12-16T00:00:00Z"),
				Set.of(LessonStatus.SCHEDULED))).hasSize(1);
		assertThat(lessonsApi.requireSessionOf(UUID.fromString(mai), UUID.fromString(a)).status())
			.isEqualTo(LessonStatus.SCHEDULED);
		org.assertj.core.api.Assertions
			.assertThatThrownBy(() -> lessonsApi.requireSessionOf(UUID.fromString(binh), UUID.fromString(a)))
			.isInstanceOfSatisfying(ProblemException.class, ex -> assertThat(ex.status().value()).isEqualTo(404));
	}

	// ---- AC4 / AC5: upcoming and history (design §5.1), student endpoints -------------------------------------

	/** Mai's lessons around NOW: one in progress, one future, one beyond 30 days, a future CANCELLED, history. */
	record World(String mai, String binh, String inProgress, String next, String farOut, String futureCancelled,
			String completed, String absent, String rescheduled, String copy, String binhsLesson) {
	}

	World world() {
		String mai = student("Mai");
		String binh = student("Binh");
		String completed = lesson(mai, "2026-12-01T02:00:00Z", 60);
		action(completed, "complete", "");
		patch(completed, "{\"version\":1,\"summaryForStudent\":\"Past simple\",\"attendanceNote\":\"Tired\"}");
		String absent = lesson(mai, "2026-12-03T02:00:00Z", 60);
		action(absent, "absent", "");
		patch(absent, "{\"version\":1,\"summaryForStudent\":\"Not for the student\"}");
		String inProgress = lesson(mai, "2026-12-09T02:30:00Z", 60);
		String next = lesson(mai, "2026-12-12T02:00:00Z", 60);
		String rescheduled = lesson(mai, "2026-12-11T02:00:00Z", 60);
		String copy = tutor.post(LESSONS + "/" + rescheduled + "/reschedule",
				"{\"version\":0,\"startsAt\":\"2026-12-13T02:00:00Z\"}").json().path("id").asString();
		String farOut = lesson(mai, "2027-01-09T03:00:00Z", 60);
		String futureCancelled = lesson(mai, "2026-12-16T02:00:00Z", 60);
		action(futureCancelled, "cancel", ",\"cancelReason\":\"Exams at school\"");
		String binhsLesson = lesson(binh, "2026-12-12T05:00:00Z", 60);
		return new World(mai, binh, inProgress, next, farOut, futureCancelled, completed, absent, rescheduled, copy,
				binhsLesson);
	}

	@Test
	void theTutorsStudentListsSplitByLessonEnd() {
		World w = world();
		String base = "/api/v1/tutor/students/" + w.mai() + "/lessons";

		JsonNode upcoming = tutor.get(base + "?scope=upcoming").json();
		assertThat(ids(upcoming)).containsExactly(w.inProgress(), w.next(), w.copy());
		assertThat(upcoming.get(0).propertyNames()).containsExactlyInAnyOrder("id", "studentId", "studentName",
				"startsAt", "durationMinutes", "title", "mode", "meetingUrl", "location", "status", "summaryForStudent",
				"noteExcerpt");
		JsonNode history = tutor.get(base + "?scope=history").json();
		assertThat(ids(history.path("items"))).containsExactly(w.futureCancelled(), w.absent(), w.completed());
		assertThat(history.path("items").get(2).path("summaryForStudent").asString()).isEqualTo("Past simple");
		assertThat(history.path("totalItems").asLong()).isEqualTo(3);
		assertThat(history.path("size").asInt()).isEqualTo(20);
		assertThat(ids(tutor.get(base + "?scope=history&size=2&page=1").json().path("items")))
			.containsExactly(w.completed());

		// The in-progress lesson moves to history at its end, without a write.
		clock.set(Instant.parse("2026-12-09T03:30:00Z"));
		assertThat(ids(tutor.get(base + "?scope=upcoming").json())).containsExactly(w.next(), w.copy());
		assertThat(ids(tutor.get(base + "?scope=history").json().path("items"))).containsExactly(w.futureCancelled(),
				w.inProgress(), w.absent(), w.completed());

		assertThat(fieldCodes(tutor.get(base))).containsExactly("scope:REQUIRED");
		assertThat(fieldCodes(tutor.get(base + "?scope=all"))).containsExactly("scope:INVALID_VALUE");
		assertThat(fieldCodes(tutor.get(base + "?scope=history&size=101"))).containsExactly("size:INVALID_VALUE");
		assertThat(tutor.get("/api/v1/tutor/students/" + UUID.randomUUID() + "/lessons?scope=upcoming").status())
			.isEqualTo(404);
	}

	@Test
	void aStudentSeesOnlyOwnLessonsWithoutPrivateFieldsAndTheSummaryOnlyWhenCompleted() {
		World w = world();
		Browser mai = signedIn("mai");

		JsonNode upcoming = mai.get("/api/v1/student/lessons?scope=upcoming").json();
		assertThat(ids(upcoming)).containsExactly(w.inProgress(), w.next(), w.copy());
		assertThat(upcoming.get(0).propertyNames()).containsExactlyInAnyOrder("id", "startsAt", "durationMinutes",
				"title", "mode", "meetingUrl", "location", "status", "summaryForStudent");

		Response history = mai.get("/api/v1/student/lessons?scope=history");
		JsonNode items = history.json().path("items");
		assertThat(ids(items)).containsExactly(w.futureCancelled(), w.absent(), w.completed());
		assertThat(items.get(0).path("summaryForStudent").isNull()).isTrue();
		assertThat(items.get(1).path("summaryForStudent").isNull()).as("STUDENT_ABSENT: not COMPLETED").isTrue();
		assertThat(items.get(2).path("summaryForStudent").asString()).isEqualTo("Past simple");
		assertThat(history.body()).doesNotContain("Exams at school", "Tired", "Not for the student", w.binhsLesson(),
				w.rescheduled());

		Response own = mai.get("/api/v1/student/lessons/" + w.completed());
		assertThat(own.status()).isEqualTo(200);
		assertThat(own.json().propertyNames()).containsExactlyInAnyOrder("id", "startsAt", "durationMinutes", "title",
				"mode", "meetingUrl", "location", "status", "summaryForStudent");
		assertThat(own.body()).doesNotContain("Tired");
		assertThat(mai.get("/api/v1/student/lessons/" + w.binhsLesson()).status()).isEqualTo(404);
		assertThat(mai.get("/api/v1/student/lessons/" + w.rescheduled()).status()).isEqualTo(404);
		assertThat(mai.get("/api/v1/student/lessons/" + UUID.randomUUID()).status()).isEqualTo(404);
		assertThat(fieldCodes(mai.get("/api/v1/student/lessons"))).containsExactly("scope:REQUIRED");
		assertThat(fieldCodes(mai.get("/api/v1/student/lessons?scope=next"))).containsExactly("scope:INVALID_VALUE");

		// In progress: upcoming until its end, then history.
		clock.set(Instant.parse("2026-12-09T03:30:00Z"));
		assertThat(ids(mai.get("/api/v1/student/lessons?scope=upcoming").json())).containsExactly(w.next(), w.copy());
		assertThat(ids(signedIn("binh").get("/api/v1/student/lessons?scope=upcoming").json()))
			.containsExactly(w.binhsLesson());
	}

	@Test
	void theListEndpointsMakeTheSameNumberOfStatementsWhateverTheNumberOfRows() {
		String mai = student("Mai");
		lesson(mai, "2026-12-10T02:00:00Z", 60);
		// Two history rows fill the first page of size 2, so the count query runs in both measurements.
		for (String start : List.of("2026-12-01T02:00:00Z", "2026-12-02T02:00:00Z")) {
			action(lesson(mai, start, 60), "complete", "");
		}
		Browser student = signedIn("mai");
		List<String> tutorUrls = List.of(LESSONS + "?from=2026-11-01T00:00:00Z&to=2026-12-31T00:00:00Z",
				"/api/v1/tutor/students/" + mai + "/lessons?scope=upcoming",
				"/api/v1/tutor/students/" + mai + "/lessons?scope=history&size=2");
		List<String> studentUrls = List.of("/api/v1/student/lessons?scope=upcoming",
				"/api/v1/student/lessons?scope=history&size=2");
		List<Long> few = new ArrayList<>();
		tutorUrls.forEach(url -> few.add(statementsOf(tutor, url)));
		studentUrls.forEach(url -> few.add(statementsOf(student, url)));

		for (int i = 0; i < 4; i++) {
			lesson(student("Other" + i), "2026-12-1" + i + "T05:00:00Z", 60);
			lesson(mai, "2026-12-2" + i + "T02:00:00Z", 60);
			String closed = lesson(mai, "2026-11-2" + i + "T02:00:00Z", 60);
			action(closed, "complete", "");
		}
		List<Long> many = new ArrayList<>();
		tutorUrls.forEach(url -> many.add(statementsOf(tutor, url)));
		studentUrls.forEach(url -> many.add(statementsOf(student, url)));
		assertThat(many).isEqualTo(few);
		// T-M3.2 AC4: the tutor's two per-student lists (indexes 1, 2) add one batch query (the note excerpts).
		for (int i = 0; i < many.size(); i++) {
			assertThat(many.get(i)).as("statements of list %d", i).isLessThanOrEqualTo((i == 1 || i == 2) ? 5 : 4);
		}
	}

}
