package com.englms.students;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Read access to students for other modules. */
public interface StudentDirectory {

	/**
	 * @throws com.englms.shared.ProblemException 404 {@code NOT_FOUND} for an unknown student
	 */
	StudentRef require(UUID studentId);

	Optional<UUID> studentIdForUser(UUID userId);

	/** The full names of the known students among {@code studentIds}, in one query (T-M3.1); unknown IDs are absent. */
	Map<UUID, String> namesOf(Collection<UUID> studentIds);

	/** The number of ACTIVE students (not PAUSED or ARCHIVED), in one query (Today's summary line, T-M3.4). */
	long countActive();

	/** {@code status} is the status name ({@code ACTIVE}, {@code PAUSED}, {@code ARCHIVED}), as in the events. */
	record StudentRef(UUID studentId, UUID userId, String fullName, String status) {

		public boolean archived() {
			return "ARCHIVED".equals(status);
		}

	}

}
