package dev.soebap;

import java.net.URI;
import java.net.http.HttpResponse;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.Map;

import dev.soebap.auth.application.ClaudeConnections;
import dev.soebap.support.ClaudeClient;
import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.support.Fixtures;
import dev.soebap.support.TestClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

import static dev.soebap.support.ClaudeClient.HOSTED_CALLBACK;
import static dev.soebap.support.ClaudeClient.json;
import static dev.soebap.support.ClaudeClient.query;
import static org.assertj.core.api.Assertions.assertThat;

/** Claude의 연결 과정을 진짜 HTTP로 따라 하며, 허용한 길만 열려 있는지 본다. */
@SpringBootTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(DatabaseConfiguration.class)
class ClaudeConnectionTests {

	private static final String INITIALIZE = """
			{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"test","version":"1"}}""";

	@LocalServerPort
	int port;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	ClaudeConnections connections;

	private TestClient browser;

	private TestClient network;

	private ClaudeClient claude;

	@BeforeEach
	void setUp() {
		browser = new TestClient(port);
		network = new TestClient(port);
		claude = new ClaudeClient(network);
	}

	@Test
	void 토큰이_없으면_연결_방법을_알려준다() {
		HttpResponse<String> response = claude.call(null, "initialize", INITIALIZE);
		assertThat(response.statusCode()).isEqualTo(401);
		assertThat(response.headers().firstValue("WWW-Authenticate").orElseThrow()).startsWith("Bearer")
			.contains("resource_metadata=")
			.contains("/.well-known/oauth-protected-resource/mcp");

		JsonNode resource = json(network.get("/.well-known/oauth-protected-resource/mcp", null));
		assertThat(resource.get("resource").stringValue()).isEqualTo(ClaudeClient.MCP_URL);
		assertThat(resource.get("authorization_servers").get(0).stringValue()).isEqualTo("https://soebap.example");
		assertThat(resource.get("scopes_supported")).hasSize(1);

		JsonNode server = json(network.get("/.well-known/oauth-authorization-server", null));
		assertThat(server.get("issuer").stringValue()).isEqualTo("https://soebap.example");
		assertThat(server.get("registration_endpoint").stringValue())
			.isEqualTo("https://soebap.example/oauth2/register");
		assertThat(server.get("code_challenge_methods_supported").toString()).isEqualTo("[\"S256\"]");
		assertThat(server.get("token_endpoint_auth_methods_supported").toString()).isEqualTo("[\"none\"]");
		assertThat(server.get("grant_types_supported").toString())
			.isEqualTo("[\"authorization_code\",\"refresh_token\"]");
	}

	@Test
	void 승인하면_토큰을_받고_갱신할_때마다_바뀐다() {
		login();
		String clientId = claude.registeredClientId(HOSTED_CALLBACK);
		JsonNode tokens = claude.connect(browser, clientId, HOSTED_CALLBACK);
		String access = tokens.required("access_token").stringValue();
		assertThat(tokens.get("expires_in").intValue()).isBetween(3500, 3600);
		assertThat(claims(access).get("aud").toString()).contains(ClaudeClient.MCP_URL);

		HttpResponse<String> hello = claude.call(access, "initialize", INITIALIZE);
		assertThat(hello.statusCode()).isEqualTo(200);
		assertThat(hello.body()).contains("soebap").contains("2025-06-18");

		String refresh = tokens.required("refresh_token").stringValue();
		JsonNode renewed = json(claude.refresh(clientId, refresh));
		assertThat(renewed.required("refresh_token").stringValue()).isNotEqualTo(refresh);
		assertThat(claude.call(renewed.required("access_token").stringValue(), "tools/list", "{}").statusCode())
			.isEqualTo(200);

		HttpResponse<String> reused = claude.refresh(clientId, refresh);
		assertThat(reused.statusCode()).isEqualTo(400);
		assertThat(json(reused).get("error").stringValue()).isEqualTo("invalid_grant");
	}

	@Test
	void 다른_클라이언트의_갱신_토큰은_쓸_수_없다() {
		login();
		String clientId = claude.registeredClientId(HOSTED_CALLBACK);
		String refresh = claude.connect(browser, clientId, HOSTED_CALLBACK).required("refresh_token").stringValue();
		HttpResponse<String> response = claude.refresh(claude.registeredClientId(HOSTED_CALLBACK), refresh);
		assertThat(json(response).get("error").stringValue()).isEqualTo("invalid_grant");
	}

	@ParameterizedTest
	@ValueSource(strings = { "http://localhost:43123/callback", "http://127.0.0.1:43123/callback" })
	void 클로드_코드는_등록할_때와_다른_포트로_돌아가도_된다(String callback) {
		login();
		String clientId = claude.registeredClientId(callback.replace(":43123", ""));
		HttpResponse<String> page = browser.get(ClaudeClient.authorizePath(clientId, callback), null);
		assertThat(page.body()).contains("이 컴퓨터에서 실행 중인 프로그램");
		assertThat(claude.connect(browser, clientId, callback).has("access_token")).isTrue();
	}

	@Test
	void 허용하지_않는_주소로는_등록하거나_돌아갈_수_없다() {
		HttpResponse<String> response = claude.register("https://claude.ai.attacker.example/api/mcp/auth_callback");
		assertThat(response.statusCode()).isEqualTo(400);
		assertThat(json(response).get("error").stringValue()).isEqualTo("invalid_redirect_uri");

		login();
		String clientId = claude.registeredClientId(HOSTED_CALLBACK);
		assertThat(browser.get(ClaudeClient.authorizePath(clientId, "https://attacker.example/callback"), null)
			.statusCode()).isEqualTo(400);
	}

	@Test
	void 승인_화면은_돌아갈_곳을_보여주고_거절하면_토큰을_주지_않는다() {
		login();
		String clientId = claude.registeredClientId(HOSTED_CALLBACK);
		assertThat(browser.get(ClaudeClient.authorizePath(clientId, HOSTED_CALLBACK), null).body())
			.contains("Claude 연결 승인", "<dd>claude.ai</dd>");
		assertThat(query(ClaudeClient.deny(browser, clientId, HOSTED_CALLBACK))).containsEntry("error",
				"access_denied").doesNotContainKey("code");
	}

	@Test
	void 범위나_PKCE_없이는_승인_화면까지_가지_못한다() {
		login();
		String clientId = claude.registeredClientId(HOSTED_CALLBACK);
		String path = ClaudeClient.authorizePath(clientId, HOSTED_CALLBACK);
		assertThat(redirect(path.replaceAll("&?scope=[^&]*", ""))).containsEntry("error", "invalid_scope");
		assertThat(redirect(path.replaceAll("&?code_challenge=[^&]*", "").replaceAll("&?code_challenge_method=[^&]*",
				""))).containsEntry("error", "invalid_request");
	}

	@Test
	void PKCE_값이_다르면_토큰을_주지_않는다() {
		login();
		String clientId = claude.registeredClientId(HOSTED_CALLBACK);
		String code = query(ClaudeClient.approve(browser, clientId, HOSTED_CALLBACK)).get("code");
		HttpResponse<String> response = claude.exchange(clientId, HOSTED_CALLBACK, code, "x".repeat(50));
		assertThat(response.statusCode()).isEqualTo(400);
		assertThat(json(response).get("error").stringValue()).isEqualTo("invalid_grant");
	}

	@Test
	void 로그인하지_않으면_승인할_수_없다() {
		String clientId = claude.registeredClientId(HOSTED_CALLBACK);
		HttpResponse<String> page = browser.get(ClaudeClient.authorizePath(clientId, HOSTED_CALLBACK), null);
		assertThat(page.uri().getPath()).isEqualTo("/login");
	}

	@Test
	void 접속_주체마다_토큰을_따로_쓴다() {
		login();
		String clientId = claude.registeredClientId(HOSTED_CALLBACK);
		String claudeToken = claude.connect(browser, clientId, HOSTED_CALLBACK).required("access_token").stringValue();
		assertThat(network.get("/api/v1/sync/snapshot", claudeToken).statusCode()).isEqualTo(401);
		HttpResponse<String> connect = network.get("/connect", claudeToken);
		// 토큰은 읽히지만 로그인한 사용자의 역할이 없어 막힌다.
		assertThat(connect.statusCode()).isEqualTo(403);

		String deviceToken = json(network.postJson("/api/v1/devices/pair", null,
				"{\"code\":\"%s\",\"deviceName\":\"테스트\"}".formatted(browser.issuePairingCode())))
			.required("deviceToken")
			.stringValue();
		assertThat(claude.call(deviceToken, "initialize", INITIALIZE).statusCode()).isEqualTo(401);
		// 로그인 세션만으로도 부를 수 없다.
		assertThat(browser.postMcp(null, "{}").statusCode()).isEqualTo(401);
	}

	@Test
	void 연결을_끊으면_갱신할_수_없다() {
		login();
		String clientId = claude.registeredClientId(HOSTED_CALLBACK);
		String refresh = claude.connect(browser, clientId, HOSTED_CALLBACK).required("refresh_token").stringValue();
		String id = jdbc.sql("select id from oauth2_registered_client where client_id = ?")
			.param(clientId)
			.query(String.class)
			.single();
		assertThat(browser.get("/connect/claude", null).body()).contains(id);

		HttpResponse<String> page = browser.submitForm("/connect/claude", "/connect/claude/disconnect", "id=" + id);
		assertThat(page.statusCode()).isEqualTo(200);
		assertThat(page.body()).doesNotContain(id);
		assertThat(json(claude.refresh(clientId, refresh)).get("error").stringValue()).isEqualTo("invalid_grant");
	}

	@Test
	void 승인되지_않은_등록만_하루_뒤_치운다() {
		login();
		String approved = claude.registeredClientId(HOSTED_CALLBACK);
		claude.connect(browser, approved, HOSTED_CALLBACK);
		String unapproved = claude.registeredClientId(HOSTED_CALLBACK);
		String recent = claude.registeredClientId(HOSTED_CALLBACK);
		jdbc.sql("update oauth2_registered_client set client_id_issued_at = ? where client_id in (?, ?)")
			.params(Timestamp.from(Instant.now().minus(25, ChronoUnit.HOURS)), approved, unapproved)
			.update();

		connections.cleanUp();
		assertThat(jdbc.sql("select client_id from oauth2_registered_client").query(String.class).list())
			.contains(approved, recent)
			.doesNotContain(unapproved);
	}

	private void login() {
		assertThat(browser.login("tester", "test-only-long-password").statusCode()).isEqualTo(200);
	}

	/** 오류를 알리며 돌아가는 주소의 값 */
	private Map<String, String> redirect(String path) {
		return query(URI.create(browser.getWithoutRedirect(path).headers().firstValue("Location").orElseThrow()));
	}

	private static JsonNode claims(String token) {
		return Fixtures.MAPPER.readTree(Base64.getUrlDecoder().decode(token.split("\\.")[1]));
	}

}
