package dev.soebap.auth.web;

import java.time.Clock;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jose.jwk.source.ImmutableJWKSet;
import com.nimbusds.jose.jwk.source.JWKSource;
import com.nimbusds.jose.proc.SecurityContext;
import tools.jackson.databind.JacksonModule;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.jsontype.BasicPolymorphicTypeValidator;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcOperations;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.security.jackson.SecurityJacksonModules;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.authorization.JdbcOAuth2AuthorizationConsentService;
import org.springframework.security.oauth2.server.authorization.JdbcOAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.JdbcOAuth2AuthorizationService.JsonMapperOAuth2AuthorizationParametersMapper;
import org.springframework.security.oauth2.server.authorization.JdbcOAuth2AuthorizationService.JsonMapperOAuth2AuthorizationRowMapper;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationConsentService;
import org.springframework.security.oauth2.server.authorization.OAuth2AuthorizationService;
import org.springframework.security.oauth2.server.authorization.OAuth2TokenType;
import org.springframework.security.oauth2.server.authorization.client.JdbcRegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.client.RegisteredClientRepository;
import org.springframework.security.oauth2.server.authorization.settings.AuthorizationServerSettings;
import org.springframework.security.oauth2.server.authorization.token.DelegatingOAuth2TokenGenerator;
import org.springframework.security.oauth2.server.authorization.token.JwtGenerator;
import org.springframework.security.oauth2.server.authorization.token.OAuth2TokenGenerator;
import org.springframework.security.web.webauthn.jackson.WebauthnJacksonModule;

/** Claude에게 토큰을 발급하는 데 쓰는 부품. 등록과 승인 기록은 DB에 두어 다시 시작해도 연결이 남는다. */
@EnableScheduling
@Configuration(proxyBeanMethods = false)
class ClaudeOAuthConfiguration {

	@Bean
	AuthorizationServerSettings authorizationServerSettings(@Value("${soebap.public-url}") String publicUrl) {
		return AuthorizationServerSettings.builder().issuer(publicUrl).build();
	}

	@Bean
	RegisteredClientRepository registeredClientRepository(JdbcOperations jdbc) {
		return new JdbcRegisteredClientRepository(jdbc);
	}

	@Bean
	OAuth2AuthorizationConsentService authorizationConsentService(JdbcOperations jdbc,
			RegisteredClientRepository clients) {
		return new JdbcOAuth2AuthorizationConsentService(jdbc, clients);
	}

	/** 승인한 사용자 정보도 JSON으로 함께 저장한다. 패스키로 로그인한 경우의 모양은 기본 목록에 없어 추가한다. */
	@Bean
	OAuth2AuthorizationService authorizationService(JdbcOperations jdbc, RegisteredClientRepository clients) {
		WebauthnJacksonModule passkeys = new WebauthnJacksonModule();
		BasicPolymorphicTypeValidator.Builder allowedTypes = BasicPolymorphicTypeValidator.builder();
		passkeys.configurePolymorphicTypeValidator(allowedTypes);
		List<JacksonModule> modules = SecurityJacksonModules.getModules(getClass().getClassLoader(), allowedTypes);
		JsonMapper mapper = JsonMapper.builder().addModules(modules).addModule(passkeys).build();

		JdbcOAuth2AuthorizationService service = new JdbcOAuth2AuthorizationService(jdbc, clients);
		service.setAuthorizationRowMapper(new JsonMapperOAuth2AuthorizationRowMapper(clients, mapper));
		service.setAuthorizationParametersMapper(new JsonMapperOAuth2AuthorizationParametersMapper(mapper));
		return service;
	}

	/**
	 * 접근 토큰에 서명하는 키. 시작할 때마다 새로 만들고 저장하지 않는다. 다시 시작하면 앞서 준 접근 토큰은 못 쓰게
	 * 되지만, Claude는 401을 받으면 DB에 남아 있는 갱신 토큰으로 새로 받아 간다.
	 */
	@Bean
	JWKSource<SecurityContext> jwkSource() throws JOSEException {
		return new ImmutableJWKSet<>(
				new JWKSet(new RSAKeyGenerator(2048).keyID(UUID.randomUUID().toString()).generate()));
	}

	/** 우리가 발급했고, 대상(aud)이 이 서버의 MCP 주소인 토큰만 받는다. */
	@Bean
	JwtDecoder jwtDecoder(JWKSource<SecurityContext> jwkSource, @Value("${soebap.public-url}") String publicUrl) {
		NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSource(jwkSource).build();
		decoder.setJwtValidator(JwtValidators.createDefaultWithValidators(new JwtIssuerValidator(publicUrl),
				new JwtClaimValidator<List<String>>("aud",
						audience -> audience != null && audience.contains(publicUrl + "/mcp"))));
		return decoder;
	}

	/** 토큰의 대상(aud)은 요청과 상관없이 항상 이 서버의 MCP 주소다. */
	@Bean
	OAuth2TokenGenerator<?> tokenGenerator(JWKSource<SecurityContext> jwkSource, Clock clock,
			@Value("${soebap.public-url}") String publicUrl) {
		JwtGenerator accessTokens = new JwtGenerator(new NimbusJwtEncoder(jwkSource));
		accessTokens.setJwtCustomizer(context -> {
			if (OAuth2TokenType.ACCESS_TOKEN.equals(context.getTokenType())) {
				// List.of는 DB에서 다시 읽을 때 허용된 형식이 아니다.
				context.getClaims().audience(Collections.singletonList(publicUrl + "/mcp"));
			}
		});
		return new DelegatingOAuth2TokenGenerator(accessTokens, new PublicClientRefresh.TokenGenerator(clock));
	}

}
