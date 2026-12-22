package dev.soebap.auth.web;

import java.io.IOException;

import dev.soebap.device.api.AuthenticatedDevice;
import dev.soebap.device.api.DeviceTokens;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/** {@code Authorization: Bearer} 머리말의 기기 토큰을 확인해 요청의 사용자를 정한다. */
class DeviceTokenFilter extends OncePerRequestFilter {

	private static final String PREFIX = "Bearer ";

	private final DeviceTokens deviceTokens;

	DeviceTokenFilter(DeviceTokens deviceTokens) {
		this.deviceTokens = deviceTokens;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String header = request.getHeader(HttpHeaders.AUTHORIZATION);
		if (header != null && header.regionMatches(true, 0, PREFIX, 0, PREFIX.length())) {
			deviceTokens.authenticate(header.substring(PREFIX.length()).strip()).ifPresent(this::signIn);
		}
		// 토큰이 없거나 틀리면 그대로 넘긴다. 뒤에 있는 권한 검사가 401로 막는다.
		chain.doFilter(request, response);
	}

	private void signIn(AuthenticatedDevice device) {
		SecurityContext context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(device, null,
				AuthorityUtils.createAuthorityList("ROLE_DEVICE")));
		SecurityContextHolder.setContext(context);
	}

}
