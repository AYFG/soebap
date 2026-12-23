package dev.soebap.body.api;

import java.math.BigDecimal;
import java.time.LocalDate;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * 목표와 계산에 쓴 신체 정보. 칼로리만 직접 정할 수 있게 나머지는 비울 수 있다.
 * @param weeklyLossKg 한 주에 줄일 체중. 늘리는 목표면 음수
 */
public record BodyGoalData(
		@NotNull LocalDate startDate,
		@DecimalMin("1") @Digits(integer = 3, fraction = 2) BigDecimal targetWeightKg,
		@Digits(integer = 2, fraction = 2) BigDecimal weeklyLossKg,
		@NotNull @Min(0) @Max(20000) Integer kcal,
		@Min(0) @Max(1000) Integer proteinG,
		Sex sex,
		@DecimalMin("1") @DecimalMax("299.9") @Digits(integer = 3, fraction = 1) BigDecimal heightCm,
		@Min(1900) @Max(2100) Integer birthYear,
		ActivityLevel activity) {

}
