package com.englms.security;

import static com.englms.identity.Browser.quote;

import java.time.Clock;
import java.time.Duration;
import java.time.temporal.ChronoUnit;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import com.englms.security.IsolationWorld.Account;

/**
 * The authorization policy registry (security.md §4, ADR-0016 §5): one entry per handler mapping, keyed
 * {@code METHOD /path/pattern} as Spring reports it, with a sample request and the expected status per actor.
 * {@code AuthzMatrixTest} fails when a live mapping has no entry or an entry has no live mapping. {@code HEAD} and
 * {@code OPTIONS} are matched implicitly and never enumerated, so they have no entries.
 */
public final class PolicyRegistry {

	/** "Student B on A's resource" does not apply: the sample names no student-owned resource. */
	public static final Integer NA = null;

	/** Who calls. Student C (disabled) cannot sign in, so it never acts. */
	public enum Actor {

		ANONYMOUS, TUTOR, STUDENT_A, STUDENT_B_ON_A, MUST_CHANGE

	}

	/**
	 * One handler mapping. {@code path} is the mapping pattern, optionally with a sample query string; each
	 * {@code {key}} is replaced by student A's resource of that key ({@link IsolationWorld#resolve}). {@code body} builds the JSON body from the acting account (student
	 * A for the anonymous caller); null for none. CSRF is added by the harness for unsafe methods.
	 */
	public record Policy(String method, String path, Function<Account, String> body, Map<Actor, Integer> expected) {

		public static Policy of(String method, String path, Function<Account, String> body, int anonymous, int tutor,
				int studentA, Integer studentBOnA, int mustChange) {
			Map<Actor, Integer> expected = new EnumMap<>(Actor.class);
			expected.put(Actor.ANONYMOUS, anonymous);
			expected.put(Actor.TUTOR, tutor);
			expected.put(Actor.STUDENT_A, studentA);
			if (studentBOnA != null) {
				expected.put(Actor.STUDENT_B_ON_A, studentBOnA);
			}
			expected.put(Actor.MUST_CHANGE, mustChange);
			return new Policy(method, path, body, Map.copyOf(expected));
		}

		/** {@code METHOD /pattern}: the sample's query string (after {@code ?}) is not part of the key. */
		public String key() {
			int query = path.indexOf('?');
			return method + " " + ((query < 0) ? path : path.substring(0, query));
		}

		@Override
		public String toString() {
			return key();
		}

	}

	public static final List<Policy> ENTRIES = List.of(
			Policy.of("GET", "/api/v1/auth/session", null, 401, 200, 200, NA, 200),
			// The acting user's own credentials; rotates the session. The must-change gate blocks it once signed in.
			Policy.of("POST", "/api/v1/auth/login", PolicyRegistry::ownCredentials, 200, 200, 200, NA, 403),
			Policy.of("POST", "/api/v1/auth/logout", null, 204, 204, 204, NA, 204),
			// Correct current password, a too-short new one: 422 without any session or lockout side effect.
			Policy.of("POST", "/api/v1/auth/password", PolicyRegistry::tooShortNewPassword, 401, 422, 422, NA, 422),
			// T-M2.6: the own account's preferences (both roles); behind the must-change gate.
			Policy.of("PATCH", "/api/v1/auth/preferences", account -> "{\"locale\":\"en\",\"timeZone\":\"Asia/Saigon\"}",
					401, 200, 200, NA, 403),
			Policy.of("GET", "/api/v1/meta", null, 200, 200, 200, NA, 200),
			// T-M2.7, student: account. The caller's own name and username (CurrentStudent); the path names no
			// resource, so B-on-A does not apply; behind the must-change gate.
			Policy.of("GET", "/api/v1/student/account", null, 401, 403, 200, NA, 403),
			// T-M2.3, tutor: students. Tutor-only; B-on-A does not apply ({sid} = student A's student ID).
			Policy.of("POST", "/api/v1/tutor/students", PolicyRegistry::newStudent, 401, 201, 403, NA, 403),
			Policy.of("GET", "/api/v1/tutor/students", null, 401, 200, 403, NA, 403),
			Policy.of("GET", "/api/v1/tutor/students/{sid}", null, 401, 200, 403, NA, 403),
			Policy.of("PATCH", "/api/v1/tutor/students/{sid}", account -> "{\"version\":0,\"phone\":\"0901 234 567\"}",
					401, 200, 403, NA, 403),
			// Session-ending: archives student A (a fresh world per call).
			Policy.of("POST", "/api/v1/tutor/students/{sid}/status", account -> "{\"status\":\"ARCHIVED\",\"version\":0}",
					401, 200, 403, NA, 403),
			// Session-ending: resets student A's password.
			Policy.of("POST", "/api/v1/tutor/students/{sid}/password-reset", null, 401, 200, 403, NA, 403),
			Policy.of("GET", "/api/v1/tutor/usernames/suggestion?fullName=Nguy%E1%BB%85n%20V%C4%83n%20An", null, 401, 200,
					403, NA, 403),
			Policy.of("GET", "/api/v1/tutor/usernames/availability?username=free-name", null, 401, 200, 403, NA, 403),
			// T-M2.9, tutor: guardians and the learning profile ({gid} = student A's guardian; A has one guardian and a
			// stored profile, version 0).
			Policy.of("GET", "/api/v1/tutor/students/{sid}/guardians", null, 401, 200, 403, NA, 403),
			Policy.of("POST", "/api/v1/tutor/students/{sid}/guardians", account -> "{\"name\":\"Matrix Guardian\"}", 401,
					201, 403, NA, 403),
			Policy.of("PATCH", "/api/v1/tutor/guardians/{gid}", account -> "{\"version\":0,\"phone\":\"0901 234 567\"}",
					401, 200, 403, NA, 403),
			Policy.of("DELETE", "/api/v1/tutor/guardians/{gid}", null, 401, 204, 403, NA, 403),
			Policy.of("GET", "/api/v1/tutor/students/{sid}/learning-profile", null, 401, 200, 403, NA, 403),
			Policy.of("PUT", "/api/v1/tutor/students/{sid}/learning-profile",
					account -> "{\"version\":0,\"currentLevel\":\"B1\"}", 401, 200, 403, NA, 403),
			// T-M2.35, tutor: workspace settings (each world starts from the seeded row, version 0; the sample is a
			// same-values PATCH, so the shared row is not changed for the next test class).
			Policy.of("GET", "/api/v1/tutor/settings", null, 401, 200, 403, NA, 403),
			Policy.of("PATCH", "/api/v1/tutor/settings", account -> "{\"version\":0,\"defaultLocale\":\"vi\"}", 401,
					200, 403, NA, 403),
			// T-M3.1, tutor: lessons ({lid} = student A's SCHEDULED lesson of tomorrow, version 0, nothing links to it;
			// LessonsWorldContributor). Tutor-only; B-on-A does not apply. Times are relative to the real clock.
			Policy.of("GET", "/api/v1/tutor/lessons?from=2026-01-01T00:00:00Z&to=2026-03-01T00:00:00Z", null, 401, 200,
					403, NA, 403),
			Policy.of("POST", "/api/v1/tutor/lessons", account -> "{\"studentId\":\"{sid}\",\"startsAt\":\"" + inDays(3)
					+ "\",\"durationMinutes\":60,\"mode\":\"OFFLINE\",\"allowOverlap\":true}", 401, 201, 403, NA, 403),
			Policy.of("GET", "/api/v1/tutor/lessons/{lid}", null, 401, 200, 403, NA, 403),
			Policy.of("PATCH", "/api/v1/tutor/lessons/{lid}", account -> "{\"version\":0,\"title\":\"Matrix\"}", 401,
					200, 403, NA, 403),
			Policy.of("DELETE", "/api/v1/tutor/lessons/{lid}?version=0", null, 401, 204, 403, NA, 403),
			Policy.of("POST", "/api/v1/tutor/lessons/{lid}/complete", account -> "{\"version\":0}", 401, 200, 403, NA,
					403),
			Policy.of("POST", "/api/v1/tutor/lessons/{lid}/absent", account -> "{\"version\":0}", 401, 200, 403, NA, 403),
			Policy.of("POST", "/api/v1/tutor/lessons/{lid}/cancel", account -> "{\"version\":0,\"cancelReason\":\"Ill\"}",
					401, 200, 403, NA, 403),
			// The sample lesson is SCHEDULED, so the tutor passes authorization and gets the state machine's 409; the
			// 200 of a reopen is proved in LessonsApiIntegrationTest.
			Policy.of("POST", "/api/v1/tutor/lessons/{lid}/reopen", account -> "{\"version\":0}", 401, 409, 403, NA, 403),
			Policy.of("POST", "/api/v1/tutor/lessons/{lid}/reschedule", account -> "{\"version\":0,\"startsAt\":\""
					+ inDays(4) + "\",\"allowOverlap\":true}", 401, 201, 403, NA, 403),
			// T-M3.2: a note linked to {lid} (the lessons module checks the lesson); {lid} stays link-free in the world.
			Policy.of("POST", "/api/v1/tutor/lessons/{lid}/notes", account -> "{\"body\":\"Matrix note\"}", 401, 201,
					403, NA, 403),
			Policy.of("GET", "/api/v1/tutor/students/{sid}/lessons?scope=history", null, 401, 200, 403, NA, 403),
			Policy.of("GET", "/api/v1/tutor/students/{sid}/lessons?scope=upcoming", null, 401, 200, 403, NA, 403),
			// T-M3.2, tutor: notes ({nid} = student A's unlinked pinned note, version 0; NotesWorldContributor).
			// Tutor-only; B-on-A does not apply.
			Policy.of("GET", "/api/v1/tutor/students/{sid}/notes", null, 401, 200, 403, NA, 403),
			Policy.of("POST", "/api/v1/tutor/students/{sid}/notes", account -> "{\"body\":\"Matrix note\"}", 401, 201,
					403, NA, 403),
			Policy.of("PATCH", "/api/v1/tutor/notes/{nid}", account -> "{\"version\":0,\"pinned\":false}", 401, 200,
					403, NA, 403),
			Policy.of("DELETE", "/api/v1/tutor/notes/{nid}?version=0", null, 401, 204, 403, NA, 403),
			// T-M3.4, tutor: dashboard (read-only; the tutor's own day, no path variable). Tutor-only.
			Policy.of("GET", "/api/v1/tutor/dashboard/today", null, 401, 200, 403, NA, 403),
			// T-M3.1, student: lessons. Own lessons only (CurrentStudent); history holds A's COMPLETED and CANCELLED
			// lessons, whose private columns carry SECRET-* markers; {lid} of A is 404 for B.
			Policy.of("GET", "/api/v1/student/lessons?scope=history", null, 401, 403, 200, NA, 403),
			// The same handler again so the isolation scan also reads the upcoming list (T-M3.1 SEC S3-1).
			Policy.of("GET", "/api/v1/student/lessons?scope=upcoming", null, 401, 403, 200, NA, 403),
			Policy.of("GET", "/api/v1/student/lessons/{lid}", null, 401, 403, 200, 404, 403));

	private PolicyRegistry() {
	}

	public static Set<String> keys(List<Policy> policies) {
		return policies.stream().map(Policy::key).collect(Collectors.toSet());
	}

	static String ownCredentials(Account account) {
		return "{\"username\":" + quote(account.username()) + ",\"password\":" + quote(account.password())
				+ ",\"rememberMe\":false}";
	}

	static String newStudent(Account account) {
		return "{\"fullName\":\"Matrix Student\",\"username\":\"matrix-student\"}";
	}

	/** An instant {@code days} from the real clock (lesson samples must lie within a year of now). */
	static String inDays(int days) {
		return Clock.systemUTC().instant().plus(Duration.ofDays(days)).truncatedTo(ChronoUnit.MINUTES).toString();
	}

	static String tooShortNewPassword(Account account) {
		return "{\"currentPassword\":" + quote(account.password()) + ",\"newPassword\":\"short\"}";
	}

}
