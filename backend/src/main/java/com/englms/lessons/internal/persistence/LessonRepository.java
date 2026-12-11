package com.englms.lessons.internal.persistence;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import com.englms.lessons.LessonStatus;
import com.englms.lessons.internal.domain.Lesson;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/**
 * Lessons. The "end" of a lesson is {@code starts_at + duration_minutes} (m3-schedule-design §5.1), computed in SQL,
 * so the queries that need it are native.
 */
public interface LessonRepository extends JpaRepository<Lesson, UUID> {

	/** Owner-scoped lookup (ADR-0016): a lesson of another student is absent. */
	Optional<Lesson> findByIdAndStudentId(UUID id, UUID studentId);

	/**
	 * {@code FOR SHARE}: a note added to the lesson waits for a concurrent delete, then finds no row (404), and a
	 * delete waits for the note's commit (T-M3.4 AC8).
	 */
	@Query(nativeQuery = true, value = "SELECT * FROM app.lesson_session WHERE id = :id FOR SHARE")
	Optional<Lesson> findForShareById(UUID id);

	/** {@code FOR UPDATE}: the delete's link checks see every note committed before it (T-M3.4 AC8). */
	@Query(nativeQuery = true, value = "SELECT * FROM app.lesson_session WHERE id = :id FOR UPDATE")
	Optional<Lesson> findForUpdateById(UUID id);

	/** The schedule range {@code [from, to)} by {@code startsAt}, optionally of one student. */
	@Query("""
			select l from Lesson l
			where l.startsAt >= :from and l.startsAt < :to and l.status in :statuses
			  and (:studentId is null or l.studentId = :studentId)
			order by l.startsAt, l.id""")
	List<Lesson> findInRange(Instant from, Instant to, Collection<LessonStatus> statuses, UUID studentId);

	/** The lesson rescheduled into {@code id} (at most one: {@code ux_lesson_session__rescheduled_to_id}). */
	@Query("select l.id from Lesson l where l.rescheduledToId = :id")
	Optional<UUID> findRescheduledFromId(UUID id);

	/**
	 * Up to 5 SCHEDULED lessons (any student), earliest first, whose {@code [start, end)} intersects
	 * {@code [start, end)} given, other than {@code excluded} (the lesson itself; on reschedule also the original).
	 */
	@Query(nativeQuery = true, value = """
			SELECT * FROM app.lesson_session l
			WHERE l.status = 'SCHEDULED' AND l.starts_at < :end
			  AND l.starts_at + l.duration_minutes * interval '1 minute' > :start AND l.id NOT IN (:excluded)
			ORDER BY l.starts_at, l.id
			LIMIT 5""")
	List<Lesson> findOverlapping(Instant start, Instant end, Collection<UUID> excluded);

	/** Upcoming (§5.1): SCHEDULED, not yet ended, starting before {@code until}; ascending. */
	@Query(nativeQuery = true, value = """
			SELECT * FROM app.lesson_session l
			WHERE l.student_id = :studentId AND l.status = 'SCHEDULED'
			  AND l.starts_at + l.duration_minutes * interval '1 minute' > :now AND l.starts_at < :until
			ORDER BY l.starts_at, l.id""")
	List<Lesson> findUpcoming(UUID studentId, Instant now, Instant until);

	/** History (§5.1): not RESCHEDULED, and closed or ended; newest first. */
	@Query(nativeQuery = true, value = """
			SELECT * FROM app.lesson_session l
			WHERE l.student_id = :studentId AND l.status <> 'RESCHEDULED'
			  AND (l.status <> 'SCHEDULED' OR l.starts_at + l.duration_minutes * interval '1 minute' <= :now)
			ORDER BY l.starts_at DESC, l.id DESC""", countQuery = """
			SELECT count(*) FROM app.lesson_session l
			WHERE l.student_id = :studentId AND l.status <> 'RESCHEDULED'
			  AND (l.status <> 'SCHEDULED' OR l.starts_at + l.duration_minutes * interval '1 minute' <= :now)""")
	Page<Lesson> findHistory(UUID studentId, Instant now, Pageable page);

}
