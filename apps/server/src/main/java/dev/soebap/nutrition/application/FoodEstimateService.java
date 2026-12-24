package dev.soebap.nutrition.application;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Semaphore;
import java.util.stream.IntStream;

import dev.soebap.common.api.ApiException;
import dev.soebap.common.api.TooManyAttemptsException;
import dev.soebap.common.claude.ClaudePrices;
import dev.soebap.common.claude.ModelPrice;
import dev.soebap.common.claude.TokenUsage;
import dev.soebap.nutrition.api.FoodEstimateUsage;
import dev.soebap.nutrition.api.FoodEstimates;
import dev.soebap.nutrition.application.FoodEstimator.Estimate;
import dev.soebap.nutrition.application.FoodEstimator.Result;
import dev.soebap.nutrition.application.ModelCallException.Reason;
import dev.soebap.nutrition.infra.FoodEstimateLog;
import dev.soebap.nutrition.infra.FoodEstimateLog.Status;
import dev.soebap.nutrition.infra.FoodEstimateStore;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 저장해 둔 추정값을 먼저 찾고, 없는 것만 모아 한 번에 묻는다. 묻는 동안 DB 연결을 붙잡지 않게 이 클래스에는 트랜잭션을 걸지 않는다.
 */
@Service
@EnableConfigurationProperties(FoodEstimateProperties.class)
public class FoodEstimateService implements FoodEstimateUsage, FoodEstimates {

	private static final Logger log = LoggerFactory.getLogger(FoodEstimateService.class);

	/** 앱이 음식 하나에 적을 수 있는 가장 큰 중량 */
	private static final int MAX_GRAMS = 9999;

	private static final Duration BUSY_RETRY = Duration.ofSeconds(5);

	private final FoodEstimator estimator;

	private final FoodEstimateStore store;

	private final FoodEstimateLog calls;

	private final FoodEstimateProperties properties;

	private final ModelPrice price;

	private final Clock clock;

	private final ZoneId zone;

	private final Semaphore running;

	FoodEstimateService(FoodEstimator estimator, FoodEstimateStore store, FoodEstimateLog calls,
			FoodEstimateProperties properties, ClaudePrices prices, Clock clock,
			@Value("${soebap.time-zone}") ZoneId zone) {
		this.estimator = estimator;
		this.store = store;
		this.calls = calls;
		this.properties = properties;
		this.price = prices.of(properties.model());
		this.clock = clock;
		this.zone = zone;
		this.running = new Semaphore(properties.maxConcurrent());
	}

	/**
	 * @param refresh 저장해 둔 값을 쓰지 않고 새로 추정해 바꿔 둘 음식
	 * @return 물은 음식마다의 영양. 같은 음식을 두 번 물으면 한 번만 추정한다
	 */
	public Map<FoodPortion, FoodNutrition> estimate(UUID userId, List<FoodPortion> foods, Set<FoodPortion> refresh) {
		Map<FoodPortion, FoodNutrition> found = new HashMap<>();
		List<FoodPortion> missing = foods.stream().distinct().filter(food -> {
			if (refresh.contains(food)) {
				return true;
			}
			store.find(food, properties.model()).ifPresent(nutrition -> found.put(food, nutrition));
			return !found.containsKey(food);
		}).toList();
		if (missing.isEmpty()) {
			return found;
		}
		if (!estimator.isConfigured()) {
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "ESTIMATE_NOT_CONFIGURED",
					"서버에 Claude API 키가 없습니다.");
		}
		if (!running.tryAcquire()) {
			throw new TooManyAttemptsException("ESTIMATE_BUSY", "다른 음식을 추정하고 있습니다.", BUSY_RETRY);
		}
		try {
			found.putAll(ask(userId, missing, refresh));
			return found;
		}
		finally {
			running.release();
		}
	}

	@Override
	public List<Nutrition> estimateIfPossible(UUID userId, List<Food> foods) {
		List<FoodPortion> portions = foods.stream().map(food -> new FoodPortion(food.name(), food.grams())).toList();
		Map<FoodPortion, FoodNutrition> found;
		try {
			found = estimate(userId, portions, Set.of());
		}
		catch (ApiException ex) {
			found = Map.of();
		}
		Map<FoodPortion, FoodNutrition> known = found;
		return portions.stream()
			.map(portion -> known.getOrDefault(portion, FoodNutrition.UNKNOWN))
			.map(each -> new Nutrition(each.kcal(), each.proteinG(), each.carbsG(), each.fatG()))
			.toList();
	}

	private Map<FoodPortion, FoodNutrition> ask(UUID userId, List<FoodPortion> foods, Set<FoodPortion> refresh) {
		UUID id = start(userId);
		try {
			Result result = estimator.estimate(foods);
			if (!isValid(result, foods)) {
				throw new ModelCallException(Reason.FAILED, "값이 정한 범위를 벗어남", result.usage());
			}
			calls.finish(id, Status.SUCCEEDED, result.usage(), cost(result.usage()));
			Map<FoodPortion, FoodNutrition> estimated = new HashMap<>();
			for (int i = 0; i < foods.size(); i++) {
				FoodPortion food = foods.get(i);
				FoodNutrition nutrition = result.foods()
					.get(i)
					.map(estimate -> FoodNutrition.of(food, estimate))
					.orElse(FoodNutrition.UNKNOWN);
				if (refresh.contains(food)) {
					store.replace(food, properties.model(), nutrition, clock.instant());
				}
				else {
					store.save(food, properties.model(), nutrition, clock.instant());
				}
				estimated.put(food, nutrition);
			}
			return estimated;
		}
		catch (ModelCallException ex) {
			log.warn("영양 추정 실패: {} ({})", ex.reason(), ex.getMessage());
			calls.finish(id, Status.valueOf(ex.reason().name()), ex.usage(), cost(ex.usage()));
			throw toApiException(ex.reason());
		}
	}

	private UUID start(UUID userId) {
		Instant now = clock.instant();
		LocalDate today = LocalDate.ofInstant(now, zone);
		return calls.start(userId, today, now, properties.model(), properties.dailyLimit())
			.orElseThrow(() -> new TooManyAttemptsException("DAILY_LIMIT_REACHED", "오늘 추정할 수 있는 횟수를 넘었습니다.",
					Duration.between(now, today.plusDays(1).atStartOfDay(zone))));
	}

	private static boolean isValid(Result result, List<FoodPortion> asked) {
		return result.foods().size() == asked.size() && IntStream.range(0, asked.size())
			.allMatch(i -> result.foods().get(i).map(estimate -> isPossible(estimate, asked.get(i))).orElse(true));
	}

	private static boolean isPossible(Estimate estimate, FoodPortion asked) {
		Integer portion = estimate.portionGrams();
		return estimate.per100g().isPossible()
				&& (asked.grams() != null || (portion != null && portion >= 1 && portion <= MAX_GRAMS));
	}

	private BigDecimal cost(TokenUsage usage) {
		return (usage != null) ? price.cost(usage) : null;
	}

	@Override
	public Total month(UUID userId, YearMonth month) {
		return calls.total(userId, month, LocalDate.ofInstant(clock.instant(), zone), properties.dailyLimit());
	}

	private static ApiException toApiException(Reason reason) {
		return switch (reason) {
			case UNAVAILABLE ->
				new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "ESTIMATE_UNAVAILABLE", "지금은 영양을 추정할 수 없습니다.");
			case TIMED_OUT -> new ApiException(HttpStatus.GATEWAY_TIMEOUT, "ESTIMATE_TIMEOUT", "추정이 제시간에 끝나지 않았습니다.");
			case FAILED -> new ApiException(HttpStatus.BAD_GATEWAY, "ESTIMATE_FAILED", "영양을 추정하지 못했습니다.");
		};
	}

}
