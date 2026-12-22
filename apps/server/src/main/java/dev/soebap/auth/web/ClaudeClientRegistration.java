package dev.soebap.auth.web;

import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.UUID;

import dev.soebap.auth.domain.ClaudeRedirectUri;
import dev.soebap.common.api.AttemptLimiter;
import dev.soebap.common.api.TooManyAttemptsException;

import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.server.authorization.OAuth2ClientRegistration;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2ClientRegistrationAuthenticationContext;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2ClientRegistrationAuthenticationToken;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.settings.ClientSettings;
import org.springframework.security.oauth2.server.authorization.settings.TokenSettings;

/**
 * 동적 클라이언트 등록(DCR). 누구나 부를 수 있는 주소이므로 요청에서 이름과 돌아갈 주소만 받고, 권한은 서버가 정한다.
 */
class ClaudeClientRegistration {

	static final String SCOPE = "records.read";

	private static final int MAX_NAME_LENGTH = 200;

	private static final int MAX_REDIRECT_URIS = 5;

	private final AttemptLimiter limiter;

	private final Clock clock;

	ClaudeClientRegistration(Clock clock) {
		this.clock = clock;
		this.limiter = new AttemptLimiter(20, Duration.ofMinutes(10), clock);
	}

	void validate(OAuth2ClientRegistrationAuthenticationContext context) {
		try {
			limiter.acquire();
		}
		catch (TooManyAttemptsException ex) {
			throw new OAuth2AuthenticationException(OAuth2ErrorCodes.TEMPORARILY_UNAVAILABLE);
		}
		OAuth2ClientRegistrationAuthenticationToken request = context.getAuthentication();
		OAuth2ClientRegistration registration = request.getClientRegistration();
		List<String> uris = registration.getRedirectUris();
		if (uris == null || uris.isEmpty() || uris.size() > MAX_REDIRECT_URIS
				|| !uris.stream().allMatch(ClaudeRedirectUri::isAllowed)) {
			throw new OAuth2AuthenticationException(
					new OAuth2Error(OAuth2ErrorCodes.INVALID_REDIRECT_URI, "허용하지 않는 redirect_uri입니다", null));
		}
	}

	RegisteredClient toClient(OAuth2ClientRegistration registration) {
		String name = registration.getClientName();
		if (name == null || name.isBlank()) {
			name = "이름 없음";
		}
		return RegisteredClient.withId(UUID.randomUUID().toString())
			.clientId(UUID.randomUUID().toString())
			.clientIdIssuedAt(clock.instant())
			.clientName(name.substring(0, Math.min(name.length(), MAX_NAME_LENGTH)))
			.clientAuthenticationMethod(ClientAuthenticationMethod.NONE)
			.authorizationGrantType(AuthorizationGrantType.AUTHORIZATION_CODE)
			.authorizationGrantType(AuthorizationGrantType.REFRESH_TOKEN)
			.redirectUris(uris -> uris.addAll(registration.getRedirectUris()))
			.scope(SCOPE)
			.clientSettings(ClientSettings.builder().requireProofKey(true).requireAuthorizationConsent(true).build())
			.tokenSettings(TokenSettings.builder()
				.accessTokenTimeToLive(Duration.ofHours(1))
				.refreshTokenTimeToLive(Duration.ofDays(90))
				.reuseRefreshTokens(false)
				.build())
			.build();
	}

}
