package dev.soebap.body.domain;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import dev.soebap.body.api.BodyWeightData;
import dev.soebap.common.sync.SyncedEntity;
import jakarta.persistence.Entity;

/** 하루의 체중 */
@Entity
public class BodyWeight extends SyncedEntity<BodyWeightData> {

	private LocalDate date;

	private BigDecimal weightKg;

	private Instant measuredAt;

	@Override
	protected void overwrite(BodyWeightData data) {
		this.date = data.date();
		this.weightKg = data.weightKg();
		this.measuredAt = data.measuredAt();
	}

	@Override
	protected BodyWeightData toData() {
		return new BodyWeightData(date, weightKg, measuredAt);
	}

}
