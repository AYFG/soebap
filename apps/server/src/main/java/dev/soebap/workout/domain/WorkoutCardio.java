package dev.soebap.workout.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import dev.soebap.common.sync.SyncedEntity;
import dev.soebap.workout.api.CardioKind;
import dev.soebap.workout.api.WorkoutCardioData;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 유산소 */
@Entity
public class WorkoutCardio extends SyncedEntity<WorkoutCardioData> {

	@Enumerated(EnumType.STRING)
	@JdbcTypeCode(SqlTypes.VARCHAR)
	private CardioKind kind;

	private LocalDate date;

	private int durationSeconds;

	private Integer distanceMeters;

	private BigDecimal speedLevel;

	private BigDecimal incline;

	private BigDecimal resistance;

	private UUID sessionId;

	@Override
	protected void overwrite(WorkoutCardioData data) {
		this.kind = data.kind();
		this.date = data.date();
		this.durationSeconds = data.durationSeconds();
		this.distanceMeters = data.distanceMeters();
		this.speedLevel = data.speedLevel();
		this.incline = data.incline();
		this.resistance = data.resistance();
		this.sessionId = data.sessionId();
	}

	@Override
	protected WorkoutCardioData toData() {
		return new WorkoutCardioData(kind, date, durationSeconds, distanceMeters, speedLevel, incline,
				resistance, sessionId);
	}

}
