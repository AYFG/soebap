package dev.soebap.workout.domain;

import dev.soebap.common.sync.SyncedEntity;
import dev.soebap.workout.api.WorkoutRoutineData;
import jakarta.persistence.Entity;

/** 루틴 */
@Entity
public class WorkoutRoutine extends SyncedEntity<WorkoutRoutineData> {

	private String name;

	private int position;

	@Override
	protected void overwrite(WorkoutRoutineData data) {
		this.name = data.name();
		this.position = data.position();
	}

	@Override
	protected WorkoutRoutineData toData() {
		return new WorkoutRoutineData(name, position);
	}

}
