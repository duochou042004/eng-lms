package com.englms.notes;

import java.util.UUID;

import com.englms.security.IsolationWorld;
import com.englms.security.IsolationWorldContributor;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * The notes part of the isolation world (T-M3.2 AC6, m3-schedule-design §6). Student A gets an unlinked pinned note
 * ({@code {nid}}, version 0), a note linked to A's COMPLETED lesson (in A's history) and one linked to A's upcoming
 * reschedule copy; B gets a linked note (B's IDs). Every body is a {@code SECRET-*} marker and every note ID of A is a
 * tutor-private identifier: no student response may contain either. A's {@code {lid}} stays link-free (its delete is
 * a matrix sample). Runs after the lessons contributor.
 */
@Component
@Order(Ordered.LOWEST_PRECEDENCE)
public class NotesWorldContributor implements IsolationWorldContributor {

	private final JdbcTemplate jdbc;

	public NotesWorldContributor(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public void contribute(IsolationWorld world) {
		UUID a = studentOf(world.studentA().id());
		UUID b = studentOf(world.studentB().id());
		UUID unlinked = insert(world, a, null, "SECRET-NOTE-A-PINNED", true);
		world.ownedByA("nid", unlinked);
		world.privateId(unlinked);
		world.privateId(insert(world, a, completedOf(a), "SECRET-NOTE-A-HISTORY", false));
		world.privateId(insert(world, a, rescheduleCopyOf(a), "SECRET-NOTE-A-UPCOMING", false));
		world.ownedByB(insert(world, b, completedOf(b), "SECRET-NOTE-B", false));
	}

	private UUID insert(IsolationWorld world, UUID student, UUID lesson, String body, boolean pinned) {
		world.secret(body);
		UUID id = UUID.randomUUID();
		jdbc.update("""
				INSERT INTO teacher_note (id, student_id, lesson_session_id, body, pinned, created_at, updated_at)
				VALUES (?, ?, ?, ?, ?, now(), now())""", id, student, lesson, body, pinned);
		return id;
	}

	private UUID completedOf(UUID student) {
		return jdbc.queryForObject("SELECT id FROM lesson_session WHERE student_id = ? AND status = 'COMPLETED'",
				UUID.class, student);
	}

	private UUID rescheduleCopyOf(UUID student) {
		return jdbc.queryForObject(
				"SELECT rescheduled_to_id FROM lesson_session WHERE student_id = ? AND status = 'RESCHEDULED'", UUID.class,
				student);
	}

	private UUID studentOf(UUID userId) {
		return jdbc.queryForObject("SELECT id FROM student WHERE user_id = ?", UUID.class, userId);
	}

	@Override
	public void reset() {
		jdbc.update("DELETE FROM teacher_note");
	}

}
