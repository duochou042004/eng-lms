package com.englms.notes.internal.persistence;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

import com.englms.notes.internal.domain.Note;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

/** Notes. Every list is ordered pinned first, then newest ({@code createdAt} desc, then {@code id} desc). */
public interface NoteRepository extends JpaRepository<Note, UUID> {

	/**
	 * A student's notes: {@code linked} true keeps lesson-linked notes, false the unlinked ones, null both;
	 * {@code lessonId} keeps the notes linked to it (owner-scoped by {@code studentId}).
	 */
	@Query("""
			select n from Note n
			where n.studentId = :studentId
			  and (:linked is null or (:linked = true and n.lessonId is not null) or (:linked = false and n.lessonId is null))
			  and (:lessonId is null or n.lessonId = :lessonId)
			order by n.pinned desc, n.createdAt desc, n.id desc""")
	Page<Note> findOfStudent(UUID studentId, Boolean linked, UUID lessonId, Pageable page);

	@Query("select n from Note n where n.lessonId = :lessonId order by n.pinned desc, n.createdAt desc, n.id desc")
	List<Note> findOfLesson(UUID lessonId);

	long countByLessonId(UUID lessonId);

	/** {@code [lessonId, excerpt]}: per lesson, the newest linked note of the student, its first {@code length} characters. */
	@Query(nativeQuery = true, value = """
			SELECT DISTINCT ON (n.lesson_session_id) n.lesson_session_id, left(n.body, :length)
			FROM app.teacher_note n
			WHERE n.lesson_session_id IN (:lessonIds) AND n.student_id = :studentId
			ORDER BY n.lesson_session_id, n.created_at DESC, n.id DESC""")
	List<Object[]> findLatestExcerpts(UUID studentId, Collection<UUID> lessonIds, int length);

}
