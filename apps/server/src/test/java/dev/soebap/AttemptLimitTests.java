package dev.soebap;

import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.support.TestClient;
import org.junit.jupiter.api.Test;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.test.annotation.DirtiesContext;

import static org.assertj.core.api.Assertions.assertThat;

/** 시도 횟수는 서버 메모리에 남으므로 다른 테스트와 서버를 나눠 쓰지 않는다. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT, properties = "spring.application.name=attempt-limit")
@Import(DatabaseConfiguration.class)
@DirtiesContext
class AttemptLimitTests {

	@LocalServerPort
	int port;

	@Test
	void 비밀번호를_다섯_번_틀리면_맞아도_로그인할_수_없다() {
		TestClient browser = new TestClient(port);
		for (int i = 0; i < 5; i++) {
			assertThat(browser.login("tester", "wrong-password").uri().toString()).endsWith("/login?error");
		}
		assertThat(browser.login("tester", "test-only-long-password").uri().toString()).endsWith("/login?error");
	}

	@Test
	void 등록_코드를_열_번_틀리면_잠시_막는다() {
		TestClient phone = new TestClient(port);
		String body = """
				{"code":"0000000000","deviceName":"가상의 휴대폰"}""";
		for (int i = 0; i < 10; i++) {
			assertThat(phone.postJson("/api/v1/devices/pair", null, body).statusCode()).isEqualTo(400);
		}
		var response = phone.postJson("/api/v1/devices/pair", null, body);
		assertThat(response.statusCode()).isEqualTo(429);
		assertThat(response.headers().firstValueAsLong("Retry-After").orElseThrow()).isBetween(1L, 301L);
	}

}
