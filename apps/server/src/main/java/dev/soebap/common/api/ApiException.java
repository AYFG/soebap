package dev.soebap.common.api;

import org.springframework.http.HttpStatus;

/** 앱이 {@code code}로 구분할 수 있는 오류. 메시지에는 기록 내용이나 비밀값을 넣지 않는다. */
public class ApiException extends RuntimeException {

	private final HttpStatus status;

	private final String code;

	public ApiException(HttpStatus status, String code, String message) {
		super(message);
		this.status = status;
		this.code = code;
	}

	public HttpStatus status() {
		return status;
	}

	public String code() {
		return code;
	}

}
