package dev.soebap.nutrition.api;

import java.time.Instant;
import java.time.LocalDate;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 끼니 */
public record NutritionMealData(
		@NotNull MealSlot slot,
		@NotNull MealStatus status,
		@NotNull LocalDate date,
		Instant eatenAt,
		@Size(max = 1000) String note) {

}
