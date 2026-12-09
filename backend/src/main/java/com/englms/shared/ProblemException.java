package com.englms.shared;

import java.time.Duration;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;

/**
 * A typed application error that maps one-to-one to a Problem Details response (api-conventions.md §5):
 * the status, the {@code code}, optional field errors ({@code errors[]}) and an optional {@code Retry-After}.
 */
public class ProblemException extends RuntimeException {

	private final HttpStatus status;

	private final ProblemCodes code;

	private final List<FieldProblem> errors;

	private final Duration retryAfter;

	private final String detail;

	private final Map<String, Object> properties;

	public ProblemException(HttpStatus status, ProblemCodes code) {
		this(status, code, List.of(), null);
	}

	public ProblemException(HttpStatus status, ProblemCodes code, List<FieldProblem> errors, Duration retryAfter) {
		this(status, code, errors, retryAfter, null, Map.of());
	}

	/**
	 * With a developer-facing {@code detail} (never shown to users, api-conventions §5) and extension members (e.g.
	 * {@code overlaps} of {@code LESSON_OVERLAP}, T-M3.1); either may be empty.
	 */
	public ProblemException(HttpStatus status, ProblemCodes code, String detail, Map<String, Object> properties) {
		this(status, code, List.of(), null, detail, properties);
	}

	private ProblemException(HttpStatus status, ProblemCodes code, List<FieldProblem> errors, Duration retryAfter,
			String detail, Map<String, Object> properties) {
		super(code.name(), null, false, false);
		this.status = status;
		this.code = code;
		this.errors = List.copyOf(errors);
		this.retryAfter = retryAfter;
		this.detail = detail;
		this.properties = Map.copyOf(properties);
	}

	/** 422 {@code VALIDATION_FAILED} with field errors. */
	public static ProblemException validation(List<FieldProblem> errors) {
		return new ProblemException(HttpStatus.UNPROCESSABLE_CONTENT, ProblemCodes.VALIDATION_FAILED, errors, null);
	}

	public HttpStatus status() {
		return status;
	}

	public ProblemCodes code() {
		return code;
	}

	public List<FieldProblem> errors() {
		return errors;
	}

	public Duration retryAfter() {
		return retryAfter;
	}

	public String detail() {
		return detail;
	}

	public Map<String, Object> properties() {
		return properties;
	}

	/** One {@code errors[]} entry; {@code message} is English for developers, clients map the {@code code}. */
	public record FieldProblem(String field, ProblemCodes code, String message) {
	}

}
