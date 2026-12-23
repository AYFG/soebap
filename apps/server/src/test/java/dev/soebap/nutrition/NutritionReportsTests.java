package dev.soebap.nutrition;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import dev.soebap.common.api.ReadOnlyDatabase;
import dev.soebap.common.sync.SyncHandler;
import dev.soebap.common.sync.SyncRecord;
import dev.soebap.nutrition.api.FoodSource;
import dev.soebap.nutrition.api.MealSlot;
import dev.soebap.nutrition.api.MealStatus;
import dev.soebap.nutrition.api.NutritionMealData;
import dev.soebap.nutrition.api.NutritionMealItemData;
import dev.soebap.nutrition.api.NutritionReports;
import dev.soebap.nutrition.api.NutritionReports.FrequentFood;
import dev.soebap.nutrition.api.NutritionReports.Intake;
import dev.soebap.nutrition.api.NutritionReports.Meal;
import dev.soebap.support.DatabaseConfiguration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.test.ApplicationModuleTest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.within;

/** 통계 SQL을 실제 MariaDB에서 조회 전용 계정으로 실행한다. */
@ApplicationModuleTest
@Import(DatabaseConfiguration.class)
class NutritionReportsTests {

	private static final LocalDate DAY = LocalDate.parse("2030-01-28");

	@Autowired
	NutritionReports reports;

	@Autowired
	SyncHandler<NutritionMealData> meals;

	@Autowired
	SyncHandler<NutritionMealItemData> items;

	@Autowired
	@ReadOnlyDatabase
	JdbcClient readOnly;

	private UUID user;

	@BeforeEach
	void newUser() {
		user = UUID.randomUUID();
	}

	@Test
	void 완전한_날만으로_평균을_낸다() {
		// 첫날: 아침은 안 먹음, 점심과 저녁은 먹음 → 완전한 날. 한 끼에 음식이 여럿이어도 끼니는 하나로 센다.
		meal(DAY, MealSlot.BREAKFAST, MealStatus.SKIPPED, false);
		UUID lunch = meal(DAY, MealSlot.LUNCH, MealStatus.EATEN, false);
		food(lunch, "닭가슴살", 300, "40", FoodSource.AI, false);
		food(lunch, "밥", 300, "6", FoodSource.AI_EDITED, false);
		food(lunch, "지운 음식", 9000, "99", FoodSource.MANUAL, true);
		UUID dinner = meal(DAY, MealSlot.DINNER, MealStatus.EATEN, false);
		food(dinner, "두부", 400, "30", FoodSource.MANUAL, false);
		food(dinner, "김치", null, null, FoodSource.MANUAL, false);
		// 둘째 날: 간식은 끼니로 세지 않고, 지운 저녁도 세지 않는다 → 완전하지 않은 날
		meal(DAY.plusDays(1), MealSlot.BREAKFAST, MealStatus.SKIPPED, false);
		food(meal(DAY.plusDays(1), MealSlot.LUNCH, MealStatus.EATEN, false), "라면", 500, "10", FoodSource.AI, false);
		meal(DAY.plusDays(1), MealSlot.SNACK, MealStatus.EATEN, false);
		meal(DAY.plusDays(1), MealSlot.DINNER, MealStatus.SKIPPED, true);

		Intake intake = reports.intake(user, DAY, DAY.plusDays(6));
		assertThat(intake.completeDates()).containsExactly(DAY);
		assertThat(intake.avgKcal()).isEqualTo(1000);
		assertThat(intake.avgProteinG()).isCloseTo(76, within(0.001));
		assertThat(intake.aiEstimatedShare()).isEqualTo(0.6);
		assertThat(intake.foodsWithoutKcal()).isEqualTo(1);
	}

	@Test
	void 탄수화물과_지방은_모두_적은_날만_평균에_넣는다() {
		macros(DAY, "10", "3");
		macros(DAY.plusDays(1), "20", null);
		macros(DAY.plusDays(2), "30", "5");
		Intake intake = reports.intake(user, DAY, DAY.plusDays(6));
		assertThat(intake.completeDates()).hasSize(3);
		assertThat(intake.carbsFatDays()).isEqualTo(2);
		assertThat(intake.avgCarbsG()).isEqualTo(80);
		assertThat(intake.avgFatG()).isEqualTo(5);
		assertThat(intake.avgProteinG()).isEqualTo(11);
		assertThat(reports.intake(user, DAY.plusDays(1), DAY.plusDays(1)).avgCarbsG()).isNull();
	}

	@Test
	void 완전한_날이_없으면_평균도_없다() {
		meal(DAY, MealSlot.LUNCH, MealStatus.EATEN, false);
		Intake intake = reports.intake(user, DAY, DAY);
		assertThat(intake.avgKcal()).isNull();
		assertThat(intake.aiEstimatedShare()).isNull();
	}

	@Test
	void 끼니_순서로_읽고_음식이_없는_끼니도_보여준다() {
		food(meal(DAY, MealSlot.DINNER, MealStatus.EATEN, false), "두부", 200, "20", FoodSource.MANUAL, false);
		meal(DAY, MealSlot.BREAKFAST, MealStatus.SKIPPED, false);
		var found = reports.meals(user, DAY, DAY);
		assertThat(found).extracting(Meal::slot).containsExactly(MealSlot.BREAKFAST, MealSlot.DINNER);
		assertThat(found.getFirst().foods()).isEmpty();
		assertThat(found.getLast().foods()).singleElement().extracting(NutritionReports.Food::name).isEqualTo("두부");
		assertThat(reports.meals(UUID.randomUUID(), DAY, DAY)).isEmpty();
	}

	@Test
	void 많이_먹은_음식부터_평균과_함께_보여준다() {
		UUID lunch = meal(DAY, MealSlot.LUNCH, MealStatus.EATEN, false);
		food(lunch, "두부", 200, "20", FoodSource.MANUAL, false);
		food(lunch, "바나나", 100, "1", FoodSource.MANUAL, false);
		food(meal(DAY.plusDays(1), MealSlot.LUNCH, MealStatus.EATEN, false), "두부", 101, "11", FoodSource.MANUAL,
				false);
		var foods = reports.frequentFoods(user, DAY, DAY.plusDays(1), 10);
		assertThat(foods).extracting(FrequentFood::name).containsExactly("두부", "바나나");
		assertThat(foods.getFirst()).isEqualTo(new FrequentFood("두부", "1인분", 151, new BigDecimal("15.5"), null, null, 2));
		assertThat(reports.frequentFoods(user, DAY, DAY.plusDays(1), 1)).hasSize(1);
	}

	@Test
	void 조회_전용_계정은_기록을_바꿀_수_없다() {
		assertThatExceptionOfType(DataAccessException.class)
			.isThrownBy(() -> readOnly.sql("delete from nutrition_meal").update());
		// 연결을 읽기 전용으로 여는 것과 별개로, 계정에도 SELECT 권한만 있다.
		assertThat(readOnly.sql("show grants for current_user").query(String.class).list()).hasSize(2)
			.anySatisfy(grant -> assertThat(grant).startsWith("GRANT USAGE ON *.*"))
			.anySatisfy(grant -> assertThat(grant).startsWith("GRANT SELECT ON `"));
	}

	private UUID meal(LocalDate date, MealSlot slot, MealStatus status, boolean deleted) {
		return save(meals, deleted, new NutritionMealData(slot, status, date, null, null));
	}

	private void food(UUID meal, String name, Integer kcal, String protein, FoodSource source, boolean deleted) {
		save(items, deleted, new NutritionMealItemData(meal, name, "1인분", kcal,
				(protein != null) ? new BigDecimal(protein) : null, null, null, source));
	}

	private void macros(LocalDate date, String carbs, String fat) {
		meal(date, MealSlot.BREAKFAST, MealStatus.SKIPPED, false);
		meal(date, MealSlot.DINNER, MealStatus.SKIPPED, false);
		UUID lunch = meal(date, MealSlot.LUNCH, MealStatus.EATEN, false);
		save(items, false, new NutritionMealItemData(lunch, "밥", "1공기", 300, new BigDecimal("6"),
				new BigDecimal("60"), new BigDecimal("1"), FoodSource.MANUAL));
		save(items, false, new NutritionMealItemData(lunch, "반찬", "조금", 100, new BigDecimal("5"),
				(carbs != null) ? new BigDecimal(carbs) : null, (fat != null) ? new BigDecimal(fat) : null,
				FoodSource.MANUAL));
	}

	private <D> UUID save(SyncHandler<D> handler, boolean deleted, D data) {
		UUID id = UUID.randomUUID();
		handler.apply(user, new SyncRecord<>(id, 1, deleted, data));
		return id;
	}

}
