package dev.soebap.workout.api;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 종목 */
public record WorkoutExerciseData(
		@NotBlank @Size(max = 100) String name,
		@NotNull BodyPart bodyPart,
		@NotNull Equipment equipment,
		@DecimalMin("0") @Digits(integer = 3, fraction = 2) BigDecimal barWeightKg,
		@NotNull @Min(0) @Max(3600) Integer restSeconds,
		@NotNull @DecimalMin("0.01") @Digits(integer = 3, fraction = 2) BigDecimal incrementKg) {

}
