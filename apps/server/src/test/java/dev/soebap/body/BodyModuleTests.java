package dev.soebap.body;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import dev.soebap.body.api.ActivityLevel;
import dev.soebap.body.api.BodyGoalData;
import dev.soebap.body.api.BodyWeightData;
import dev.soebap.body.api.Sex;
import dev.soebap.common.sync.SyncHandler;
import dev.soebap.common.sync.SyncRecord;
import dev.soebap.support.DatabaseConfiguration;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.modulith.test.ApplicationModuleTest;

import static org.assertj.core.api.Assertions.assertThat;

/** 몸 모듈만 띄우고 실제 MariaDB에 저장한다. */
@ApplicationModuleTest
@Import(DatabaseConfiguration.class)
class BodyModuleTests {

	private final UUID user = UUID.randomUUID();

	@Autowired
	SyncHandler<BodyWeightData> weights;

	@Autowired
	SyncHandler<BodyGoalData> goals;

	@Test
	void 모든_종류를_저장하고_그대로_읽는다() {
		LocalDate date = LocalDate.parse("2030-01-28");
		saved(weights, new BodyWeightData(date, new BigDecimal("70.30"), Instant.parse("2030-01-27T22:00:00.250Z")));
		saved(weights, new BodyWeightData(date.minusDays(1), new BigDecimal("70.10"), null));
		saved(goals, new BodyGoalData(date, new BigDecimal("68.00"), new BigDecimal("0.35"), 2000, 125, Sex.FEMALE,
				new BigDecimal("170.5"), 1990, ActivityLevel.NORMAL));
	}

	private <D> UUID saved(SyncHandler<D> handler, D data) {
		SyncRecord<D> record = new SyncRecord<>(UUID.randomUUID(), 1, false, data);
		handler.apply(user, record);
		assertThat(handler.read(user, new UUID(0, 0), 100)).contains(record);
		return record.id();
	}

}
