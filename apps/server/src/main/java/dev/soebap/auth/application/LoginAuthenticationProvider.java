package dev.soebap.auth.application;

import java.time.Clock;
import java.time.Duration;

import dev.soebap.auth.infra.AccountRepository;
import dev.soebap.common.api.AttemptLimiter;
import dev.soebap.common.api.TooManyAttemptsException;

import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * 비밀번호 확인 앞에 시도 횟수 제한을 둔다. 비밀번호 비교는 스프링이 제공하는 것을 그대로 쓴다.
 *
 * <p>계정이 하나뿐이라 아이디나 주소로 나누지 않고 전체를 함께 센다.
 */
@Component
public class LoginAuthenticationProvider implements AuthenticationProvider {

	private final DaoAuthenticationProvider delegate;

	private final AttemptLimiter limiter;

	LoginAuthenticationProvider(AccountRepository accounts, PasswordEncoder passwordEncoder, Clock clock) {
		this.delegate = new DaoAuthenticationProvider(username -> accounts.findByUsername(username)
			.map(account -> new LoginUser(account.id(), account.username(), account.passwordHash()))
			.orElseThrow(() -> new UsernameNotFoundException("계정이 없습니다")));
		this.delegate.setPasswordEncoder(passwordEncoder);
		this.limiter = new AttemptLimiter(5, Duration.ofMinutes(10), clock);
	}

	@Override
	public Authentication authenticate(Authentication authentication) {
		try {
			limiter.acquire();
		}
		catch (TooManyAttemptsException ex) {
			throw new LockedException(ex.getMessage());
		}
		Authentication result = delegate.authenticate(authentication);
		limiter.reset();
		return result;
	}

	@Override
	public boolean supports(Class<?> authentication) {
		return UsernamePasswordAuthenticationToken.class.isAssignableFrom(authentication);
	}

}
