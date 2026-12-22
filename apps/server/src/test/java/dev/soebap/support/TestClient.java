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

	private final HttpClient http = HttpClient.newBuilder()
		.cookieHandler(new CookieManager())
		.followRedirects(HttpClient.Redirect.NORMAL)
		.build();

	private final String baseUrl;

	public TestClient(int port) {
		this.baseUrl = "http://localhost:" + port;
	}

	public HttpResponse<String> get(String path, String token) {
		return send(request(path, token).GET());
	}

	public HttpResponse<String> postJson(String path, String token, String json) {
		return send(request(path, token).header("Content-Type", "application/json").POST(BodyPublishers.ofString(json)));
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

	private HttpRequest.Builder request(String path, String token) {
		HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(baseUrl + path));
		return (token != null) ? request.header("Authorization", "Bearer " + token) : request;
	}

	private HttpResponse<String> send(HttpRequest.Builder request) {
		try {
			return http.send(request.build(), BodyHandlers.ofString());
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
