package dev.soebap.nutrition.infra;

import java.time.Instant;
import java.util.Optional;

import dev.soebap.common.api.UtcTime;
import dev.soebap.nutrition.application.FoodNutrition;
import dev.soebap.nutrition.application.FoodPortion;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** 한 번 추정한 값. 모델을 바꾸면 새로 추정한다. */
@Repository
public class FoodEstimateStore {

	private final JdbcClient jdbc;

	FoodEstimateStore(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public Optional<FoodNutrition> find(FoodPortion food, String model) {
		return jdbc.sql("""
				select kcal, protein_g, carbs_g, fat_g from nutrition_food_estimate
				where name = :name and grams = :grams and model = :model
				""")
			.param("name", food.name())
			.param("grams", food.grams())
			.param("model", model)
			.query(FoodNutrition.class)
			.optional();
	}

	/** 같은 음식을 동시에 물었으면 먼저 저장한 값을 둔다. */
	public void save(FoodPortion food, String model, FoodNutrition nutrition, Instant now) {
		jdbc.sql("""
				insert ignore into nutrition_food_estimate
					(name, grams, model, kcal, protein_g, carbs_g, fat_g, estimated_at)
				values (:name, :grams, :model, :kcal, :protein, :carbs, :fat, :now)
				""")
			.param("name", food.name())
			.param("grams", food.grams())
			.param("model", model)
			.param("kcal", nutrition.kcal())
			.param("protein", nutrition.proteinG())
			.param("carbs", nutrition.carbsG())
			.param("fat", nutrition.fatG())
			.param("now", UtcTime.toColumn(now))
			.update();
	}

}
