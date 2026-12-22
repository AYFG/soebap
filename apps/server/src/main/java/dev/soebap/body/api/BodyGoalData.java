package dev.soebap.body.api;

import java.math.BigDecimal;
import java.time.LocalDate;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** 목표와 계산에 쓴 신체 정보 */
public record BodyGoalData(
		@NotNull LocalDate startDate,
		@NotNull @DecimalMin("1") @Digits(integer = 3, fraction = 2) BigDecimal targetWeightKg,
		@NotNull @DecimalMin("0") @Digits(integer = 2, fraction = 2) BigDecimal weeklyLossKg,
		@NotNull @Min(0) @Max(20000) Integer kcal,
		@NotNull @Min(0) @Max(1000) Integer proteinG,
		@NotNull Sex sex,
		@NotNull @DecimalMin("1") @DecimalMax("299.9") @Digits(integer = 3, fraction = 1) BigDecimal heightCm,
		@NotNull @Min(1900) @Max(2100) Integer birthYear,
		@NotNull ActivityLevel activity) {

}
