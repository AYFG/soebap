package dev.soebap.assistant.application;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;

import dev.soebap.assistant.application.MealSuggestion.SuggestedFood;
import dev.soebap.nutrition.api.FoodEstimates;
import dev.soebap.nutrition.api.FoodEstimates.Food;
import dev.soebap.nutrition.api.FoodEstimates.Nutrition;
import dev.soebap.nutrition.api.MealSlot;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.stereotype.Component;

/** 모델이 질문에서 찾은 음식을 확인하고 영양을 채워 제안으로 만든다. 아무것도 저장하지 않는다. */
@Component
public class MealSuggester {

	private static final int MAX_MEALS = 5;

	/** 한 끼의 수가 아니라 한 번에 추정할 수 있는 수 */
	private static final int MAX_FOODS = 20;

	private record Input(List<Meal> meals) {
	}

	private record Meal(String date, MealSlot slot, List<Item> foods) {
	}

	private record Item(String name, Integer grams, Boolean gramsEstimated) {
	}

	private final FoodEstimates estimates;

	private final JsonMapper jsonMapper;

	MealSuggester(FoodEstimates estimates, JsonMapper jsonMapper) {
		this.estimates = estimates;
		this.jsonMapper = jsonMapper;
	}

	/** @throws IllegalArgumentException 값이 잘못됐을 때. 메시지는 모델이 보고 고칠 수 있는 이유다 */
	public List<MealSuggestion> suggest(UUID userId, LocalDate today, Map<String, Object> input) {
		List<Meal> meals = read(input);
		meals.forEach(meal -> check(meal, today));
		List<Item> items = meals.stream().flatMap(meal -> meal.foods().stream()).toList();
		require(items.size() <= MAX_FOODS, "음식은 모두 합쳐 " + MAX_FOODS + "개까지입니다");

		List<Nutrition> nutrition = estimates.estimateIfPossible(userId,
				items.stream().map(item -> new Food(item.name().strip(), item.grams())).toList());
		List<SuggestedFood> foods = IntStream.range(0, items.size())
			.mapToObj(i -> toFood(items.get(i), nutrition.get(i)))
			.toList();
		int[] next = { 0 };
		return meals.stream().map(meal -> {
			int from = next[0];
			next[0] += meal.foods().size();
			return new MealSuggestion(LocalDate.parse(meal.date()), meal.slot(), foods.subList(from, next[0]));
		}).toList();
	}

	private List<Meal> read(Map<String, Object> input) {
		List<Meal> meals;
		try {
			meals = jsonMapper.convertValue(input, Input.class).meals();
		}
		catch (JacksonException ex) {
			throw new IllegalArgumentException("입력의 모양이 맞지 않습니다");
		}
		require(meals != null && !meals.isEmpty() && meals.size() <= MAX_MEALS, "meals는 1–" + MAX_MEALS + "개입니다");
		return meals;
	}

	private static void check(Meal meal, LocalDate today) {
		require(meal != null && meal.date() != null && meal.foods() != null && !meal.foods().isEmpty(),
				"date와 foods가 필요합니다");
		try {
			require(!LocalDate.parse(meal.date()).isAfter(today), "date는 오늘이거나 지난 날이어야 합니다");
		}
		catch (DateTimeException ex) {
			throw new IllegalArgumentException("date는 YYYY-MM-DD입니다");
		}
		for (Item item : meal.foods()) {
			require(item != null && item.name() != null && !item.name().isBlank() && item.name().length() <= 100,
					"name은 1–100자입니다");
			require(item.grams() != null && item.grams() >= 1 && item.grams() <= 9999, "grams는 1–9999의 정수입니다");
			require(item.gramsEstimated() != null, "gramsEstimated가 필요합니다");
		}
	}

	private static void require(boolean valid, String message) {
		if (!valid) {
			throw new IllegalArgumentException(message);
		}
	}

	private static SuggestedFood toFood(Item item, Nutrition nutrition) {
		return new SuggestedFood(item.name().strip(), item.grams(), item.gramsEstimated(), nutrition.kcal(),
				nutrition.proteinG(), nutrition.carbsG(), nutrition.fatG());
	}

}
