package dev.soebap.nutrition;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import dev.soebap.common.sync.RejectionCode;
import dev.soebap.common.sync.SyncHandler;
import dev.soebap.common.sync.SyncRecord;
import dev.soebap.common.sync.SyncRejectedException;
import dev.soebap.nutrition.api.FoodSource;
import dev.soebap.nutrition.api.MealSlot;
import dev.soebap.nutrition.api.MealStatus;
import dev.soebap.nutrition.api.NutritionMealData;
import dev.soebap.nutrition.api.NutritionMealItemData;
import dev.soebap.nutrition.api.NutritionSavedFoodData;
import dev.soebap.support.DatabaseConfiguration;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.modulith.test.ApplicationModuleTest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

/** 식단 모듈만 띄우고 실제 MariaDB에 저장한다. */
@ApplicationModuleTest
@Import(DatabaseConfiguration.class)
class NutritionModuleTests {

	private final UUID user = UUID.randomUUID();

	@Autowired
	SyncHandler<NutritionMealData> meals;

	@Autowired
	SyncHandler<NutritionMealItemData> items;

	@Autowired
	SyncHandler<NutritionSavedFoodData> savedFoods;

	@Test
	void 모든_종류를_저장하고_그대로_읽는다() {
		LocalDate date = LocalDate.parse("2030-01-28");
		UUID meal = saved(meals, new NutritionMealData(MealSlot.LUNCH, MealStatus.EATEN, date,
				Instant.parse("2030-01-28T03:20:00.500Z"), "가상의 메모"));
		saved(meals, new NutritionMealData(MealSlot.BREAKFAST, MealStatus.SKIPPED, date, null, null));
		saved(items, new NutritionMealItemData(meal, "닭가슴살", "1.5인분", 250, new BigDecimal("45.5"),
				new BigDecimal("0.5"), new BigDecimal("5.4"),
				FoodSource.AI_EDITED));
		saved(items, new NutritionMealItemData(meal, "김치", "조금", null, null, null, null, FoodSource.MANUAL));
		saved(savedFoods, new NutritionSavedFoodData("바나나", "1개", 100, new BigDecimal("1.0"),
				new BigDecimal("27.0"), new BigDecimal("0.3")));
	}

	@Test
	void 끼니가_없는_음식은_거절한다() {
		var orphan = new NutritionMealItemData(UUID.randomUUID(), "김치", "조금", null, null, null, null, FoodSource.MANUAL);
		assertThatExceptionOfType(SyncRejectedException.class).isThrownBy(() -> saved(items, orphan))
			.satisfies(ex -> assertThat(ex.code()).isEqualTo(RejectionCode.PARENT_NOT_FOUND));
	}

	private <D> UUID saved(SyncHandler<D> handler, D data) {
		SyncRecord<D> record = new SyncRecord<>(UUID.randomUUID(), 1, false, data);
		handler.apply(user, record);
		assertThat(handler.read(user, new UUID(0, 0), 100)).contains(record);
		return record.id();
	}

}
