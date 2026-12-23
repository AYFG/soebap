package dev.soebap.assistant.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import dev.soebap.nutrition.api.MealSlot;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/** 사용자가 먹었다고 말한 한 끼. 기록이 아니라 제안이며, 사용자가 누르면 앱이 저장한다. */
public record MealSuggestion(@NotNull @Schema(description = "말하지 않았으면 질문한 날") LocalDate date,
		@Schema(description = "말하지 않아 알 수 없으면 null. 앱에서 고르게 한다", types = { "string", "null" }) MealSlot slot,
		@NotNull List<@NotNull SuggestedFood> foods) {

	/** 값의 이름, 범위, 자릿수는 {@code nutrition_meal_item}과 같다. 영양은 사용자가 말한 값이 아니면 추정값이다. */
	public record SuggestedFood(@NotNull String name, @NotNull @Schema(description = "1–9999") Integer grams,
			@NotNull @Schema(description = "중량을 말하지 않아 흔한 양으로 짐작했으면 true") Boolean gramsEstimated,
			@Schema(description = "중량 전체의 값. 추정하지 못했으면 네 값이 모두 null",
					types = { "integer", "null" }) Integer kcal,
			@Schema(types = { "number", "null" }) BigDecimal proteinG,
			@Schema(types = { "number", "null" }) BigDecimal carbsG,
			@Schema(types = { "number", "null" }) BigDecimal fatG,
			@NotNull @ArraySchema(arraySchema = @Schema(description = "네 값 가운데 사용자가 직접 말한 것의 이름. 나머지는 추정값이다"),
					schema = @Schema(allowableValues = { "kcal", "proteinG", "carbsG", "fatG" })) List<@NotNull String> statedValues) {
	}

}
