package dev.soebap.workout.api;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import jakarta.validation.constraints.NotNull;

/** 운동 한 번 */
public record WorkoutSessionData(
		@NotNull UUID routineId,
		@NotNull LocalDate date,
		Instant startedAt,
		Instant endedAt,
		@NotNull Boolean autoEnded) {

}
