package dev.soebap;

import java.net.http.HttpResponse;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import com.zaxxer.hikari.HikariDataSource;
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

/** 휴대폰이 음식 이름과 중량을 보내고 영양을 받는 흐름. Claude만 가짜다. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(DatabaseConfiguration.class)
@ExtendWith(OutputCaptureExtension.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class FoodEstimateTests {

	private static final FakeClaude CLAUDE = new FakeClaude();

	private static final ZoneId ZONE = ZoneId.of("Asia/Seoul");

	private static final String PATH = "/api/v1/food-estimates";

	private static final String CHICKEN = food(1, true, "165", "31", "0", "3.6");

	@DynamicPropertySource
	static void properties(DynamicPropertyRegistry registry) {
		registry.add("soebap.food-estimate.base-url", CLAUDE::url);
		registry.add("soebap.food-estimate.api-key", () -> "test-only-key");
		// 짧으면 PC가 바쁠 때 정상 응답도 시간 초과가 된다. 늦는 응답을 보는 테스트 하나가 이만큼 기다린다.
		registry.add("soebap.food-estimate.timeout", () -> "10s");
		registry.add("soebap.food-estimate.daily-limit", () -> "3");
	}

	@LocalServerPort
	int port;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	HikariDataSource dataSource;

	private TestClient phone;

	private String token;

	@BeforeAll
	void 등록한다() {
		phone = new TestClient(port);
		token = phone.pair();
	}

	@BeforeEach
	void 비운다() {
		CLAUDE.reset();
		jdbc.sql("delete from nutrition_food_estimate").update();
		jdbc.sql("delete from nutrition_food_estimate_call").update();
	}

	@Test
	void 중량에_맞춘_값과_추정값이라는_표시를_준다(CapturedOutput output) {
		CLAUDE.thenText(foods(CHICKEN, food(2, false, "0", "0", "0", "0")));
		HttpResponse<String> response = post("""
				{"foods":[{"name":"가상의 닭가슴살","grams":150},{"name":"가상의 돌","grams":10}]}""");
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		// 165×1.5 = 247.5
		assertThat(json(response)).isEqualTo(Fixtures.MAPPER.readTree("""
				{"estimated":true,"foods":[
				  {"name":"가상의 닭가슴살","grams":150,"understoodAs":null,"gramsEstimated":false,"kcal":248,"proteinG":46.5,"carbsG":0.0,"fatG":5.4},
				  {"name":"가상의 돌","grams":10,"understoodAs":null,"gramsEstimated":false,"kcal":null,"proteinG":null,"carbsG":null,"fatG":null}]}"""));

		assertThat(CLAUDE.keys()).containsExactly("Bearer test-only-key");
		JsonNode request = CLAUDE.requests().getFirst();
		assertThat(request.required("model").stringValue()).isEqualTo("claude-haiku-5-5");
		assertThat(request.at("/output_config/effort").stringValue()).isEqualTo("low");
		assertThat(request.at("/output_config/format/type").stringValue()).isEqualTo("json_schema");
		assertThat(request.at("/output_config/format/schema/properties/foods/items/required")).hasSize(8);
		assertThat(Fixtures.MAPPER.readTree(request.at("/messages/0/content").stringValue()))
			.isEqualTo(Fixtures.MAPPER.readTree("""
					[{"no":1,"name":"가상의 닭가슴살","grams":150},{"no":2,"name":"가상의 돌","grams":10}]"""));
		// 이 모델이 거절하는 값
		for (String rejected : List.of("temperature", "top_p", "top_k")) {
			assertThat(request.has(rejected)).as(rejected).isFalse();
		}
		assertThat(output).doesNotContain("닭가슴살");
	}

	@Test
	void 같은_음식과_중량은_다시_묻지_않는다() {
		CLAUDE.thenText(foods(CHICKEN));
		JsonNode first = json(post(one("닭 가슴살", 150)));
		assertThat(json(post(one("닭 가슴살", 150))).required("foods")).isEqualTo(first.required("foods"));
		// 앞뒤 공백과 띄어쓰기 수만 다르다. 이름은 보낸 그대로 돌려준다.
		JsonNode spaced = json(post(one(" 닭  가슴살 ", 150))).at("/foods/0");
		assertThat(spaced.required("name").stringValue()).isEqualTo(" 닭  가슴살 ");
		assertThat(spaced.required("kcal").intValue()).isEqualTo(248);
		assertThat(CLAUDE.requests()).hasSize(1);

		// 새것만 모아 한 번에 묻고, 같은 요청 안에서 겹치는 것도 한 번만 묻는다.
		CLAUDE.thenText(foods(CHICKEN));
		JsonNode mixed = json(post("""
				{"foods":[{"name":"닭 가슴살","grams":150},{"name":"닭 가슴살","grams":200},{"name":"닭 가슴살","grams":200}]}"""));
		assertThat(mixed.required("foods").valueStream().map(food -> food.required("kcal").intValue()))
			.containsExactly(248, 330, 330);
		assertThat(Fixtures.MAPPER.readTree(CLAUDE.requests().get(1).at("/messages/0/content").stringValue())).hasSize(1);
	}

	@Test
	void 중량을_빼면_1인분을_짐작하고_저장해_둔_값을_다시_준다() {
		CLAUDE.thenText(foods(portion(1, true, 120), portion(2, false, 0)));
		String body = """
				{"foods":[{"name":"가상의 계란 2개"},{"name":"가상의 돌"}]}""";
		HttpResponse<String> response = post(body);
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		// 받은 값이 1인분 전체의 것이라 그대로 준다.
		assertThat(json(response)).isEqualTo(Fixtures.MAPPER.readTree("""
				{"estimated":true,"foods":[
				  {"name":"가상의 계란 2개","grams":120,"understoodAs":null,"gramsEstimated":true,"kcal":150,"proteinG":13.0,"carbsG":1.0,"fatG":10.0},
				  {"name":"가상의 돌","grams":null,"understoodAs":null,"gramsEstimated":false,"kcal":null,"proteinG":null,"carbsG":null,"fatG":null}
				]}"""));
		JsonNode request = CLAUDE.requests().getFirst();
		assertThat(request.at("/output_config/format/schema/properties/foods/items/required")).hasSize(9);
		assertThat(Fixtures.MAPPER.readTree(request.at("/messages/0/content").stringValue()))
			.isEqualTo(Fixtures.MAPPER.readTree("""
					[{"no":1,"name":"가상의 계란 2개"},{"no":2,"name":"가상의 돌"}]"""));

		assertThat(json(post(body))).isEqualTo(json(response));
		assertThat(CLAUDE.requests()).hasSize(1);
	}

	@Test
	void 중량이_있는_음식과_없는_음식은_따로_물어_보낸_순서로_합친다() {
		thenByKind(foods(portion(1, true, 120), portion(2, true, 200)), foods(CHICKEN));
		JsonNode foods = json(post("""
				{"foods":[{"name":"가상의 계란"},{"name":"가상의 닭가슴살","grams":200},{"name":"가상의 빵"}]}"""))
			.required("foods");
		assertThat(foods.valueStream().map(food -> food.required("grams").intValue())).containsExactly(120, 200, 200);
		assertThat(foods.valueStream().map(food -> food.required("kcal").intValue())).containsExactly(150, 330, 150);
		assertThat(CLAUDE.requests()).hasSize(2);
		assertThat(jdbc.sql("select output_tokens from nutrition_food_estimate_call").query(Long.class).single())
			.isEqualTo(600);
	}

	@Test
	void 따로_물은_것_중_하나라도_실패하면_저장하지_않고_쓴_토큰은_모두_남긴다() {
		thenByKind("형식이 아님", foods(CHICKEN));
		assertError(post("{\"foods\":[{\"name\":\"가상의 계란\"},{\"name\":\"음식\",\"grams\":200}]}"), 502,
				"ESTIMATE_FAILED");
		assertThat(jdbc.sql("select count(*) from nutrition_food_estimate").query(Integer.class).single()).isZero();
		assertThat(jdbc.sql("select output_tokens from nutrition_food_estimate_call").query(Long.class).single())
			.isEqualTo(600);
	}

	@Test
	void 열량이_없는_것은_0으로_두고_음식인데_0이면_실패로_본다() {
		String water = food(1, true, "0", "0", "0", "0");
		CLAUDE.thenText(foods(water.replace("\"food\"", "\"no_calorie\"")));
		assertThat(json(post(one("가상의 물", 200))).at("/foods/0/kcal").intValue()).isZero();
		CLAUDE.thenText(foods(water));
		assertError(post(one("가상의 라면", 120)), 502, "ESTIMATE_FAILED");
	}

	@Test
	void 다르게_알아들은_이름을_알리고_저장해_둔_값에도_준다() {
		CLAUDE.thenText(foods(understood(1, true, "가상의 닭가슴살"), understood(2, true, "가상의 김치 찌개"), understood(3, true, ""),
				understood(4, true, "가".repeat(101)), understood(5, false, "가상의 회")));
		String body = """
				{"foods":[{"name":"가상의 닭가슴쌀","grams":100},{"name":"가상의 김치찌개","grams":100},
				{"name":"가상의 밥","grams":100},{"name":"가상의 빵","grams":100},{"name":"가상의 회의","grams":100}]}""";
		for (int i = 0; i < 2; i++) {
			assertThat(json(post(body)).required("foods")
				.valueStream()
				.map(food -> food.required("understoodAs").isNull() ? "-" : food.required("understoodAs").stringValue()))
				.containsExactly("가상의 닭가슴살", "-", "-", "-", "-");
		}
		assertThat(CLAUDE.requests()).hasSize(1);
	}

	@Test
	void 다시_계산하면_새로_추정한_값으로_바꾸고_실패하면_그대로_둔다() {
		String refresh = "{\"foods\":[{\"name\":\"음식\",\"grams\":100,\"refresh\":true}]}";
		CLAUDE.thenText(foods(CHICKEN));
		assertThat(json(post(one("음식", 100))).at("/foods/0/kcal").intValue()).isEqualTo(165);

		CLAUDE.thenText(foods(food(1, true, "200", "31", "0", "3.6")));
		assertThat(json(post(refresh)).at("/foods/0/kcal").intValue()).isEqualTo(200);
		assertThat(json(post(one("음식", 100))).at("/foods/0/kcal").intValue()).isEqualTo(200);
		assertThat(CLAUDE.requests()).hasSize(2);

		CLAUDE.thenText("형식이 아님");
		assertError(post(refresh), 502, "ESTIMATE_FAILED");
		assertThat(json(post(one("음식", 100))).at("/foods/0/kcal").intValue()).isEqualTo(200);
		// 하루 횟수(3)를 다 썼다.
		assertError(post(refresh), 429, "DAILY_LIMIT_REACHED");
		assertThat(json(post(one("음식", 100).replace("}]", ",\"refresh\":false}]"))).at("/foods/0/kcal").intValue())
			.isEqualTo(200);
	}

	@ParameterizedTest
	@ValueSource(ints = { 0, -1, 10_000 })
	void 짐작한_중량이_이상하면_실패로_보고_저장하지_않는다(int grams) {
		CLAUDE.thenText(foods(portion(1, true, grams)));
		assertError(post("{\"foods\":[{\"name\":\"음식\"}]}"), 502, "ESTIMATE_FAILED");
		assertThat(jdbc.sql("select count(*) from nutrition_food_estimate").query(Integer.class).single()).isZero();
	}

	@Test
	void 짐작한_1인분이_저장할_수_없을_만큼_크면_중량도_비운다() {
		CLAUDE.thenText("""
				{"foods":[{"no":1,"kind":"food","basis_g":9999,"abv":0,"kcal":89000,"protein_g":0,"carbs_g":0,"fat_g":9900}]}""");
		JsonNode food = json(post("{\"foods\":[{\"name\":\"가상의 기름\"}]}")).at("/foods/0");
		assertThat(food.required("grams").isNull()).isTrue();
		assertThat(food.required("gramsEstimated").booleanValue()).isFalse();
		assertThat(food.required("kcal").isNull()).isTrue();
	}

	@Test
	void 술의_칼로리는_도수로_계산한다() {
		CLAUDE.thenText("""
				{"foods":[{"no":1,"kind":"food","abv":16,"kcal":231,"protein_g":0,"carbs_g":0,"fat_g":0},
				{"no":2,"kind":"food","abv":4.5,"kcal":100,"protein_g":0.5,"carbs_g":3.5,"fat_g":0}]}""");
		JsonNode foods = json(post("""
				{"foods":[{"name":"가상의 소주","grams":360},{"name":"가상의 맥주","grams":500}]}""")).required("foods");
		// 16×5.6×3.6 = 322.56, (4.5×5.6 + 4×4)×5 = 206
		assertThat(foods.valueStream().map(food -> food.required("kcal").intValue())).containsExactly(323, 206);

		CLAUDE.thenText("""
				{"foods":[{"no":1,"kind":"food","abv":101,"kcal":1,"protein_g":0,"carbs_g":0,"fat_g":0}]}""");
		assertThat(post(one("가상의 술", 100)).statusCode()).isEqualTo(502);
	}

	@Test
	void 알_수_없는_이름도_기억하고_모델을_바꾸면_새로_묻는다() {
		CLAUDE.thenText(foods(food(1, false, "0", "0", "0", "0")));
		post(one("가상의 돌", 10));
		assertThat(json(post(one("가상의 돌", 10))).at("/foods/0/kcal").isNull()).isTrue();
		assertThat(CLAUDE.requests()).hasSize(1);

		jdbc.sql("update nutrition_food_estimate set model = 'claude-old'").update();
		CLAUDE.thenText(foods(CHICKEN));
		assertThat(json(post(one("가상의 돌", 10))).at("/foods/0/kcal").intValue()).isEqualTo(17);
	}

	@Test
	void 앱이_저장할_수_없을_만큼_크면_비운다() {
		CLAUDE.thenText(foods(food(1, true, "900", "0", "0", "100")));
		assertThat(json(post(one("가상의 기름", 9999))).at("/foods/0/kcal").isNull()).isTrue();
	}

	@Test
	void 하루_횟수를_넘으면_거절하지만_저장한_값은_준다() {
		for (int i = 1; i <= 3; i++) {
			CLAUDE.thenText(foods(CHICKEN));
			assertThat(post(one("음식", i)).statusCode()).isEqualTo(200);
		}
		HttpResponse<String> response = post(one("음식", 4));
		assertError(response, 429, "DAILY_LIMIT_REACHED");
		assertThat(Long.parseLong(response.headers().firstValue("Retry-After").orElseThrow())).isBetween(1L, 86_401L);
		assertThat(post(one("음식", 3)).statusCode()).isEqualTo(200);
		assertThat(CLAUDE.requests()).hasSize(3);

		// 어제 쓴 것은 세지 않는다.
		jdbc.sql("update nutrition_food_estimate_call set date = date - interval 1 day").update();
		CLAUDE.thenText(foods(CHICKEN));
		assertThat(post(one("음식", 4)).statusCode()).isEqualTo(200);
	}

	@Test
	void 사용량은_묻고_답하기와_따로_더해_함께_보여_준다() {
		CLAUDE.thenText(foods(CHICKEN)).thenText("형식이 아님");
		post(one("음식", 1));
		post(one("음식", 2));
		post(one("음식", 1));
		jdbc.sql("""
				insert into nutrition_food_estimate_call
				select uuid(), user_id, :before, requested_at, model, status, input_tokens, output_tokens, 9
				from nutrition_food_estimate_call limit 1
				""").param("before", LocalDate.now(ZONE).withDayOfMonth(1).minusDays(1)).update();

		JsonNode usage = json(phone.get("/api/v1/assistant/usage", token));
		assertThat(usage.required("costUsd").decimalValue()).isZero();
		JsonNode estimates = usage.required("foodEstimates");
		assertThat(estimates.required("calls").intValue()).isEqualTo(2);
		assertThat(estimates.required("callsToday").intValue()).isEqualTo(2);
		assertThat(estimates.required("dailyLimit").intValue()).isEqualTo(3);
		assertThat(estimates.required("inputTokens").intValue()).isEqualTo(6200);
		assertThat(estimates.required("outputTokens").intValue()).isEqualTo(600);
		// 한 번에 100×0.1 + 1000×0.125 + 2000×0.01 + 300×0.5 = 305
		assertThat(estimates.required("costUsd").decimalValue()).isEqualByComparingTo("0.00061");
	}

	@ParameterizedTest
	@ValueSource(strings = { "", "비밀 음식", "{}", "{\"foods\":[]}", "{\"foods\":[null]}",
			"{\"foods\":[{\"no\":2,\"kind\":\"food\",\"abv\":0,\"kcal\":1,\"protein_g\":1,\"carbs_g\":1,\"fat_g\":1}]}",
			"{\"foods\":[{\"no\":1,\"kind\":\"food\",\"abv\":0,\"kcal\":901,\"protein_g\":1,\"carbs_g\":1,\"fat_g\":1}]}",
			"{\"foods\":[{\"no\":1,\"kind\":\"food\",\"abv\":0,\"kcal\":-1,\"protein_g\":1,\"carbs_g\":1,\"fat_g\":1}]}",
			"{\"foods\":[{\"no\":1,\"kind\":\"food\",\"abv\":0,\"kcal\":400,\"protein_g\":50,\"carbs_g\":50,\"fat_g\":50}]}",
			"{\"foods\":[{\"no\":1,\"kind\":\"food\",\"abv\":0,\"kcal\":400,\"protein_g\":null,\"carbs_g\":1,\"fat_g\":1}]}" })
	void 답이_이상하면_실패로_보고_저장하지_않는다(String answer) {
		CLAUDE.thenText(answer);
		assertError(post(one("비밀 음식", 100)), 502, "ESTIMATE_FAILED");
		assertThat(jdbc.sql("select count(*) from nutrition_food_estimate").query(Integer.class).single()).isZero();
		assertThat(jdbc.sql("select status, output_tokens from nutrition_food_estimate_call").query().singleRow())
			.containsEntry("status", "FAILED")
			.containsEntry("output_tokens", 300L);
	}

	@ParameterizedTest
	@CsvSource({ "400, 502, ESTIMATE_FAILED, 1", "401, 503, ESTIMATE_UNAVAILABLE, 0",
			"429, 503, ESTIMATE_UNAVAILABLE, 0", "529, 503, ESTIMATE_UNAVAILABLE, 0" })
	void 오류를_구분하고_시작하지_못한_것은_횟수에서_뺀다(int claude, int status, String code, int counted) {
		CLAUDE.thenError(claude, "api_error");
		assertError(post(one("음식", 100)), status, code);
		assertThat(CLAUDE.requests()).hasSize(1);
		assertThat(json(phone.get("/api/v1/assistant/usage", token)).at("/foodEstimates/callsToday").intValue())
			.isEqualTo(counted);
	}

	@Test
	void 거절하거나_늦으면_알린다() {
		CLAUDE.then(FakeClaude.message("refusal", FakeClaude.text(foods(CHICKEN))));
		assertError(post(one("음식", 100)), 502, "ESTIMATE_FAILED");

		CountDownLatch release = new CountDownLatch(1);
		CLAUDE.then(exchange -> await(release));
		assertError(post(one("음식", 100)), 504, "ESTIMATE_TIMEOUT");
		release.countDown();
	}

	@Test
	void 동시에_두_번까지만_묻고_그동안_DB_연결을_잡지_않는다() throws Exception {
		CountDownLatch started = new CountDownLatch(2);
		CountDownLatch release = new CountDownLatch(1);
		for (int i = 0; i < 2; i++) {
			CLAUDE.then(exchange -> {
				started.countDown();
				await(release);
				FakeClaude.message("end_turn", FakeClaude.text(foods(CHICKEN))).handle(exchange);
			});
		}
		var first = CompletableFuture.supplyAsync(() -> post(one("음식", 1)));
		var second = CompletableFuture.supplyAsync(() -> post(one("음식", 2)));
		try {
			assertThat(started.await(20, TimeUnit.SECONDS)).isTrue();
			assertThat(dataSource.getHikariPoolMXBean().getActiveConnections()).isZero();
			HttpResponse<String> third = post(one("음식", 3));
			assertError(third, 429, "ESTIMATE_BUSY");
			assertThat(third.headers().firstValue("Retry-After")).isPresent();
		}
		finally {
			release.countDown();
		}
		assertThat(first.get().statusCode()).isEqualTo(200);
		assertThat(second.get().statusCode()).isEqualTo(200);
	}

	@Test
	void 잘못된_요청은_묻지_않는다() {
		String tooMany = IntStream.rangeClosed(1, 21)
			.mapToObj("{\"name\":\"음식\",\"grams\":%d}"::formatted)
			.collect(Collectors.joining(",", "{\"foods\":[", "]}"));
		for (String wrong : List.of("{}", "{\"foods\":[]}", "{\"foods\":[null]}", tooMany, one(" ", 100),
				one("가".repeat(101), 100), one("음식", 0), one("음식", 10_000), "{\"foods\":[{\"grams\":100}]}")) {
			assertError(post(wrong), 400, "INVALID_REQUEST");
		}
		assertThat(phone.postJson(PATH, null, one("음식", 100)).statusCode()).isEqualTo(401);
		assertThat(CLAUDE.requests()).isEmpty();
	}

	/** 두 요청이 동시에 와서 어느 것이 먼저인지 알 수 없다. 중량이 있는지 보고 답하고, 동시에 온 것인지도 확인한다. */
	private static void thenByKind(String serving, String weighed) {
		CountDownLatch both = new CountDownLatch(2);
		for (int i = 0; i < 2; i++) {
			CLAUDE.then(exchange -> {
				both.countDown();
				await(both);
				String asked = Fixtures.MAPPER.readTree(exchange.getRequestBody().readAllBytes())
					.at("/messages/0/content")
					.stringValue();
				FakeClaude.message("end_turn", FakeClaude.text(asked.contains("grams") ? weighed : serving)).handle(exchange);
			});
		}
	}

	private HttpResponse<String> post(String body) {
		return phone.postJson(PATH, token, body);
	}

	private static String one(String name, int grams) {
		return "{\"foods\":[{\"name\":\"%s\",\"grams\":%d}]}".formatted(name, grams);
	}

	private static String foods(String... foods) {
		return "{\"foods\":[" + String.join(",", foods) + "]}";
	}

	/** 100g의 값 */
	private static String food(int no, boolean known, String kcal, String protein, String carbs, String fat) {
		return "{\"no\":%d,\"kind\":\"%s\",\"abv\":0,\"kcal\":%s,\"protein_g\":%s,\"carbs_g\":%s,\"fat_g\":%s}".formatted(no,
				known ? "food" : "unknown", kcal, protein, carbs, fat);
	}

	private static String understood(int no, boolean known, String name) {
		return food(no, known, "150", "13", "1", "10").replace("\"abv\"", "\"understood_as\":\"" + name + "\",\"abv\"");
	}

	/** 중량 없이 물은 음식의 답. 값은 100g이 아니라 그 중량 전체의 것이다. */
	private static String portion(int no, boolean known, int grams) {
		return "{\"no\":%d,\"kind\":\"%s\",\"basis_g\":%d,\"abv\":0,\"kcal\":150,\"protein_g\":13,\"carbs_g\":1,\"fat_g\":10}"
			.formatted(no, known ? "food" : "unknown", grams);
	}

	private static void await(CountDownLatch latch) {
		try {
			latch.await(20, TimeUnit.SECONDS);
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
		}
	}

	private static JsonNode json(HttpResponse<String> response) {
		return Fixtures.MAPPER.readTree(response.body());
	}

	private static void assertError(HttpResponse<String> response, int status, String code) {
		assertThat(response.statusCode()).as(response.body()).isEqualTo(status);
		assertThat(json(response).required("code").stringValue()).isEqualTo(code);
	}

}
