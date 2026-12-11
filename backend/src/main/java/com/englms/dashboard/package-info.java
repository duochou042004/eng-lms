/**
 * Dashboard (module-boundaries.md, T-M3.4): read-only compositions; owns no table. Today v1 (FR-DASH-01 M3 part,
 * m3-schedule-design §8) reads {@code LessonsApi}, {@code StudentDirectory} and {@code AccountApi} only (no
 * cross-module SQL). Progress, activities, goals and settings join with M5/M7.
 */
@ApplicationModule(displayName = "Dashboard", allowedDependencies = { "shared", "lessons", "students", "identity" })
package com.englms.dashboard;

import org.springframework.modulith.ApplicationModule;
