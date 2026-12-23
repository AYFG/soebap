package dev.soebap.nutrition.api;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/** 영양 추정이 쓴 양. 다른 Claude 기능의 사용량과 함께 보여 줄 때 쓴다. */
public interface FoodEstimateUsage {

	@Schema(name = "FoodEstimateUsage")
	record Total(@NotNull @Schema(description = "이번 달에 Claude를 부른 횟수. 저장해 둔 값을 쓴 것은 뺀다") Long calls,
			@NotNull Long inputTokens, @NotNull Long outputTokens, @NotNull BigDecimal costUsd,
			@NotNull @Schema(description = "오늘 부른 횟수") Long callsToday,
			@NotNull @Schema(description = "하루에 부를 수 있는 횟수") Integer dailyLimit) {
	}

	Total month(UUID userId, YearMonth month);

}
