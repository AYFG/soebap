package dev.soebap.auth.web;

import jakarta.servlet.http.HttpServletRequest;

import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.keygen.Base64StringKeyGenerator;
import org.springframework.security.crypto.keygen.StringKeyGenerator;
import org.springframework.security.oauth2.core.AuthorizationGrantType;
import org.springframework.security.oauth2.core.ClientAuthenticationMethod;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.core.OAuth2ErrorCodes;
import org.springframework.security.oauth2.core.OAuth2RefreshToken;
import org.springframework.security.oauth2.core.endpoint.OAuth2ParameterNames;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.authorization.authentication.OAuth2ClientAuthenticationToken;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClient;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.token.OAuth2TokenContext;
import org.springframework.security.oauth2.server.authorization.token.OAuth2TokenGenerator;
import org.springframework.security.web.authentication.AuthenticationConverter;

import java.time.Clock;
import java.time.Instant;

/**
 * 비밀값이 없는 클라이언트(public client)도 갱신 토큰을 쓸 수 있게 한다.
 *
 * <p>Claude는 비밀값 없이 등록한다. 스프링은 이런 클라이언트에게 갱신 토큰을 주지 않으므로, 그대로 두면 한 시간마다
 * 다시 로그인해야 한다. 대신 갱신 토큰은 한 번 쓰면 새것으로 바꿔 훔친 토큰을 오래 쓸 수 없게 한다.
 */
final class PublicClientRefresh {

	private PublicClientRefresh() {
	}

	/** 클라이언트 종류와 상관없이 갱신 토큰을 만든다. */
	static final class TokenGenerator implements OAuth2TokenGenerator<OAuth2RefreshToken> {

		private final StringKeyGenerator keys = new Base64StringKeyGenerator(
				java.util.Base64.getUrlEncoder().withoutPadding(), 96);

		private final Clock clock;

		TokenGenerator(Clock clock) {
			this.clock = clock;
		}

		@Override
		public OAuth2RefreshToken generate(OAuth2TokenContext context) {
			if (!OAuth2TokenType.REFRESH_TOKEN.equals(context.getTokenType())) {
				return null;
			}
			Instant now = clock.instant();
			return new OAuth2RefreshToken(keys.generateKey(), now,
					now.plus(context.getRegisteredClient().getTokenSettings().getRefreshTokenTimeToLive()));
		}

	}

	/** 갱신 요청에는 PKCE 값이 없어 스프링의 public client 확인을 통과하지 못하므로 따로 구분한다. */
	private static final class ClientToken extends OAuth2ClientAuthenticationToken {

		ClientToken(String clientId) {
			super(clientId, ClientAuthenticationMethod.NONE, null, null);
		}

	}

	static final class RequestConverter implements AuthenticationConverter {

		@Override
		public Authentication convert(HttpServletRequest request) {
			String clientId = request.getParameter(OAuth2ParameterNames.CLIENT_ID);
			boolean refresh = AuthorizationGrantType.REFRESH_TOKEN.getValue()
				.equals(request.getParameter(OAuth2ParameterNames.GRANT_TYPE));
			if (!refresh || clientId == null || request.getHeader(HttpHeaders.AUTHORIZATION) != null) {
				return null;
			}
			return new ClientToken(clientId);
		}

	}

	/** 등록된 public client인지만 확인한다. 갱신 토큰이 이 클라이언트의 것인지는 다음 단계에서 스프링이 확인한다. */
	static final class ClientProvider implements AuthenticationProvider {

		private final RegisteredClientRepository clients;

		ClientProvider(RegisteredClientRepository clients) {
			this.clients = clients;
		}

		@Override
		public Authentication authenticate(Authentication authentication) {
			RegisteredClient client = clients.findByClientId(authentication.getPrincipal().toString());
			if (client == null
					|| !client.getClientAuthenticationMethods().contains(ClientAuthenticationMethod.NONE)) {
				throw new OAuth2AuthenticationException(OAuth2ErrorCodes.INVALID_CLIENT);
			}
			return new OAuth2ClientAuthenticationToken(client, ClientAuthenticationMethod.NONE, null);
		}

		@Override
		public boolean supports(Class<?> authentication) {
			return ClientToken.class.isAssignableFrom(authentication);
		}

	}

}
