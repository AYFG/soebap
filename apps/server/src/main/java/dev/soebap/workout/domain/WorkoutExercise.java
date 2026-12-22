package dev.soebap.workout.domain;

import java.math.BigDecimal;

import dev.soebap.common.sync.SyncedEntity;
import dev.soebap.workout.api.BodyPart;
import dev.soebap.workout.api.Equipment;
import dev.soebap.workout.api.WorkoutExerciseData;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 종목 */
@Entity
public class WorkoutExercise extends SyncedEntity<WorkoutExerciseData> {

	private String name;

	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private BodyPart bodyPart;

	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private Equipment equipment;

	private BigDecimal barWeightKg;

	private int restSeconds;

	private BigDecimal incrementKg;

	@Override
	protected void overwrite(WorkoutExerciseData data) {
		this.name = data.name();
		this.bodyPart = data.bodyPart();
		this.equipment = data.equipment();
		this.barWeightKg = data.barWeightKg();
		this.restSeconds = data.restSeconds();
		this.incrementKg = data.incrementKg();
	}

	@Override
	protected WorkoutExerciseData toData() {
		return new WorkoutExerciseData(name, bodyPart, equipment, barWeightKg, restSeconds, incrementKg);
	}

}
