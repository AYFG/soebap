package dev.soebap.auth.web;

import dev.soebap.auth.application.LoginAuthenticationProvider;
import dev.soebap.auth.application.LoginProperties;
import dev.soebap.common.api.ApiProblem;
import dev.soebap.device.api.DeviceTokens;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * 접속 주체마다 필터 체인을 나눈다. 요청은 주소가 맞는 첫 번째 체인만 지나므로, 로그인 세션으로 동기화를 부르거나
 * 기기 토큰으로 등록 화면을 열 수 없다.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(LoginProperties.class)
class SecurityConfiguration {

	/** 휴대폰: 기기 토큰. 쿠키를 쓰지 않으므로 세션과 CSRF 방어가 필요 없다. */
	@Bean
	@Order(1)
	SecurityFilterChain deviceChain(HttpSecurity http, DeviceTokens deviceTokens, JsonMapper jsonMapper)
			throws Exception {
		return http.securityMatcher("/api/**")
			.authorizeHttpRequests(requests -> requests.requestMatchers(HttpMethod.POST, "/api/v1/devices/pair")
				.permitAll()
				.requestMatchers("/api/v1/sync/**")
				.hasRole("DEVICE")
				.anyRequest()
				.denyAll())
			.addFilterBefore(new DeviceTokenFilter(deviceTokens), UsernamePasswordAuthenticationFilter.class)
			.exceptionHandling(errors -> errors.authenticationEntryPoint(unauthorized(jsonMapper)))
			.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.requestCache(AbstractHttpConfigurer::disable)
			.csrf(AbstractHttpConfigurer::disable)
			.logout(AbstractHttpConfigurer::disable)
			.build();
	}

	/** 브라우저: 비밀번호 로그인. 위에서 다루지 않은 주소는 모두 여기로 온다. */
	@Bean
	@Order(2)
	SecurityFilterChain browserChain(HttpSecurity http, LoginAuthenticationProvider loginProvider) throws Exception {
		return http
			.authorizeHttpRequests(requests -> requests.requestMatchers("/actuator/health", "/error")
				.permitAll()
				.anyRequest()
				.hasRole("USER"))
			.authenticationProvider(loginProvider)
			.formLogin(form -> form.defaultSuccessUrl("/connect"))
			.build();
	}

	@Bean
	PasswordEncoder passwordEncoder() {
		return PasswordEncoderFactories.createDelegatingPasswordEncoder();
	}

	private static AuthenticationEntryPoint unauthorized(JsonMapper jsonMapper) {
		return (request, response, exception) -> {
			response.setStatus(HttpStatus.UNAUTHORIZED.value());
			response.setHeader("WWW-Authenticate", "Bearer");
			response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
			jsonMapper.writeValue(response.getOutputStream(),
					ApiProblem.of(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "기기 토큰이 없거나 올바르지 않습니다."));
		};
	}

}
