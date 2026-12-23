package dev.soebap;

import java.math.BigDecimal;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import com.zaxxer.hikari.HikariDataSource;
import dev.soebap.nutrition.application.AnalyzedFood;
import dev.soebap.nutrition.application.AnalyzedFood.Confidence;
import dev.soebap.nutrition.application.MealPhotoAnalyzer;
import dev.soebap.nutrition.application.MealPhotoAnalyzer.Result;
import dev.soebap.common.claude.TokenUsage;
import dev.soebap.nutrition.application.ModelCallException;
import dev.soebap.nutrition.application.ModelCallException.Reason;
import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.support.TestClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.willReturn;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

/** 휴대폰이 사진을 올리는 흐름. 분석은 가짜 구현이 대신한다. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(DatabaseConfiguration.class)
@ExtendWith(OutputCaptureExtension.class)
class MealAnalysisTests {

	private static final String PATH = "/api/v1/meal-analyses";

	private static final byte[] PHOTO = { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1, 2, 3 };

	private static final Result FOUND = result("가상의 밥", 300);

	@LocalServerPort
	int port;

	@Autowired
	JsonMapper json;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	HikariDataSource dataSource;

	@MockitoBean
	MealPhotoAnalyzer analyzer;

	private TestClient phone;

	private String token;

	@BeforeEach
	void setUp() {
		jdbc.sql("delete from nutrition_photo_analysis").update();
		TestClient browser = new TestClient(port);
		browser.login("tester", "test-only-long-password");
		phone = new TestClient(port);
		token = json.readTree(phone
			.postJson("/api/v1/devices/pair", null,
					"{\"code\":\"%s\",\"deviceName\":\"시험용\"}".formatted(browser.issuePairingCode()))
			.body()).get("deviceToken").stringValue();
	}

	@Test
	void 결과를_돌려주고_사용량만_남긴다(CapturedOutput output) {
		given(analyzer.analyze(any())).willReturn(FOUND);
		int items = mealItems();
		HttpResponse<String> response = post(PHOTO);
		assertThat(response.statusCode()).isEqualTo(200);
		assertThat(json.readTree(response.body())).isEqualTo(json.readTree("""
				{"foods":[{"name":"가상의 밥","amount":"1공기","kcal":300,"proteinG":5.5,"carbsG":65.0,"fatG":0.5,"confidence":"HIGH"}]}"""));
		verify(analyzer).analyze(PHOTO);

		assertThat(jdbc.sql("select status, model, input_tokens, output_tokens from nutrition_photo_analysis")
			.query()
			.singleRow()).containsEntry("status", "SUCCEEDED")
			.containsEntry("model", "claude-opus-5-6")
			.containsEntry("input_tokens", 2400L)
			.containsEntry("output_tokens", 180L);
		assertThat(mealItems()).isEqualTo(items);
		assertThat(output).doesNotContain("가상의 밥");
	}

	@Test
	void 분석하는_동안_DB_연결을_잡지_않는다() {
		given(analyzer.analyze(any())).willAnswer(call -> {
			assertThat(dataSource.getHikariPoolMXBean().getActiveConnections()).isZero();
			return FOUND;
		});
		assertThat(post(PHOTO).statusCode()).isEqualTo(200);
	}

	@Test
	void 하루_횟수를_넘으면_자정까지_기다리게_한다() {
		given(analyzer.analyze(any())).willReturn(FOUND);
		for (int i = 0; i < 10; i++) {
			assertThat(post(PHOTO).statusCode()).isEqualTo(200);
		}
		HttpResponse<String> response = post(PHOTO);
		assertProblem(response, 429, "DAILY_LIMIT_REACHED");
		assertThat(Long.parseLong(response.headers().firstValue("Retry-After").orElseThrow())).isBetween(1L, 86_401L);

		// 어제 쓴 것은 세지 않는다.
		jdbc.sql("update nutrition_photo_analysis set date = date - interval 1 day").update();
		assertThat(post(PHOTO).statusCode()).isEqualTo(200);
	}

	@ParameterizedTest
	@CsvSource({ "FAILED, 502, ANALYSIS_FAILED, 1", "TIMED_OUT, 504, ANALYSIS_TIMEOUT, 1",
			"UNAVAILABLE, 503, ANALYSIS_UNAVAILABLE, 0" })
	void 실패를_구분하고_시작하지_못한_것은_횟수에서_뺀다(Reason reason, int status, String code, int counted) {
		given(analyzer.analyze(any())).willThrow(new ModelCallException(reason, "시험"));
		assertProblem(post(PHOTO), status, code);
		assertThat(jdbc.sql("select status from nutrition_photo_analysis").query(String.class).single())
			.isEqualTo(reason.name());

		willReturn(FOUND).given(analyzer).analyze(any());
		for (int i = 0; i < 10 - counted; i++) {
			assertThat(post(PHOTO).statusCode()).isEqualTo(200);
		}
		assertProblem(post(PHOTO), 429, "DAILY_LIMIT_REACHED");
	}

	@Test
	void 값이_범위를_벗어나면_실패로_보고_쓴_토큰은_남긴다() {
		for (Result wrong : List.of(result("", 300), result("가".repeat(101), 300), result("밥", -1),
				result("밥", 20001), result("밥", null))) {
			given(analyzer.analyze(any())).willReturn(wrong);
			assertProblem(post(PHOTO), 502, "ANALYSIS_FAILED");
		}
		assertThat(jdbc.sql("select sum(input_tokens) from nutrition_photo_analysis where status = 'FAILED'")
			.query(Long.class)
			.single()).isEqualTo(5 * 2400);
	}

	@Test
	void 동시에_두_장까지만_분석한다() throws Exception {
		CountDownLatch started = new CountDownLatch(2);
		CountDownLatch release = new CountDownLatch(1);
		given(analyzer.analyze(any())).willAnswer(call -> {
			started.countDown();
			release.await(20, TimeUnit.SECONDS);
			return FOUND;
		});
		var first = CompletableFuture.supplyAsync(() -> post(PHOTO));
		var second = CompletableFuture.supplyAsync(() -> post(PHOTO));
		try {
			assertThat(started.await(20, TimeUnit.SECONDS)).isTrue();
			HttpResponse<String> third = post(PHOTO);
			assertProblem(third, 429, "ANALYSIS_BUSY");
			assertThat(third.headers().firstValue("Retry-After")).isPresent();
		}
		finally {
			release.countDown();
		}
		assertThat(first.get().statusCode()).isEqualTo(200);
		assertThat(second.get().statusCode()).isEqualTo(200);
		assertThat(post(PHOTO).statusCode()).isEqualTo(200);
	}

	@Test
	void 잘못된_요청은_분석하지_않는다() {
		assertProblem(post(new byte[] { 1, 2, 3, 4 }), 400, "INVALID_REQUEST");
		assertProblem(post(new byte[0]), 400, "INVALID_REQUEST");
		assertProblem(phone.postJson(PATH, token, "{}"), 400, "INVALID_REQUEST");
		assertProblem(post(new byte[1024 * 1024 + 1]), 413, "REQUEST_TOO_LARGE");
		assertProblem(phone.postPhoto(PATH, null, PHOTO), 401, "UNAUTHORIZED");
		verify(analyzer, never()).analyze(any());
		assertThat(jdbc.sql("select count(*) from nutrition_photo_analysis").query(Integer.class).single()).isZero();
	}

	private HttpResponse<String> post(byte[] photo) {
		return phone.postPhoto(PATH, token, photo);
	}

	private static Result result(String name, Integer kcal) {
		return new Result(List.of(new AnalyzedFood(name, "1공기", kcal, new BigDecimal("5.5"),
				new BigDecimal("65.0"), new BigDecimal("0.5"), Confidence.HIGH)),
				new TokenUsage(2400, 0, 0, 180));
	}

	private void assertProblem(HttpResponse<String> response, int status, String code) {
		assertThat(response.statusCode()).isEqualTo(status);
		JsonNode body = json.readTree(response.body());
		assertThat(body.get("code").stringValue()).isEqualTo(code);
	}

	private int mealItems() {
		return jdbc.sql("select count(*) from nutrition_meal_item").query(Integer.class).single();
	}

}
