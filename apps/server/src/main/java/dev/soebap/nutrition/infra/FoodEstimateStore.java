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

	/** 중량 없이 물은 것. 기본 키라 비워 둘 수 없다. 앱이 보내는 중량은 1 이상이라 겹치지 않는다. */
	private static final int NO_GRAMS = 0;

	private final JdbcClient jdbc;

	FoodEstimateStore(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public Optional<FoodNutrition> find(FoodPortion food, String model) {
		return jdbc.sql("""
				select understood_as, guessed_grams, kcal, protein_g, carbs_g, fat_g from nutrition_food_estimate
				where name = :name and grams = :grams and model = :model
				""")
			.param("name", food.name())
			.param("grams", toKey(food))
			.param("model", model)
			.query(FoodNutrition.class)
			.optional();
	}

	/** 같은 음식을 동시에 물었으면 먼저 저장한 값을 둔다. */
	public void save(FoodPortion food, String model, FoodNutrition nutrition, Instant now) {
		insert("insert ignore", food, model, nutrition, now);
	}

	/** 다시 추정한 값으로 바꾼다. */
	public void replace(FoodPortion food, String model, FoodNutrition nutrition, Instant now) {
		insert("replace", food, model, nutrition, now);
	}

	private void insert(String verb, FoodPortion food, String model, FoodNutrition nutrition, Instant now) {
		jdbc.sql(verb + """
				 into nutrition_food_estimate
					(name, grams, model, understood_as, guessed_grams, kcal, protein_g, carbs_g, fat_g, estimated_at)
				values (:name, :grams, :model, :understood, :guessed, :kcal, :protein, :carbs, :fat, :now)
				""")
			.param("name", food.name())
			.param("grams", toKey(food))
			.param("model", model)
			.param("understood", nutrition.understoodAs())
			.param("guessed", nutrition.guessedGrams())
			.param("kcal", nutrition.kcal())
			.param("protein", nutrition.proteinG())
			.param("carbs", nutrition.carbsG())
			.param("fat", nutrition.fatG())
			.param("now", UtcTime.toColumn(now))
			.update();
	}

	private static int toKey(FoodPortion food) {
		return (food.grams() != null) ? food.grams() : NO_GRAMS;
	}

}
