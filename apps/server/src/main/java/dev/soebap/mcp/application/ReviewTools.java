package dev.soebap.mcp.application;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import dev.soebap.body.api.BodyReports;
import dev.soebap.body.api.BodyReports.Goal;
import dev.soebap.body.api.WeightHistory;
import dev.soebap.nutrition.api.NutritionReports;
import dev.soebap.nutrition.api.NutritionReports.Intake;
import dev.soebap.workout.api.WorkoutReports;
import dev.soebap.workout.api.WorkoutReports.Summary;

import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpTool.McpAnnotations;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.stereotype.Component;

/** 여러 기록을 함께 보는 도구: 주간 요약과 체중 추이. */
@Component
class ReviewTools {

	private static final int MAX_TREND_DAYS = 180;

	private static final int DEFAULT_TREND_DAYS = 28;

	record WeeklyReview(OffsetDateTime lastSyncedAt, Week week, Week previousWeek, List<String> warnings) {
	}

	/**
	 * @param to 이번 주면 오늘
	 * @param weightChangeKg 앞선 주 마지막 날과 비교한 7일 평균의 변화
	 */
	record Week(LocalDate from, LocalDate to, Summary workout, IntakeAnswer intake, Double weightAvg7dKg,
			Double weightChangeKg) {
	}

	record WeightTrend(OffsetDateTime lastSyncedAt, LocalDate from, LocalDate to, WeightChange weight,
			List<WeightPoint> weekly, IntakeAnswer intake, List<LocalDate> datesWithoutWeight,
			List<LocalDate> datesWithIncompleteMeals, List<String> warnings) {
	}

	record WeightChange(Double startAvg7d, Double endAvg7d, Double changePerWeekKg, BigDecimal targetWeightKg,
			BigDecimal targetLossPerWeekKg) {
	}

	record WeightPoint(LocalDate date, Double avg7dKg) {
	}

	private final Reader reader;

	private final WorkoutReports workouts;

	private final NutritionReports nutrition;

	private final BodyReports body;

	ReviewTools(Reader reader, WorkoutReports workouts, NutritionReports nutrition, BodyReports body) {
		this.reader = reader;
		this.workouts = workouts;
		this.nutrition = nutrition;
		this.body = body;
	}

	@McpTool(name = "get_weekly_review", title = "주간 요약",
			annotations = @McpAnnotations(title = "주간 요약", readOnlyHint = true, destructiveHint = false,
					idempotentHint = true, openWorldHint = false),
			description = """
					한 주(월–일)의 운동 횟수, 볼륨, 유산소, 섭취량 평균, 체중 변화를 지난주와 함께 돌려준다. \
					"이번 주 어땠어?" 같은 질문에 쓴다. 볼륨은 워밍업을 뺀 무게×횟수의 합(kg)이고, \
					섭취량 평균은 기록이 완전한 날(completeDays)만으로 낸 값이다. warnings를 함께 전한다.""")
	public WeeklyReview weeklyReview(@McpToolParam(required = false,
			description = "보고 싶은 주에 들어 있는 아무 날짜(YYYY-MM-DD). 비우면 이번 주") String date) {
		UUID userId = reader.userId();
		LocalDate today = reader.today();
		LocalDate day = DateRange.isBlank(date) ? today : DateRange.parse("date", date);
		if (day.isAfter(today)) {
			throw new IllegalArgumentException("아직 오지 않은 날짜입니다. 오늘은 %s입니다.".formatted(today));
		}
		LocalDate monday = day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
		LocalDate sunday = monday.plusDays(6);
		DateRange current = new DateRange(monday, sunday.isAfter(today) ? today : sunday);
		DateRange previous = new DateRange(monday.minusDays(7), monday.minusDays(1));

		List<String> warnings = new ArrayList<>();
		OffsetDateTime lastSyncedAt = reader.lastSyncedAt(userId, warnings);
		if (current.days() < 7) {
			warnings.add("이번 주는 아직 %d일째입니다. 지난주는 7일 전체입니다".formatted(current.days()));
		}
		WeightHistory weights = body.weights(userId, previous.from().minusDays(1), current.to());
		Week week = week(userId, current, weights, warnings);
		return new WeeklyReview(lastSyncedAt, week, week(userId, previous, weights, new ArrayList<>()), warnings);
	}

	private Week week(UUID userId, DateRange range, WeightHistory weights, List<String> warnings) {
		Summary summary = workouts.summary(userId, range.from(), range.to(), weights::averageAt);
		Intake intake = nutrition.intake(userId, range.from(), range.to());
		Goal goal = body.goalAt(userId, range.to()).orElse(null);
		IntakeAnswer.warn(intake, range, warnings);
		if (summary.setsWithoutVolume() > 0) {
			warnings.add("체중 기록이 없어 맨몸 세트 %d개가 볼륨에서 빠졌습니다".formatted(summary.setsWithoutVolume()));
		}
		Double start = weights.averageAt(range.from().minusDays(1));
		Double end = weights.averageAt(range.to());
		if (end == null) {
			warnings.add("최근 7일의 체중 기록이 없습니다");
		}
		Summary rounded = new Summary(summary.workouts(), summary.sets(), Rounding.round(summary.volumeKg(), 1),
				summary.setsWithoutVolume(), summary.cardioCount(), summary.cardioMinutes(), summary.cardioKm());
		return new Week(range.from(), range.to(), rounded, IntakeAnswer.of(intake, goal, range),
				Rounding.round(end, 2), (start != null && end != null) ? Rounding.round(end - start, 2) : null);
	}

	@McpTool(name = "get_weight_trend", title = "체중 추이",
			annotations = @McpAnnotations(title = "체중 추이", readOnlyHint = true, destructiveHint = false,
					idempotentHint = true, openWorldHint = false),
			description = """
					체중 7일 평균의 추이를 같은 기간의 섭취량, 목표와 함께 돌려준다. "왜 체중이 안 빠지지?" 같은 질문에 쓴다. \
					하루 체중은 물과 음식으로 1–2kg씩 흔들리므로 7일 평균만 준다. 섭취량 평균은 기록이 완전한 날만으로 낸 값이고, \
					aiEstimatedShare는 그 가운데 사진으로 추정한 칼로리의 비율이다. 빠진 날이 많으면 결론을 단정하지 않는다.""")
	public WeightTrend weightTrend(
			@McpToolParam(required = false, description = "첫날(YYYY-MM-DD). 비우면 to까지 28일") String from,
			@McpToolParam(required = false, description = "마지막 날(YYYY-MM-DD). 비우면 오늘. 최대 180일") String to) {
		UUID userId = reader.userId();
		DateRange range = DateRange.of(from, to, DEFAULT_TREND_DAYS, MAX_TREND_DAYS, reader.today());
		List<String> warnings = new ArrayList<>();
		OffsetDateTime lastSyncedAt = reader.lastSyncedAt(userId, warnings);
		WeightHistory weights = body.weights(userId, range.from(), range.to());
		Intake intake = nutrition.intake(userId, range.from(), range.to());
		Goal goal = body.goalAt(userId, range.to()).orElse(null);
		if (goal == null) {
			warnings.add("정해 둔 목표가 없습니다");
		}
		IntakeAnswer.warn(intake, range, warnings);
		return new WeightTrend(lastSyncedAt, range.from(), range.to(), change(range, weights, goal, warnings),
				weekly(range, weights), IntakeAnswer.of(intake, goal, range), missing(range, weights.recordedDates()),
				missing(range, intake.completeDates()), warnings);
	}

	/** 기간 안에서 7일 평균을 낼 수 있는 첫날과 마지막 날을 비교한다. */
	private static WeightChange change(DateRange range, WeightHistory weights, Goal goal, List<String> warnings) {
		List<LocalDate> known = range.from()
			.datesUntil(range.to().plusDays(1))
			.filter(date -> weights.averageAt(date) != null)
			.toList();
		Double start = known.isEmpty() ? null : weights.averageAt(known.getFirst());
		Double end = known.isEmpty() ? null : weights.averageAt(known.getLast());
		long days = known.isEmpty() ? 0 : ChronoUnit.DAYS.between(known.getFirst(), known.getLast());
		Double perWeek = null;
		if (days >= 7) {
			perWeek = (end - start) / days * 7;
		}
		else {
			warnings.add("체중 기록이 적어 한 주의 변화를 계산하지 않았습니다");
		}
		return new WeightChange(Rounding.round(start, 2), Rounding.round(end, 2), Rounding.round(perWeek, 2),
				(goal != null) ? goal.targetWeightKg() : null, (goal != null) ? goal.weeklyLossKg() : null);
	}

	/** 마지막 날부터 7일 간격으로 거슬러 올라가며 고른다. 평균에 쓰는 날이 겹치지 않는다. */
	private static List<WeightPoint> weekly(DateRange range, WeightHistory weights) {
		List<WeightPoint> points = new ArrayList<>();
		for (LocalDate date = range.to(); !date.isBefore(range.from()); date = date.minusDays(7)) {
			points.addFirst(new WeightPoint(date, Rounding.round(weights.averageAt(date), 2)));
		}
		return points.stream().filter(point -> Objects.nonNull(point.avg7dKg())).toList();
	}

	private static List<LocalDate> missing(DateRange range, List<LocalDate> recorded) {
		Set<LocalDate> dates = new HashSet<>(recorded);
		return range.from().datesUntil(range.to().plusDays(1)).filter(date -> !dates.contains(date)).toList();
	}

}
