package dev.soebap.auth.web;

import java.net.URI;
import java.time.Clock;
import java.util.UUID;

import dev.soebap.auth.application.LoginAuthenticationProvider;
import dev.soebap.auth.application.LoginProperties;
import dev.soebap.common.api.ApiProblem;
import dev.soebap.device.api.DeviceTokens;
import org.springaicommunity.mcp.security.authorizationserver.config.LocalhostWildcardPortValidator;
import org.springaicommunity.mcp.security.authorizationserver.config.McpAuthorizationServerConfigurer;
import org.springaicommunity.mcp.security.server.config.McpServerOAuth2Configurer;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.oauth2.server.authorization.OAuth2AuthorizationServerConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeRequestAuthenticationContext;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeRequestAuthenticationException;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeRequestAuthenticationToken;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2AuthorizationCodeRequestAuthenticationValidator;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2ClientRegistrationAuthenticationProvider;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * 접속 주체마다 필터 체인을 나눈다. 요청은 주소가 맞는 첫 번째 체인만 지나므로, 로그인 세션으로 동기화를 부르거나
 * 기기 토큰으로 등록 화면을 열거나 Claude의 토큰으로 기록을 올릴 수 없다.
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
				.requestMatchers("/api/v1/sync/**", "/api/v1/meal-analyses", "/api/v1/food-estimates",
						"/api/v1/assistant/**", "/api/v1/my-data")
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

	/** Claude: OAuth 접근 토큰. */
	@Bean
	@Order(2)
	SecurityFilterChain claudeChain(HttpSecurity http, JwtDecoder decoder,
			@Value("${soebap.public-url}") String publicUrl) throws Exception {
		String mcpUrl = publicUrl + "/mcp";
		return http.securityMatcher("/mcp", "/.well-known/oauth-protected-resource/**")
			.authorizeHttpRequests(
					requests -> requests.anyRequest().hasAuthority("SCOPE_" + ClaudeClientRegistration.SCOPE))
			.with(McpServerOAuth2Configurer.mcpServerOAuth2(), mcp -> mcp.authorizationServer(publicUrl)
				.jwtDecoder(decoder)
				.protectedResourceMetadataCustomizer(metadata -> metadata.resource(mcpUrl)
					.resourceName("쇠밥")
					.authorizationServer(publicUrl)
					.scope(ClaudeClientRegistration.SCOPE))
				.oauth2ResourceServer(server -> server
					.jwt(jwt -> jwt.jwtAuthenticationConverter(SecurityConfiguration::toConnectedClaude))))
			.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.requestCache(AbstractHttpConfigurer::disable)
			.csrf(AbstractHttpConfigurer::disable)
			.logout(AbstractHttpConfigurer::disable)
			.build();
	}

	private static AbstractAuthenticationToken toConnectedClaude(Jwt token) {
		return UsernamePasswordAuthenticationToken.authenticated(
				new ConnectedClaude(UUID.fromString(token.getSubject())), null,
				new JwtGrantedAuthoritiesConverter().convert(token));
	}

	/**
	 * 브라우저: 비밀번호나 패스키 로그인. Claude 연결을 승인하는 OAuth 주소도 로그인한 사용자가 있어야 하므로 함께 둔다.
	 * 위에서 다루지 않은 주소는 모두 여기로 온다.
	 */
	@Bean
	@Order(3)
	SecurityFilterChain browserChain(HttpSecurity http, LoginAuthenticationProvider loginProvider,
			RegisteredClientRepository clients, Clock clock, @Value("${soebap.public-url}") URI publicUrl)
			throws Exception {
		ClaudeClientRegistration registration = new ClaudeClientRegistration(clock);
		return http
			.authorizeHttpRequests(requests -> requests.requestMatchers("/actuator/health", "/error")
				.permitAll()
				// 이 두 주소는 로그인 대신 요청 안의 값으로 스스로 확인한다.
				.requestMatchers(HttpMethod.POST, "/oauth2/token", "/oauth2/register")
				.permitAll()
				.anyRequest()
				.hasRole("USER"))
			.authenticationProvider(loginProvider)
			.formLogin(form -> form.defaultSuccessUrl("/connect"))
			.webAuthn(passkeys -> passkeys.rpName("쇠밥")
				.rpId(publicUrl.getHost())
				.allowedOrigins(publicUrl.toString()))
			.with(McpAuthorizationServerConfigurer.mcpAuthorizationServer(),
					mcp -> mcp.dynamicClientRegistrationValidator(registration::validate)
						.authorizationCodeRequestValidator(SecurityConfiguration::validateRequest)
						.authorizationServer(server -> configure(server, registration, clients)))
			.build();
	}

	private static void configure(OAuth2AuthorizationServerConfigurer server, ClaudeClientRegistration registration,
			RegisteredClientRepository clients) {
		// mcp-security에 준 검증기는 로그인 전에 먼저 검사하는 필터에는 걸리지 않아 여기에도 준다.
		server
			.authorizationEndpoint(endpoint -> endpoint.consentPage("/connect/claude/consent")
				.authorizationCodeRequestAuthenticationValidator(SecurityConfiguration::validateRequest))
			.clientRegistrationEndpoint(endpoint -> endpoint.authenticationProviders(providers -> providers.stream()
				.filter(OAuth2ClientRegistrationAuthenticationProvider.class::isInstance)
				.map(OAuth2ClientRegistrationAuthenticationProvider.class::cast)
				.forEach(provider -> provider.setRegisteredClientConverter(registration::toClient))))
			.clientAuthentication(client -> client
				.authenticationConverters(converters -> converters.addFirst(new PublicClientRefresh.RequestConverter()))
				.authenticationProviders(
						providers -> providers.addFirst(new PublicClientRefresh.ClientProvider(clients))))
			.authorizationServerMetadataEndpoint(
					endpoint -> endpoint.authorizationServerMetadataCustomizer(metadata -> metadata
						.scope(ClaudeClientRegistration.SCOPE)
						.tokenEndpointAuthenticationMethods(methods -> {
							methods.clear();
							methods.add(ClientAuthenticationMethod.NONE.getValue());
						})
						.grantTypes(types -> {
							types.clear();
							types.add(AuthorizationGrantType.AUTHORIZATION_CODE.getValue());
							types.add(AuthorizationGrantType.REFRESH_TOKEN.getValue());
						})));
	}

	/** 돌아갈 주소와 범위를 확인한다. 범위(scope) 없이 요청하면 mcp-security가 승인 화면을 건너뛰므로 반드시 적게 한다. */
	private static void validateRequest(OAuth2AuthorizationCodeRequestAuthenticationContext context) {
		new LocalhostWildcardPortValidator()
			.andThen(OAuth2AuthorizationCodeRequestAuthenticationValidator.DEFAULT_SCOPE_VALIDATOR)
			.accept(context);
		OAuth2AuthorizationCodeRequestAuthenticationToken request = context.getAuthentication();
		if (request.getScopes().isEmpty()) {
			throw new OAuth2AuthorizationCodeRequestAuthenticationException(
					new OAuth2Error(OAuth2ErrorCodes.INVALID_SCOPE, "scope가 필요합니다", null), request);
		}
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
