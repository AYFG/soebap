package dev.soebap.device;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Collections;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import dev.soebap.common.api.ApiException;
import dev.soebap.device.api.AuthenticatedDevice;
import dev.soebap.device.api.DeviceTokens;
import dev.soebap.device.application.DevicePairingService;
import dev.soebap.device.application.PairedDevice;
import dev.soebap.support.DatabaseConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.Mockito.when;

@ApplicationModuleTest
@Import(DatabaseConfiguration.class)
class DeviceModuleTests {

	private static final Instant NOW = Instant.parse("2030-01-28T12:00:00Z");

	private UUID user;

	@Autowired
	DevicePairingService pairing;

	@Autowired
	DeviceTokens tokens;

	@Autowired
	JdbcClient jdbc;

	@MockitoBean
	Clock clock;

	@BeforeEach
	void setUp() {
		user = UUID.randomUUID();
		when(clock.instant()).thenReturn(NOW);
	}

	@Test
	void 코드로_등록하면_토큰으로_주인을_알_수_있다() {
		PairedDevice device = pairing.pair(pairing.issueCode(user), "가상의 휴대폰");
		assertThat(tokens.authenticate(device.deviceToken()))
			.contains(new AuthenticatedDevice(user, device.deviceId()));
		assertThat(tokens.authenticate("틀린 토큰")).isEmpty();
	}

	@Test
	void 코드는_소문자와_앞뒤_공백을_허용한다() {
		String code = pairing.issueCode(user);
		assertThat(pairing.pair(" " + code.toLowerCase() + " ", "가상의 휴대폰").deviceId()).isNotNull();
	}

	@Test
	void 토큰과_코드의_원문을_저장하지_않는다() {
		String code = pairing.issueCode(user);
		assertThat(jdbc.sql("select code_hash from device_pairing_code").query(String.class).list())
			.isNotEmpty()
			.doesNotContain(code);
		String token = pairing.pair(code, "가상의 휴대폰").deviceToken();
		assertThat(jdbc.sql("select token_hash from device").query(String.class).list())
			.isNotEmpty()
			.doesNotContain(token);
	}

	@Test
	void 코드는_한_번만_쓸_수_있다() {
		String code = pairing.issueCode(user);
		pairing.pair(code, "가상의 휴대폰");
		assertInvalid(code);
	}

	@Test
	void 코드는_5분이_지나면_쓸_수_없다() {
		String code = pairing.issueCode(user);
		when(clock.instant()).thenReturn(NOW.plus(Duration.ofMinutes(5)));
		assertInvalid(code);
	}

	@Test
	void 코드를_다시_만들면_이전_코드는_쓸_수_없다() {
		String old = pairing.issueCode(user);
		String latest = pairing.issueCode(user);
		assertInvalid(old);
		assertThat(pairing.pair(latest, "가상의 휴대폰").deviceId()).isNotNull();
	}

	@Test
	void 새_휴대폰을_등록하면_이전_휴대폰은_중지되고_남의_휴대폰은_그대로다() {
		PairedDevice others = pairing.pair(pairing.issueCode(UUID.randomUUID()), "남의 휴대폰");
		PairedDevice old = pairing.pair(pairing.issueCode(user), "이전 휴대폰");
		PairedDevice latest = pairing.pair(pairing.issueCode(user), "새 휴대폰");
		assertThat(tokens.authenticate(old.deviceToken())).isEmpty();
		assertThat(tokens.authenticate(latest.deviceToken())).isPresent();
		assertThat(tokens.authenticate(others.deviceToken())).isPresent();
	}

	@Test
	void 같은_코드를_동시에_보내면_하나만_등록된다() throws Exception {
		String code = pairing.issueCode(user);
		Callable<Boolean> attempt = () -> {
			try {
				pairing.pair(code, "가상의 휴대폰");
				return true;
			}
			catch (ApiException ex) {
				return false;
			}
		};
		int paired = 0;
		try (ExecutorService executor = Executors.newFixedThreadPool(4)) {
			for (Future<Boolean> result : executor.invokeAll(Collections.nCopies(4, attempt))) {
				paired += result.get() ? 1 : 0;
			}
		}
		assertThat(paired).isOne();
	}

	private void assertInvalid(String code) {
		assertThatExceptionOfType(ApiException.class).isThrownBy(() -> pairing.pair(code, "가상의 휴대폰"))
			.satisfies(ex -> assertThat(ex.code()).isEqualTo("PAIRING_CODE_INVALID"));
	}

}
