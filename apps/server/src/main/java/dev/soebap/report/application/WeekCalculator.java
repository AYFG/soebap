package dev.soebap.report.application;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import dev.soebap.body.api.BodyReports;
import dev.soebap.body.api.BodyReports.Goal;
import dev.soebap.body.api.WeightHistory;
import dev.soebap.nutrition.api.NutritionReports;
import dev.soebap.nutrition.api.NutritionReports.Intake;
import dev.soebap.report.api.WeekSummary;
import dev.soebap.workout.api.WorkoutReports;
import dev.soebap.workout.api.WorkoutReports.Summary;

import org.springframework.stereotype.Component;

/** 원래 기록에서 한 주를 계산한다. 바로 답할 때와 미리 계산할 때 같은 코드를 쓴다. */
@Component
public class WeekCalculator {

	private final WorkoutReports workouts;

	private final NutritionReports nutrition;

	private final BodyReports body;

	WeekCalculator(WorkoutReports workouts, NutritionReports nutrition, BodyReports body) {
		this.workouts = workouts;
		this.nutrition = nutrition;
		this.body = body;
	}

	public WeekSummary calculate(UUID userId, LocalDate monday, LocalDate to) {
		return calculate(userId, monday, to, body.weights(userId, monday.minusDays(1), to));
	}

	/** {@code firstMonday}부터 이어지는 {@code weeks}주를 월요일별로 계산한다. */
	Map<LocalDate, WeekSummary> calculateAll(UUID userId, LocalDate firstMonday, int weeks) {
		WeightHistory weights = body.weights(userId, firstMonday.minusDays(1), firstMonday.plusWeeks(weeks));
		Map<LocalDate, WeekSummary> result = new LinkedHashMap<>();
		for (int i = 0; i < weeks; i++) {
			LocalDate monday = firstMonday.plusWeeks(i);
			result.put(monday, calculate(userId, monday, monday.plusDays(6), weights));
		}
		return result;
	}

	private WeekSummary calculate(UUID userId, LocalDate from, LocalDate to, WeightHistory weights) {
		Summary workout = workouts.summary(userId, from, to, weights::averageAt);
		Intake intake = nutrition.intake(userId, from, to);
		Goal goal = body.goalAt(userId, to).orElse(null);
		return new WeekSummary(workout.workouts(), workout.sets(), workout.volumeKg(), workout.setsWithoutVolume(),
				workout.cardioCount(), workout.cardioMinutes(), workout.cardioKm(), intake.avgKcal(),
				intake.avgProteinG(), intake.avgCarbsG(), intake.avgFatG(), intake.carbsFatDays(), intake.aiEstimatedShare(), intake.foodsWithoutKcal(),
				intake.completeDates().size(), (goal != null) ? goal.kcal() : null,
				(goal != null) ? goal.proteinG() : null, weights.averageAt(from.minusDays(1)), weights.averageAt(to));
	}

}
