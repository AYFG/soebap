package dev.soebap.common.web;

import dev.soebap.common.api.ApiException;
import dev.soebap.common.api.ApiProblem;
import dev.soebap.common.api.TooManyAttemptsException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/** REST API의 오류를 한 가지 모양으로 바꾼다. 요청 본문이 섞일 수 있는 예외 메시지는 돌려주거나 남기지 않는다. */
@RestControllerAdvice(annotations = RestController.class)
class ApiExceptionHandler extends ResponseEntityExceptionHandler {

	private static final Logger log = LoggerFactory.getLogger(ApiExceptionHandler.class);

	@ExceptionHandler
	ResponseEntity<ProblemDetail> handle(ApiException exception) {
		ResponseEntity.BodyBuilder response = ResponseEntity.status(exception.status());
		if (exception instanceof TooManyAttemptsException tooMany) {
			response.header(HttpHeaders.RETRY_AFTER, String.valueOf(tooMany.retryAfter().toSeconds() + 1));
		}
		return response.body(ApiProblem.of(exception.status(), exception.code(), exception.getMessage()));
	}

	@ExceptionHandler
	ResponseEntity<ProblemDetail> handle(Exception exception) {
		log.error("처리하지 못한 오류", exception);
		return ResponseEntity.internalServerError()
			.body(ApiProblem.of(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "서버에서 처리하지 못했습니다."));
	}

	/** 스프링이 던지는 오류(잘못된 JSON, 빠진 값 등)는 이 메서드로 모인다. */
	@Override
	protected ResponseEntity<Object> handleExceptionInternal(Exception exception, Object body, HttpHeaders headers,
			HttpStatusCode statusCode, WebRequest request) {
		HttpStatus status = HttpStatus.valueOf(statusCode.value());
		ProblemDetail problem = status.is4xxClientError()
				? ApiProblem.of(status, "INVALID_REQUEST", "요청 형식이 올바르지 않습니다.")
				: ApiProblem.of(status, "INTERNAL_ERROR", "서버에서 처리하지 못했습니다.");
		return ResponseEntity.status(status).headers(headers).body(problem);
	}

}
