package dev.soebap.workout.api;

import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** 그날 한 종목. 목표는 시작할 때 루틴에서 복사한 값이다. */
public record WorkoutSessionExerciseData(
		@NotNull UUID sessionId,
		@NotNull UUID exerciseId,
		@NotNull @Min(0) Integer position,
		@NotNull @Min(1) @Max(100) Integer targetSets,
		@NotNull @Min(1) @Max(1000) Integer minReps,
		@NotNull @Min(1) @Max(1000) Integer maxReps,
		@NotNull SessionExerciseStatus status) {

	@JsonIgnore
	@AssertTrue(message = "minReps는 maxReps보다 클 수 없습니다")
	public boolean isRepRangeValid() {
		return minReps == null || maxReps == null || minReps <= maxReps;
	}

}
