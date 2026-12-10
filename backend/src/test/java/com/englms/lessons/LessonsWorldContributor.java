package com.englms.lessons;

import java.util.UUID;

import com.englms.security.IsolationWorld;
import com.englms.security.IsolationWorldContributor;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * The lessons part of the isolation world (T-M3.1 AC4, m3-schedule-design §6). Student A gets a SCHEDULED lesson
 * tomorrow ({@code {lid}}: no links, so every tutor transition and the delete succeed on it), a COMPLETED and a
 * CANCELLED one in the past, and a RESCHEDULED one with its copy; B gets two lessons (B's IDs). Every tutor-private
 * column a lesson has carries a {@code SECRET-*} marker: {@code cancel_reason}, {@code attendance_note} and the plan
 * ({@code body_html}, no API field in M3). Runs after the students contributor and before the notes one, which links
 * notes to these lessons (T-M3.2).
 */
@Component
@Order(0)
public class LessonsWorldContributor implements IsolationWorldContributor {

	private final JdbcTemplate jdbc;

	public LessonsWorldContributor(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public void contribute(IsolationWorld world) {
		UUID a = studentOf(world.studentA().id());
		UUID b = studentOf(world.studentB().id());
		world.ownedByA("lid", lessons(world, a, "A"));
		lessons(world, b, "B");
	}

	/** @return the SCHEDULED lesson of tomorrow */
	private UUID lessons(IsolationWorld world, UUID student, String tag) {
		String attendance = secret(world, "SECRET-LESSON-ATTENDANCE-" + tag);
		String plan = secret(world, "SECRET-LESSON-PLAN-" + tag);
		String reason = secret(world, "SECRET-LESSON-CANCEL-" + tag);
		UUID tomorrow = insert(world, tag, student, "1 day", "SCHEDULED", null, attendance, plan, null);
		insert(world, tag, student, "-2 days", "COMPLETED", null, attendance, plan, null);
		insert(world, tag, student, "-3 days", "CANCELLED", reason, attendance, plan, null);
		UUID copy = insert(world, tag, student, "2 days", "SCHEDULED", null, attendance, plan, null);
		insert(world, tag, student, "-4 days", "RESCHEDULED", null, attendance, plan, copy);
		return tomorrow;
	}

	private UUID insert(IsolationWorld world, String tag, UUID student, String offset, String status, String reason,
			String attendance, String plan, UUID rescheduledTo) {
		UUID id = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO lesson_session (id, student_id, title, starts_at, duration_minutes, mode, meeting_url, status,
				    status_changed_at, cancel_reason, attendance_note, body_html, summary_for_student, completed_at,
				    rescheduled_to_id, created_at, updated_at)
				VALUES (?, ?, ?, now() + CAST(? AS interval), 60, 'ONLINE', 'https://meet.example.org/w', ?, now(), ?, ?, ?,
				    'Visible summary', CASE WHEN ? = 'COMPLETED' THEN now() END, ?, now(), now())""", id, student,
				"Lesson " + status, offset, status, reason, attendance, plan, status, rescheduledTo);
		if (tag.equals("B")) {
			world.ownedByB(id);
		}
		return id;
	}

	private UUID studentOf(UUID userId) {
		return jdbc.queryForObject("SELECT id FROM student WHERE user_id = ?", UUID.class, userId);
	}

	private static String secret(IsolationWorld world, String marker) {
		world.secret(marker);
		return marker;
	}

	@Override
	public void reset() {
		jdbc.update("DELETE FROM lesson_session");
	}

}
