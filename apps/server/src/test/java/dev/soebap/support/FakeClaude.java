package dev.soebap.support;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Queue;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import tools.jackson.databind.JsonNode;

/** 진짜 Claude API 대신 부르는 HTTP 서버. 받은 요청을 모으고, 미리 정한 응답을 차례로 돌려준다. */
public class FakeClaude {

	private final List<JsonNode> requests = new CopyOnWriteArrayList<>();

	private final List<String> keys = new CopyOnWriteArrayList<>();

	private final Queue<HttpHandler> answers = new ConcurrentLinkedQueue<>();

	private final HttpServer server;

	public FakeClaude() {
		try {
			server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		}
		catch (IOException ex) {
			throw new UncheckedIOException(ex);
		}
		server.setExecutor(Executors.newCachedThreadPool(Thread.ofPlatform().daemon().factory()));
		server.createContext("/v1/messages", exchange -> {
			byte[] body = exchange.getRequestBody().readAllBytes();
			// 요청에 따라 다르게 답하는 처리기가 다시 읽을 수 있게 한다.
			exchange.setStreams(new ByteArrayInputStream(body), null);
			requests.add(Fixtures.MAPPER.readTree(body));
			keys.add(exchange.getRequestHeaders().getFirst("Authorization"));
			HttpHandler answer = answers.poll();
			if (answer == null) {
				respond(exchange, 500, "{}");
				return;
			}
			answer.handle(exchange);
		});
		server.start();
	}

	public String url() {
		return "http://127.0.0.1:" + server.getAddress().getPort();
	}

	public void reset() {
		requests.clear();
		keys.clear();
		answers.clear();
	}

	public List<JsonNode> requests() {
		return requests;
	}

	public List<String> keys() {
		return keys;
	}

	public FakeClaude then(HttpHandler answer) {
		answers.add(answer);
		return this;
	}

	public FakeClaude thenText(String text) {
		return then(message("end_turn", text(text)));
	}

	public FakeClaude thenTools(String... toolUses) {
		return then(message("tool_use", String.join(",", toolUses)));
	}

	public FakeClaude thenError(int status, String type) {
		return then(exchange -> respond(exchange, status,
				"{\"type\":\"error\",\"error\":{\"type\":\"%s\",\"message\":\"시험용 오류\"}}".formatted(type)));
	}

	public static String text(String text) {
		return "{\"type\":\"text\",\"text\":%s}".formatted(Fixtures.MAPPER.writeValueAsString(text));
	}

	public static String toolUse(String id, String name, String input) {
		return "{\"type\":\"tool_use\",\"id\":\"%s\",\"name\":\"%s\",\"input\":%s}".formatted(id, name, input);
	}

	/** 생각한 내용이 먼저 오는 응답. 토큰은 새 입력 100, 캐시 쓰기 1000, 캐시 읽기 2000, 출력 300이다. */
	public static HttpHandler message(String stopReason, String content) {
		String body = """
				{"id":"msg_test","type":"message","role":"assistant","model":"claude-sonnet-5-6",
				 "content":[{"type":"thinking","thinking":"","signature":"test-signature"},%s],
				 "stop_reason":"%s","stop_sequence":null,
				 "usage":{"input_tokens":100,"cache_creation_input_tokens":1000,"cache_read_input_tokens":2000,"output_tokens":300}}"""
			.formatted(content, stopReason);
		return exchange -> respond(exchange, 200, body);
	}

	private static void respond(HttpExchange exchange, int status, String body) throws IOException {
		byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
		exchange.getResponseHeaders().add("Content-Type", "application/json");
		exchange.sendResponseHeaders(status, bytes.length);
		exchange.getResponseBody().write(bytes);
		exchange.close();
	}

}
