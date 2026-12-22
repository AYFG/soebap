package dev.soebap.common.api;

import java.time.Duration;

import org.springframework.http.HttpStatus;

public class TooManyAttemptsException extends ApiException {

	private final Duration retryAfter;

	public TooManyAttemptsException(Duration retryAfter) {
		this("TOO_MANY_ATTEMPTS", "시도가 너무 많습니다. 잠시 뒤에 다시 시도하세요.", retryAfter);
	}

	public TooManyAttemptsException(String code, String message, Duration retryAfter) {
		super(HttpStatus.TOO_MANY_REQUESTS, code, message);
		this.retryAfter = retryAfter;
	}

	public Duration retryAfter() {
		return retryAfter;
	}

}
