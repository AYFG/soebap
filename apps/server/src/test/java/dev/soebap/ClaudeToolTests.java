package dev.soebap;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import dev.soebap.body.api.BodyWeightData;
import dev.soebap.common.sync.SyncHandler;
import dev.soebap.common.sync.SyncRecord;
import dev.soebap.support.ClaudeClient;
import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.support.Fixtures;
import dev.soebap.support.TestClient;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import tools.jackson.databind.JsonNode;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

import static org.assertj.core.api.Assertions.assertThat;

/** 전체 흐름: 휴대폰을 등록하고 → 기록을 올리고 → Claude를 연결해 도구로 조회한다. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(DatabaseConfiguration.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ClaudeToolTests {

	private static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Seoul"));

	@LocalServerPort
	int port;

	@Autowired
	SyncHandler<BodyWeightData> weights;

	private ClaudeClient claude;

	private String token;

	@BeforeAll
	void 등록하고_올리고_연결한다() {
		TestClient browser = new TestClient(port);
		browser.login("tester", "test-only-long-password");
		TestClient phone = new TestClient(port);
		String deviceToken = ClaudeClient.json(phone.postJson("/api/v1/devices/pair", null,
				"{\"code\":\"%s\",\"deviceName\":\"가상의 휴대폰\"}".formatted(browser.issuePairingCode())))
			.required("deviceToken")
			.stringValue();
		JsonNode uploaded = ClaudeClient.json(phone.postJson("/api/v1/sync/changes", deviceToken, records()));
		assertThat(uploaded.required("rejected")).isEmpty();
		// 다른 사용자의 기록은 어떤 도구에도 나오면 안 된다.
		weights.apply(UUID.randomUUID(), new SyncRecord<>(UUID.randomUUID(), 1, false,
				new BodyWeightData(TODAY, new BigDecimal("199.99"), null)));

		claude = new ClaudeClient(new TestClient(port));
		String clientId = claude.registeredClientId(ClaudeClient.HOSTED_CALLBACK);
		token = claude.connect(browser, clientId, ClaudeClient.HOSTED_CALLBACK)
			.required("access_token")
			.stringValue();
	}

	@Test
	void 도구는_여섯_개이고_모두_읽기_전용이다() {
		JsonNode tools = rpc("tools/list", "{}").required("result").required("tools");
		assertThat(tools.valueStream().map(tool -> tool.required("name").stringValue())).containsExactlyInAnyOrder(
				"get_weekly_review", "get_weight_trend", "get_exercise_progress", "get_today_nutrition",
				"get_workouts", "get_meals");
		assertThat(tools.valueStream()).allSatisfy(tool -> {
			assertThat(tool.required("annotations").required("readOnlyHint").booleanValue()).isTrue();
			assertThat(tool.required("description").stringValue()).isNotBlank();
		});
	}

	@Test
	void 주간_요약() {
		JsonNode answer = call("get_weekly_review", "{\"date\":\"%s\"}".formatted(TODAY.minusDays(7)));
		assertThat(answer.required("lastSyncedAt").stringValue()).endsWith("+09:00");
		int workouts = answer.at("/week/workout/workouts").intValue()
				+ call("get_weekly_review", "{}").at("/week/workout/workouts").intValue();
		assertThat(workouts).isEqualTo(2);
		assertThat(answer.at("/week/intake/totalDays").intValue()).isEqualTo(7);
		assertThat(answer.required("warnings")).isNotEmpty();
	}

	@Test
	void 체중_추이() {
		JsonNode answer = call("get_weight_trend", "{}");
		assertThat(answer.at("/weight/startAvg7d").doubleValue()).isEqualTo(71.0);
		assertThat(answer.at("/weight/endAvg7d").doubleValue()).isEqualTo(70.0);
		assertThat(answer.at("/weight/changePerWeekKg").doubleValue()).isEqualTo(-0.33);
		assertThat(answer.at("/intake/avgKcal").intValue()).isEqualTo(500);
		assertThat(answer.at("/intake/targetKcal").intValue()).isEqualTo(2000);
		assertThat(answer.at("/intake/completeDays").intValue()).isEqualTo(1);
		assertThat(answer.at("/intake/avgCarbsG").intValue()).isEqualTo(61);
		assertThat(answer.at("/intake/avgFatG").intValue()).isEqualTo(12);
		assertThat(answer.at("/intake/carbsFatDays").intValue()).isEqualTo(1);
		assertThat(answer.at("/weight/targetLossPerWeekKg").doubleValue()).isEqualTo(-0.25);
		assertThat(answer.at("/intake/targetProteinG").isNull()).isTrue();
		assertThat(answer.at("/intake/aiEstimatedShare").doubleValue()).isEqualTo(1.0);
		assertThat(answer.required("datesWithIncompleteMeals")).hasSize(27);
		assertThat(answer.required("warnings").toString()).contains("28일 중 27일은 식단 기록이 완전하지 않습니다");
	}

	@Test
	void 다른_사용자의_기록은_섞이지_않는다() {
		// 다른 사용자의 오늘 체중이 섞이면 평균이 70이 아니다.
		assertThat(call("get_weekly_review", "{}").at("/week/weightAvg7dKg").doubleValue()).isEqualTo(70.0);
	}

	@Test
	void 종목별_성장과_비슷한_이름() {
		JsonNode answer = call("get_exercise_progress", "{\"exercise\":\"벤치 프레스\"}");
		assertThat(answer.required("exercise").stringValue()).isEqualTo("벤치프레스");
		assertThat(answer.required("days")).hasSize(2);
		assertThat(answer.at("/days/0/estimatedOneRepMaxKg").doubleValue()).isEqualTo(80.0);

		JsonNode similar = call("get_exercise_progress", "{\"exercise\":\"벤치\"}");
		assertThat(similar.required("days")).isEmpty();
		assertThat(similar.at("/candidates/0").stringValue()).isEqualTo("벤치프레스");
	}

	@Test
	void 오늘_식단() {
		JsonNode answer = call("get_today_nutrition", "{}");
		assertThat(answer.at("/eaten/kcal").intValue()).isEqualTo(500);
		assertThat(answer.at("/remaining/kcal").intValue()).isEqualTo(1500);
		// 단백질 목표는 정하지 않았다.
		assertThat(answer.at("/remaining/proteinG").isNull()).isTrue();
		assertThat(answer.at("/eaten/carbsG").doubleValue()).isEqualTo(60.5);
		assertThat(answer.at("/meals/1/foods/0/fatG").doubleValue()).isEqualTo(12.0);
		assertThat(answer.at("/frequentFoods/0/carbsG").doubleValue()).isEqualTo(60.5);
		assertThat(answer.at("/frequentFoods/0/name").stringValue()).isEqualTo("닭가슴살 도시락");
	}

	@Test
	void 자세한_기록() {
		JsonNode workouts = call("get_workouts", "{}");
		assertThat(workouts.required("workouts")).hasSize(1);
		// 루틴 없이 한 운동
		assertThat(workouts.at("/workouts/0/routine").isNull()).isTrue();
		assertThat(workouts.at("/workouts/0/exercises/0/sets/0/weightKg").doubleValue()).isEqualTo(62.5);
		assertThat(call("get_workouts", "{\"from\":\"%s\"}".formatted(TODAY.minusDays(30))).required("workouts"))
			.hasSize(2);
		assertThat(call("get_meals", "{}").required("meals")).hasSize(3);
	}

	@Test
	void 범위를_넘으면_고칠_수_있게_이유를_알려준다() {
		JsonNode result = rpc("tools/call", """
				{"name":"get_meals","arguments":{"from":"2020-01-01"}}""").required("result");
		assertThat(result.required("isError").booleanValue()).isTrue();
		assertThat(result.at("/content/0/text").stringValue()).contains("31일까지").doesNotContain("Exception");
	}

	private JsonNode call(String tool, String arguments) {
		JsonNode result = rpc("tools/call", "{\"name\":\"%s\",\"arguments\":%s}".formatted(tool, arguments))
			.required("result");
		assertThat(result.path("isError").asBoolean(false)).as(result.toString()).isFalse();
		String text = result.at("/content/0/text").stringValue();
		return Fixtures.MAPPER.readTree(text);
	}

	private JsonNode rpc(String method, String params) {
		var response = claude.call(token, method, params);
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		return ClaudeClient.json(response);
	}

	/** 오늘과 일주일 전에 벤치프레스, 오늘은 완전한 식단, 3주에 걸친 체중 */
	private static String records() {
		List<String> changes = new ArrayList<>();
		add(changes, "workout_exercise", 1, """
				{"name":"벤치프레스","bodyPart":"CHEST","equipment":"BARBELL","restSeconds":120,"incrementKg":2.5}""");
		add(changes, "workout_routine", 2, """
				{"name":"가슴","position":0}""");
		for (int i = 0; i < 2; i++) {
			int base = 10 * (i + 1);
			add(changes, "workout_session", base, """
					{"routineId":%s,"date":"%s","autoEnded":false}""".formatted((i == 0) ? "\"" + id(2) + "\"" : "null",
					TODAY.minusDays(7L * (1 - i))));
			add(changes, "workout_session_exercise", base + 1, """
					{"sessionId":"%s","exerciseId":"%s","position":0,"targetSets":3,"minReps":8,"maxReps":12,"status":"ACTIVE"}"""
				.formatted(id(base), id(1)));
			add(changes, "workout_set", base + 2, """
					{"sessionExerciseId":"%s","setNumber":1,"weightKg":%s,"reps":%d,"isWarmup":false,"rpe":9}"""
				.formatted(id(base + 1), (i == 0) ? "60" : "62.5", (i == 0) ? 10 : 9));
		}
		add(changes, "nutrition_meal", 30, meal("BREAKFAST", "SKIPPED"));
		add(changes, "nutrition_meal", 31, meal("LUNCH", "EATEN"));
		add(changes, "nutrition_meal", 32, meal("DINNER", "SKIPPED"));
		add(changes, "nutrition_meal_item", 33, """
				{"mealId":"%s","name":"닭가슴살 도시락","amount":"1개","kcal":500,"proteinG":30,"carbsG":60.5,"fatG":12,"source":"AI"}"""
			.formatted(id(31)));
		add(changes, "body_weight", 40, """
				{"date":"%s","weightKg":71}""".formatted(TODAY.minusDays(21)));
		add(changes, "body_weight", 41, """
				{"date":"%s","weightKg":70}""".formatted(TODAY));
		add(changes, "body_goal", 42, """
				{"startDate":"%s","targetWeightKg":65,"weeklyLossKg":-0.25,"kcal":2000}""".formatted(TODAY.minusDays(30)));
		return "{\"changes\":[" + String.join(",", changes) + "]}";
	}

	private static String meal(String slot, String status) {
		return "{\"slot\":\"%s\",\"status\":\"%s\",\"date\":\"%s\"}".formatted(slot, status, TODAY);
	}

	private static void add(List<String> changes, String type, int id, String data) {
		changes.add("{\"type\":\"%s\",\"id\":\"%s\",\"revision\":1,\"deleted\":false,\"data\":%s}".formatted(type, id(id),
				data));
	}

	private static String id(int number) {
		return "01890000-0000-7000-9000-%012d".formatted(number);
	}

}
