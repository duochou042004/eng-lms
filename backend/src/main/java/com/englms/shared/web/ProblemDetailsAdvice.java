package com.englms.shared.web;

import java.net.URI;
import java.sql.SQLException;
import java.util.List;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.englms.shared.ProblemCodes;
import com.englms.shared.ProblemException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * Maps every error to RFC 9457 Problem Details with a stable {@code code} and the {@code requestId}
 * (api-conventions.md §5). Stack traces and exception messages are never exposed.
 */
@RestControllerAdvice
class ProblemDetailsAdvice extends ResponseEntityExceptionHandler {

	private static final Logger log = LoggerFactory.getLogger(ProblemDetailsAdvice.class);

	static final String TYPE_PREFIX = "https://englms.local/problems/";

	/** Typed application errors carry their own status, code, field errors and {@code Retry-After}. */
	@ExceptionHandler(ProblemException.class)
	ResponseEntity<Object> handleProblem(ProblemException ex, WebRequest request) {
		ProblemDetail body = ProblemDetail.forStatus(ex.status());
		if (!ex.errors().isEmpty()) {
			body.setProperty("errors", ex.errors());
		}
		ex.properties().forEach(body::setProperty);
		HttpHeaders headers = new HttpHeaders();
		if (ex.retryAfter() != null) {
			headers.set(HttpHeaders.RETRY_AFTER, Long.toString(Math.max(1, (ex.retryAfter().toMillis() + 999) / 1000)));
		}
		return handleExceptionInternal(ex, body, headers, ex.status(), request);
	}

	/** A concurrent update of a versioned aggregate (api-conventions.md §6, T-M2.3). */
	@ExceptionHandler(OptimisticLockingFailureException.class)
	ResponseEntity<Object> handleOptimisticLock(OptimisticLockingFailureException ex, WebRequest request) {
		return handleProblem(new ProblemException(HttpStatus.CONFLICT, ProblemCodes.STALE_VERSION), request);
	}

	/**
	 * PostgreSQL refused a character of the input (22021 invalid byte sequence, e.g. a NUL in text; 22P05 untranslatable
	 * character in jsonb). Input validation should have caught it (T-M2.3 G3 QA-S3-1); this backstop answers 422 and
	 * logs neither the message nor the parameters, which carry the personal data that was refused.
	 */
	static final Set<String> REFUSED_INPUT_STATES = Set.of("22021", "22P05");

	@ExceptionHandler(Exception.class)
	ResponseEntity<Object> handleUnexpected(Exception ex, WebRequest request) {
		String refused = refusedInputState(ex);
		if (refused != null) {
			log.warn("The database refused a character of the input (SQLState {}); input validation missed it", refused);
			return handleProblem(ProblemException.validation(List.of()), request);
		}
		log.error("Unhandled exception", ex);
		ProblemDetail body = ProblemDetail.forStatus(HttpStatus.INTERNAL_SERVER_ERROR);
		return handleExceptionInternal(ex, body, new HttpHeaders(), HttpStatus.INTERNAL_SERVER_ERROR, request);
	}

	@Override
	protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
			HttpStatusCode statusCode, WebRequest request) {
		ProblemDetail problem = (body instanceof ProblemDetail pd) ? pd : ProblemDetail.forStatus(statusCode);
		ProblemCodes code = (ex instanceof ProblemException typed) ? typed.code() : codeFor(statusCode);
		problem.setType(URI.create(TYPE_PREFIX + ProblemResponses.slug(code)));
		// Only a typed error's own detail (written by the application, never an exception message).
		problem.setDetail((ex instanceof ProblemException typed) ? typed.detail() : null);
		if (request instanceof ServletWebRequest servletWebRequest) {
			problem.setInstance(URI.create(servletWebRequest.getRequest().getRequestURI()));
		}
		problem.setProperty("code", code.name());
		problem.setProperty("requestId", request.getAttribute(RequestIds.ATTRIBUTE, RequestAttributes.SCOPE_REQUEST));
		return super.handleExceptionInternal(ex, problem, headers, statusCode, request);
	}

	static String refusedInputState(Throwable ex) {
		for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
			if (cause instanceof SQLException sql && REFUSED_INPUT_STATES.contains(sql.getSQLState())) {
				return sql.getSQLState();
			}
		}
		return null;
	}

	static ProblemCodes codeFor(HttpStatusCode status) {
		return switch (status.value()) {
			case 400 -> ProblemCodes.MALFORMED_REQUEST;
			case 404 -> ProblemCodes.NOT_FOUND;
			case 405 -> ProblemCodes.METHOD_NOT_ALLOWED;
			case 406 -> ProblemCodes.NOT_ACCEPTABLE;
			case 415 -> ProblemCodes.UNSUPPORTED_MEDIA_TYPE;
			case 422 -> ProblemCodes.VALIDATION_FAILED;
			default -> ProblemCodes.INTERNAL_ERROR;
		};
	}

}
