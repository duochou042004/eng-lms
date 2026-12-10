package com.englms.persistence;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;

import com.zaxxer.hikari.HikariDataSource;
import org.flywaydb.core.Flyway;

import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;

import com.englms.TestcontainersConfiguration;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * AC6: Flyway V1 applies on PostgreSQL 18 and the context starts with {@code ddl-auto=validate}. T-M2.1: the
 * identity and audit migrations apply on an empty database (this context) and on top of the M1 schema
 * ({@link #upgradesTheM1SchemaToTheLatestVersion}); the database enforces the single tutor (I-01) and append-only audit.
 * T-M2.3: the student table and its constraints. T-M2.9: guardians, the learning profile and the credential stamp.
 * T-M3.1: lesson_session and lesson_scheduled_v. T-M3.2: teacher_note.
 */
@Tag("container")
@SpringBootTest
@Import(TestcontainersConfiguration.class)
class FlywayMigrationTest {

	@Autowired
	JdbcTemplate jdbc;

	@Test
	void runsOnPostgres18() {
		assertThat(jdbc.queryForObject("SHOW server_version_num", Integer.class)).isBetween(180000, 189999);
	}

	@Test
	void appliesV1Successfully() {
		assertThat(jdbc.queryForList("""
				SELECT version FROM app.flyway_schema_history WHERE success AND version IS NOT NULL ORDER BY installed_rank""",
				String.class))
			.containsExactly("202609250001", "202610040001", "202610040002", "202610070001", "202610090001",
					"202610090002", "202611250001", "202612090001", "202612100001");
	}

	@Test
	void installsTheExtensionsInTheAppSchema() {
		assertThat(jdbc.queryForList("""
				SELECT e.extname FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
				WHERE n.nspname = 'app' ORDER BY e.extname""", String.class)).containsExactly("pg_trgm", "unaccent");
	}

	@Test
	void textSearchConfigurationIgnoresAccents() {
		assertThat(jdbc.queryForObject("SELECT to_tsvector('app.simple_unaccent', 'Tiếng Việt Đà Nẵng')::text",
				String.class))
			.isEqualTo("'da':3 'nang':4 'tieng':1 'viet':2");
	}

	@Test
	void trigramSimilarityIsAvailable() {
		assertThat(jdbc.queryForObject("SELECT app.similarity('grammar', 'grammer') > 0.3", Boolean.class)).isTrue();
	}

	@Test
	void createsOnlyTheDocumentedTables() {
		assertThat(jdbc.queryForList(
				"SELECT table_name FROM information_schema.tables WHERE table_schema = 'app' ORDER BY table_name",
				String.class))
			.as("V1: platform tables only; T-M2.1: identity, Spring Session, remember-me and audit (data-model.md §4, DEC-036); "
					+ "T-M2.3: student; T-M2.9: student_guardian, student_learning_profile; T-M2.35: workspace_setting; "
					+ "T-M3.1: lesson_session and the view lesson_scheduled_v; T-M3.2: teacher_note")
			.containsExactly("audit_event", "event_publication", "flyway_schema_history", "lesson_scheduled_v",
					"lesson_session", "persistent_logins", "spring_session", "spring_session_attributes", "student",
					"student_guardian", "student_learning_profile", "teacher_note", "user_account", "workspace_setting");
	}

	@Test
	void theDatabaseRejectsASecondTutor() {
		try {
			insertAccount("tutor.one", "TUTOR");
			assertThatThrownBy(() -> insertAccount("tutor.two", "TUTOR")).isInstanceOf(DataIntegrityViolationException.class)
				.hasMessageContaining("ux_user_account__single_tutor");
			insertAccount("student.one", "STUDENT");
			insertAccount("student.two", "STUDENT");
		}
		finally {
			jdbc.update("DELETE FROM app.user_account");
		}
	}

	@Test
	void auditEventsAreAppendOnly() {
		UUID id = UUID.randomUUID();
		jdbc.update("INSERT INTO app.audit_event (id, occurred_at, action) VALUES (?, now(), 'LOGIN_FAILED')", id);
		try {
			assertThatThrownBy(() -> jdbc.update("UPDATE app.audit_event SET action = 'X' WHERE id = ?", id))
				.hasMessageContaining("audit_event is append-only");
		}
		finally {
			assertThat(jdbc.update("DELETE FROM app.audit_event WHERE id = ?", id)).isOne();
		}
	}

	@Test
	void upgradesTheM1SchemaToTheLatestVersion() {
		jdbc.execute("DROP DATABASE IF EXISTS m1_upgrade");
		jdbc.execute("CREATE DATABASE m1_upgrade");
		HikariDataSource dataSource = (HikariDataSource) jdbc.getDataSource();
		String jdbcUrl = dataSource.getJdbcUrl().replaceFirst("/[^/?]+(\\?|$)", "/m1_upgrade$1");
		String user = dataSource.getUsername();
		String password = dataSource.getPassword();

		Flyway m1 = Flyway.configure().dataSource(jdbcUrl, user, password).schemas("app").defaultSchema("app")
			.target("202609250001").load();
		assertThat(m1.migrate().migrationsExecuted).isOne();
		Flyway latest = Flyway.configure().dataSource(jdbcUrl, user, password).schemas("app").defaultSchema("app").load();

		assertThat(latest.migrate().migrationsExecuted).isEqualTo(8);
		assertThat(latest.info().current().getVersion().getVersion()).isEqualTo("202612100001");
	}

	/** T-M2.3: one student per account, a known status, and an account with a student cannot be deleted. */
	@Test
	void theStudentTableEnforcesItsConstraints() {
		UUID account = insertAccount("student.c", "STUDENT");
		try {
			insertStudent(account, "ACTIVE");
			assertThatThrownBy(() -> insertStudent(account, "ACTIVE")).isInstanceOf(DataIntegrityViolationException.class)
				.hasMessageContaining("ux_student__user_id");
			assertThatThrownBy(() -> insertStudent(insertAccount("student.d", "STUDENT"), "DELETED"))
				.isInstanceOf(DataIntegrityViolationException.class)
				.hasMessageContaining("ck_student__status");
			assertThatThrownBy(() -> jdbc.update("DELETE FROM app.user_account WHERE id = ?", account))
				.isInstanceOf(DataIntegrityViolationException.class)
				.hasMessageContaining("fk_student__user_id");
			assertThat(jdbc.queryForObject("SELECT indexdef FROM pg_indexes WHERE indexname = 'ix_student__search_text'",
					String.class)).contains("gin", "gin_trgm_ops");
		}
		finally {
			jdbc.update("DELETE FROM app.student");
			jdbc.update("DELETE FROM app.user_account");
		}
	}

	/**
	 * T-M2.9: guardian positions are unique per student but checked at commit (DEFERRABLE INITIALLY DEFERRED, so a
	 * transaction may swap them); guardians and the profile go with their student; an existing account starts with
	 * credential stamp 0.
	 */
	@Test
	void guardiansAndTheLearningProfileFollowTheirStudentAndPositionsAreUniqueAtCommit() {
		UUID account = insertAccount("student.g", "STUDENT");
		try {
			UUID student = insertStudent(account, "ACTIVE");
			UUID first = insertGuardian(student, 1);
			UUID second = insertGuardian(student, 2);
			assertThatThrownBy(() -> insertGuardian(student, 1)).isInstanceOf(DataIntegrityViolationException.class)
				.hasMessageContaining("ux_student_guardian__student_id_position");
			jdbc.execute("BEGIN; UPDATE app.student_guardian SET position = 2 WHERE id = '" + first
					+ "'; UPDATE app.student_guardian SET position = 1 WHERE id = '" + second + "'; COMMIT");
			assertThat(jdbc.queryForObject("SELECT position FROM app.student_guardian WHERE id = ?", Integer.class,
					first)).isEqualTo(2);
			jdbc.update("""
					INSERT INTO app.student_learning_profile (student_id, created_at, updated_at) VALUES (?, now(), now())""",
					student);
			assertThat(jdbc.queryForMap("SELECT strengths::text AS s, custom_fields::text AS c, version "
					+ "FROM app.student_learning_profile WHERE student_id = ?", student)).containsEntry("s", "{}")
				.containsEntry("c", "[]")
				.containsEntry("version", 0L);
			assertThat(jdbc.queryForObject("SELECT credential_stamp FROM app.user_account WHERE id = ?", Long.class,
					account)).isZero();

			jdbc.update("DELETE FROM app.student WHERE id = ?", student);

			assertThat(jdbc.queryForObject("SELECT count(*) FROM app.student_guardian", Integer.class)).isZero();
			assertThat(jdbc.queryForObject("SELECT count(*) FROM app.student_learning_profile", Integer.class)).isZero();
		}
		finally {
			jdbc.update("DELETE FROM app.student");
			jdbc.update("DELETE FROM app.user_account");
		}
	}

	/**
	 * T-M3.1 (m3-schedule-design §2): the lesson checks (mode fields, completed_at ⇔ COMPLETED, RESCHEDULED ⇒ a target,
	 * duration 5–600), one original per copy, the view's rows (SCHEDULED only, ends_at = start + duration, no time
	 * filter), and a student's lessons, a reschedule pair included, go with the student.
	 */
	@Test
	void lessonChecksTheScheduledViewAndTheCascadeFromTheStudent() {
		UUID account = insertAccount("student.l", "STUDENT");
		try {
			UUID student = insertStudent(account, "ACTIVE");
			UUID copy = insertLesson(student, "SCHEDULED", "ONLINE", "'https://m.example.org'", "NULL", "NULL", "NULL");
			UUID original = insertLesson(student, "RESCHEDULED", "ONLINE", "NULL", "NULL", "NULL", "'" + copy + "'");
			UUID done = insertLesson(student, "COMPLETED", "OFFLINE", "NULL", "'Room 1'", "now()", "NULL");
			UUID past = UUID.randomUUID();
			jdbc.update("""
					INSERT INTO app.lesson_session (id, student_id, starts_at, duration_minutes, mode, status, created_at,
					    updated_at)
					VALUES (?, ?, '2020-01-01T00:00:00Z', 90, 'ONLINE', 'SCHEDULED', now(), now())""", past, student);
			for (String[] bad : new String[][] {
					{ "OFFLINE", "'https://m.example.org'", "NULL", "SCHEDULED", "NULL", "NULL",
							"ck_lesson_session__mode_fields" },
					{ "ONLINE", "NULL", "'Room'", "SCHEDULED", "NULL", "NULL", "ck_lesson_session__mode_fields" },
					{ "ONLINE", "NULL", "NULL", "COMPLETED", "NULL", "NULL", "ck_lesson_session__completed_at" },
					{ "ONLINE", "NULL", "NULL", "SCHEDULED", "now()", "NULL", "ck_lesson_session__completed_at" },
					{ "ONLINE", "NULL", "NULL", "RESCHEDULED", "NULL", "NULL", "ck_lesson_session__rescheduled" },
					{ "ONLINE", "NULL", "NULL", "RESCHEDULED", "NULL", "'" + copy + "'",
							"ux_lesson_session__rescheduled_to_id" } }) {
				assertThatThrownBy(() -> insertLesson(student, bad[3], bad[0], bad[1], bad[2], bad[4], bad[5]))
					.as(bad[6])
					.isInstanceOf(DataIntegrityViolationException.class)
					.hasMessageContaining(bad[6]);
			}
			assertThatThrownBy(() -> jdbc.update("UPDATE app.lesson_session SET duration_minutes = 601 WHERE id = ?", copy))
				.hasMessageContaining("ck_lesson_session__duration_minutes");

			assertThat(jdbc.queryForList("SELECT lesson_id FROM app.lesson_scheduled_v ORDER BY starts_at", UUID.class))
				.containsExactly(past, copy);
			assertThat(jdbc.queryForObject("SELECT ends_at - starts_at = interval '90 minutes' FROM "
					+ "app.lesson_scheduled_v WHERE lesson_id = ?", Boolean.class, past)).isTrue();

			jdbc.update("DELETE FROM app.student WHERE id = ?", student);
			assertThat(jdbc.queryForObject("SELECT count(*) FROM app.lesson_session WHERE id IN (?, ?, ?)", Integer.class,
					copy, original, done)).isZero();
		}
		finally {
			jdbc.update("DELETE FROM app.student");
			jdbc.update("DELETE FROM app.user_account");
		}
	}

	/**
	 * T-M3.2 (m3-schedule-design §2): the body is 1–10,000 characters (code points), a lesson delete unlinks its notes
	 * (never through the API: a linked note blocks it) and a student's notes go with the student.
	 */
	@Test
	void teacherNoteChecksTheBodyAndFollowsTheStudentAndTheLesson() {
		UUID account = insertAccount("student.n", "STUDENT");
		try {
			UUID student = insertStudent(account, "ACTIVE");
			UUID lesson = insertLesson(student, "SCHEDULED", "ONLINE", "NULL", "NULL", "NULL", "NULL");
			UUID linked = insertNote(student, lesson, "x".repeat(9_999) + "\uD83D\uDE00");
			UUID plain = insertNote(student, null, "Plain");
			for (String bad : new String[] { "", "x".repeat(10_001) }) {
				assertThatThrownBy(() -> insertNote(student, null, bad)).as("body of %d chars", bad.length())
					.isInstanceOf(DataIntegrityViolationException.class)
					.hasMessageContaining("ck_teacher_note__body");
			}
			jdbc.update("DELETE FROM app.lesson_session WHERE id = ?", lesson);
			assertThat(jdbc.queryForObject("SELECT lesson_session_id FROM app.teacher_note WHERE id = ?", UUID.class,
					linked)).isNull();
			jdbc.update("DELETE FROM app.student WHERE id = ?", student);
			assertThat(jdbc.queryForObject("SELECT count(*) FROM app.teacher_note WHERE id IN (?, ?)", Integer.class,
					linked, plain)).isZero();
		}
		finally {
			jdbc.update("DELETE FROM app.student");
			jdbc.update("DELETE FROM app.user_account");
		}
	}

	private UUID insertNote(UUID studentId, UUID lessonId, String body) {
		UUID id = UUID.randomUUID();
		jdbc.update("INSERT INTO app.teacher_note (id, student_id, lesson_session_id, body, created_at, updated_at) "
				+ "VALUES (?, ?, ?, ?, now(), now())", id, studentId, lessonId, body);
		return id;
	}

	private UUID insertLesson(UUID studentId, String status, String mode, String url, String location,
			String completedAt, String rescheduledTo) {
		UUID id = UUID.randomUUID();
		jdbc.update("INSERT INTO app.lesson_session (id, student_id, starts_at, duration_minutes, mode, meeting_url, "
				+ "location, status, completed_at, rescheduled_to_id, created_at, updated_at) VALUES (?, ?, now(), 60, '"
				+ mode + "', " + url + ", " + location + ", '" + status + "', " + completedAt + ", " + rescheduledTo
				+ ", now(), now())", id, studentId);
		return id;
	}

	/** T-M2.35: exactly one seeded workspace document, version 0, no displayName (the configured name applies). */
	@Test
	void seedsTheWorkspaceSettingsRow() {
		assertThat(jdbc.queryForList("SELECT key FROM app.workspace_setting", String.class)).containsExactly("workspace");
		assertThat(jdbc.queryForMap("""
				SELECT value = '{"defaultLocale": "vi", "defaultTimeZone": "Asia/Ho_Chi_Minh"}'::jsonb AS seeded,
				    value ? 'displayName' AS named, version, updated_by FROM app.workspace_setting""")).containsEntry("seeded", true)
			.containsEntry("named", false)
			.containsEntry("version", 0L)
			.containsEntry("updated_by", null);
	}

	private UUID insertGuardian(UUID studentId, int position) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO app.student_guardian (id, student_id, name, position, created_at, updated_at)
				VALUES (?, ?, 'G', ?, now(), now())""", id, studentId, position);
		return id;
	}

	private UUID insertStudent(UUID userId, String status) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO app.student (id, user_id, full_name, search_text, status, created_at, updated_at)
				VALUES (?, ?, 'S', 's', ?, now(), now())""", id, userId, status);
		return id;
	}

	private UUID insertAccount(String username, String role) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO app.user_account (id, username, username_normalized, password_hash, role, status, created_at, updated_at)
				VALUES (?, ?, ?, '{bcrypt}x', ?, 'ACTIVE', now(), now())""", id, username, username, role);
		return id;
	}

}
