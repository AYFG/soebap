package dev.soebap.nutrition.api;

import java.math.BigDecimal;
import java.util.UUID;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 끼니에 먹은 음식 하나 */
public record NutritionMealItemData(
		@NotNull UUID mealId,
		@NotBlank @Size(max = 100) String name,
		@NotBlank @Size(max = 50) String amount,
		@Min(0) @Max(20000) Integer kcal,
		@DecimalMin("0") @Digits(integer = 3, fraction = 1) BigDecimal proteinG,
		@DecimalMin("0") @Digits(integer = 3, fraction = 1) BigDecimal carbsG,
		@DecimalMin("0") @Digits(integer = 3, fraction = 1) BigDecimal fatG,
		@NotNull FoodSource source) {

}
