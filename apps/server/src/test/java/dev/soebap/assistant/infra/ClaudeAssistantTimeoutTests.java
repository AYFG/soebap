package dev.soebap.assistant.infra;

import java.math.BigDecimal;
import java.net.URI;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;

import com.sun.net.httpserver.HttpHandler;
import dev.soebap.assistant.application.AssistantException;
import dev.soebap.assistant.application.AssistantException.Reason;
import dev.soebap.assistant.application.AssistantProperties;
import dev.soebap.assistant.application.MealSuggester;
import dev.soebap.mcp.api.ReadTools;
import dev.soebap.support.FakeClaude;
import dev.soebap.support.Fixtures;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * 질문 하나의 제한 시간. 걸린 시간을 재지 않고 결과로만 확인한다. PC가 바쁘면 걸린 시간은 얼마든지 늘어난다.
 */
class ClaudeAssistantTimeoutTests {

	private final FakeClaude claude = new FakeClaude();

	private final CountDownLatch finished = new CountDownLatch(1);

	@AfterEach
	void 기다리는_응답을_놓아준다() {
		finished.countDown();
	}

	/** 부를 때마다 제한 시간을 새로 주면 다섯 번 모두 제시간에 끝나 답이 나온다. 바빠서 더 늦어져도 결과는 시간 초과다. */
	@Test
	void 여러_번_부르는_시간을_더해_제한한다() {
		HttpHandler tools = FakeClaude.message("tool_use", FakeClaude.toolUse("toolu_1", "get_weekly_review", "{}"));
		for (int i = 0; i < 4; i++) {
			claude.then(exchange -> {
				pause(600);
				tools.handle(exchange);
			});
		}
		claude.thenText("답");
		assertThat(failure(Duration.ofSeconds(2)).reason()).isEqualTo(Reason.TIMED_OUT);
	}

	@Test
	void 답이_오지_않으면_시간_초과다() {
		claude.then(exchange -> {
			try {
				finished.await();
			}
			catch (InterruptedException ex) {
				Thread.currentThread().interrupt();
			}
		});
		assertThat(failure(Duration.ofMillis(300)).reason()).isEqualTo(Reason.TIMED_OUT);
	}

	@Test
	void 남은_시간이_1ms보다_짧으면_부르지_않는다() {
		assertThat(failure(Duration.ofNanos(900_000)).reason()).isEqualTo(Reason.TIMED_OUT);
		assertThat(claude.requests()).isEmpty();
	}

	private AssistantException failure(Duration timeout) {
		ReadTools tools = mock(ReadTools.class);
		when(tools.list()).thenReturn(List.of());
		when(tools.call(any(), any())).thenReturn(new ReadTools.Result("{}", false));
		ClaudeAssistant assistant = new ClaudeAssistant(new AssistantProperties("test-only-key", URI.create(claude.url()),
				"claude-sonnet-5-6", "low", BigDecimal.ONE, 2, timeout), tools, mock(MealSuggester.class), Fixtures.MAPPER);
		try {
			return catchThrowableOfType(AssistantException.class, () -> assistant.answer(UUID.randomUUID(), List.of(),
					LocalDate.of(2030, 1, 28), "질문", (outcome, usage) -> {
					}));
		}
		finally {
			assistant.close();
		}
	}

	private static void pause(long millis) {
		try {
			Thread.sleep(millis);
		}
		catch (InterruptedException ex) {
			Thread.currentThread().interrupt();
		}
	}

}
