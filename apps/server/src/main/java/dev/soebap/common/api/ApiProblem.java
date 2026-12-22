package dev.soebap.common.api;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

/** 오류 응답(RFC 9457)에 {@code code}를 붙인다. */
public final class ApiProblem {

	private ApiProblem() {
	}

	public static ProblemDetail of(HttpStatus status, String code, String detail) {
		ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
		problem.setProperty("code", code);
		return problem;
	}

}
