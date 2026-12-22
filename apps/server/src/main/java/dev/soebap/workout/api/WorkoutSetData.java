package dev.soebap.workout.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** 완료한 세트 */
public record WorkoutSetData(
		@NotNull UUID sessionExerciseId,
		@NotNull @Min(1) @Max(1000) Integer setNumber,
		@NotNull @Digits(integer = 3, fraction = 2) BigDecimal weightKg,
		@NotNull @Min(0) @Max(1000) Integer reps,
		@NotNull Boolean isWarmup,
		@Min(7) @Max(10) Integer rpe,
		Instant completedAt) {

}
