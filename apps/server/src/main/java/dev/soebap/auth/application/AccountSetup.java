package dev.soebap.auth.application;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.UUID;

import dev.soebap.auth.domain.Account;
import dev.soebap.auth.infra.AccountRepository;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

/**
 * 시작할 때 설정에 적힌 계정을 만들거나 비밀번호를 맞춘다.
 *
 * <p>가입과 비밀번호 찾기 화면을 두지 않기 위해서다. 비밀번호를 잊으면 서버 기기에 접속해 설정을 고치고
 * 다시 시작한다.
 */
@Component
class AccountSetup implements ApplicationRunner {

	static final int MIN_LENGTH = 12;

	/** bcrypt는 72바이트까지만 쓴다. */
	static final int MAX_BYTES = 72;

	private final LoginProperties login;

	private final AccountRepository accounts;

	private final PasswordEncoder passwordEncoder;

	private final Clock clock;

	AccountSetup(LoginProperties login, AccountRepository accounts, PasswordEncoder passwordEncoder, Clock clock) {
		this.login = login;
		this.accounts = accounts;
		this.passwordEncoder = passwordEncoder;
		this.clock = clock;
	}

	@Override
	@Transactional
	public void run(ApplicationArguments args) {
		if (!StringUtils.hasText(login.username()) || !StringUtils.hasText(login.password())) {
			if (accounts.count() == 0) {
				throw new IllegalStateException("로그인 계정이 없습니다. SOEBAP_LOGIN_USERNAME과 SOEBAP_LOGIN_PASSWORD를 설정하세요.");
			}
			return;
		}
		checkLength(login.password());
		accounts.findByUsername(login.username()).ifPresentOrElse(account -> {
			if (!passwordEncoder.matches(login.password(), account.passwordHash())) {
				account.changePassword(passwordEncoder.encode(login.password()));
			}
		}, () -> accounts.save(new Account(UUID.randomUUID(), login.username(),
				passwordEncoder.encode(login.password()), clock.instant())));
	}

	private static void checkLength(String password) {
		if (password.length() < MIN_LENGTH || password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
			throw new IllegalStateException(
					"SOEBAP_LOGIN_PASSWORD는 %d자 이상, %d바이트 이하여야 합니다. 한글은 한 글자가 3바이트입니다.".formatted(MIN_LENGTH, MAX_BYTES));
		}
	}

}
