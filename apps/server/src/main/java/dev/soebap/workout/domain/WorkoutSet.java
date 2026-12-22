package dev.soebap.workout.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import dev.soebap.common.sync.SyncedEntity;
import dev.soebap.workout.api.WorkoutSetData;
import jakarta.persistence.Entity;

/** 완료한 세트 */
@Entity
public class WorkoutSet extends SyncedEntity<WorkoutSetData> {

	private UUID sessionExerciseId;

	private int setNumber;

	private BigDecimal weightKg;

	private int reps;

	private boolean warmup;

	private Integer rpe;

	private Instant completedAt;

	@Override
	protected void overwrite(WorkoutSetData data) {
		this.sessionExerciseId = data.sessionExerciseId();
		this.setNumber = data.setNumber();
		this.weightKg = data.weightKg();
		this.reps = data.reps();
		this.warmup = data.isWarmup();
		this.rpe = data.rpe();
		this.completedAt = data.completedAt();
	}

	@Override
	protected WorkoutSetData toData() {
		return new WorkoutSetData(sessionExerciseId, setNumber, weightKg, reps, warmup, rpe, completedAt);
	}

}
