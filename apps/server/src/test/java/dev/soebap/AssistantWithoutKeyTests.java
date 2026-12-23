package dev.soebap;

import java.net.http.HttpResponse;
import java.util.UUID;

import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.support.Fixtures;
import dev.soebap.support.TestClient;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

import static org.assertj.core.api.Assertions.assertThat;

/** API 키를 넣지 않은 서버. Claude를 부르는 기능만 꺼지고, 꺼졌다는 것을 앱이 알 수 있다. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(DatabaseConfiguration.class)
class AssistantWithoutKeyTests {

	@LocalServerPort
	int port;

	@Test
	void 키가_없으면_이_기능만_꺼진다() {
		TestClient phone = new TestClient(port);
		String token = phone.pair();

		HttpResponse<String> response = phone.postJson("/api/v1/assistant/questions", token,
				"{\"id\":\"%s\",\"conversationId\":\"%s\",\"question\":\"질문\"}".formatted(UUID.randomUUID(), UUID.randomUUID()));
		assertThat(response.statusCode()).isEqualTo(503);
		assertThat(json(response).required("code").stringValue()).isEqualTo("ASSISTANT_NOT_CONFIGURED");

		response = phone.postJson("/api/v1/food-estimates", token, "{\"foods\":[{\"name\":\"음식\",\"grams\":100}]}");
		assertThat(response.statusCode()).isEqualTo(503);
		assertThat(json(response).required("code").stringValue()).isEqualTo("ESTIMATE_NOT_CONFIGURED");

		JsonNode usage = json(phone.get("/api/v1/assistant/usage", token));
		assertThat(usage.required("configured").booleanValue()).isFalse();
		assertThat(json(phone.get("/api/v1/assistant/conversations", token)).required("conversations")).isEmpty();
		assertThat(phone.get("/api/v1/sync/snapshot", token).statusCode()).isEqualTo(200);
	}

	private static JsonNode json(HttpResponse<String> response) {
		return Fixtures.MAPPER.readTree(response.body());
	}

}
