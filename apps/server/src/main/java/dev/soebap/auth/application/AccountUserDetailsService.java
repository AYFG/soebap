package dev.soebap.auth.application;

import java.util.Optional;
import java.util.UUID;

import dev.soebap.auth.domain.Account;
import dev.soebap.auth.infra.AccountRepository;

import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

/**
 * 계정을 스프링 시큐리티의 사용자로 바꾼다.
 *
 * <p>로그인한 뒤의 이름({@code getName()})은 아이디가 아니라 <b>계정 id</b>다. 비밀번호와 패스키 로그인, OAuth 토큰의
 * {@code sub}까지 같은 값이 이어져 어디서든 사용자를 바로 알 수 있다. 그래서 아이디와 계정 id 둘 다로 찾을 수 있다.
 */
@Service
class AccountUserDetailsService implements UserDetailsService {

	private final AccountRepository accounts;

	AccountUserDetailsService(AccountRepository accounts) {
		this.accounts = accounts;
	}

	@Override
	public UserDetails loadUserByUsername(String usernameOrId) {
		Account account = accounts.findByUsername(usernameOrId)
			.or(() -> parseId(usernameOrId).flatMap(accounts::findById))
			.orElseThrow(() -> new UsernameNotFoundException("계정이 없습니다"));
		return User.withUsername(account.id().toString()).password(account.passwordHash()).roles("USER").build();
	}

	private static Optional<UUID> parseId(String text) {
		try {
			return Optional.of(UUID.fromString(text));
		}
		catch (IllegalArgumentException ex) {
			return Optional.empty();
		}
	}

}
