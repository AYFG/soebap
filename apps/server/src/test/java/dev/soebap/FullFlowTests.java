package dev.soebap;

import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import java.util.stream.Stream;

import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.support.TestClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;

import static org.assertj.core.api.Assertions.assertThat;

/** 서버 전체를 띄우고 휴대폰과 브라우저가 하는 일을 진짜 HTTP로 따라 한다. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(DatabaseConfiguration.class)
class FullFlowTests {

	private static final String CHANGES = "/api/v1/sync/changes";

	private static final String SNAPSHOT = "/api/v1/sync/snapshot";

	private static final String EXERCISE = """
			{"name":"벤치프레스","bodyPart":"CHEST","equipment":"BARBELL","barWeightKg":20,"restSeconds":120,"incrementKg":2.5}""";

	private static final int BAD = 999;

	/** 다른 테스트와 겹치지 않는 번호 */
	private static int number = 1000;

	@LocalServerPort
	int port;

	@Autowired
	JsonMapper json;

	private TestClient browser;

	private TestClient phone;

	@BeforeEach
	void setUp() {
		browser = new TestClient(port);
		phone = new TestClient(port);
	}

	@Test
	void 등록하고_올리고_복원한다() {
		String token = pairPhone();
		JsonNode result = upload(token, change("workout_exercise", 1, 1, EXERCISE),
				change("workout_routine", 2, 3, """
						{"name":"가슴·어깨","position":0}"""),
				change("workout_routine_exercise", 3, 1, """
						{"routineId":"%s","exerciseId":"%s","position":0,"targetSets":3,"minReps":8,"maxReps":12}"""
					.formatted(id(2), id(1))),
				change("workout_session", 4, 1, """
						{"routineId":"%s","date":"2030-01-28","startedAt":"2030-01-28T12:10:00.000Z","autoEnded":false}"""
					.formatted(id(2))),
				change("workout_session_exercise", 5, 1, """
						{"sessionId":"%s","exerciseId":"%s","position":0,"targetSets":3,"minReps":8,"maxReps":12,"status":"ACTIVE"}"""
					.formatted(id(4), id(1))),
				change("workout_set", 6, 2, """
						{"sessionExerciseId":"%s","setNumber":1,"weightKg":62.5,"reps":8,"isWarmup":false,"rpe":9}"""
					.formatted(id(5))),
				change("workout_cardio", 7, 1, """
						{"kind":"ROWING","date":"2030-01-28","durationSeconds":600,"distanceMeters":2000,"resistance":5.5,"sessionId":"%s"}"""
					.formatted(id(4))));
		assertThat(result.get("rejected")).isEmpty();
		assertThat(result.get("applied")).hasSize(7);

		// 휴대폰을 바꾸면 새 토큰으로 전부 이어받는다.
		String newToken = pairPhone();
		assertThat(phone.get(SNAPSHOT, token).statusCode()).isEqualTo(401);
		List<JsonNode> restored = restore(newToken, 3);
		assertThat(restored).extracting(item -> item.get("id").stringValue())
			.containsSubsequence(id(1), id(2), id(3), id(4), id(5), id(6), id(7));
		JsonNode set = find(restored, id(6));
		assertThat(set.get("type").stringValue()).isEqualTo("workout_set");
		assertThat(set.get("revision").longValue()).isEqualTo(2);
		assertThat(set.get("data").get("weightKg").doubleValue()).isEqualTo(62.5);
		assertThat(set.get("data").get("completedAt").isNull()).isTrue();
		assertThat(find(restored, id(4)).get("data").get("startedAt").stringValue()).startsWith("2030-01-28T12:10:00");

		// 받은 것을 그대로 다시 올릴 수 있다.
		JsonNode again = upload(newToken, restored.stream().map(JsonNode::toString).toArray(String[]::new));
		assertThat(again.get("applied")).hasSameSizeAs(restored);
	}

	@Test
	void 식단과_체중도_올리고_복원한다() {
		String token = pairPhone();
		JsonNode result = upload(token, change("nutrition_meal", 40, 1, """
				{"slot":"LUNCH","status":"EATEN","date":"2030-01-28"}"""), change("nutrition_meal_item", 41, 1, """
				{"mealId":"%s","name":"가상의 음식","amount":"1인분","kcal":500,"proteinG":30.5,"source":"AI"}"""
			.formatted(id(40))), change("nutrition_saved_food", 42, 1, """
				{"name":"가상의 음식","amount":"1인분"}"""), change("body_weight", 43, 1, """
				{"date":"2030-01-28","weightKg":70.3}"""),
				change("body_goal", 44, 1, """
						{"startDate":"2030-01-28","targetWeightKg":68,"weeklyLossKg":0.35,"kcal":2000,"proteinG":125,
						 "sex":"FEMALE","heightCm":170,"birthYear":1990,"activity":"NORMAL"}"""));
		assertThat(result.get("rejected")).isEmpty();
		assertThat(restore(token, 500)).extracting(item -> item.get("id").stringValue())
			.containsSubsequence(id(40), id(41), id(42), id(43), id(44));
	}

	@Test
	void 처음_보는_기록이_동시에_여러_번_와도_모두_성공으로_답한다() throws Exception {
		String token = pairPhone();
		try (ExecutorService executor = Executors.newFixedThreadPool(4)) {
			for (int round = 0; round < 10; round++) {
				String change = change("workout_routine", 60 + round, 1, """
						{"name":"동시에","position":0}""");
				Callable<JsonNode> sameUpload = () -> upload(token, change);
				for (Future<JsonNode> result : executor.invokeAll(Collections.nCopies(4, sameUpload))) {
					assertThat(result.get().get("applied")).hasSize(1);
				}
			}
		}
	}

	@Test
	void 잘못된_기록과_딸린_기록만_거절한다() {
		String token = pairPhone();
		JsonNode result = upload(token, change("workout_routine", 20, 1, """
				{"name":"","position":0}"""), change("workout_session", 21, 1, """
				{"routineId":"%s","date":"2030-01-28","autoEnded":false}""".formatted(id(20))),
				change("workout_routine", 22, 1, """
						{"name":"정상","position":0}"""),
				change("workout_routine", 23, 1, """
						{"name":"모르는 필드","position":0,"color":"red"}"""),
				change("workout_routine", 24, 1, """
						{"name":"글자로 온 숫자","position":"0"}"""),
				change("workout_routine_exercise", 25, 1, """
						{"routineId":"%s","exerciseId":"%s","position":0,"targetSets":3,"minReps":12,"maxReps":8}"""
					.formatted(id(22), id(22))),
				change("unknown", 26, 1, "{}"), change("workout_routine", 27, 0, """
						{"name":"0번","position":0}"""));
		assertThat(result.get("applied")).extracting(item -> item.get("id").stringValue()).containsExactly(id(22));
		assertThat(result.get("rejected")).extracting(item -> item.get("code").stringValue())
			.containsExactly("INVALID_DATA", "PARENT_NOT_FOUND", "INVALID_DATA", "INVALID_DATA", "INVALID_DATA",
					"UNKNOWN_TYPE", "INVALID_DATA");
		assertThat(result.get("rejected").get(2).get("message").stringValue()).startsWith("color:");
	}

	/** 요청 전체가 실패하면 앱이 어느 기록이 문제인지 몰라 뒤의 기록까지 올리지 못한다. */
	@ParameterizedTest
	@MethodSource
	void 이상한_값_하나가_다른_기록을_막지_않는다(String bad) {
		String token = pairPhone();
		int good = ++number;
		JsonNode result = upload(token, bad, change("workout_routine", good, 1, """
				{"name":"정상","position":0}"""));
		assertThat(result.get("applied")).extracting(item -> item.get("id").stringValue()).containsExactly(id(good));
		JsonNode rejected = result.get("rejected");
		assertThat(rejected).hasSize(1);
		assertThat(rejected.get(0).get("id").stringValue()).isEqualTo(id(BAD));
		assertThat(rejected.get(0).get("revision").isNumber()).isTrue();
		assertThat(rejected.get(0).get("code").stringValue()).isEqualTo("INVALID_DATA");
	}

	static Stream<String> 이상한_값_하나가_다른_기록을_막지_않는다() {
		String routine = "{\"name\":\"이상한 값\",\"position\":0}";
		Stream<String> dates = Stream.of("2030-02-31", "+999999999-12-31", "-0001-01-01", "0000-01-01", "1899-12-31", "10000-01-01",
				"+10000-01-01", "", "어제")
			.map(date -> "{\"date\":\"%s\",\"autoEnded\":false}".formatted(date));
		Stream<String> times = Stream
			.of("+1000000000-12-31T23:59:59Z", "+10000-01-01T00:00:00Z", "-0001-01-01T00:00:00Z", "2030-01-28")
			.map(time -> "{\"date\":\"2030-01-28\",\"startedAt\":\"%s\",\"autoEnded\":false}".formatted(time));
		Stream<String> weights = Stream.of("1e999", "1e999999999", "-1e999999999", "1e-999999999", "null", "\"70\"", "[]")
			.map(kg -> "{\"date\":\"2030-01-28\",\"weightKg\":%s}".formatted(kg));
		Stream<String> positions = Stream.of("8.5", "-5", "99999999999", "1e30", "1e999999999", "true")
			.map(position -> "{\"name\":\"이상한 값\",\"position\":%s}".formatted(position));
		Stream<String> names = Stream.of(" ", "가".repeat(200_000))
			.map(name -> "{\"name\":\"%s\",\"position\":0}".formatted(name));
		Stream<String> shapes = Stream.of("null", "[]", "3", "{}", "[".repeat(400) + "]".repeat(400));
		Stream<String> revisions = Stream.of("0", "-1", "1.5", "1e30", "1e999999999", "99999999999999999999", "\"1\"", "null", "{}")
			.map(revision -> bad("workout_routine", revision, "false", routine));
		Stream<String> deleted = Stream.of("null", "0", "\"false\"", "[]")
			.map(value -> bad("workout_routine", "1", value, routine));
		return Stream.of(dates.map(data -> bad("workout_session", "1", "false", data)),
				times.map(data -> bad("workout_session", "1", "false", data)),
				weights.map(data -> bad("body_weight", "1", "false", data)),
				Stream.of(positions, names, shapes)
					.flatMap(Function.identity())
					.map(data -> bad("workout_routine", "1", "false", data)),
				revisions, deleted)
			.flatMap(Function.identity());
	}

	private static String bad(String type, String revision, String deleted, String data) {
		return "{\"type\":\"%s\",\"id\":\"%s\",\"revision\":%s,\"deleted\":%s,\"data\":%s}".formatted(type, id(BAD),
				revision, deleted, data);
	}

	@Test
	void 권한이_없는_요청을_막는다() {
		String token = pairPhone();
		String empty = "{\"changes\":[]}";
		// 토큰이 없거나 틀림
		assertProblem(phone.postJson(CHANGES, null, empty), 401, "UNAUTHORIZED");
		assertProblem(phone.postJson(CHANGES, "wrong-token", empty), 401, "UNAUTHORIZED");
		assertProblem(phone.get(SNAPSHOT, null), 401, "UNAUTHORIZED");
		// 브라우저 로그인으로는 동기화를 부를 수 없음
		assertProblem(browser.get(SNAPSHOT, null), 401, "UNAUTHORIZED");
		// 기기 토큰으로는 등록 화면을 열 수 없음
		assertThat(phone.get("/connect", token).statusCode()).isEqualTo(401);
		assertThat(phone.get("/connect", null).uri().getPath()).isEqualTo("/login");
		// 정하지 않은 주소
		assertThat(phone.get("/api/v1/unknown", token).statusCode()).isEqualTo(403);
		assertThat(phone.get("/actuator/env", token).statusCode()).isEqualTo(401);
		assertThat(phone.get("/actuator/health", null).statusCode()).isEqualTo(200);
	}

	@Test
	void 요청_전체가_잘못되면_400이나_413이다() {
		String token = pairPhone();
		assertProblem(phone.postJson(CHANGES, token, "{"), 400, "INVALID_REQUEST");
		assertProblem(phone.postJson(CHANGES, token, "{}"), 400, "INVALID_REQUEST");
		String tooMany = IntStream.range(0, 501).mapToObj(n -> "{}").collect(Collectors.joining(","));
		assertProblem(phone.postJson(CHANGES, token, "{\"changes\":[" + tooMany + "]}"), 400, "INVALID_REQUEST");
		assertProblem(phone.postJson(CHANGES, token, " ".repeat(1024 * 1024) + "{}"), 413, "REQUEST_TOO_LARGE");
		assertProblem(phone.get(SNAPSHOT + "?limit=0", token), 400, "INVALID_REQUEST");
		assertProblem(phone.get(SNAPSHOT + "?limit=501", token), 400, "INVALID_REQUEST");
		assertProblem(phone.get(SNAPSHOT + "?cursor=!!", token), 400, "INVALID_REQUEST");
		assertProblem(phone.postJson("/api/v1/devices/pair", null, "{\"code\":\"\"}"), 400, "INVALID_REQUEST");
	}

	private String pairPhone() {
		assertThat(browser.login("tester", "test-only-long-password").uri().getPath()).isEqualTo("/connect");
		HttpResponse<String> response = phone.postJson("/api/v1/devices/pair", null, """
				{"code":"%s","deviceName":"가상의 휴대폰"}""".formatted(browser.issuePairingCode()));
		assertThat(response.statusCode()).isEqualTo(200);
		return json.readTree(response.body()).get("deviceToken").stringValue();
	}

	private JsonNode upload(String token, String... changes) {
		HttpResponse<String> response = phone.postJson(CHANGES, token,
				"{\"changes\":[" + String.join(",", changes) + "]}");
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		return json.readTree(response.body());
	}

	private List<JsonNode> restore(String token, int limit) {
		List<JsonNode> items = new ArrayList<>();
		String cursor = "";
		do {
			JsonNode page = json.readTree(phone.get(SNAPSHOT + "?limit=" + limit + cursor, token).body());
			assertThat(page.get("items")).hasSizeLessThanOrEqualTo(limit);
			page.get("items").forEach(items::add);
			cursor = page.get("nextCursor").isNull() ? null : "&cursor=" + page.get("nextCursor").stringValue();
		}
		while (cursor != null);
		return items;
	}

	private static JsonNode find(List<JsonNode> items, String id) {
		return items.stream().filter(item -> item.get("id").stringValue().equals(id)).findFirst().orElseThrow();
	}

	private void assertProblem(HttpResponse<String> response, int status, String code) {
		assertThat(response.statusCode()).as(response.body()).isEqualTo(status);
		assertThat(json.readTree(response.body()).get("code").stringValue()).isEqualTo(code);
	}

	private static String change(String type, int id, long revision, String data) {
		return """
				{"type":"%s","id":"%s","revision":%d,"deleted":false,"data":%s}""".formatted(type, id(id), revision,
				data);
	}

	private static String id(int number) {
		return "01890000-0000-7000-8000-%012d".formatted(number);
	}

}
