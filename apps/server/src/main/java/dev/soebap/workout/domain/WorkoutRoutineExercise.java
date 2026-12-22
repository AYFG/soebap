package dev.soebap.workout.domain;

import java.util.UUID;

import dev.soebap.common.sync.SyncedEntity;
import dev.soebap.workout.api.WorkoutRoutineExerciseData;
import jakarta.persistence.Entity;

/** 루틴에 넣은 종목 */
@Entity
public class WorkoutRoutineExercise extends SyncedEntity<WorkoutRoutineExerciseData> {

	private UUID routineId;

	private UUID exerciseId;

	private int position;

	private int targetSets;

	private int minReps;

	private int maxReps;

	@Override
	protected void overwrite(WorkoutRoutineExerciseData data) {
		this.routineId = data.routineId();
		this.exerciseId = data.exerciseId();
		this.position = data.position();
		this.targetSets = data.targetSets();
		this.minReps = data.minReps();
		this.maxReps = data.maxReps();
	}

	@Override
	protected WorkoutRoutineExerciseData toData() {
		return new WorkoutRoutineExerciseData(routineId, exerciseId, position, targetSets, minReps, maxReps);
	}

}
