package dev.soebap.nutrition.infra;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import dev.soebap.common.api.ReadOnlyDatabase;
import dev.soebap.nutrition.api.FoodSource;
import dev.soebap.nutrition.api.MealSlot;
import dev.soebap.nutrition.api.MealStatus;
import dev.soebap.nutrition.api.NutritionReports.Day;
import dev.soebap.nutrition.api.NutritionReports.FrequentFood;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class NutritionQueries {

	/** 음식마다 한 줄. 음식이 없는 끼니는 음식 칸이 빈 한 줄이다. */
	public record MealRow(UUID mealId, LocalDate date, MealSlot slot, MealStatus status, String note, String name,
			String amount, Integer kcal, BigDecimal proteinG, BigDecimal carbsG, BigDecimal fatG, FoodSource source) {
	}

	private final JdbcClient jdbc;

	NutritionQueries(@ReadOnlyDatabase JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** 기록이 있는 날만 나온다. */
	public List<Day> days(UUID userId, LocalDate from, LocalDate to) {
		return jdbc.sql("""
				select m.date,
				  coalesce(sum(i.kcal), 0) as kcal,
				  coalesce(sum(i.protein_g), 0) as protein_g,
				  coalesce(sum(i.carbs_g), 0) as carbs_g,
				  coalesce(sum(i.fat_g), 0) as fat_g,
				  count(case when i.carbs_g is null or i.fat_g is null then i.id end) as foods_without_carbs_or_fat,
				  coalesce(sum(case when i.source in ('AI', 'AI_EDITED') then i.kcal end), 0) as ai_kcal,
				  count(case when i.kcal is null then i.id end) as foods_without_kcal,
				  count(distinct case when m.slot in ('BREAKFAST', 'LUNCH', 'DINNER') then m.slot end) = 3 as complete
				from nutrition_meal m
				left join nutrition_meal_item i on i.meal_id = m.id and i.deleted = false
				where m.user_id = :user and m.deleted = false and m.date between :from and :to
				group by m.date
				order by m.date
				""").param("user", userId).param("from", from).param("to", to).query(Day.class).list();
	}

	public List<MealRow> meals(UUID userId, LocalDate from, LocalDate to) {
		return jdbc.sql("""
				select m.id as meal_id, m.date, m.slot, m.status, m.note,
				  i.name, i.amount, i.kcal, i.protein_g, i.carbs_g, i.fat_g, i.source
				from nutrition_meal m
				left join nutrition_meal_item i on i.meal_id = m.id and i.deleted = false
				where m.user_id = :user and m.deleted = false and m.date between :from and :to
				order by m.date, field(m.slot, 'BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'), m.id, i.id
				""").param("user", userId).param("from", from).param("to", to).query(MealRow.class).list();
	}

	public List<FrequentFood> frequentFoods(UUID userId, LocalDate from, LocalDate to, int limit) {
		return jdbc.sql("""
				select i.name, i.amount, round(avg(i.kcal)) as kcal, round(avg(i.protein_g), 1) as protein_g,
				  round(avg(i.carbs_g), 1) as carbs_g, round(avg(i.fat_g), 1) as fat_g,
				  count(*) as times
				from nutrition_meal m
				join nutrition_meal_item i on i.meal_id = m.id and i.deleted = false
				where m.user_id = :user and m.deleted = false and m.date between :from and :to
				group by i.name, i.amount
				order by times desc, max(m.date) desc, i.name
				limit :limit
				""")
			.param("user", userId)
			.param("from", from)
			.param("to", to)
			.param("limit", limit)
			.query(FrequentFood.class)
			.list();
	}

}
