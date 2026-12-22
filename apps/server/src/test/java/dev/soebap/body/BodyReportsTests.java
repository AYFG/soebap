package dev.soebap.body;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import dev.soebap.body.api.ActivityLevel;
import dev.soebap.body.api.BodyGoalData;
import dev.soebap.body.api.BodyReports;
import dev.soebap.body.api.BodyWeightData;
import dev.soebap.body.api.Sex;
import dev.soebap.body.api.WeightHistory;
import dev.soebap.common.sync.SyncHandler;
import dev.soebap.common.sync.SyncRecord;
import dev.soebap.support.DatabaseConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.modulith.test.ApplicationModuleTest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

/** 통계 SQL을 실제 MariaDB에서 조회 전용 계정으로 실행한다. */
@ApplicationModuleTest
@Import(DatabaseConfiguration.class)
class BodyReportsTests {

	private static final LocalDate DAY = LocalDate.parse("2030-01-28");

	@Autowired
	BodyReports reports;

	@Autowired
	SyncHandler<BodyWeightData> weights;

	@Autowired
	SyncHandler<BodyGoalData> goals;

	private UUID user;

	@BeforeEach
	void newUser() {
		user = UUID.randomUUID();
	}

	@Test
	void 첫날의_평균에는_앞선_6일을_쓴다() {
		weight(DAY.minusDays(7), "90", false);
		weight(DAY.minusDays(6), "72", false);
		weight(DAY.minusDays(1), "99", true);
		weight(DAY.plusDays(1), "70", false);

		WeightHistory history = reports.weights(user, DAY, DAY.plusDays(10));
		assertThat(history.averageAt(DAY)).isCloseTo(72, within(0.001));
		assertThat(history.averageAt(DAY.plusDays(1))).isCloseTo(70, within(0.001));
		assertThat(history.averageAt(DAY.plusDays(8))).isNull();
		assertThat(history.recordedDates()).containsExactly(DAY.plusDays(1));
	}

	@Test
	void 그날_적용되던_목표를_찾는다() {
		goal(DAY, 2100, false);
		goal(DAY.plusDays(10), 1900, false);
		goal(DAY.plusDays(11), 1, true);
		assertThat(reports.goalAt(user, DAY.minusDays(1))).isEmpty();
		assertThat(reports.goalAt(user, DAY.plusDays(9)).orElseThrow().kcal()).isEqualTo(2100);
		assertThat(reports.goalAt(user, DAY.plusDays(20)).orElseThrow().kcal()).isEqualTo(1900);
	}

	private void weight(LocalDate date, String kg, boolean deleted) {
		weights.apply(user, new SyncRecord<>(UUID.randomUUID(), 1, deleted,
				new BodyWeightData(date, new BigDecimal(kg), null)));
	}

	private void goal(LocalDate start, int kcal, boolean deleted) {
		goals.apply(user, new SyncRecord<>(UUID.randomUUID(), 1, deleted, new BodyGoalData(start,
				new BigDecimal("65"), new BigDecimal("0.25"), kcal, 120, Sex.values()[0], new BigDecimal("170"), 1990,
				ActivityLevel.NORMAL)));
	}

}
