package dev.soebap.support;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;
import java.util.Map;
import java.util.stream.Collectors;

import tools.jackson.databind.JsonNode;

/** Claude가 연결할 때 하는 일을 그대로 따라 한다. 등록 → 승인(브라우저) → 토큰 → 도구 호출. */
public class ClaudeClient {

	public static final String HOSTED_CALLBACK = "https://claude.ai/api/mcp/auth_callback";

	public static final String MCP_URL = "https://soebap.example/mcp";

	public static final String VERIFIER = "test-only-verifier-0123456789-0123456789-0123456789";

	private final TestClient http;

	public ClaudeClient(TestClient http) {
		this.http = http;
	}

	public HttpResponse<String> register(String redirectUri) {
		return http.postJson("/oauth2/register", null, """
				{"client_name":"Claude","redirect_uris":["%s"],"grant_types":["authorization_code","refresh_token"],
				 "response_types":["code"],"token_endpoint_auth_method":"none"}""".formatted(redirectUri));
	}

	public String registeredClientId(String redirectUri) {
		return json(register(redirectUri)).required("client_id").stringValue();
	}

	public static String authorizePath(String clientId, String redirectUri) {
		return "/oauth2/authorize?" + form(Map.of("response_type", "code", "client_id", clientId, "redirect_uri",
				redirectUri, "scope", "records.read", "state", "test-state", "code_challenge", challenge(),
				"code_challenge_method", "S256", "resource", MCP_URL));
	}

	/** 로그인한 브라우저로 승인하고, 돌아갈 주소를 받는다. */
	public static URI approve(TestClient browser, String clientId, String redirectUri) {
		return answerConsent(browser, clientId, redirectUri, "&scope=records.read");
	}

	public static URI deny(TestClient browser, String clientId, String redirectUri) {
		return answerConsent(browser, clientId, redirectUri, "");
	}

	private static URI answerConsent(TestClient browser, String clientId, String redirectUri, String answer) {
		HttpResponse<String> page = browser.get(authorizePath(clientId, redirectUri), null);
		String state = query(page.uri()).get("state");
		HttpResponse<String> response = browser.postForm("/oauth2/authorize",
				form(Map.of("client_id", clientId)) + "&state=" + state + answer + "&_csrf=" + TestClient.csrf(page));
		return URI.create(response.headers().firstValue("Location").orElseThrow());
	}

	public HttpResponse<String> exchange(String clientId, String redirectUri, String code, String verifier) {
		return http.postForm("/oauth2/token", form(Map.of("grant_type", "authorization_code", "client_id", clientId,
				"redirect_uri", redirectUri, "code_verifier", verifier, "resource", MCP_URL)) + "&code=" + code);
	}

	public HttpResponse<String> refresh(String clientId, String refreshToken) {
		return http.postForm("/oauth2/token", form(Map.of("grant_type", "refresh_token", "client_id", clientId,
				"refresh_token", refreshToken, "resource", MCP_URL)));
	}

	/** 처음부터 끝까지 연결하고 토큰 응답을 돌려준다. */
	public JsonNode connect(TestClient browser, String clientId, String redirectUri) {
		String code = query(approve(browser, clientId, redirectUri)).get("code");
		return json(exchange(clientId, redirectUri, code, VERIFIER));
	}

	public HttpResponse<String> call(String token, String method, String params) {
		return http.postMcp(token,
				"{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"%s\",\"params\":%s}".formatted(method, params));
	}

	public static JsonNode json(HttpResponse<String> response) {
		return Fixtures.MAPPER.readTree(response.body());
	}

	/** 값은 주소에 적힌 그대로(인코딩된 채로) 둔다. */
	public static Map<String, String> query(URI uri) {
		return java.util.Arrays.stream(uri.getRawQuery().split("&"))
			.map(pair -> pair.split("=", 2))
			.collect(Collectors.toMap(pair -> pair[0], pair -> pair[1]));
	}

	private static String form(Map<String, String> fields) {
		return fields.entrySet()
			.stream()
			.map(field -> field.getKey() + "=" + URLEncoder.encode(field.getValue(), StandardCharsets.UTF_8))
			.collect(Collectors.joining("&"));
	}

	private static String challenge() {
		try {
			byte[] hash = MessageDigest.getInstance("SHA-256").digest(VERIFIER.getBytes(StandardCharsets.US_ASCII));
			return Base64.getUrlEncoder().withoutPadding().encodeToString(hash);
		}
		catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException(ex);
		}
	}

}
