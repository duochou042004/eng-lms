package com.englms.students.internal.persistence;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;

import com.englms.students.internal.domain.Student;
import com.englms.students.internal.domain.StudentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.support.PageableExecutionUtils;

class StudentListQueryImpl implements StudentListQuery {

	/** The allow-listed sort properties (the controller validates them) and their SQL. */
	private static final Map<String, String> COLUMNS = Map.of("fullName", "s.full_name", "createdAt", "s.created_at",
			"nextLesson", "n.starts_at");

	private final EntityManager entityManager;

	StudentListQueryImpl(EntityManager entityManager) {
		this.entityManager = entityManager;
	}

	@Override
	public Page<Row> findPage(Set<StudentStatus> statuses, String pattern, Set<UUID> userIds, Instant now,
			Pageable page) {
		String where = " WHERE s.status IN (:statuses)" + ((pattern == null) ? ""
				: " AND (s.search_text LIKE :pattern ESCAPE '\\'"
						+ (userIds.isEmpty() ? "" : " OR s.user_id IN (:userIds)") + ")");
		Query select = entityManager.createNativeQuery("""
				SELECT s.*, n.lesson_id AS next_lesson_id, n.starts_at AS next_lesson_starts_at
				FROM app.student s
				LEFT JOIN LATERAL (SELECT v.lesson_id, v.starts_at FROM app.lesson_scheduled_v v
				    WHERE v.student_id = s.id AND v.ends_at > :now ORDER BY v.starts_at, v.lesson_id LIMIT 1) n ON true"""
				+ where + " ORDER BY " + orderBy(page.getSort()) + " LIMIT :limit OFFSET :offset",
				Student.WITH_NEXT_LESSON);
		bind(select, statuses, pattern, userIds);
		select.setParameter("now", now);
		select.setParameter("limit", page.getPageSize());
		select.setParameter("offset", page.getOffset());
		@SuppressWarnings("unchecked")
		List<Object[]> found = select.getResultList();
		List<Row> rows = found.stream().map(r -> new Row((Student) r[0], (UUID) r[1], (Instant) r[2])).toList();
		return PageableExecutionUtils.getPage(rows, page, () -> {
			Query count = entityManager.createNativeQuery("SELECT count(*) FROM app.student s" + where, Long.class);
			bind(count, statuses, pattern, userIds);
			return (Long) count.getSingleResult();
		});
	}

	private static void bind(Query query, Set<StudentStatus> statuses, String pattern, Set<UUID> userIds) {
		query.setParameter("statuses", statuses.stream().map(Enum::name).toList());
		if (pattern != null) {
			query.setParameter("pattern", pattern);
			if (!userIds.isEmpty()) {
				query.setParameter("userIds", userIds);
			}
		}
	}

	private static String orderBy(Sort sort) {
		StringBuilder sql = new StringBuilder();
		for (Sort.Order order : sort) {
			String column = COLUMNS.get(order.getProperty());
			if (column == null) {
				throw new IllegalArgumentException("Unknown sort " + order.getProperty());
			}
			sql.append(column).append(order.isAscending() ? " ASC" : " DESC");
			if (order.getProperty().equals("nextLesson")) {
				sql.append(" NULLS LAST, s.full_name ASC");
			}
			sql.append(", ");
		}
		return sql.append("s.id ASC").toString();
	}

}
