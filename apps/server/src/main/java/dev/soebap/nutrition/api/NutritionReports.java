package dev.soebap.nutrition.api;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.ToDoubleFunction;
import java.util.stream.Collectors;

import dev.soebap.nutrition.infra.NutritionQueries;
import dev.soebap.nutrition.infra.NutritionQueries.MealRow;

import org.springframework.stereotype.Service;

/** 식단 조회. */
@Service
public class NutritionReports {

	/**
	 * 하루 섭취량
	 * @param foodsWithoutCarbsOrFat 탄수화물이나 지방을 적지 않은 음식 수. 0이 아니면 두 합계는 실제보다 적다
	 * @param aiKcal 그 가운데 AI가 추정한 칼로리. 사용자가 고친 것도 넣는다
	 * @param foodsWithoutKcal 칼로리를 적지 않아 합계에서 빠진 음식 수
	 * @param complete 아침, 점심, 저녁이 모두 기록되거나 안 먹음인 날
	 */
	public record Day(LocalDate date, int kcal, BigDecimal proteinG, BigDecimal carbsG, BigDecimal fatG,
			int foodsWithoutCarbsOrFat, int aiKcal, int foodsWithoutKcal, boolean complete) {
	}

	/**
	 * 한 기간의 섭취량. 평균은 기록이 완전한 날만으로 낸다. 그런 날이 없으면 {@code null}
	 * @param avgCarbsG 탄수화물과 지방의 평균은 그 가운데 모든 음식에 두 값이 있는 날({@code carbsFatDays})만으로 낸다. 두 값이 없는
	 * 예전 기록을 0으로 치면 평균이 낮아진다
	 * @param aiEstimatedShare 평균에 쓴 칼로리 가운데 AI가 추정한 비율(0–1)
	 */
	public record Intake(Double avgKcal, Double avgProteinG, Double avgCarbsG, Double avgFatG, int carbsFatDays,
			Double aiEstimatedShare, int foodsWithoutKcal, List<LocalDate> completeDates) {
	}

	public record Meal(LocalDate date, MealSlot slot, MealStatus status, String note, List<Food> foods) {
	}

	public record Food(String name, String amount, Integer kcal, BigDecimal proteinG, BigDecimal carbsG,
			BigDecimal fatG, FoodSource source) {
	}

	public record FrequentFood(String name, String amount, Integer kcal, BigDecimal proteinG, BigDecimal carbsG,
			BigDecimal fatG, int times) {
	}

	private final NutritionQueries queries;

	NutritionReports(NutritionQueries queries) {
		this.queries = queries;
	}

	public Intake intake(UUID userId, LocalDate from, LocalDate to) {
		List<Day> complete = queries.days(userId, from, to).stream().filter(Day::complete).toList();
		List<Day> withCarbsAndFat = complete.stream().filter(day -> day.foodsWithoutCarbsOrFat() == 0).toList();
		int kcal = complete.stream().mapToInt(Day::kcal).sum();
		int aiKcal = complete.stream().mapToInt(Day::aiKcal).sum();
		return new Intake(average(complete, Day::kcal), average(complete, day -> day.proteinG().doubleValue()),
				average(withCarbsAndFat, day -> day.carbsG().doubleValue()),
				average(withCarbsAndFat, day -> day.fatG().doubleValue()), withCarbsAndFat.size(),
				(kcal > 0) ? (double) aiKcal / kcal : null,
				complete.stream().mapToInt(Day::foodsWithoutKcal).sum(), complete.stream().map(Day::date).toList());
	}

	private static Double average(List<Day> days, ToDoubleFunction<Day> value) {
		return days.isEmpty() ? null : days.stream().mapToDouble(value).average().getAsDouble();
	}

	/** 날짜, 끼니 순서 */
	public List<Meal> meals(UUID userId, LocalDate from, LocalDate to) {
		Map<UUID, List<MealRow>> byMeal = queries.meals(userId, from, to)
			.stream()
			.collect(Collectors.groupingBy(MealRow::mealId, LinkedHashMap::new, Collectors.toList()));
		return byMeal.values().stream().map(NutritionReports::toMeal).toList();
	}

	private static Meal toMeal(List<MealRow> rows) {
		MealRow meal = rows.getFirst();
		List<Food> foods = rows.stream()
			.filter(row -> row.name() != null)
			.map(row -> new Food(row.name(), row.amount(), row.kcal(), row.proteinG(), row.carbsG(), row.fatG(),
					row.source()))
			.toList();
		return new Meal(meal.date(), meal.slot(), meal.status(), meal.note(), foods);
	}

	/** 많이 기록한 순서. 칼로리와 영양소는 평균이다. */
	public List<FrequentFood> frequentFoods(UUID userId, LocalDate from, LocalDate to, int limit) {
		return queries.frequentFoods(userId, from, to, limit);
	}

}
