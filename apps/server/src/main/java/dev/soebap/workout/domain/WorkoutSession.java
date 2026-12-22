package dev.soebap.workout.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import dev.soebap.common.sync.SyncedEntity;
import dev.soebap.workout.api.WorkoutSessionData;
import jakarta.persistence.Entity;

/** 운동 한 번 */
@Entity
public class WorkoutSession extends SyncedEntity<WorkoutSessionData> {

	private UUID routineId;

	private LocalDate date;

	private Instant startedAt;

	private Instant endedAt;

	private boolean autoEnded;

	@Override
	protected void overwrite(WorkoutSessionData data) {
		this.routineId = data.routineId();
		this.date = data.date();
		this.startedAt = data.startedAt();
		this.endedAt = data.endedAt();
		this.autoEnded = data.autoEnded();
	}

	@Override
	protected WorkoutSessionData toData() {
		return new WorkoutSessionData(routineId, date, startedAt, endedAt, autoEnded);
	}

}
