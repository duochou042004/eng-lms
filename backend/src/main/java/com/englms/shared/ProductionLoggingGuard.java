package com.englms.shared;

import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import org.springframework.boot.logging.LogLevel;
import org.springframework.boot.logging.LoggingSystem;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

/**
 * T-M2.39 (a), SEC S4-1 (DEC-206): under the {@code prod} profile, startup fails when the effective level of the root
 * logger, of {@code org.springframework.web} or {@code com.englms}, or of any existing logger under those two (e.g.
 * {@code org.springframework.web.servlet.mvc.method.annotation}, which logs read request bodies at DEBUG) is below
 * INFO. The message names the logger (security.md §10).
 */
@Component
class ProductionLoggingGuard {

	// The JDBC loggers print bound values (private columns, contact data) at DEBUG/TRACE (T-M3.1 SEC S4-1).
	static final List<String> WATCHED = List.of("org.springframework.web", "com.englms", "org.hibernate.SQL",
			"org.hibernate.orm.jdbc.bind", "org.springframework.jdbc");

	ProductionLoggingGuard(Environment environment, LoggingSystem logging) {
		if (environment.matchesProfiles("prod")) {
			check(logging);
		}
	}

	/** @throws IllegalStateException naming every watched logger below INFO */
	static void check(LoggingSystem logging) {
		List<String> below = new ArrayList<>();
		Stream.concat(Stream.concat(Stream.of(LoggingSystem.ROOT_LOGGER_NAME), WATCHED.stream())
			.map(logging::getLoggerConfiguration), logging.getLoggerConfigurations().stream())
			.filter(config -> config != null && watched(config.getName()))
			.filter(config -> config.getEffectiveLevel() != null
					&& config.getEffectiveLevel().ordinal() < LogLevel.INFO.ordinal())
			.map(config -> config.getName() + " (" + config.getEffectiveLevel() + ")")
			.distinct()
			.forEach(below::add);
		if (!below.isEmpty()) {
			throw new IllegalStateException("Logging below INFO is not allowed with the 'prod' profile: " + below
					+ ". Request bodies would reach the log (security.md §10); set these loggers to INFO or above");
		}
	}

	private static boolean watched(String name) {
		return name.equals(LoggingSystem.ROOT_LOGGER_NAME)
				|| WATCHED.stream().anyMatch(prefix -> name.equals(prefix) || name.startsWith(prefix + "."));
	}

}
