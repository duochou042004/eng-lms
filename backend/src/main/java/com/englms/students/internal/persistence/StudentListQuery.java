package com.englms.students.internal.persistence;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

import com.englms.students.internal.domain.Student;
import com.englms.students.internal.domain.StudentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

/** A {@link StudentRepository} fragment: the students list with each row's next lesson (FR-STU-02, T-M3.1). */
public interface StudentListQuery {

	/**
	 * One page of students in {@code statuses}; with a {@code pattern}, those whose {@code search_text} matches it
	 * ({@code LIKE}, escape {@code \}) or whose account is in {@code userIds}. Each row carries its next lesson: the
	 * earliest row of lessons' {@code lesson_scheduled_v} (DEC-211 (6)) with {@code ends_at > now}. Sort properties:
	 * {@code fullName}, {@code createdAt}, {@code nextLesson} (nulls last, then the full name); then {@code id}.
	 */
	Page<Row> findPage(Set<StudentStatus> statuses, String pattern, Set<UUID> userIds, Instant now, Pageable page);

	record Row(Student student, UUID nextLessonId, Instant nextLessonStartsAt) {
	}

}
