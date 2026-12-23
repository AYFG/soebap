package dev.soebap.support;

import java.io.IOException;
import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** 진짜 HTTP로 서버를 부른다. 브라우저처럼 쿠키를 기억하고 리다이렉트를 따라간다. */
public class TestClient {

	private static final Pattern CSRF = Pattern.compile("name=\"_csrf\"[^>]*value=\"([^\"]+)\"");

	private static final Pattern CODE = Pattern.compile("<dd>([0-9A-Z]{10})</dd>");

	private final CookieManager cookies = new CookieManager();

	private final HttpClient stopAtRedirect = HttpClient.newBuilder().cookieHandler(cookies).build();

	private final HttpClient http = HttpClient.newBuilder()
		.cookieHandler(cookies)
		.followRedirects(HttpClient.Redirect.NORMAL)
		.build();

	private final String baseUrl;

	public TestClient(int port) {
		this.baseUrl = "http://localhost:" + port;
	}

	public HttpResponse<String> get(String path, String token) {
		return send(request(path, token).header("Accept", "text/html,*/*;q=0.8").GET());
	}

	public HttpResponse<String> getWithoutRedirect(String path) {
		return send(stopAtRedirect, request(path, null).GET());
	}

	public HttpResponse<String> delete(String path, String token) {
		return send(request(path, token).DELETE());
	}

	public HttpResponse<String> postJson(String path, String token, String json) {
		return send(request(path, token).header("Content-Type", "application/json").POST(BodyPublishers.ofString(json)));
	}

	public HttpResponse<String> postPhoto(String path, String token, byte[] jpeg) {
		return send(request(path, token).header("Content-Type", "image/jpeg").POST(BodyPublishers.ofByteArray(jpeg)));
	}

	/** 화면을 열어 CSRF 토큰을 얻은 뒤 양식을 보낸다. */
	public HttpResponse<String> submitForm(String page, String action, String fields) {
		String csrf = find(CSRF, get(page, null).body());
		String form = fields + "&_csrf=" + URLEncoder.encode(csrf, StandardCharsets.UTF_8);
		return send(request(action, null).header("Content-Type", "application/x-www-form-urlencoded")
			.POST(BodyPublishers.ofString(form)));
	}

	public HttpResponse<String> login(String username, String password) {
		return submitForm("/login", "/login", "username=" + username + "&password=" + password);
	}

	/** 로그인한 상태에서 등록 코드를 만든다. */
	public String issuePairingCode() {
		return find(CODE, submitForm("/connect", "/connect/pairing-code", "").body());
	}

	/** 시험용 계정으로 휴대폰을 등록하고 기기 토큰을 받는다. 앞서 등록한 휴대폰은 끊긴다. */
	public String pair() {
		login("tester", "test-only-long-password");
		String body = postJson("/api/v1/devices/pair", null,
				"{\"code\":\"%s\",\"deviceName\":\"시험용\"}".formatted(issuePairingCode()))
			.body();
		return Fixtures.MAPPER.readTree(body).required("deviceToken").stringValue();
	}

	/** 리다이렉트를 따라가지 않고 양식을 보낸다. 다른 사이트로 돌아가는 주소를 확인할 때 쓴다. */
	public HttpResponse<String> postForm(String path, String fields) {
		return send(stopAtRedirect, request(path, null).header("Content-Type", "application/x-www-form-urlencoded")
			.POST(BodyPublishers.ofString(fields)));
	}

	/** 로그인한 화면의 자바스크립트처럼 CSRF 토큰을 헤더에 넣어 JSON을 보낸다. */
	public HttpResponse<String> postJsonFrom(String page, String path, String json) {
		String csrf = find(CSRF, get(page, null).body());
		return send(request(path, null).header("Content-Type", "application/json")
			.header("X-CSRF-TOKEN", csrf)
			.POST(BodyPublishers.ofString(json)));
	}

	/** 화면을 열어 CSRF 토큰을 얻는다. */
	public static String csrf(HttpResponse<String> page) {
		return URLEncoder.encode(find(CSRF, page.body()), StandardCharsets.UTF_8);
	}

	public HttpResponse<String> postMcp(String token, String json) {
		return send(request("/mcp", token).header("Content-Type", "application/json")
			.header("Accept", "application/json, text/event-stream")
			.POST(BodyPublishers.ofString(json)));
	}

	private HttpRequest.Builder request(String path, String token) {
		HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(baseUrl + path));
		return (token != null) ? request.header("Authorization", "Bearer " + token) : request;
	}

	private HttpResponse<String> send(HttpRequest.Builder request) {
		return send(http, request);
	}

	private static HttpResponse<String> send(HttpClient client, HttpRequest.Builder request) {
		try {
			return client.send(request.build(), BodyHandlers.ofString());
		}
		catch (IOException ex) {
			throw new IllegalStateException(ex);
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
			throw new IllegalStateException(ex);
		}
	}

	private static String find(Pattern pattern, String html) {
		Matcher matcher = pattern.matcher(html);
		if (!matcher.find()) {
			throw new AssertionError("화면에서 찾지 못함: " + pattern);
		}
		return matcher.group(1);
	}

}
