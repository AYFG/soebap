package dev.soebap.nutrition.infra;

import java.io.InterruptedIOException;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

import com.anthropic.client.AnthropicClient;
import com.anthropic.client.okhttp.AnthropicOkHttpClient;
import com.anthropic.core.JsonValue;
import com.anthropic.errors.AnthropicException;
import com.anthropic.errors.AnthropicIoException;
import com.anthropic.errors.AnthropicServiceException;
import com.anthropic.errors.BadRequestException;
import com.anthropic.errors.ContentTooLargeException;
import com.anthropic.errors.UnprocessableEntityException;
import com.anthropic.models.messages.ContentBlock;
import com.anthropic.models.messages.JsonOutputFormat;
import com.anthropic.models.messages.Message;
import com.anthropic.models.messages.MessageCreateParams;
import com.anthropic.models.messages.OutputConfig;
import com.anthropic.models.messages.StopReason;
import dev.soebap.common.claude.TokenUsage;
import dev.soebap.nutrition.application.ModelCallException;
import dev.soebap.nutrition.application.ModelCallException.Reason;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.util.StringUtils;

/** Claude를 한 번 불러 정한 모양의 JSON을 받는다. 거절과 오류를 {@link ModelCallException}으로 바꾼다. */
class ClaudeJson implements AutoCloseable {

	record Answer<T>(T value, TokenUsage usage) {
	}

	private final JsonMapper jsonMapper;

	/** 키가 없으면 {@code null} */
	private final AnthropicClient client;

	ClaudeJson(String apiKey, URI baseUrl, Duration timeout, JsonMapper jsonMapper) {
		this.jsonMapper = jsonMapper;
		this.client = StringUtils.hasText(apiKey) ? connect(apiKey, baseUrl, timeout) : null;
	}

	private static AnthropicClient connect(String apiKey, URI baseUrl, Duration timeout) {
		return AnthropicOkHttpClient.builder()
			.apiKey(apiKey)
			.baseUrl(baseUrl.toString())
			.timeout(timeout)
			// 시간 제한은 시도마다 새로 시작한다. 다시 시도하면 앱이 기다리는 시간을 넘기므로 재시도는 앱에 맡긴다.
			.maxRetries(0)
			.build();
	}

	boolean isConfigured() {
		return client != null;
	}

	@Override
	public void close() {
		if (client != null) {
			client.close();
		}
	}

	/**
	 * @param type 스키마와 같은 모양
	 * @param convert 받은 값을 바꾼다. 여기서 나는 오류도 형식이 다른 것으로 본다
	 */
	<T, R> Answer<R> ask(MessageCreateParams request, Class<T> type, Function<T, R> convert) {
		if (client == null) {
			throw new ModelCallException(Reason.UNAVAILABLE, "API 키가 없음");
		}
		Message message = send(request);
		TokenUsage usage = new TokenUsage(message.usage().inputTokens(),
				message.usage().cacheCreationInputTokens().orElse(0L),
				message.usage().cacheReadInputTokens().orElse(0L), message.usage().outputTokens());
		// 거절, 길이 초과, 형식 불일치도 HTTP 200으로 온다. 끝까지 답했을 때만 내용을 읽는다.
		StopReason stopReason = message.stopReason().orElse(null);
		if (!StopReason.END_TURN.equals(stopReason)) {
			throw new ModelCallException(Reason.FAILED, "끝까지 답하지 않음: " + stopReason, usage);
		}
		try {
			return new Answer<>(convert.apply(jsonMapper.readValue(text(message), type)), usage);
		}
		catch (JacksonException | IllegalArgumentException | NullPointerException ex) {
			// 예외 메시지에 음식 이름이 섞일 수 있어 남기지 않는다.
			throw new ModelCallException(Reason.FAILED, "답이 정한 형식이 아님", usage);
		}
	}

	private Message send(MessageCreateParams request) {
		try {
			return client.messages().create(request);
		}
		catch (BadRequestException | ContentTooLargeException | UnprocessableEntityException ex) {
			throw new ModelCallException(Reason.FAILED, describe(ex));
		}
		catch (AnthropicServiceException ex) {
			throw new ModelCallException(Reason.UNAVAILABLE, describe(ex));
		}
		catch (AnthropicIoException ex) {
			throw isTimeout(ex) ? new ModelCallException(Reason.TIMED_OUT, "시간 초과")
					: new ModelCallException(Reason.UNAVAILABLE, "연결 실패");
		}
		catch (AnthropicException ex) {
			throw new ModelCallException(Reason.FAILED, "응답을 읽지 못함: " + ex.getClass().getSimpleName());
		}
	}

	private static String text(Message message) {
		return message.content()
			.stream()
			.filter(ContentBlock::isText)
			.map(block -> block.asText().text())
			.reduce((first, last) -> last)
			.orElse("");
	}

	private static boolean isTimeout(Throwable ex) {
		for (Throwable cause = ex; cause != null; cause = cause.getCause()) {
			if (cause instanceof InterruptedIOException) {
				return true;
			}
		}
		return false;
	}

	/** 오류 본문은 남기지 않고, 문의할 때 쓰는 요청 번호만 남긴다. */
	private static String describe(AnthropicServiceException ex) {
		return "HTTP %d, %s, %s".formatted(ex.statusCode(), ex.type().map(Object::toString).orElse("-"),
				ex.requestId().orElse("-"));
	}

	/** {@code foods} 배열 하나를 받는 설정. 숫자의 범위와 글자 수는 스키마로 정할 수 없어 받은 뒤에 확인한다. */
	static OutputConfig listOfFoods(Map<String, Object> properties) {
		JsonOutputFormat.Schema.Builder schema = JsonOutputFormat.Schema.builder();
		object(Map.of("foods", Map.of("type", "array", "items", object(properties))))
			.forEach((key, value) -> schema.putAdditionalProperty(key, JsonValue.from(value)));
		return OutputConfig.builder()
			// 제한 시간 안에 끝나야 하고 깊은 추론이 필요한 일이 아니다.
			.effort(OutputConfig.Effort.LOW)
			.format(JsonOutputFormat.builder().schema(schema.build()).build())
			.build();
	}

	private static Map<String, Object> object(Map<String, Object> properties) {
		return Map.of("type", "object", "properties", properties, "required", List.copyOf(properties.keySet()),
				"additionalProperties", false);
	}

}
