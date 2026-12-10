/**
 * Lessons (module-boundaries.md, T-M3.1): the {@code lesson_session} table and its state machine (domain-model §4.2,
 * m3-schedule-design.md §4), the tutor's and the student's lesson endpoints, and the read-only view
 * {@code lesson_scheduled_v} that the students list reads (DEC-211 (6)). Public API: {@link com.englms.lessons.LessonsApi}.
 * Student names come from {@code StudentDirectory}; queries never join {@code student}. Lesson-linked notes go through
 * {@code NotesApi} (T-M3.2): this module checks the lesson, {@code notes} stores the link.
 */
@ApplicationModule(displayName = "Lessons", allowedDependencies = { "shared", "students", "notes" })
package com.englms.lessons;

import org.springframework.modulith.ApplicationModule;
