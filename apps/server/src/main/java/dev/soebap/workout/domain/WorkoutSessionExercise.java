package dev.soebap.workout.domain;

import java.util.UUID;

import dev.soebap.common.sync.SyncedEntity;
import dev.soebap.workout.api.SessionExerciseStatus;
import dev.soebap.workout.api.WorkoutSessionExerciseData;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 그날 한 종목. 목표는 시작할 때 루틴에서 복사한 값이다. */
@Entity
public class WorkoutSessionExercise extends SyncedEntity<WorkoutSessionExerciseData> {

	private UUID sessionId;

	private UUID exerciseId;

	private int position;

	private int targetSets;

	private int minReps;

	private int maxReps;

	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private SessionExerciseStatus status;

	@Override
	protected void overwrite(WorkoutSessionExerciseData data) {
		this.sessionId = data.sessionId();
		this.exerciseId = data.exerciseId();
		this.position = data.position();
		this.targetSets = data.targetSets();
		this.minReps = data.minReps();
		this.maxReps = data.maxReps();
		this.status = data.status();
	}

	@Override
	protected WorkoutSessionExerciseData toData() {
		return new WorkoutSessionExerciseData(sessionId, exerciseId, position, targetSets, minReps, maxReps, status);
	}

}
