package com.englms.shared;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import org.springframework.boot.logging.LogLevel;
import org.springframework.boot.logging.LoggingSystem;
import org.springframework.mock.env.MockEnvironment;

/**
 * T-M2.39 (a) / T-M3.1 AC8 on the real logging system: an effective level below INFO on root, a watched prefix or any
 * logger under one is refused under {@code prod}, naming the logger; INFO and above, other loggers and other profiles
 * pass. The whole-application start is in {@code StartupScenariosTest}.
 */
class ProductionLoggingGuardTest {

	final LoggingSystem logging = LoggingSystem.get(getClass().getClassLoader());

	final LogLevel rootLevel = logging.getLoggerConfiguration(LoggingSystem.ROOT_LOGGER_NAME).getConfiguredLevel();

	final List<String> changed = new ArrayList<>();

	void set(String logger, LogLevel level) {
		changed.add(logger);
		logging.setLogLevel(logger, level);
	}

	@AfterEach
	void restore() {
		changed.forEach(logger -> logging.setLogLevel(logger,
				logger.equals(LoggingSystem.ROOT_LOGGER_NAME) ? rootLevel : null));
	}

	static MockEnvironment prod() {
		MockEnvironment environment = new MockEnvironment();
		environment.setActiveProfiles("prod");
		return environment;
	}

	@ParameterizedTest
	@ValueSource(strings = { "ROOT", "org.springframework.web", "com.englms",
			"org.springframework.web.servlet.mvc.method.annotation", "com.englms.lessons.internal.app", "org.hibernate.SQL",
			"org.hibernate.orm.jdbc.bind", "org.springframework.jdbc.core.StatementCreatorUtils" })
	void aWatchedLoggerBelowInfoStopsStartupUnderProdNamingIt(String logger) {
		set(logger, LogLevel.DEBUG);
		assertThatThrownBy(() -> new ProductionLoggingGuard(prod(), logging)).isInstanceOf(IllegalStateException.class)
			.hasMessageContaining(logger + " (DEBUG)");
		set(logger, LogLevel.TRACE);
		assertThatThrownBy(() -> ProductionLoggingGuard.check(logging)).hasMessageContaining(logger + " (TRACE)");
	}

	@Test
	void infoAndAboveOtherLoggersAndOtherProfilesPass() {
		set("org.springframework.web", LogLevel.INFO);
		set("com.englms", LogLevel.WARN);
		set("org.springframework.web.servlet", LogLevel.ERROR);
		set("org.springframework.webflux", LogLevel.DEBUG);
		set("org.apache.catalina", LogLevel.DEBUG);
		assertThatCode(() -> new ProductionLoggingGuard(prod(), logging)).doesNotThrowAnyException();

		set("com.englms", LogLevel.DEBUG);
		assertThatCode(() -> new ProductionLoggingGuard(new MockEnvironment(), logging)).doesNotThrowAnyException();
	}

}
