/**
 * Notes (module-boundaries.md, T-M3.2): the tutor's private notes per student, optionally linked to a lesson
 * ({@code teacher_note}; FR-NOTE-01..03). Public API: {@link com.englms.notes.NotesApi}. There is no student-audience
 * method, by design. Link targets are plain IDs: the module that owns the target validates it and calls
 * {@code NotesApi} ({@code lessons} for lesson-linked notes), so {@code notes} never depends on {@code lessons}.
 */
@ApplicationModule(displayName = "Notes", allowedDependencies = { "shared", "students" })
package com.englms.notes;

import org.springframework.modulith.ApplicationModule;
