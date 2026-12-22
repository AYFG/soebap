package dev.soebap;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.support.Fixtures;
import dev.soebap.support.TestClient;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 앱이 쓰는 docs/openapi.json이 코드와 같은지 확인한다. API를 바꿨다면 다음으로 파일을 다시 만든다.
 *
 * <pre>./gradlew test --tests '*OpenApiTests' -PwriteOpenApi</pre>
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(DatabaseConfiguration.class)
class OpenApiTests {

	private static final JsonMapper PRETTY = JsonMapper.builder().enable(SerializationFeature.INDENT_OUTPUT).build();

	@LocalServerPort
	int port;

	@Test
	void 규격_파일이_코드와_같다() throws IOException {
		TestClient browser = new TestClient(port);
		browser.login("tester", "test-only-long-password");
		var actual = PRETTY.readTree(browser.get("/v3/api-docs", null).body());

		Path file = Fixtures.repositoryRoot().resolve("docs/openapi.json");
		if (Boolean.getBoolean("soebap.openapi.write")) {
			Files.writeString(file, PRETTY.writeValueAsString(actual).replace("\r\n", "\n") + "\n");
		}
		assertThat(PRETTY.readTree(Files.readString(file))).isEqualTo(actual);
	}

}
