package dev.soebap;

import java.math.BigDecimal;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import com.sun.net.httpserver.HttpHandler;
import com.zaxxer.hikari.HikariDataSource;
import dev.soebap.common.api.UtcTime;
import dev.soebap.common.sync.ErasureLock;
import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.support.FakeClaude;
import dev.soebap.support.Fixtures;
import dev.soebap.support.TestClient;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.assertj.core.api.Assertions.assertThat;

/** 휴대폰이 묻고, 서버가 가짜 Claude와 도구 결과를 주고받아 답하는 전체 흐름. 도구와 DB는 진짜다. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(DatabaseConfiguration.class)
@ExtendWith(OutputCaptureExtension.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class AssistantTests {

	private static final FakeClaude CLAUDE = new FakeClaude();

	private static final ZoneId ZONE = ZoneId.of("Asia/Seoul");

	private static final String PATH = "/api/v1/assistant";

	private static final String CALL_COST = "0.0059";

	@DynamicPropertySource
	static void properties(DynamicPropertyRegistry registry) {
		registry.add("soebap.assistant.base-url", CLAUDE::url);
		registry.add("soebap.assistant.api-key", () -> "test-only-key");
		registry.add("soebap.assistant.timeout", () -> "3s");
		registry.add("soebap.food-estimate.base-url", CLAUDE::url);
		registry.add("soebap.food-estimate.api-key", () -> "test-only-key");
	}

	@LocalServerPort
	int port;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	HikariDataSource dataSource;

	@Autowired
	ErasureLock erasure;

	private TestClient phone;

	private String token;

	private final String conversation = UUID.randomUUID().toString();

	@BeforeAll
	void 등록한다() {
		phone = new TestClient(port);
		token = phone.pair();
	}

	@BeforeEach
	void 비운다() {
		CLAUDE.reset();
		jdbc.sql("delete from assistant_question").update();
		jdbc.sql("delete from assistant_model_call").update();
		jdbc.sql("delete from nutrition_food_estimate").update();
		jdbc.sql("delete from nutrition_food_estimate_call").update();
	}

	@Test
	void 도구로_기록을_조회해_답한다(CapturedOutput output) {
		String id = newId();
		CLAUDE
			.thenTools(FakeClaude.toolUse("toolu_1", "get_weekly_review", "{}"),
					FakeClaude.toolUse("toolu_2", "get_meals", "{\"from\":\"2020-01-01\"}"),
					FakeClaude.toolUse("toolu_3", "delete_everything", "{}"))
			.thenText("비밀스러운 답입니다.");
		HttpResponse<String> response = ask(id, "비밀스러운 질문");
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		JsonNode question = json(response);
		assertThat(question.required("id").stringValue()).isEqualTo(id);
		assertThat(question.required("conversationId").stringValue()).isEqualTo(conversation);
		assertThat(question.required("status").stringValue()).isEqualTo("ANSWERED");
		assertThat(question.required("answer").stringValue()).isEqualTo("비밀스러운 답입니다.");
		assertThat(question.propertyNames()).as("제안이 없으면 칸도 없다")
			.containsExactlyInAnyOrder("id", "conversationId", "question", "status", "answer", "askedAt");

		assertThat(CLAUDE.keys()).containsOnly("Bearer test-only-key");
		JsonNode first = CLAUDE.requests().getFirst();
		assertThat(first.required("model").stringValue()).isEqualTo("claude-sonnet-5-6");
		assertThat(first.at("/output_config/effort").stringValue()).isEqualTo("medium");
		assertThat(first.at("/system/0/cache_control/type").stringValue()).isEqualTo("ephemeral");
		assertThat(first.at("/cache_control/type").stringValue()).isEqualTo("ephemeral");
		assertThat(first.at("/messages/0/content").stringValue()).startsWith("[오늘] " + LocalDate.now(ZONE))
			.endsWith("비밀스러운 질문");
		assertThat(first.required("tools").valueStream().map(tool -> tool.required("name").stringValue()))
			.containsExactly("get_exercise_progress", "get_meals", "get_today_nutrition", "get_weekly_review",
					"get_weight_trend", "get_workouts", "suggest_meals");
		assertThat(first.at("/tools/0/input_schema/type").stringValue()).isEqualTo("object");
		assertThat(first.at("/tools/0/input_schema/required/0").stringValue()).isEqualTo("exercise");
		assertThat(first.at("/tools/0/input_schema/properties/exercise/type").stringValue()).isEqualTo("string");
		// 이 모델이 거절하는 값
		for (String rejected : List.of("temperature", "top_p", "top_k", "thinking", "tool_choice")) {
			assertThat(first.has(rejected)).as(rejected).isFalse();
		}

		JsonNode second = CLAUDE.requests().get(1);
		assertThat(second.required("system")).isEqualTo(first.required("system"));
		assertThat(second.required("messages")).hasSize(3);
		// 생각한 내용은 받은 그대로 돌려보낸다.
		assertThat(second.at("/messages/1/content/0/signature").stringValue()).isEqualTo("test-signature");
		assertThat(second.at("/messages/1/content/1/id").stringValue()).isEqualTo("toolu_1");
		JsonNode results = second.at("/messages/2/content");
		assertThat(results.valueStream().map(result -> result.required("tool_use_id").stringValue()))
			.containsExactly("toolu_1", "toolu_2", "toolu_3");
		assertThat(results.at("/0/is_error").booleanValue()).isFalse();
		assertThat(results.at("/0/content").stringValue()).contains("previousWeek");
		assertThat(results.at("/1/is_error").booleanValue()).isTrue();
		assertThat(results.at("/1/content").stringValue()).contains("31일까지");
		assertThat(results.at("/2/is_error").booleanValue()).isTrue();

		assertThat(jdbc.sql("select outcome from assistant_model_call order by outcome").query(String.class).list())
			.containsExactly("end_turn", "tool_use");
		assertThat(output).doesNotContain("비밀스러운").doesNotContain("test-only-key");
	}

	@Test
	void 이어서_물으면_앞선_질문과_답을_함께_보낸다() {
		CLAUDE.thenTools(FakeClaude.toolUse("toolu_1", "get_weekly_review", "{}")).thenText("첫 답").thenText("둘째 답");
		ask(newId(), "첫 질문");
		CLAUDE.requests().clear();
		ask(newId(), "둘째 질문");
		JsonNode messages = CLAUDE.requests().getFirst().required("messages");
		assertThat(messages.valueStream().map(message -> message.required("role").stringValue()))
			.containsExactly("user", "assistant", "user");
		assertThat(messages.at("/0/content").stringValue()).endsWith("첫 질문");
		assertThat(messages.at("/1/content").stringValue()).isEqualTo("첫 답");
		assertThat(messages.at("/2/content").stringValue()).endsWith("둘째 질문");

		// 다른 대화에는 섞이지 않는다.
		CLAUDE.thenText("셋째 답");
		String other = UUID.randomUUID().toString();
		ask(newId(), other, "새 대화");
		assertThat(CLAUDE.requests().getLast().required("messages")).hasSize(1);

		JsonNode detail = json(phone.get(PATH + "/conversations/" + conversation, token)).required("questions");
		assertThat(detail.valueStream().map(each -> each.required("answer").stringValue())).containsExactly("첫 답",
				"둘째 답");
		JsonNode list = json(phone.get(PATH + "/conversations", token)).required("conversations");
		assertThat(list.valueStream().map(each -> each.required("title").stringValue())).containsExactly("새 대화",
				"첫 질문");
	}

	@Test
	void 앞선_질문은_열_개까지만_보낸다() {
		for (int i = 1; i <= 12; i++) {
			CLAUDE.thenText("답 " + i);
			ask(newId(), "질문 " + i);
		}
		JsonNode messages = CLAUDE.requests().getLast().required("messages");
		assertThat(messages).hasSize(21);
		assertThat(messages.at("/0/content").stringValue()).endsWith("질문 2");
		assertThat(messages.at("/19/content").stringValue()).isEqualTo("답 11");
	}

	@Test
	void 같은_id로_다시_보내면_요금_없이_저장한_답을_준다() {
		String id = newId();
		CLAUDE.thenText("답");
		HttpResponse<String> first = ask(id, "질문");
		HttpResponse<String> second = ask(id, "질문");
		assertThat(second.body()).isEqualTo(first.body());
		assertThat(CLAUDE.requests()).hasSize(1);
	}

	@Test
	void 실패한_질문은_같은_id로_다시_시도한다() {
		String id = newId();
		CLAUDE.thenError(529, "overloaded_error");
		assertThat(ask(id, "질문").statusCode()).isEqualTo(503);
		JsonNode failed = json(phone.get(PATH + "/conversations/" + conversation, token)).at("/questions/0");
		assertThat(failed.required("status").stringValue()).isEqualTo("FAILED");
		assertThat(failed.path("answer").isNull() || failed.path("answer").isMissingNode()).isTrue();

		CLAUDE.thenText("답");
		assertThat(json(ask(id, "질문")).required("answer").stringValue()).isEqualTo("답");
		// 실패한 시도는 대화의 앞부분으로 보내지 않는다.
		assertThat(CLAUDE.requests().getLast().required("messages")).hasSize(1);
	}

	@ParameterizedTest
	@CsvSource({ "401, authentication_error, 503, ASSISTANT_NOT_CONFIGURED",
			"402, billing_error, 503, ASSISTANT_NOT_CONFIGURED", "403, permission_error, 503, ASSISTANT_NOT_CONFIGURED",
			"429, rate_limit_error, 503, ASSISTANT_UNAVAILABLE", "500, api_error, 503, ASSISTANT_UNAVAILABLE",
			"529, overloaded_error, 503, ASSISTANT_UNAVAILABLE", "400, invalid_request_error, 502, ASSISTANT_FAILED" })
	void 오류를_구분한다(int status, String type, int expected, String code) {
		CLAUDE.thenError(status, type);
		assertError(ask(newId(), "질문"), expected, code);
		assertThat(CLAUDE.requests()).as("저절로 되풀이하지 않는다").hasSize(1);
		assertThat(jdbc.sql("select count(*) from assistant_model_call where cost_usd is null")
			.query(Integer.class)
			.single()).isEqualTo(1);
	}

	@ParameterizedTest
	@ValueSource(strings = { "refusal", "max_tokens", "schema_enforcement_failed", "model_context_window_exceeded" })
	void 끝까지_답하지_않으면_도구를_실행하지_않고_실패로_본다(String stopReason) {
		CLAUDE.then(FakeClaude.message(stopReason, FakeClaude.toolUse("toolu_1", "get_weekly_review", "{}")));
		assertError(ask(newId(), "질문"), 502, "ASSISTANT_FAILED");
		assertThat(CLAUDE.requests()).hasSize(1);
		assertThat(costUsd()).isEqualByComparingTo(CALL_COST);
	}

	@Test
	void 답이_비어_있으면_실패다() {
		CLAUDE.thenText(" ");
		assertError(ask(newId(), "질문"), 502, "ASSISTANT_FAILED");
	}

	@Test
	void 도구만_되풀이하면_멈춘다() {
		for (int i = 0; i < 20; i++) {
			CLAUDE.thenTools(FakeClaude.toolUse("toolu_" + i, "get_today_nutrition", "{}"));
		}
		assertError(ask(newId(), "질문"), 502, "ASSISTANT_FAILED");
		assertThat(CLAUDE.requests()).hasSize(8);
	}

	@Test
	void 여러_번_부르는_시간을_더해_제한한다() {
		HttpHandler tools = FakeClaude.message("tool_use", FakeClaude.toolUse("toolu_1", "get_weekly_review", "{}"));
		HttpHandler slow = exchange -> {
			pause(1200);
			tools.handle(exchange);
		};
		CLAUDE.then(slow).then(slow).then(slow).then(slow);
		long start = System.nanoTime();
		assertError(ask(newId(), "질문"), 504, "ASSISTANT_TIMEOUT");
		assertThat((System.nanoTime() - start) / 1e9).isBetween(2.5, 4.5);
	}

	@Test
	void 답하는_동안_DB_연결을_잡지_않고_같은_질문과_셋째_질문은_거절한다() throws Exception {
		CountDownLatch arrived = new CountDownLatch(2);
		CountDownLatch release = new CountDownLatch(1);
		AtomicInteger connections = new AtomicInteger(-1);
		HttpHandler answer = FakeClaude.message("end_turn", FakeClaude.text("답"));
		HttpHandler waiting = exchange -> {
			arrived.countDown();
			await(release);
			answer.handle(exchange);
		};
		CLAUDE.then(waiting).then(waiting);
		String id = newId();
		CompletableFuture<HttpResponse<String>> one = CompletableFuture.supplyAsync(() -> ask(id, "하나"));
		// 같은 질문은 자리가 남아 있을 때도 두 번 부르지 않는다.
		while (CLAUDE.requests().isEmpty()) {
			pause(10);
		}
		assertError(ask(id, "하나"), 409, "QUESTION_IN_PROGRESS");
		CompletableFuture<HttpResponse<String>> two = CompletableFuture.supplyAsync(() -> ask(newId(), "둘"));
		assertThat(arrived.await(3, TimeUnit.SECONDS)).isTrue();
		connections.set(dataSource.getHikariPoolMXBean().getActiveConnections());
		HttpResponse<String> three = ask(newId(), "셋");
		release.countDown();
		assertError(three, 429, "ASSISTANT_BUSY");
		assertThat(three.headers().firstValue("Retry-After")).isPresent();
		assertThat(connections).hasValue(0);
		assertThat(one.get().statusCode()).isEqualTo(200);
		assertThat(two.get().statusCode()).isEqualTo(200);
	}

	@Test
	void 답하다_서버가_꺼진_질문은_나중에_다시_시도한다() {
		String id = newId();
		insertQuestion(id, userId(), "RUNNING", Instant.now().minusSeconds(60));
		CLAUDE.thenText("답");
		assertThat(json(ask(id, "질문")).required("status").stringValue()).isEqualTo("ANSWERED");
	}

	@Test
	void 이번_달_사용량을_돌려준다() {
		CLAUDE.thenTools(FakeClaude.toolUse("toolu_1", "get_weekly_review", "{}")).thenText("답");
		ask(newId(), "질문");
		insertCall(userId(), "4", monthStart().minusSeconds(1));
		insertCall(UUID.randomUUID(), "4", Instant.now());
		JsonNode usage = json(phone.get(PATH + "/usage", token));
		assertThat(usage.required("configured").booleanValue()).isTrue();
		assertThat(usage.required("month").stringValue()).isEqualTo(LocalDate.now(ZONE).toString().substring(0, 7));
		assertThat(usage.required("questions").intValue()).isEqualTo(1);
		assertThat(usage.required("inputTokens").intValue()).isEqualTo(6200);
		assertThat(usage.required("outputTokens").intValue()).isEqualTo(600);
		assertThat(usage.required("costUsd").decimalValue()).isEqualByComparingTo("0.0118");
		assertThat(usage.required("limitUsd").decimalValue()).isEqualByComparingTo("5");
		assertThat(Instant.parse(usage.required("resetsAt").stringValue()).atZone(ZONE).toLocalDate())
			.isEqualTo(LocalDate.now(ZONE).withDayOfMonth(1).plusMonths(1));
	}

	@Test
	void 월_한도를_넘으면_부르지_않고_거절한다() {
		String answered = newId();
		CLAUDE.thenText("답");
		ask(answered, "질문");
		insertCall(userId(), "4.9941", monthStart());
		HttpResponse<String> response = ask(newId(), "질문");
		assertError(response, 429, "MONTHLY_LIMIT_REACHED");
		long retryAfter = Long.parseLong(response.headers().firstValue("Retry-After").orElseThrow());
		assertThat(Instant.now().plusSeconds(retryAfter))
			.isCloseTo(monthStart().atZone(ZONE).plusMonths(1).toInstant(), within5Seconds());
		assertThat(CLAUDE.requests()).hasSize(1);
		// 이미 받은 답은 한도와 상관없이 볼 수 있다.
		assertThat(ask(answered, "질문").statusCode()).isEqualTo(200);
	}

	@Test
	void 대화_하나만_지우고_사용량은_남긴다() {
		String kept = UUID.randomUUID().toString();
		CLAUDE.thenText("답").thenText("답").thenText("답");
		ask(newId(), "지울 질문");
		ask(newId(), "이어서 물은 질문");
		phone.postJson(PATH + "/questions", token,
				"{\"id\":\"%s\",\"conversationId\":\"%s\",\"question\":\"남길 질문\"}".formatted(newId(), kept));
		UUID other = UUID.randomUUID();
		insertQuestion(newId(), other, "ANSWERED", Instant.now());

		assertThat(phone.delete(PATH + "/conversations/" + conversation, token).statusCode()).isEqualTo(204);
		assertThat(phone.delete(PATH + "/conversations/" + conversation, token).statusCode()).isEqualTo(204);
		assertError(phone.get(PATH + "/conversations/" + conversation, token), 404, "CONVERSATION_NOT_FOUND");
		JsonNode left = json(phone.get(PATH + "/conversations", token)).required("conversations");
		assertThat(left).singleElement().satisfies(each -> assertThat(each.required("id").stringValue()).isEqualTo(kept));
		assertThat(jdbc.sql("select count(*) from assistant_question where user_id = ?")
			.param(other)
			.query(Integer.class)
			.single()).isEqualTo(1);
		assertThat(json(phone.get(PATH + "/usage", token)).required("questions").intValue()).isEqualTo(3);
		assertError(phone.delete(PATH + "/conversations/" + kept, null), 401, "UNAUTHORIZED");
	}

	@Test
	void 답하는_사이에_대화를_지우면_답도_남기지_않는다() {
		HttpHandler answer = FakeClaude.message("end_turn", FakeClaude.text("답"));
		CLAUDE.then(exchange -> {
			phone.delete(PATH + "/conversations/" + conversation, token);
			answer.handle(exchange);
		});
		assertError(ask(newId(), "질문"), 404, "CONVERSATION_NOT_FOUND");
		assertThat(jdbc.sql("select count(*) from assistant_question").query(Integer.class).single()).isZero();
	}

	@Test
	void 모두_지우는_동안_온_질문은_저장하지_않는다() {
		CompletableFuture<HttpResponse<String>>[] late = new CompletableFuture[1];
		erasure.erasing(() -> {
			late[0] = CompletableFuture.supplyAsync(() -> ask(newId(), "늦은 질문"));
			// 질문이 토큰을 확인하고 잠금 앞에서 기다릴 시간을 준다.
			assertThat(late[0].copy().completeOnTimeout(null, 700, TimeUnit.MILLISECONDS).join()).isNull();
			jdbc.sql("delete from device").update();
		});
		assertError(late[0].join(), 401, "UNAUTHORIZED");
		assertThat(jdbc.sql("select count(*) from assistant_question").query(Integer.class).single()).isZero();
		assertThat(CLAUDE.requests()).isEmpty();
		token = phone.pair();
	}

	@Test
	void 먹은_음식을_말하면_식단을_제안하고_저장하지_않는다() {
		String today = LocalDate.now(ZONE).toString();
		String id = newId();
		CLAUDE.thenTools(FakeClaude.toolUse("toolu_1", "suggest_meals", """
				{"meals":[{"date":"%s","slot":"LUNCH","foods":[{"name":"닭가슴살","grams":150,"gramsEstimated":false},
				{"name":"알 수 없는 것","grams":200,"gramsEstimated":true}]},
				{"date":"2030-01-01","foods":[{"name":"닭가슴살","grams":100,"gramsEstimated":true}]}]}""".formatted(today)
			.replace("2030-01-01", "2020-01-01"))).thenText("""
				{"foods":[{"no":1,"known":true,"abv":0,"kcal":120,"protein_g":23,"carbs_g":0,"fat_g":2.6},
				{"no":2,"known":false,"abv":0,"kcal":0,"protein_g":0,"carbs_g":0,"fat_g":0},
				{"no":3,"known":true,"abv":0,"kcal":120,"protein_g":23,"carbs_g":0,"fat_g":2.6}]}""").thenText("제안했습니다.");
		HttpResponse<String> response = ask(id, "점심에 닭가슴살 150g 먹었어");
		assertThat(json(response).required("mealSuggestions")).isEqualTo(Fixtures.MAPPER.readTree("""
				[{"date":"%s","slot":"LUNCH","foods":[
				  {"name":"닭가슴살","grams":150,"gramsEstimated":false,"kcal":180,"proteinG":34.5,"carbsG":0.0,"fatG":3.9,"statedValues":[]},
				  {"name":"알 수 없는 것","grams":200,"gramsEstimated":true,"kcal":null,"proteinG":null,"carbsG":null,"fatG":null,"statedValues":[]}]},
				 {"date":"2020-01-01","slot":null,"foods":[
				  {"name":"닭가슴살","grams":100,"gramsEstimated":true,"kcal":120,"proteinG":23.0,"carbsG":0.0,"fatG":2.6,"statedValues":[]}]}]"""
			.formatted(today)));
		assertThat(CLAUDE.requests().getLast().at("/messages/2/content/0/content").stringValue()).contains("34.5");

		assertThat(ask(id, "점심에 닭가슴살 150g 먹었어").body()).as("다시 받아도 같다").isEqualTo(response.body());
		assertThat(json(phone.get(PATH + "/conversations/" + conversation, token)).at("/questions/0/mealSuggestions"))
			.isEqualTo(json(response).required("mealSuggestions"));
		assertThat(jdbc.sql("select count(*) from nutrition_meal").query(Integer.class).single()).isZero();
	}

	@Test
	void 직접_말한_영양은_그대로_쓰고_나머지만_추정한다() {
		CLAUDE.thenTools(FakeClaude.toolUse("toolu_1", "suggest_meals", """
				{"meals":[{"date":"2020-01-01","slot":"SNACK","foods":[
				{"name":"가상의 빵","grams":100,"gramsEstimated":true,"kcal":200.4},
				{"name":"가상의 음료","grams":300,"gramsEstimated":false,"kcal":90,"proteinG":20,"carbsG":1.25,"fatG":0},
				{"name":"가상의 떡","grams":50,"gramsEstimated":true}]}]}""")).thenText("""
				{"foods":[{"no":1,"known":true,"abv":0,"kcal":300,"protein_g":9,"carbs_g":50,"fat_g":4},
				{"no":2,"known":true,"abv":0,"kcal":200,"protein_g":4,"carbs_g":44,"fat_g":1}]}""").thenText("제안했습니다.");
		assertThat(json(ask(newId(), "200kcal짜리 빵 먹었어")).at("/mealSuggestions/0/foods"))
			.isEqualTo(Fixtures.MAPPER.readTree("""
					[{"name":"가상의 빵","grams":100,"gramsEstimated":true,"kcal":200,"proteinG":9.0,"carbsG":50.0,"fatG":4.0,"statedValues":["kcal"]},
					 {"name":"가상의 음료","grams":300,"gramsEstimated":false,"kcal":90,"proteinG":20.0,"carbsG":1.3,"fatG":0.0,"statedValues":["kcal","proteinG","carbsG","fatG"]},
					 {"name":"가상의 떡","grams":50,"gramsEstimated":true,"kcal":100,"proteinG":2.0,"carbsG":22.0,"fatG":0.5,"statedValues":[]}]"""));
		assertThat(CLAUDE.requests().get(1).at("/messages/0/content").stringValue()).contains("빵", "떡").doesNotContain("음료");
	}

	@Test
	void 잘못된_제안은_이유를_알려_고치게_하고_마지막_제안만_준다() {
		String food = "{\"name\":\"가상의 죽\",\"grams\":%d,\"gramsEstimated\":true}";
		String meal = "{\"meals\":[{\"date\":\"%s\",\"slot\":%s,\"foods\":[%s]}]}";
		CLAUDE
			.thenTools(FakeClaude.toolUse("t1", "suggest_meals", "{}"),
					FakeClaude.toolUse("t2", "suggest_meals", meal.formatted("2999-01-01", "\"LUNCH\"", food.formatted(1))),
					FakeClaude.toolUse("t3", "suggest_meals", meal.formatted("어제", "\"LUNCH\"", food.formatted(1))),
					FakeClaude.toolUse("t4", "suggest_meals", meal.formatted("2020-01-01", "\"BRUNCH\"", food.formatted(1))),
					FakeClaude.toolUse("t5", "suggest_meals", meal.formatted("2020-01-01", "\"LUNCH\"", food.formatted(0))),
					FakeClaude.toolUse("t0", "suggest_meals",
							meal.formatted("2020-01-01", "\"LUNCH\"",
									"{\"name\":\"가상의 죽\",\"grams\":1,\"gramsEstimated\":true,\"fatG\":1000}")),
					FakeClaude.toolUse("t6", "suggest_meals", meal.formatted("2020-01-01", "\"LUNCH\"", "")),
					FakeClaude.toolUse("t7", "suggest_meals", meal.formatted("2020-01-01", "\"LUNCH\"",
							String.join(",", java.util.Collections.nCopies(21, food.formatted(1))))))
			.thenTools(FakeClaude.toolUse("t8", "suggest_meals", meal.formatted("2020-01-01", "null", food.formatted(300))))
			.thenError(529, "overloaded_error")
			.thenTools(FakeClaude.toolUse("t9", "suggest_meals", meal.formatted("2020-01-01", "null", food.formatted(400))))
			.thenError(529, "overloaded_error")
			.thenText("제안했습니다.");
		JsonNode question = json(ask(newId(), "죽 먹었어"));
		assertThat(CLAUDE.requests().get(1).at("/messages/2/content")).hasSize(8)
			.allSatisfy(result -> assertThat(result.required("is_error").booleanValue()).isTrue());
		// 영양을 추정하지 못해도 제안은 한다.
		JsonNode suggested = question.at("/mealSuggestions/0/foods/0");
		assertThat(question.required("mealSuggestions")).hasSize(1);
		assertThat(suggested.required("grams").intValue()).isEqualTo(400);
		assertThat(suggested.required("kcal").isNull()).isTrue();
	}

	@Test
	void 다른_사용자의_대화는_보이지도_이어지지도_않는다() {
		String theirs = newId();
		insertQuestion(theirs, UUID.randomUUID(), "ANSWERED", Instant.now());
		assertError(phone.get(PATH + "/conversations/" + conversation, token), 404, "CONVERSATION_NOT_FOUND");
		assertThat(json(phone.get(PATH + "/conversations", token)).required("conversations")).isEmpty();
		assertError(ask(theirs, "질문"), 400, "INVALID_REQUEST");
		CLAUDE.thenText("답");
		ask(newId(), "질문");
		assertThat(CLAUDE.requests().getLast().required("messages")).hasSize(1);
	}

	@Test
	void 기기_토큰과_올바른_요청만_받는다() {
		String body = body(newId(), conversation, "질문");
		assertThat(phone.postJson(PATH + "/questions", null, body).statusCode()).isEqualTo(401);
		assertThat(phone.postJson(PATH + "/questions", "wrong-token", body).statusCode()).isEqualTo(401);
		assertThat(phone.get(PATH + "/usage", null).statusCode()).isEqualTo(401);
		assertThat(phone.get(PATH + "/conversations", null).statusCode()).isEqualTo(401);
		assertError(ask(newId(), " "), 400, "INVALID_REQUEST");
		assertError(ask(newId(), "가".repeat(1001)), 400, "INVALID_REQUEST");
		assertError(phone.postJson(PATH + "/questions", token, "{\"question\":\"질문\"}"), 400, "INVALID_REQUEST");
		assertThat(CLAUDE.requests()).isEmpty();
	}

	private HttpResponse<String> ask(String id, String question) {
		return ask(id, conversation, question);
	}

	private HttpResponse<String> ask(String id, String conversationId, String question) {
		return phone.postJson(PATH + "/questions", token, body(id, conversationId, question));
	}

	private static String body(String id, String conversationId, String question) {
		return "{\"id\":\"%s\",\"conversationId\":\"%s\",\"question\":\"%s\"}".formatted(id, conversationId, question);
	}

	private static void assertError(HttpResponse<String> response, int status, String code) {
		assertThat(response.statusCode()).as(response.body()).isEqualTo(status);
		assertThat(json(response).required("code").stringValue()).isEqualTo(code);
	}

	private void insertQuestion(String id, UUID userId, String status, Instant startedAt) {
		jdbc.sql("""
				insert into assistant_question (id, user_id, conversation_id, question, status, answer, asked_at, started_at)
				values (?, ?, ?, '앞선 질문', ?, '앞선 답', ?, ?)
				""")
			.params(id, userId, conversation, status, UtcTime.toColumn(startedAt), UtcTime.toColumn(startedAt))
			.update();
	}

	private void insertCall(UUID userId, String costUsd, Instant at) {
		jdbc.sql("""
				insert into assistant_model_call (id, user_id, question_id, called_at, model, outcome, input_tokens,
					cache_write_tokens, cache_read_tokens, output_tokens, cost_usd)
				values (?, ?, ?, ?, 'claude-sonnet-5-6', 'end_turn', 1, 1, 1, 1, ?)
				""").params(newId(), userId, newId(), UtcTime.toColumn(at), new BigDecimal(costUsd)).update();
	}

	private UUID userId() {
		return jdbc.sql("select user_id from device limit 1").query(UUID.class).single();
	}

	private BigDecimal costUsd() {
		return jdbc.sql("select sum(cost_usd) from assistant_model_call").query(BigDecimal.class).single();
	}

	private static Instant monthStart() {
		return LocalDate.now(ZONE).withDayOfMonth(1).atStartOfDay(ZONE).toInstant();
	}

	private static org.assertj.core.data.TemporalUnitOffset within5Seconds() {
		return org.assertj.core.api.Assertions.within(5, ChronoUnit.SECONDS);
	}

	private static String newId() {
		return UUID.randomUUID().toString();
	}

	private static JsonNode json(HttpResponse<String> response) {
		return Fixtures.MAPPER.readTree(response.body());
	}

	private static void await(CountDownLatch latch) {
		try {
			latch.await();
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
