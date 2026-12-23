package dev.soebap.report.application;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.UUID;

import dev.soebap.body.api.BodyWeightData;
import dev.soebap.common.sync.SyncHandler;
import dev.soebap.common.sync.SyncRecord;
import dev.soebap.nutrition.api.FoodSource;
import dev.soebap.nutrition.api.MealSlot;
import dev.soebap.nutrition.api.MealStatus;
import dev.soebap.nutrition.api.NutritionMealData;
import dev.soebap.nutrition.api.NutritionMealItemData;
import dev.soebap.report.api.WeekSummary;
import dev.soebap.report.api.WeeklyReports;
import dev.soebap.report.infra.WeeklySummaryStore;
import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.sync.api.RecordsUploaded;
import dev.soebap.sync.api.SyncStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.events.FailedEventPublications;
import org.springframework.modulith.events.ResubmissionOptions;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.modulith.test.ApplicationModuleTest.BootstrapMode;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.doCallRealMethod;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

/** 업로드 → 이벤트 → 미리 계산 → 조회. 이벤트는 실제로 DB에 적고 다른 스레드에서 처리한다. */
@ApplicationModuleTest(mode = BootstrapMode.DIRECT_DEPENDENCIES, extraIncludes = "device")
@Import(DatabaseConfiguration.class)
class WeeklyReportsTests {

	private static final LocalDate THIS_MONDAY = LocalDate.now(ZoneId.of("Asia/Seoul"))
		.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));

	private static final LocalDate LAST_MONDAY = THIS_MONDAY.minusWeeks(1);

	private static final Duration LIMIT = Duration.ofSeconds(30);

	@Autowired
	WeeklyReports reports;

	@Autowired
	WeeklySummaryStore store;

	@Autowired
	WeeklySummaryBuilder builder;

	@Autowired
	SyncStatus syncStatus;

	@Autowired
	FailedEventPublications failedEvents;

	@Autowired
	SyncHandler<NutritionMealData> meals;

	@Autowired
	SyncHandler<NutritionMealItemData> items;

	@Autowired
	SyncHandler<BodyWeightData> weights;

	@Autowired
	JdbcClient jdbc;

	@MockitoSpyBean
	WeekCalculator calculator;

	private UUID user;

	@BeforeEach
	void newUser() {
		user = UUID.randomUUID();
		jdbc.sql("delete from EVENT_PUBLICATION").update();
	}

	@Test
	void 미리_계산한_값은_바로_계산한_값과_같다() {
		completeDay(LAST_MONDAY, 700, "33.3");
		completeDay(LAST_MONDAY.plusDays(1), 800, "10.1");
		completeDay(LAST_MONDAY.plusDays(2), 500, "0.1");
		weight(LAST_MONDAY.minusDays(1), "70.30");
		weight(LAST_MONDAY.plusDays(5), "70.05");
		weight(LAST_MONDAY.minusWeeks(3), "71.10");
		upload();

		for (int i = 1; i <= WeeklySummaryBuilder.WEEKS; i++) {
			LocalDate monday = THIS_MONDAY.minusWeeks(i);
			assertThat(stored(monday)).as(monday.toString())
				.isEqualTo(calculator.calculate(user, monday, monday.plusDays(6)));
		}
		WeekSummary week = stored(LAST_MONDAY);
		assertThat(week.completeDays()).isEqualTo(3);
		assertThat(week.avgKcal()).isEqualTo(2000.0 / 3);
		assertThat(week.carbsFatDays()).isEqualTo(3);
		assertThat(week.avgCarbsG()).isEqualTo(50.5);
		assertThat(week.weightBeforeKg()).isEqualTo(70.3);
		// 처리한 이벤트는 남지 않는다.
		await().atMost(LIMIT).untilAsserted(() -> assertThat(events()).isZero());
	}

	@Test
	void 최신이면_저장한_값을_쓰고_새로_올린_뒤에는_바로_계산한다() {
		upload();
		clearInvocations(calculator);
		assertThat(week(LAST_MONDAY).completeDays()).isZero();
		verify(calculator, never()).calculate(any(), any(), any());

		// 뒤에서 하는 계산이 막혀 있어도 방금 올린 기록이 보인다.
		failBuild();
		completeDay(LAST_MONDAY, 700, "30");
		syncStatus.markSynced(user);
		assertThat(week(LAST_MONDAY).completeDays()).isEqualTo(1);
		await().atMost(LIMIT).untilAsserted(() -> assertThat(events("FAILED")).isEqualTo(1));
		assertThat(week(LAST_MONDAY).completeDays()).isEqualTo(1);
	}

	@Test
	void 실패한_이벤트를_다시_처리한다() {
		failBuild();
		completeDay(LAST_MONDAY, 700, "30");
		syncStatus.markSynced(user);
		await().atMost(LIMIT).untilAsserted(() -> assertThat(events("FAILED")).isEqualTo(1));
		assertThat(store.builtAt(user)).isEmpty();

		doCallRealMethod().when(calculator).calculateAll(any(), any(), anyInt());
		retry();
		await().atMost(LIMIT).untilAsserted(() -> assertThat(events()).isZero());
		assertThat(stored(LAST_MONDAY).completeDays()).isEqualTo(1);
	}

	@Test
	void 다섯_번_다시_해도_실패하면_포기한다() {
		failBuild();
		syncStatus.markSynced(user);
		for (int i = 1; i <= 5; i++) {
			await().atMost(LIMIT).untilAsserted(() -> assertThat(events("FAILED")).isEqualTo(1));
			retry();
		}
		await().atMost(LIMIT).untilAsserted(() -> assertThat(events()).isZero());
		verify(calculator, times(6)).calculateAll(eq(user), any(), anyInt());
	}

	@Test
	void 이미_반영한_이벤트는_다시_와도_계산하지_않는다() {
		upload();
		clearInvocations(calculator);
		Instant uploadedAt = syncStatus.lastSyncedAt(user).orElseThrow();
		builder.on(new RecordsUploaded(user, uploadedAt));
		builder.on(new RecordsUploaded(user, uploadedAt.minusSeconds(60)));
		// 기록을 모두 지운 사용자
		UUID erased = UUID.randomUUID();
		builder.on(new RecordsUploaded(erased, uploadedAt));
		syncStatus.markSynced(UUID.randomUUID());
		// 한 번에 하나씩 처리하므로, 마지막 것이 끝났으면 앞의 것도 끝났다.
		await().atMost(LIMIT).untilAsserted(() -> verify(calculator).calculateAll(any(), any(), anyInt()));
		verify(calculator, never()).calculateAll(eq(user), any(), anyInt());
		verify(calculator, never()).calculateAll(eq(erased), any(), anyInt());
	}

	@Test
	void 시각은_컴퓨터의_시간대와_상관없이_UTC로_저장한다() {
		upload();
		assertThat(jdbc.sql("""
				select abs(timestampdiff(second, s.last_synced_at, utc_timestamp())) < 60
				  and abs(timestampdiff(second, b.built_at, utc_timestamp())) < 60
				from sync_status s join report_weekly_build b on b.user_id = s.user_id where s.user_id = ?
				""").param(user).query(Boolean.class).single()).isTrue();
	}

	@Test
	void 이번_주와_오래된_주는_저장하지_않고_바로_계산한다() {
		LocalDate old = THIS_MONDAY.minusWeeks(WeeklySummaryBuilder.WEEKS + 1);
		completeDay(old, 700, "30");
		completeDay(THIS_MONDAY, 900, "30");
		upload();
		assertThat(jdbc.sql("select min(week_start) from report_weekly_summary where user_id = ?")
			.param(user)
			.query(LocalDate.class)
			.single()).isEqualTo(old.plusWeeks(1));
		assertThat(jdbc.sql("select max(week_start) from report_weekly_summary where user_id = ?")
			.param(user)
			.query(LocalDate.class)
			.single()).isEqualTo(LAST_MONDAY);
		assertThat(week(old).avgKcal()).isEqualTo(700);
		assertThat(reports.week(user, THIS_MONDAY, THIS_MONDAY).avgKcal()).isEqualTo(900);
		assertThat(week(THIS_MONDAY).avgKcal()).isEqualTo(900);
		assertThatIllegalArgumentException()
			.isThrownBy(() -> reports.week(user, THIS_MONDAY.plusDays(1), THIS_MONDAY.plusDays(1)));
	}

	private WeekSummary week(LocalDate monday) {
		return reports.week(user, monday, monday.plusDays(6));
	}

	private WeekSummary stored(LocalDate monday) {
		return store.find(user, monday, syncStatus.lastSyncedAt(user).orElseThrow()).orElseThrow();
	}

	/** 업로드를 끝내고 뒤에서 하는 계산을 기다린다. */
	private void upload() {
		syncStatus.markSynced(user);
		Instant uploadedAt = syncStatus.lastSyncedAt(user).orElseThrow();
		await().atMost(LIMIT)
			.untilAsserted(() -> assertThat(store.builtAt(user)).hasValueSatisfying(
					builtAt -> assertThat(builtAt).isAfter(uploadedAt)));
	}

	private void failBuild() {
		doThrow(new IllegalStateException("시험용 실패")).when(calculator).calculateAll(any(), any(), anyInt());
	}

	private void retry() {
		failedEvents.resubmit(ResubmissionOptions.defaults().withMinAge(Duration.ZERO));
	}

	private int events() {
		return jdbc.sql("select count(*) from EVENT_PUBLICATION").query(Integer.class).single();
	}

	private int events(String status) {
		return jdbc.sql("select count(*) from EVENT_PUBLICATION where STATUS = ?")
			.param(status)
			.query(Integer.class)
			.single();
	}

	private void completeDay(LocalDate date, int kcal, String protein) {
		for (MealSlot slot : new MealSlot[] { MealSlot.BREAKFAST, MealSlot.DINNER }) {
			meals.apply(user, record(UUID.randomUUID(),
					new NutritionMealData(slot, MealStatus.SKIPPED, date, null, null)));
		}
		UUID lunch = UUID.randomUUID();
		meals.apply(user, record(lunch, new NutritionMealData(MealSlot.LUNCH, MealStatus.EATEN, date, null, null)));
		items.apply(user, record(UUID.randomUUID(), new NutritionMealItemData(lunch, "가상의 음식", "1인분", kcal,
				new BigDecimal(protein), new BigDecimal("50.5"), new BigDecimal("7.7"), FoodSource.AI)));
	}

	private void weight(LocalDate date, String kg) {
		weights.apply(user, record(UUID.randomUUID(), new BodyWeightData(date, new BigDecimal(kg), null)));
	}

	private static <D> SyncRecord<D> record(UUID id, D data) {
		return new SyncRecord<>(id, 1, false, data);
	}

}
