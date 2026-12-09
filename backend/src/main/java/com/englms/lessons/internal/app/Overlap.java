package com.englms.lessons.internal.app;

import java.time.Instant;
import java.util.UUID;

/** One entry of the {@code overlaps} extension member of 409 {@code LESSON_OVERLAP} (design §4). */
public record Overlap(UUID id, Instant startsAt, int durationMinutes, String studentName) {
}
