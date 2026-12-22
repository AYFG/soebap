package dev.soebap.workout.api;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** 유산소 */
public record WorkoutCardioData(
		@NotNull CardioKind kind,
		@NotNull LocalDate date,
		@NotNull @Min(1) @Max(86400) Integer durationSeconds,
		@Min(0) @Max(1000000) Integer distanceMeters,
		@DecimalMin("0") @Digits(integer = 3, fraction = 1) BigDecimal speedLevel,
		@DecimalMin("0") @Digits(integer = 3, fraction = 1) BigDecimal incline,
		@DecimalMin("0") @Digits(integer = 3, fraction = 1) BigDecimal resistance,
		UUID sessionId) {

}
