package dev.soebap.mcp.application;

import java.util.List;

import dev.soebap.body.api.BodyReports.Goal;
import dev.soebap.nutrition.api.NutritionReports.Intake;
import dev.soebap.report.api.WeekSummary;

/**
 * 섭취량 평균과 목표. 평균은 기록이 완전한 날({@code completeDays})만으로 낸 값이다. 탄수화물과 지방은 그 가운데 모든 음식에 두 값이
 * 있는 날({@code carbsFatDays})만 쓴다.
 */
record IntakeAnswer(Integer avgKcal, Integer targetKcal, Integer avgProteinG, Integer targetProteinG,
		Integer avgCarbsG, Integer avgFatG, int carbsFatDays, int completeDays, int totalDays, Double aiEstimatedShare) {

	/** @param goal 목표를 정하지 않았으면 {@code null} */
	static IntakeAnswer of(Intake intake, Goal goal, DateRange range) {
		return new IntakeAnswer(Rounding.roundToInt(intake.avgKcal()), (goal != null) ? goal.kcal() : null,
				Rounding.roundToInt(intake.avgProteinG()), (goal != null) ? goal.proteinG() : null,
				Rounding.roundToInt(intake.avgCarbsG()), Rounding.roundToInt(intake.avgFatG()), intake.carbsFatDays(),
				intake.completeDates().size(), range.days(), Rounding.round(intake.aiEstimatedShare(), 2));
	}

	static IntakeAnswer of(WeekSummary week, DateRange range) {
		return new IntakeAnswer(Rounding.roundToInt(week.avgKcal()), week.targetKcal(),
				Rounding.roundToInt(week.avgProteinG()), week.targetProteinG(),
				Rounding.roundToInt(week.avgCarbsG()), Rounding.roundToInt(week.avgFatG()), week.carbsFatDays(), week.completeDays(), range.days(),
				Rounding.round(week.aiEstimatedShare(), 2));
	}

	static void warn(int completeDays, int foodsWithoutKcal, DateRange range, List<String> warnings) {
		if (completeDays < range.days()) {
			warnings.add("%d일 중 %d일은 식단 기록이 완전하지 않습니다".formatted(range.days(), range.days() - completeDays));
		}
		if (foodsWithoutKcal > 0) {
			warnings.add("칼로리를 적지 않은 음식이 %d개 있어 평균이 실제보다 낮습니다".formatted(foodsWithoutKcal));
		}
	}

}
