package dev.soebap.assistant.application;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Semaphore;

import dev.soebap.assistant.application.AssistantException.Reason;
import dev.soebap.assistant.application.AssistantModel.Answer;
import dev.soebap.assistant.application.AssistantModel.Turn;
import dev.soebap.assistant.application.Question.Status;
import dev.soebap.assistant.infra.ModelCallLog;
import dev.soebap.assistant.infra.ModelCallLog.Total;
import dev.soebap.assistant.infra.QuestionStore;
import dev.soebap.assistant.infra.QuestionStore.Conversation;
import dev.soebap.common.api.ApiException;
import dev.soebap.common.api.TooManyAttemptsException;
import dev.soebap.common.claude.ClaudePrices;
import dev.soebap.common.claude.ModelPrice;
import dev.soebap.common.sync.ErasureLock;
import dev.soebap.device.api.AuthenticatedDevice;
import dev.soebap.device.api.DeviceTokens;
import dev.soebap.nutrition.api.FoodEstimateUsage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 질문을 적고, 답을 얻고, 답을 적는다. 답을 얻는 데 1분 넘게 걸릴 수 있으므로 이 클래스에는 트랜잭션을 걸지 않는다. 걸면 그동안
 * DB 연결을 하나 붙잡아 동기화까지 막힌다.
 */
@Service
@EnableConfigurationProperties(AssistantProperties.class)
public class AssistantService {

	private static final Logger log = LoggerFactory.getLogger(AssistantService.class);

	/** 함께 보내는 앞선 질문의 수. 대화가 길어져도 비용이 계속 늘지 않게 한다. */
	private static final int MAX_HISTORY = 10;

	private static final Duration BUSY_RETRY = Duration.ofSeconds(10);

	public record Usage(boolean configured, YearMonth month, Total total, BigDecimal limitUsd, Instant resetsAt,
			FoodEstimateUsage.Total foodEstimates) {
	}

	private final AssistantModel model;

	private final QuestionStore questions;

	private final ModelCallLog calls;

	private final AssistantProperties properties;

	private final ModelPrice price;

	private final FoodEstimateUsage foodEstimates;

	private final DeviceTokens devices;

	private final ErasureLock erasure;

	private final Clock clock;

	private final ZoneId zone;

	private final Semaphore running;

	AssistantService(AssistantModel model, QuestionStore questions, ModelCallLog calls, AssistantProperties properties,
			ClaudePrices prices, FoodEstimateUsage foodEstimates, DeviceTokens devices, ErasureLock erasure, Clock clock,
			@Value("${soebap.time-zone}") ZoneId zone) {
		this.model = model;
		this.questions = questions;
		this.calls = calls;
		this.properties = properties;
		this.price = prices.of(properties.model());
		this.foodEstimates = foodEstimates;
		this.devices = devices;
		this.erasure = erasure;
		this.clock = clock;
		this.zone = zone;
		this.running = new Semaphore(properties.maxConcurrent());
	}

	/** 같은 {@code id}로 다시 보내면, 이미 답한 질문은 저장한 답을 돌려주고 실패한 질문은 다시 시도한다. */
	public Question ask(AuthenticatedDevice device, UUID id, UUID conversationId, String text) {
		UUID userId = device.userId();
		Question existing = questions.find(userId, id).orElse(null);
		if (existing != null && existing.status() == Status.ANSWERED) {
			return existing;
		}
		if (!model.isConfigured()) {
			throw toApiException(Reason.NOT_CONFIGURED);
		}
		checkMonthlyLimit(userId);
		if (!running.tryAcquire()) {
			throw new TooManyAttemptsException("ASSISTANT_BUSY", "다른 질문에 답하고 있습니다.", BUSY_RETRY);
		}
		try {
			Instant now = clock.instant();
			// 답하다 서버가 꺼진 질문은 제한 시간이 지난 뒤에 다시 시도할 수 있다.
			Instant abandonedBefore = now.minus(properties.timeout().multipliedBy(2));
			// 답을 기다리는 동안은 잠그지 않는다. 그사이 기록을 모두 지우면 이 질문도 지워져 답이 남지 않는다.
			erasure.using(() -> {
				devices.requireActive(device.deviceId());
				questions.start(userId, id, conversationId, text, now, abandonedBefore);
				return null;
			});
			return answer(userId, id, conversationId, text, LocalDate.ofInstant(now, zone));
		}
		finally {
			running.release();
		}
	}

	private Question answer(UUID userId, UUID id, UUID conversationId, String text, LocalDate today) {
		Answer answer = null;
		try {
			List<Turn> history = questions.answered(userId, conversationId, MAX_HISTORY, zone);
			answer = model.answer(userId, history, today, text, (outcome, usage) -> calls.add(userId, id, clock.instant(),
					properties.model(), outcome, usage, (usage != null) ? price.cost(usage) : null));
		}
		catch (AssistantException ex) {
			log.warn("질문에 답하지 못함: {} ({})", ex.reason(), ex.getMessage());
			throw toApiException(ex.reason());
		}
		finally {
			questions.finish(id, answer);
		}
		// 답하는 사이에 대화를 지웠으면 답도 남기지 않는다.
		return questions.find(userId, id).orElseThrow(AssistantService::notFound);
	}

	private void checkMonthlyLimit(UUID userId) {
		Usage usage = usage(userId);
		if (usage.total().costUsd().compareTo(usage.limitUsd()) >= 0) {
			throw new TooManyAttemptsException("MONTHLY_LIMIT_REACHED", "이번 달에 쓸 수 있는 금액을 다 썼습니다.",
					Duration.between(clock.instant(), usage.resetsAt()));
		}
	}

	public Usage usage(UUID userId) {
		YearMonth month = YearMonth.from(clock.instant().atZone(zone));
		Instant from = month.atDay(1).atStartOfDay(zone).toInstant();
		Instant until = month.plusMonths(1).atDay(1).atStartOfDay(zone).toInstant();
		return new Usage(model.isConfigured(), month, calls.total(userId, from, until), properties.monthlyLimitUsd(),
				until, foodEstimates.month(userId, month));
	}

	public List<Conversation> conversations(UUID userId) {
		return questions.conversations(userId);
	}

	public List<Question> conversation(UUID userId, UUID conversationId) {
		List<Question> found = questions.conversation(userId, conversationId);
		if (found.isEmpty()) {
			throw notFound();
		}
		return found;
	}

	public void deleteConversation(UUID userId, UUID conversationId) {
		questions.deleteConversation(userId, conversationId);
	}

	private static ApiException notFound() {
		return new ApiException(HttpStatus.NOT_FOUND, "CONVERSATION_NOT_FOUND", "없는 대화입니다.");
	}

	private static ApiException toApiException(Reason reason) {
		return switch (reason) {
			case NOT_CONFIGURED -> new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "ASSISTANT_NOT_CONFIGURED",
					"서버에 쓸 수 있는 Claude API 키가 없습니다.");
			case UNAVAILABLE ->
				new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "ASSISTANT_UNAVAILABLE", "지금은 Claude에 연결할 수 없습니다.");
			case TIMED_OUT -> new ApiException(HttpStatus.GATEWAY_TIMEOUT, "ASSISTANT_TIMEOUT", "답이 제시간에 끝나지 않았습니다.");
			case FAILED -> new ApiException(HttpStatus.BAD_GATEWAY, "ASSISTANT_FAILED", "답을 얻지 못했습니다.");
		};
	}

}
