package dev.soebap.nutrition.application;

import dev.soebap.common.sync.JpaSyncHandler;
import dev.soebap.common.sync.JpaSyncHandler.Parent;
import dev.soebap.common.sync.RecordEraser;
import dev.soebap.common.sync.SyncHandler;
import dev.soebap.nutrition.api.NutritionMealData;
import dev.soebap.nutrition.api.NutritionMealItemData;
import dev.soebap.nutrition.api.NutritionSavedFoodData;
import dev.soebap.nutrition.domain.NutritionMeal;
import dev.soebap.nutrition.domain.NutritionMealItem;
import dev.soebap.nutrition.domain.NutritionSavedFood;
import dev.soebap.nutrition.infra.NutritionMealItemRepository;
import dev.soebap.nutrition.infra.NutritionMealRepository;
import dev.soebap.nutrition.infra.NutritionSavedFoodRepository;
import jakarta.persistence.EntityManager;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 식단 모듈이 동기화하는 기록 종류. {@code @Order}는 상위 데이터가 먼저 오는 순서다. */
@Configuration(proxyBeanMethods = false)
class NutritionSyncConfiguration {

	@Bean
	@Order(201)
	SyncHandler<NutritionMealData> nutritionMealSync(NutritionMealRepository meals, EntityManager em) {
		return new JpaSyncHandler<>("nutrition_meal", NutritionMealData.class, NutritionMeal::new, meals, em);
	}

	@Bean
	@Order(202)
	SyncHandler<NutritionMealItemData> nutritionMealItemSync(NutritionMealItemRepository items, NutritionMealRepository meals,
			EntityManager em) {
		return new JpaSyncHandler<>("nutrition_meal_item", NutritionMealItemData.class, NutritionMealItem::new, items, em,
				new Parent<>("mealId", NutritionMealItemData::mealId, meals));
	}

	@Bean
	@Order(203)
	SyncHandler<NutritionSavedFoodData> nutritionSavedFoodSync(NutritionSavedFoodRepository savedFoods,
			EntityManager em) {
		return new JpaSyncHandler<>("nutrition_saved_food", NutritionSavedFoodData.class, NutritionSavedFood::new, savedFoods, em);
	}

	/** 사용량과 추정해 둔 영양에는 무엇을 먹었는지가 사용자와 이어져 있지 않아 남긴다. */
	@Bean
	RecordEraser nutritionEraser(JdbcClient jdbc) {
		return new RecordEraser(jdbc, "nutrition_meal_item", "nutrition_meal", "nutrition_saved_food");
	}

}
