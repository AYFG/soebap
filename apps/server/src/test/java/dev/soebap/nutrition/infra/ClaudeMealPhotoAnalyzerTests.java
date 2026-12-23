package dev.soebap.nutrition.infra;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import dev.soebap.nutrition.application.AnalyzedFood;
import dev.soebap.nutrition.application.AnalyzedFood.Confidence;
import dev.soebap.nutrition.application.MealPhotoAnalyzer.Result;
import dev.soebap.common.claude.TokenUsage;
import dev.soebap.nutrition.application.ModelCallException;
import dev.soebap.nutrition.application.ModelCallException.Reason;
import dev.soebap.nutrition.application.PhotoAnalysisProperties;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;

/** 진짜 Claude 대신 가짜 HTTP 서버를 부른다. 보내는 모양과, 돌아올 수 있는 모든 결말을 확인한다. */
class ClaudeMealPhotoAnalyzerTests {

	private static final byte[] PHOTO = { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1, 2, 3 };

	private static final JsonMapper JSON = JsonMapper.builder().build();

	private final List<JsonNode> bodies = new CopyOnWriteArrayList<>();

	private final List<String> keys = new CopyOnWriteArrayList<>();

	private final ExecutorService executor = Executors.newCachedThreadPool();

	private final CountDownLatch finished = new CountDownLatch(1);

	private HttpServer server;

	private HttpHandler answer;

	/** 시간 초과를 보는 테스트만 줄인다. 짧으면 PC가 바쁠 때 정상 응답도 시간 초과가 된다. */
	private Duration timeout = Duration.ofSeconds(20);

	@BeforeEach
	void startServer() throws IOException {
		server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		server.setExecutor(executor);
		server.createContext("/v1/messages", exchange -> {
			bodies.add(JSON.readTree(exchange.getRequestBody().readAllBytes()));
			keys.add(exchange.getRequestHeaders().getFirst("Authorization"));
			answer.handle(exchange);
		});
		server.start();
	}

	@AfterEach
	void stopServer() {
		finished.countDown();
		server.stop(0);
		executor.shutdownNow();
	}

	@Test
	void 정한_모양으로_보내고_음식을_읽는다() {
		answer = message("end_turn", """
				{"foods":[
				  {"name":" 가상의 밥 ","amount":"1공기","kcal":300,"protein_g":5.55,"carbs_g":65,"fat_g":0.44,"confidence":"HIGH"},
				  {"name":"가상의 국","amount":"1그릇","kcal":120,"protein_g":8,"carbs_g":4.25,"fat_g":0,"confidence":"low"}]}""");
		Result result = analyze();
		assertThat(result.usage()).isEqualTo(new TokenUsage(2400, 0, 0, 180));
		assertThat(result.foods()).containsExactly(
				new AnalyzedFood("가상의 밥", "1공기", 300, new BigDecimal("5.6"), new BigDecimal("65.0"),
						new BigDecimal("0.4"), Confidence.HIGH),
				new AnalyzedFood("가상의 국", "1그릇", 120, new BigDecimal("8.0"), new BigDecimal("4.3"),
						new BigDecimal("0.0"), Confidence.LOW));

		assertThat(keys).containsExactly("Bearer test-only-key");
		JsonNode body = bodies.getFirst();
		assertThat(body.get("model").stringValue()).isEqualTo("claude-opus-5-6");
		JsonNode content = body.at("/messages/0/content");
		assertThat(content.at("/0/type").stringValue()).isEqualTo("image");
		assertThat(content.at("/0/source/type").stringValue()).isEqualTo("base64");
		assertThat(content.at("/0/source/media_type").stringValue()).isEqualTo("image/jpeg");
		assertThat(content.at("/0/source/data").stringValue()).isEqualTo(Base64.getEncoder().encodeToString(PHOTO));
		assertThat(content.at("/1/type").stringValue()).isEqualTo("text");
		assertThat(body.at("/output_config/effort").stringValue()).isEqualTo("low");
		assertThat(body.at("/output_config/format/type").stringValue()).isEqualTo("json_schema");
		JsonNode schema = body.at("/output_config/format/schema");
		assertThat(schema.at("/additionalProperties").booleanValue()).isFalse();
		assertThat(schema.at("/properties/foods/items/required")).hasSize(7);
		// 이 모델이 거절하는 값
		for (String rejected : List.of("temperature", "top_p", "top_k", "thinking", "tool_choice")) {
			assertThat(body.has(rejected)).as(rejected).isFalse();
		}
	}

	@Test
	void 음식이_없으면_비어_있다() {
		answer = message("end_turn", "{\"foods\":[]}");
		assertThat(analyze().foods()).isEmpty();
	}

	@ParameterizedTest
	@ValueSource(strings = { "refusal", "max_tokens", "schema_enforcement_failed", "처음 보는 값" })
	void 끝까지_답하지_않으면_내용이_그럴듯해도_실패다(String stopReason) {
		answer = message(stopReason, "{\"foods\":[]}");
		ModelCallException failure = failure();
		assertThat(failure.reason()).isEqualTo(Reason.FAILED);
		assertThat(failure.usage()).isEqualTo(new TokenUsage(2400, 0, 0, 180));
	}

	@ParameterizedTest
	@ValueSource(strings = { "", "사진에 비밀 음식이 있습니다", "{}", "{\"foods\":[null]}",
			"{\"foods\":[{\"name\":\"비밀 음식\",\"amount\":\"1개\",\"kcal\":\"많음\",\"protein_g\":1,\"carbs_g\":1,\"fat_g\":1,\"confidence\":\"HIGH\"}]}",
			"{\"foods\":[{\"name\":\"비밀 음식\",\"amount\":\"1개\",\"kcal\":1,\"protein_g\":1,\"carbs_g\":1,\"fat_g\":1,\"confidence\":\"비밀\"}]}",
			"{\"foods\":[{\"name\":\"비밀 음식\",\"amount\":\"1개\",\"kcal\":1,\"protein_g\":1,\"fat_g\":1,\"confidence\":\"HIGH\"}]}" })
	void 형식이_다르면_실패하고_내용은_메시지에_남기지_않는다(String text) {
		answer = message("end_turn", text);
		ModelCallException failure = failure();
		assertThat(failure.reason()).isEqualTo(Reason.FAILED);
		assertThat(failure.usage()).isNotNull();
		assertThat(failure).hasMessageNotContaining("비밀").hasNoCause();
	}

	@ParameterizedTest
	@CsvSource({ "400, FAILED", "413, FAILED", "401, UNAVAILABLE", "403, UNAVAILABLE", "404, UNAVAILABLE",
			"429, UNAVAILABLE", "500, UNAVAILABLE", "529, UNAVAILABLE" })
	void 오류_상태를_구분하고_스스로_다시_시도하지_않는다(int status, Reason reason) {
		answer = exchange -> respond(exchange, status,
				"{\"type\":\"error\",\"error\":{\"type\":\"api_error\",\"message\":\"비밀\"}}");
		ModelCallException failure = failure();
		assertThat(failure.reason()).isEqualTo(reason);
		assertThat(failure).hasMessageContaining("HTTP " + status).hasMessageNotContaining("비밀");
		assertThat(bodies).hasSize(1);
	}

	@Test
	void 답이_늦으면_시간_초과다() {
		answer = exchange -> await();
		timeout = Duration.ofSeconds(1);
		assertThat(failure().reason()).isEqualTo(Reason.TIMED_OUT);
		assertThat(bodies).hasSize(1);
	}

	@Test
	void 조금씩_계속_보내와도_전체_시간으로_끊는다() {
		answer = exchange -> {
			exchange.sendResponseHeaders(200, 0);
			for (int i = 0; i < 100 && finished.getCount() > 0; i++) {
				exchange.getResponseBody().write(' ');
				exchange.getResponseBody().flush();
				pause(50);
			}
		};
		// 끊지 않으면 5초 뒤 빈 본문을 다 받아 형식 오류(FAILED)가 된다. 걸린 시간은 PC가 바쁘면 늘어나므로 재지 않는다.
		timeout = Duration.ofSeconds(1);
		assertThat(failure().reason()).isEqualTo(Reason.TIMED_OUT);
	}

	@Test
	void 연결하지_못하면_나중에_다시_할_수_있다() {
		server.stop(0);
		assertThat(failure().reason()).isEqualTo(Reason.UNAVAILABLE);
	}

	@Test
	void 키가_없으면_부르지_않는다() {
		ModelCallException failure = catchThrowableOfType(ModelCallException.class,
				() -> analyzer("").analyze(PHOTO));
		assertThat(failure.reason()).isEqualTo(Reason.UNAVAILABLE);
		assertThat(bodies).isEmpty();
	}

	private Result analyze() {
		return analyzer("test-only-key").analyze(PHOTO);
	}

	private ModelCallException failure() {
		return catchThrowableOfType(ModelCallException.class, this::analyze);
	}

	private ClaudeMealPhotoAnalyzer analyzer(String key) {
		URI url = URI.create("http://127.0.0.1:" + server.getAddress().getPort());
		return new ClaudeMealPhotoAnalyzer(
				new PhotoAnalysisProperties(key, url, "claude-opus-5-6", 10, 2, timeout), JSON);
	}

	/** 생각한 내용이 먼저 오고 답이 뒤에 오는 응답 */
	private static HttpHandler message(String stopReason, String text) {
		String body = """
				{"id":"msg_test","type":"message","role":"assistant","model":"claude-opus-5-6",
				 "content":[{"type":"thinking","thinking":"","signature":"test"},{"type":"text","text":%s}],
				 "stop_reason":"%s","stop_sequence":null,"usage":{"input_tokens":2400,"output_tokens":180}}"""
			.formatted(JSON.writeValueAsString(text), stopReason);
		return exchange -> respond(exchange, 200, body);
	}

	private static void respond(HttpExchange exchange, int status, String body) throws IOException {
		byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
		exchange.getResponseHeaders().add("Content-Type", "application/json");
		exchange.sendResponseHeaders(status, bytes.length);
		exchange.getResponseBody().write(bytes);
		exchange.close();
	}

	private void await() {
		try {
			finished.await();
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
		}
	}

	private static void pause(long millis) {
		try {
			Thread.sleep(millis);
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
		}
	}

}
