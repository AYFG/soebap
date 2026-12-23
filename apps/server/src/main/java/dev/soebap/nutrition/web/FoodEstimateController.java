package dev.soebap.nutrition.web;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import dev.soebap.common.api.CurrentUser;
import dev.soebap.nutrition.application.FoodEstimateService;
import dev.soebap.nutrition.application.FoodNutrition;
import dev.soebap.nutrition.application.FoodPortion;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class FoodEstimateController {

	record EstimateFoods(@NotNull @Size(min = 1, max = 20) List<@NotNull @Valid FoodToEstimate> foods) {
	}

	record FoodToEstimate(@NotBlank @Size(min = 1, max = 100) String name,
			@NotNull @Min(1) @Max(9999) @Schema(description = "먹는 상태의 중량(g)") Integer grams) {
	}

	record FoodEstimates(@NotNull @Schema(description = "항상 true. 실제로 잰 값이 아니라 추정값이다") Boolean estimated,
			@NotNull @Schema(description = "물은 순서와 같다") List<@NotNull EstimatedFood> foods) {
	}

	record EstimatedFood(@NotNull String name, @NotNull Integer grams,
			@Schema(description = "적은 중량 전체의 값. 음식이 아니거나 알 수 없으면 네 값이 모두 null",
					types = { "integer", "null" }) Integer kcal,
			@Schema(types = { "number", "null" }) BigDecimal proteinG,
			@Schema(types = { "number", "null" }) BigDecimal carbsG,
			@Schema(types = { "number", "null" }) BigDecimal fatG) {

		static EstimatedFood of(FoodToEstimate food, FoodNutrition nutrition) {
			return new EstimatedFood(food.name(), food.grams(), nutrition.kcal(), nutrition.proteinG(),
					nutrition.carbsG(), nutrition.fatG());
		}

	}

	private final FoodEstimateService service;

	FoodEstimateController(FoodEstimateService service) {
		this.service = service;
	}

	@Operation(operationId = "estimateFoods", summary = "음식 이름과 중량으로 영양을 추정한다. 같은 음식과 중량은 저장해 둔 값을 준다")
	@PostMapping("/api/v1/food-estimates")
	FoodEstimates estimate(@AuthenticationPrincipal CurrentUser user, @Valid @RequestBody EstimateFoods body) {
		Map<FoodPortion, FoodNutrition> found = service.estimate(user.userId(),
				body.foods().stream().map(FoodEstimateController::toPortion).toList());
		return new FoodEstimates(true,
				body.foods().stream().map(food -> EstimatedFood.of(food, found.get(toPortion(food)))).toList());
	}

	private static FoodPortion toPortion(FoodToEstimate food) {
		return new FoodPortion(food.name(), food.grams());
	}

}
