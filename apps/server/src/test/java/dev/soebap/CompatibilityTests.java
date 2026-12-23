package dev.soebap;

import java.io.IOException;
import java.io.InputStream;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

import dev.soebap.support.Fixtures;
import dev.soebap.support.TestClient;
import org.junit.jupiter.api.MethodOrderer.OrderAnnotation;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.testcontainers.mariadb.MariaDBContainer;
import org.testcontainers.utility.MountableFile;
import tools.jackson.databind.JsonNode;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.jdbc.core.simple.JdbcClient;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * 이미 배포한 버전에서 새 버전으로 올려도 되는지 확인한다. 기준 자료는 {@code src/test/resources/compat}에 있고, 서버를 그 버전의
 * DB로 시작해 실제 배포처럼 마이그레이션한다.
 */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@TestMethodOrder(OrderAnnotation.class)
class CompatibilityTests {

	private static final String BASELINE = "/compat/44d43c2/";

	/**
	 * 이전 버전에서는 늘 값이 있었지만 이제 비울 수 있는 칸. 새 앱이 비워서 올린 기록은 이전 앱으로 복원할 수 없다. 여기에 더하기 전에
	 * 앱을 먼저 올려야 하는지 확인한다.
	 */
	private static final Set<String> NOW_OPTIONAL = Set.of("WorkoutSessionData.routineId",
			"BodyGoalData.targetWeightKg", "BodyGoalData.weeklyLossKg", "BodyGoalData.proteinG", "BodyGoalData.sex",
			"BodyGoalData.heightCm", "BodyGoalData.birthYear", "BodyGoalData.activity");

	/** 마이그레이션할 DB와 비교할 원본을 같은 컨테이너에 하나씩 만든다. */
	@TestConfiguration(proxyBeanMethods = false)
	static class OldDatabase {

		@Bean
		@ServiceConnection
		MariaDBContainer oldDatabase() {
			return new MariaDBContainer("mariadb:12.3.4").withTmpFs(Map.of("/var/lib/mysql", "rw"))
				.withEnv("SOEBAP_DB_READ_USERNAME", "soebap_read")
				.withEnv("SOEBAP_DB_READ_PASSWORD", "test-only-read-password")
				.withCopyFileToContainer(MountableFile.forHostPath("db/create-read-only-user.sh", 0755),
						"/docker-entrypoint-initdb.d/1-read-only-user.sh")
				.withCopyFileToContainer(MountableFile.forClasspathResource(BASELINE + "database.sql"), "/old.sql")
				.withCopyFileToContainer(MountableFile.forClasspathResource("/compat/restore.sh", 0755),
						"/docker-entrypoint-initdb.d/2-restore.sh");
		}

	}

	@LocalServerPort
	int port;

	@Autowired
	JdbcClient jdbc;

	@Test
	@Order(1)
	void 이전_DB의_기록이_마이그레이션_뒤에도_그대로다() {
		List<String> tables = jdbc
			.sql("select table_name from information_schema.tables where table_schema = 'before_upgrade'")
			.query(String.class)
			.list();
		assertThat(tables).hasSizeGreaterThan(20);
		int rows = 0;
		for (String table : tables) {
			String columns = jdbc.sql("""
					select column_name from information_schema.columns
					where table_schema = 'before_upgrade' and table_name = ? order by ordinal_position
					""").param(table).query(String.class).list().stream().collect(Collectors.joining("`, `", "`", "`"));
			assertThat(count("select %s from before_upgrade.`%s` except all select %s from `%s`".formatted(columns, table,
					columns, table)))
				.as(table)
				.isZero();
			if (!table.equals("flyway_schema_history")) {
				assertThat(count("select * from `" + table + "`")).as(table)
					.isEqualTo(count("select * from before_upgrade.`" + table + "`"));
			}
			rows += count("select * from before_upgrade.`" + table + "`");
		}
		assertThat(rows).isGreaterThan(50);
	}

	@Test
	@Order(2)
	void 이전_기록을_복원하면_이전_앱이_올린_값과_같다() {
		TestClient phone = new TestClient(port);
		assertRestored(phone, phone.pair(), read("upload.json"));
	}

	@Test
	@Order(3)
	void 이전_앱의_업로드를_받는다() {
		TestClient phone = new TestClient(port);
		String token = phone.pair();
		// 이미 있는 기록과 겹치지 않게 id만 바꾼다.
		String upload = read("upload.json").replace("-7000-8000-", "-7000-9000-");
		HttpResponse<String> response = phone.postJson("/api/v1/sync/changes", token, upload);
		assertThat(response.statusCode()).as(response.body()).isEqualTo(200);
		assertThat(json(response.body()).required("rejected")).isEmpty();
		assertRestored(phone, token, upload);
	}

	/** 이전 앱이 아는 칸이 모두 같은 값이고, 새로 생긴 칸은 비어 있다. */
	private void assertRestored(TestClient phone, String token, String upload) {
		JsonNode items = json(phone.get("/api/v1/sync/snapshot", token).body()).required("items");
		for (JsonNode sent : json(upload).required("changes")) {
			String id = sent.required("id").stringValue();
			JsonNode found = items.valueStream()
				.filter(item -> item.required("id").stringValue().equals(id))
				.findFirst()
				.orElseThrow();
			for (String field : List.of("type", "revision", "deleted")) {
				assertThat(found.required(field)).as(id + " " + field).isEqualTo(sent.required(field));
			}
			JsonNode data = sent.required("data");
			found.required("data").properties().forEach(entry -> {
				String name = sent.required("type").stringValue() + "." + entry.getKey();
				if (!data.has(entry.getKey())) {
					assertThat(entry.getValue().isNull()).as("새 칸 " + name).isTrue();
				}
			});
			data.properties().forEach(entry -> assertSame(sent.required("type").stringValue() + "." + entry.getKey(),
					found.required("data").required(entry.getKey()), entry.getValue()));
		}
	}

	private static void assertSame(String name, JsonNode actual, JsonNode expected) {
		if (expected.isNumber()) {
			assertThat(actual.decimalValue()).as(name).isEqualByComparingTo(expected.decimalValue());
		}
		else if (expected.isString() && expected.stringValue().matches("\\d{4}-.*T.*Z")) {
			assertThat(java.time.Instant.parse(actual.stringValue())).as(name)
				.isEqualTo(java.time.Instant.parse(expected.stringValue()));
		}
		else {
			assertThat(actual).as(name).isEqualTo(expected);
		}
	}

	@Test
	void 이전_규격의_주소와_칸이_그대로_있고_새_칸은_선택이다() throws IOException {
		JsonNode old = json(read("openapi.json"));
		JsonNode now = Fixtures.MAPPER.readTree(Fixtures.repositoryRoot().resolve("docs/openapi.json").toFile());
		List<String> broken = new ArrayList<>();

		old.required("paths").properties().forEach(path -> path.getValue().propertyNames().forEach(method -> {
			if (!now.at("/paths").path(path.getKey()).has(method)) {
				broken.add("없어진 요청: " + method + " " + path.getKey());
			}
		}));

		Set<String> sent = new TreeSet<>();
		now.required("paths")
			.forEach(path -> path.forEach(operation -> collect(now, operation.path("requestBody"), sent)));
		old.at("/components/schemas").properties().forEach(entry -> {
			String name = entry.getKey();
			JsonNode before = entry.getValue();
			JsonNode after = now.at("/components/schemas").path(name);
			Set<String> required = names(after.path("required"));
			before.path("properties").properties().forEach(property -> {
				String field = name + "." + property.getKey();
				if (!shape(property.getValue()).equals(shape(after.path("properties").path(property.getKey())))) {
					broken.add("없어지거나 형식이 바뀐 칸: " + field);
				}
				if (names(before.path("required")).contains(property.getKey()) && !required.contains(property.getKey())
						&& !NOW_OPTIONAL.contains(field)) {
					broken.add("이전 앱은 늘 있다고 아는데 비울 수 있게 된 칸: " + field);
				}
			});
			// 이전 앱은 새 칸을 보내지 않는다. 응답에만 있는 칸은 늘 채워도 된다.
			if (sent.contains(name)) {
				after.path("properties").propertyNames().forEach(property -> {
					if (required.contains(property) && !names(before.path("required")).contains(property)) {
						broken.add("이전 앱이 보내지 않는데 필수인 칸: " + name + "." + property);
					}
				});
			}
		});
		assertThat(sent).contains("UploadRequest", "WorkoutSetData", "PairRequest");
		assertThat(broken).isEmpty();
	}

	/** 요청 본문이 가리키는 모양을 모두 모은다. */
	private static void collect(JsonNode root, JsonNode node, Set<String> found) {
		String prefix = "#/components/schemas/";
		String ref = node.path("$ref").asString("");
		if (ref.startsWith(prefix) && found.add(ref.substring(prefix.length()))) {
			collect(root, root.at("/components/schemas").path(ref.substring(prefix.length())), found);
		}
		node.forEach(child -> collect(root, child, found));
	}

	/** 비울 수 있는지는 따로 보므로 뺀다. 고를 수 있는 값이 늘면 이전 앱이 모르는 값을 받으므로 바뀐 것으로 본다. */
	private static String shape(JsonNode property) {
		Set<String> types = property.path("type").isArray() ? names(property.path("type"))
				: new TreeSet<>(Set.of(property.path("type").asString("")));
		types.remove("null");
		Set<String> choices = property.path("enum")
			.valueStream()
			.filter(JsonNode::isString)
			.map(JsonNode::stringValue)
			.collect(Collectors.toCollection(TreeSet::new));
		return types + property.path("format").asString("") + property.path("$ref").asString("")
				+ choices + property.path("items").path("$ref").asString("");
	}

	private static Set<String> names(JsonNode array) {
		return array.valueStream().map(JsonNode::asString).collect(Collectors.toCollection(TreeSet::new));
	}

	private int count(String query) {
		return jdbc.sql("select count(*) from (" + query + ") as counted").query(Integer.class).single();
	}

	private static JsonNode json(String text) {
		return Fixtures.MAPPER.readTree(text);
	}

	private static String read(String file) {
		try (InputStream in = CompatibilityTests.class.getResourceAsStream(BASELINE + file)) {
			return new String(in.readAllBytes(), StandardCharsets.UTF_8);
		}
		catch (IOException ex) {
			throw new java.io.UncheckedIOException(ex);
		}
	}

}
