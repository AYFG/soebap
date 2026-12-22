package dev.soebap.common.web;

import java.io.IOException;

import dev.soebap.common.api.ApiProblem;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/** 너무 큰 요청을 본문을 읽기 전에 막는다. 톰캣은 JSON 본문의 크기를 제한하지 않는다. */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class RequestSizeFilter extends OncePerRequestFilter {

	static final long MAX_BYTES = 1024 * 1024;

	private final JsonMapper jsonMapper;

	RequestSizeFilter(JsonMapper jsonMapper) {
		this.jsonMapper = jsonMapper;
	}

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		String path = request.getRequestURI();
		return !(path.startsWith("/api/") || path.startsWith("/oauth2/") || isMcp(path));
	}

	private static boolean isMcp(String path) {
		return path.equals("/mcp");
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (request.getContentLengthLong() > MAX_BYTES) {
			reject(response, HttpStatus.CONTENT_TOO_LARGE, "REQUEST_TOO_LARGE", "요청이 너무 큽니다.");
		}
		else if (request.getHeader("Transfer-Encoding") != null && !isMcp(request.getRequestURI())) {
			// MCP는 토큰을 확인한 뒤에만 본문을 읽으므로 길이를 미리 알리지 않아도 받는다.
			reject(response, HttpStatus.LENGTH_REQUIRED, "LENGTH_REQUIRED", "Content-Length가 필요합니다.");
		}
		else {
			chain.doFilter(request, response);
		}
	}

	private void reject(HttpServletResponse response, HttpStatus status, String code, String detail)
			throws IOException {
		response.setStatus(status.value());
		response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
		jsonMapper.writeValue(response.getOutputStream(), ApiProblem.of(status, code, detail));
	}

}
