package dev.soebap;

import java.net.http.HttpResponse;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import dev.soebap.common.sync.ErasureLock;
import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.support.Fixtures;
import dev.soebap.support.TestClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;

/** 비울 수 있게 바꾼 값의 저장과 복원, 그리고 내 기록 모두 지우기. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(DatabaseConfiguration.class)
class MyDataTests {

	private static final String CHANGES = "/api/v1/sync/changes";

	private static final String SNAPSHOT = "/api/v1/sync/snapshot";

	private static final String MY_DATA = "/api/v1/my-data";

	@LocalServerPort
	int port;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	ErasureLock lock;

	private TestClient phone;

	private String token;

	@BeforeEach
	void 비우고_등록한다() {
		phone = new TestClient(port);
		phone.delete(MY_DATA, phone.pair());
		token = phone.pair();
	}

	@Test
	void 비울_수_있는_값을_그대로_복원한다() {
		String meal = UUID.randomUUID().toString();
		JsonNode result = upload("""
				%s,%s,%s,%s,%s,%s,%s""".formatted(change("workout_session", null, """
				{"date":"2030-01-28","autoEnded":false}"""), change("nutrition_meal", meal, """
				{"slot":"LUNCH","status":"EATEN","date":"2030-01-28"}"""), change("nutrition_meal_item", null, """
				{"mealId":"%s","name":"새 음식","amount":"1인분","carbsG":60.5,"fatG":0,"source":"MANUAL"}""".formatted(meal)),
				change("nutrition_meal_item", null, """
						{"mealId":"%s","name":"예전 음식","amount":"1인분","kcal":100,"proteinG":3,"source":"MANUAL"}"""
					.formatted(meal)),
				change("nutrition_saved_food", null, """
						{"name":"저장한 음식","amount":"1개","carbsG":27,"fatG":0.3}"""),
				change("body_goal", null, """
						{"startDate":"2030-01-28","kcal":2300}"""),
				change("body_goal", null, """
						{"startDate":"2030-01-29","targetWeightKg":75,"weeklyLossKg":-0.25,"kcal":2800,"proteinG":140}""")));
		assertThat(result.required("rejected")).isEmpty();

		JsonNode items = json(phone.get(SNAPSHOT, token)).required("items");
		assertThat(items).hasSize(7);
		assertThat(data(items, "date", "2030-01-28").required("routineId").isNull()).isTrue();
		assertThat(data(items, "name", "새 음식").required("carbsG").doubleValue()).isEqualTo(60.5);
		assertThat(data(items, "name", "새 음식").required("fatG").doubleValue()).isZero();
		assertThat(data(items, "name", "예전 음식").required("carbsG").isNull()).isTrue();
		assertThat(data(items, "name", "저장한 음식").required("fatG").doubleValue()).isEqualTo(0.3);
		assertThat(data(items, "startDate", "2030-01-28").required("sex").isNull()).isTrue();
		assertThat(data(items, "startDate", "2030-01-29").required("weeklyLossKg").doubleValue()).isEqualTo(-0.25);
	}

	@Test
	void 모두_지우고_연결을_끊는다() {
		upload(change("workout_session", null, """
				{"date":"2030-01-28","autoEnded":false}"""));
		UUID user = jdbc.sql("select user_id from workout_session where date = '2030-01-28' limit 1")
			.query(UUID.class)
			.single();
		UUID other = UUID.randomUUID();
		question(user);
		question(other);
		jdbc.sql("insert into body_weight (id, user_id, revision, deleted, date, weight_kg) values (?, ?, 1, false, '2030-01-28', 70)")
			.params(UUID.randomUUID(), other)
			.update();

		assertThat(phone.delete(MY_DATA, null).statusCode()).isEqualTo(401);
		assertThat(phone.delete(MY_DATA, token).statusCode()).isEqualTo(204);

		// 연결이 끊겨 휴대폰에 남은 기록을 다시 올릴 수 없다. 응답을 못 받아 다시 보내도 같다.
		assertThat(phone.postJson(CHANGES, token, "{\"changes\":[]}").statusCode()).isEqualTo(401);
		assertThat(phone.delete(MY_DATA, token).statusCode()).isEqualTo(401);
		// 사용량 기록(날짜, 모델, 토큰, 금액)과 로그인 계정만 남는다.
		assertThat(jdbc.sql("""
				select table_name from information_schema.columns
				where table_schema = database() and column_name = 'user_id'
				""").query(String.class).list()).allSatisfy(table -> {
			int rows = jdbc.sql("select count(*) from " + table + " where user_id = ?")
				.param(user)
				.query(Integer.class)
				.single();
			if (!table.endsWith("_call") && !table.equals("nutrition_photo_analysis")) {
				assertThat(rows).as(table).isZero();
			}
		});
		assertThat(count("assistant_question", other)).isEqualTo(1);
		assertThat(count("body_weight", other)).isEqualTo(1);

		token = phone.pair();
		assertThat(json(phone.get(SNAPSHOT, token)).required("items")).isEmpty();
	}

	@Test
	void 지우는_동안_온_업로드는_기록을_되살리지_않는다() {
		CompletableFuture<HttpResponse<String>>[] late = new CompletableFuture[1];
		lock.erasing(() -> {
			late[0] = CompletableFuture.supplyAsync(() -> phone.postJson(CHANGES, token, "{\"changes\":[" + change(
					"workout_session", null, "{\"date\":\"2030-02-01\",\"autoEnded\":false}") + "]}"));
			// 업로드가 토큰을 확인하고 잠금 앞에서 기다릴 시간을 준다.
			assertThat(late[0].copy().completeOnTimeout(null, 700, TimeUnit.MILLISECONDS).join()).isNull();
			jdbc.sql("delete from device where revoked_at is null").update();
		});
		assertThat(late[0].join().statusCode()).isEqualTo(401);
		assertThat(jdbc.sql("select count(*) from workout_session where date = '2030-02-01'").query(Integer.class).single())
			.isZero();
	}

	private int count(String table, UUID user) {
		return jdbc.sql("select count(*) from " + table + " where user_id = ?").param(user).query(Integer.class).single();
	}

	private void question(UUID user) {
		jdbc.sql("""
				insert into assistant_question (id, user_id, conversation_id, question, status, asked_at, started_at)
				values (?, ?, ?, '질문', 'FAILED', utc_timestamp(), utc_timestamp())
				""").params(UUID.randomUUID(), user, UUID.randomUUID()).update();
	}

	private JsonNode upload(String changes) {
		HttpResponse<String> response = phone.postJson(CHANGES, token, "{\"changes\":[" + changes + "]}");
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		return json(response);
	}

	private static JsonNode data(JsonNode items, String field, String value) {
		return items.valueStream()
			.map(item -> item.required("data"))
			.filter(data -> data.path(field).asString("").equals(value))
			.findFirst()
			.orElseThrow();
	}

	private static JsonNode json(HttpResponse<String> response) {
		return Fixtures.MAPPER.readTree(response.body());
	}

	private static String change(String type, String id, String data) {
		return "{\"type\":\"%s\",\"id\":\"%s\",\"revision\":1,\"deleted\":false,\"data\":%s}".formatted(type,
				(id != null) ? id : UUID.randomUUID(), data);
	}

}
