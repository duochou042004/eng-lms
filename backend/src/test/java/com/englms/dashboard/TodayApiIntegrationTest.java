package com.englms.dashboard;

import static com.englms.identity.IdentityFixtures.PASSWORD;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import jakarta.persistence.EntityManagerFactory;

import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

import com.englms.MutableClockConfiguration;
import com.englms.MutableClockConfiguration.MutableClock;
import com.englms.TestcontainersConfiguration;
import com.englms.identity.AccountApi;
import com.englms.identity.Browser;
import com.englms.identity.Browser.Response;
import com.englms.identity.IdentityFixtures;
import com.englms.identity.Role;
import com.englms.shared.ProblemException;
import com.englms.students.StudentDirectory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

/**
 * T-M3.4 AC1, AC2 over HTTP on the real port (m3-schedule-design §3, §8): Today's shape, the local day and the next 7
 * local days in the tutor's account zone (fixed clocks around midnight, a 23 h and a 25 h day in Europe/London), and
 * the statement count. Same context as LessonsApiIntegrationTest. Lessons are inserted in SQL so any instant works.
 */
@Tag("container")
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT,
		properties = { "management.server.port=0", "englms.security.login-throttle.max-attempts=100000",
				"spring.jpa.properties.hibernate.generate_statistics=true" })
@Import({ TestcontainersConfiguration.class, MutableClockConfiguration.class })
class TodayApiIntegrationTest {

	static final String TODAY = "/api/v1/tutor/dashboard/today";

	@LocalServerPort
	int port;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	MutableClock clock;

	@Autowired
	EntityManagerFactory entityManagerFactory;

	@Autowired
	AccountApi accounts;

	@Autowired
	StudentDirectory students;

	UUID tutorId;

	Browser tutor;

	@BeforeEach
	void setUp() {
		// Wednesday 2026-12-09, 10:30 in Asia/Ho_Chi_Minh (the account default).
		clock.set(Instant.parse("2026-12-09T03:30:00Z"));
		IdentityFixtures.reset(jdbc);
		tutorId = IdentityFixtures.insert(jdbc, "tutor.one", PASSWORD, Role.TUTOR, false);
		tutor = new Browser(port);
		assertThat(tutor.login("tutor.one", PASSWORD, false).status()).isEqualTo(200);
	}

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

	/** A lesson row in SQL (60 minutes, ONLINE); a RESCHEDULED one points at a fresh SCHEDULED copy far away. */
	String lesson(String sid, String startsAt, String status) {
		String id = UUID.randomUUID().toString();
		String movedTo = null;
		if (status.equals("RESCHEDULED")) {
			movedTo = lesson(sid, "2030-01-01T00:00:00Z", "SCHEDULED");
		}
		jdbc.update("""
				INSERT INTO lesson_session (id, student_id, title, starts_at, duration_minutes, mode, meeting_url, status,
				    rescheduled_to_id, completed_at, created_at, updated_at)
				VALUES (?::uuid, ?::uuid, ?, ?::timestamptz, 60, 'ONLINE', 'https://meet.example.org/x', ?, ?::uuid,
				    CASE WHEN ? = 'COMPLETED' THEN now() END, now(), now())""", id, sid, "T " + startsAt, startsAt,
				status, movedTo, status);
		return id;
	}

	String lesson(String sid, String startsAt) {
		return lesson(sid, startsAt, "SCHEDULED");
	}

	void zone(String zone) {
		jdbc.update("UPDATE user_account SET time_zone = ? WHERE id = ?", zone, tutorId);
	}

	JsonNode today() {
		Response response = tutor.get(TODAY);
		assertThat(response.status()).as(response.body()).isEqualTo(200);
		return response.json();
	}

	static List<String> ids(JsonNode array) {
		List<String> ids = new ArrayList<>();
		array.forEach(item -> ids.add(item.path("id").asString()));
		return ids;
	}

	// ---- AC1: shape and content ----------------------------------------------------------------------------------

	@Test
	void todayAnswersTheLocalDateTheSummaryTodaysLessonsAndTheNextSevenDays() {
		String mai = student("Mai");
		String binh = student("Binh");
		student("Paused", "PAUSED");
		student("Gone", "ARCHIVED");
		// Local day 2026-12-09 = [2026-12-08T17:00Z, 2026-12-09T17:00Z); the next 7 days end at 2026-12-16T17:00Z.
		lesson(mai, "2026-12-08T16:59:00Z");
		String first = lesson(mai, "2026-12-08T17:00:00Z", "COMPLETED");
		String inProgress = lesson(binh, "2026-12-09T03:00:00Z");
		String absent = lesson(binh, "2026-12-09T05:00:00Z", "STUDENT_ABSENT");
		String cancelled = lesson(mai, "2026-12-09T07:00:00Z", "CANCELLED");
		lesson(mai, "2026-12-09T08:00:00Z", "RESCHEDULED");
		String last = lesson(mai, "2026-12-09T16:59:00Z");
		String tomorrow = lesson(binh, "2026-12-09T17:00:00Z");
		lesson(binh, "2026-12-10T02:00:00Z", "CANCELLED");
		String lastUpcoming = lesson(mai, "2026-12-16T16:59:00Z");
		lesson(mai, "2026-12-16T17:00:00Z");

		JsonNode today = today();
		assertThat(today.propertyNames()).containsExactlyInAnyOrder("date", "timeZone", "summary", "todayLessons",
				"upcoming");
		assertThat(today.path("date").asString()).isEqualTo("2026-12-09");
		assertThat(today.path("timeZone").asString()).isEqualTo("Asia/Ho_Chi_Minh");
		assertThat(today.path("summary").propertyNames()).containsExactlyInAnyOrder("activeStudents", "lessonsToday");
		assertThat(today.path("summary").path("activeStudents").asLong()).as("ACTIVE only").isEqualTo(2);
		assertThat(today.path("summary").path("lessonsToday").asLong()).as("not CANCELLED").isEqualTo(4);
		assertThat(ids(today.path("todayLessons"))).containsExactly(first, inProgress, absent, cancelled, last);
		assertThat(ids(today.path("upcoming"))).containsExactly(tomorrow, lastUpcoming);

		JsonNode row = today.path("todayLessons").get(1);
		assertThat(row.propertyNames()).containsExactlyInAnyOrder("id", "studentId", "studentName", "startsAt",
				"durationMinutes", "title", "mode", "meetingUrl", "location", "status");
		assertThat(row.path("studentId").asString()).isEqualTo(binh);
		assertThat(row.path("studentName").asString()).isEqualTo("Binh");
		assertThat(row.path("startsAt").asString()).isEqualTo("2026-12-09T03:00:00Z");
		assertThat(row.path("durationMinutes").asInt()).isEqualTo(60);
		assertThat(row.path("mode").asString()).isEqualTo("ONLINE");
		assertThat(row.path("meetingUrl").asString()).isEqualTo("https://meet.example.org/x");
		assertThat(row.path("location").isNull()).isTrue();
		assertThat(row.path("status").asString()).isEqualTo("SCHEDULED");
	}

	@Test
	void anEmptyDayAnswersEmptyListsAndZeroCounts() {
		JsonNode today = today();
		assertThat(today.path("todayLessons").isArray() && today.path("todayLessons").isEmpty()).isTrue();
		assertThat(today.path("upcoming").isArray() && today.path("upcoming").isEmpty()).isTrue();
		assertThat(today.path("summary").path("activeStudents").asLong()).isZero();
		assertThat(today.path("summary").path("lessonsToday").asLong()).isZero();
	}

	@Test
	void at0030LocalTheDateIsTheLocalOneWhileUtcIsStillTheDayBefore() {
		String mai = student("Mai");
		// 2026-12-15 00:30 in Asia/Ho_Chi_Minh = 2026-12-14T17:30Z.
		clock.set(Instant.parse("2026-12-14T17:30:00Z"));
		lesson(mai, "2026-12-14T16:30:00Z");
		String local = lesson(mai, "2026-12-14T23:00:00Z");

		JsonNode today = today();
		assertThat(today.path("date").asString()).isEqualTo("2026-12-15");
		assertThat(ids(today.path("todayLessons"))).containsExactly(local);
	}

	@Test
	void at2330LocalTheDateIsTheLocalOneWhileUtcIsAlreadyTheNextDay() {
		zone("America/New_York");
		String mai = student("Mai");
		// 2026-12-14 23:30 in New York (UTC-5) = 2026-12-15T04:30Z; the local day is [12-14T05:00Z, 12-15T05:00Z).
		clock.set(Instant.parse("2026-12-15T04:30:00Z"));
		String early = lesson(mai, "2026-12-14T05:00:00Z");
		String late = lesson(mai, "2026-12-15T04:00:00Z");
		String tomorrow = lesson(mai, "2026-12-15T05:00:00Z");

		JsonNode today = today();
		assertThat(today.path("date").asString()).isEqualTo("2026-12-14");
		assertThat(today.path("timeZone").asString()).isEqualTo("America/New_York");
		assertThat(ids(today.path("todayLessons"))).containsExactly(early, late);
		assertThat(ids(today.path("upcoming"))).containsExactly(tomorrow);
	}

	@Test
	void aTwentyThreeHourLocalDayEndsAtTheNextLocalMidnight() {
		zone("Europe/London");
		String mai = student("Mai");
		// 2027-03-28 (clocks go forward at 01:00 GMT): the local day is [03-28T00:00Z, 03-28T23:00Z).
		clock.set(Instant.parse("2027-03-28T12:00:00Z"));
		String lastOfDay = lesson(mai, "2027-03-28T22:30:00Z");
		String nextMidnight = lesson(mai, "2027-03-28T23:00:00Z");

		JsonNode today = today();
		assertThat(today.path("date").asString()).isEqualTo("2027-03-28");
		assertThat(ids(today.path("todayLessons"))).containsExactly(lastOfDay);
		assertThat(ids(today.path("upcoming"))).containsExactly(nextMidnight);
	}

	@Test
	void aTwentyFiveHourLocalDayEndsAtTheNextLocalMidnight() {
		zone("Europe/London");
		String mai = student("Mai");
		// 2027-10-31 (clocks go back at 02:00 BST): the local day is [10-30T23:00Z, 11-01T00:00Z).
		clock.set(Instant.parse("2027-10-31T12:00:00Z"));
		lesson(mai, "2027-10-30T22:59:00Z");
		String firstOfDay = lesson(mai, "2027-10-30T23:00:00Z");
		String lastOfDay = lesson(mai, "2027-10-31T23:30:00Z");
		String nextMidnight = lesson(mai, "2027-11-01T00:00:00Z");

		JsonNode today = today();
		assertThat(today.path("date").asString()).isEqualTo("2027-10-31");
		assertThat(ids(today.path("todayLessons"))).containsExactly(firstOfDay, lastOfDay);
		assertThat(ids(today.path("upcoming"))).containsExactly(nextMidnight);
	}

	// ---- the new module APIs -------------------------------------------------------------------------------------

	@Test
	void timeZoneOfReadsTheStoredZoneAndAnUnknownAccountIs404() {
		assertThat(accounts.timeZoneOf(tutorId)).isEqualTo(ZoneId.of("Asia/Ho_Chi_Minh"));
		zone("Europe/London");
		assertThat(accounts.timeZoneOf(tutorId)).isEqualTo(ZoneId.of("Europe/London"));
		assertThatThrownBy(() -> accounts.timeZoneOf(UUID.randomUUID())).isInstanceOfSatisfying(ProblemException.class,
				ex -> assertThat(ex.status().value()).isEqualTo(404));
	}

	@Test
	void countActiveCountsOnlyActiveStudents() {
		assertThat(students.countActive()).isZero();
		student("A1");
		student("A2");
		student("P", "PAUSED");
		student("X", "ARCHIVED");
		assertThat(students.countActive()).isEqualTo(2);
	}

	// ---- AC2: statement count ------------------------------------------------------------------------------------

	long statementsOfToday() {
		Statistics statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
		statistics.clear();
		today();
		return statistics.getPrepareStatementCount();
	}

	@Test
	void todayMakesTheSameNumberOfStatementsWithOneAndWithFiftyLessons() {
		String mai = student("Mai");
		lesson(mai, "2026-12-09T05:00:00Z");
		long one = statementsOfToday();

		List<String> sids = new ArrayList<>(List.of(mai));
		for (int i = 0; i < 9; i++) {
			sids.add(student("Other" + i));
		}
		// 49 more: today and the next 7 days, across 10 students and every status Today shows.
		List<String> statuses = List.of("SCHEDULED", "COMPLETED", "STUDENT_ABSENT", "CANCELLED");
		for (int i = 0; i < 49; i++) {
			Instant start = Instant.parse("2026-12-08T18:00:00Z").plusSeconds(3600L * 3 * i);
			lesson(sids.get(i % sids.size()), start.toString(), (i < 4) ? statuses.get(i) : "SCHEDULED");
		}
		JsonNode today = today();
		assertThat(today.path("todayLessons").size() + today.path("upcoming").size()).isEqualTo(50);

		long fifty = statementsOfToday();
		assertThat(fifty).isEqualTo(one);
		assertThat(fifty).isLessThanOrEqualTo(6);
	}

}
