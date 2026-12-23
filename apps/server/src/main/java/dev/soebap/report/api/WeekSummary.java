package dev.soebap.report.api;

/**
 * 한 주의 요약. 반올림하지 않은 값이다.
 * @param setsWithoutVolume 그 무렵 체중 기록이 없어 볼륨에서 빠진 맨몸 세트 수
 * @param avgKcal 기록이 완전한 날({@code completeDays})만의 평균. 그런 날이 없으면 {@code null}
 * @param avgCarbsG 탄수화물과 지방은 그 가운데 모든 음식에 두 값이 있는 날({@code carbsFatDays})만의 평균
 * @param aiEstimatedShare 평균에 쓴 칼로리 가운데 AI가 추정한 비율(0–1)
 * @param targetKcal 그 주 마지막 날의 목표. 정하지 않았으면 {@code null}
 * @param weightBeforeKg 앞선 주 마지막 날의 7일 평균
 * @param weightKg 마지막 날의 7일 평균
 */
public record WeekSummary(int workouts, int sets, double volumeKg, int setsWithoutVolume, int cardioCount,
		int cardioMinutes, double cardioKm, Double avgKcal, Double avgProteinG, Double avgCarbsG,
		Double avgFatG, int carbsFatDays, Double aiEstimatedShare, int foodsWithoutKcal, int completeDays, Integer targetKcal, Integer targetProteinG, Double weightBeforeKg,
		Double weightKg) {
}
