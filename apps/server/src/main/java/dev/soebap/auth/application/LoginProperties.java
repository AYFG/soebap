package dev.soebap.auth.application;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** 로그인 계정. 환경 변수 {@code SOEBAP_LOGIN_USERNAME}, {@code SOEBAP_LOGIN_PASSWORD}로 받는다. */
@ConfigurationProperties("soebap.login")
public record LoginProperties(String username, String password) {

	@Override
	public String toString() {
		return "LoginProperties[username=" + username + "]";
	}

}
