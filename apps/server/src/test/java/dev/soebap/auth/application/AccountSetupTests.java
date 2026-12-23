package dev.soebap.auth.application;

import java.time.Clock;
import java.util.Optional;

import dev.soebap.auth.domain.Account;
import dev.soebap.auth.infra.AccountRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import org.springframework.security.crypto.factory.PasswordEncoderFactories;

import static org.assertj.core.api.Assertions.assertThatIllegalStateException;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

class AccountSetupTests {

	private final AccountRepository accounts = mock(AccountRepository.class);

	@Test
	void 비밀번호가_열두_자면_계정을_만든다() {
		given(accounts.findByUsername("tester")).willReturn(Optional.empty());
		start("a".repeat(12));
		verify(accounts).save(any(Account.class));
	}

	/** 뒤의 값은 25자이지만 한글이라 75바이트다. */
	@ParameterizedTest
	@ValueSource(strings = { "aaaaaaaaaaa", "가가가가가가가가가가가가가가가가가가가가가가가가가" })
	void 비밀번호가_너무_짧거나_길면_시작하지_않는다(String password) {
		assertThatIllegalStateException().isThrownBy(() -> start(password))
			.withMessageContaining("12자 이상, 72바이트 이하");
		verify(accounts, never()).save(any());
	}

	private void start(String password) {
		new AccountSetup(new LoginProperties("tester", password), accounts,
				PasswordEncoderFactories.createDelegatingPasswordEncoder(), Clock.systemUTC())
			.run(null);
	}

}
