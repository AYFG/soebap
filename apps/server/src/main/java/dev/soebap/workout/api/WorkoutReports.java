package dev.soebap.workout.api;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.OptionalDouble;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import dev.soebap.workout.domain.SetCalculator;
import dev.soebap.workout.domain.SetCalculator.PerformedSet;
import dev.soebap.workout.infra.WorkoutQueries;
import dev.soebap.workout.infra.WorkoutQueries.SetRow;

import org.springframework.stereotype.Service;

/**
 * 운동 조회. 볼륨과 1RM은 {@link SetCalculator}로 계산해 앱과 같은 값이 나온다.
 *
 * <p>맨몸 종목에는 그날의 체중이 필요하다. 체중은 다른 모듈의 것이므로 부르는 쪽이 날짜별 7일 평균을 넘겨준다.
 */
@Service
public class WorkoutReports {

	/**
	 * @param routine 루틴 없이 한 운동은 {@code null}
	 * @param durationMinutes 나중에 추가한 운동은 {@code null}
	 */
	public record Workout(LocalDate date, String routine, Integer durationMinutes, double volumeKg,
			List<Exercise> exercises) {
	}

	/** @param estimatedOneRepMaxKg 그날 본 세트 가운데 가장 높은 값. 계산할 수 없으면 {@code null} */
	public record Exercise(String name, BodyPart bodyPart, Equipment equipment, SessionExerciseStatus status,
			int targetSets, int minReps, int maxReps, double volumeKg, Double estimatedOneRepMaxKg,
			List<Set> sets) {
	}

	public record Set(BigDecimal weightKg, int reps, boolean warmup, Integer rpe) {
	}

	public record Cardio(LocalDate date, CardioKind kind, int durationSeconds, Integer distanceMeters,
			BigDecimal speedLevel, BigDecimal incline, BigDecimal resistance) {
	}

	/**
	 * 한 기간의 합계
	 * @param sets 본 세트 수
	 * @param setsWithoutVolume 그 무렵 체중 기록이 없어 볼륨에서 빠진 맨몸 세트 수
	 */
	public record Summary(int workouts, int sets, double volumeKg, int setsWithoutVolume, int cardioCount,
			int cardioMinutes, double cardioKm) {
	}

	/** 한 종목의 하루. 최고 세트는 추정 1RM이 가장 높은 세트다. */
	public record ExerciseDay(LocalDate date, BigDecimal bestWeightKg, int bestReps, Double estimatedOneRepMaxKg,
			double volumeKg, int sets, Double avgRpe) {
	}

	private final WorkoutQueries queries;

	WorkoutReports(WorkoutQueries queries) {
		this.queries = queries;
	}

	public List<Workout> workouts(UUID userId, LocalDate from, LocalDate to, Function<LocalDate, Double> bodyWeight) {
		return groupBy(queries.sets(userId, from, to), SetRow::sessionId).stream()
			.map(rows -> toWorkout(rows, bodyWeight))
			.toList();
	}

	public List<Cardio> cardio(UUID userId, LocalDate from, LocalDate to) {
		return queries.cardio(userId, from, to);
	}

	public Summary summary(UUID userId, LocalDate from, LocalDate to, Function<LocalDate, Double> bodyWeight) {
		List<SetRow> rows = queries.sets(userId, from, to);
		List<PerformedSet> sets = performed(rows, bodyWeight).stream().filter(set -> !set.isWarmup()).toList();
		List<Cardio> cardio = queries.cardio(userId, from, to);
		return new Summary((int) rows.stream().map(SetRow::sessionId).distinct().count(), sets.size(),
				SetCalculator.totalVolume(sets),
				(int) sets.stream().filter(set -> SetCalculator.volume(set) == null).count(), cardio.size(),
				cardio.stream().mapToInt(Cardio::durationSeconds).sum() / 60,
				cardio.stream().filter(each -> each.distanceMeters() != null).mapToInt(Cardio::distanceMeters).sum()
						/ 1000.0);
	}

	/** 이름이 같은 종목을 한 날짜순 기록. 본 세트가 없는 날은 뺀다. */
	public List<ExerciseDay> progress(UUID userId, String exerciseName, LocalDate from, LocalDate to,
			Function<LocalDate, Double> bodyWeight) {
		List<SetRow> workingSets = queries.setsOf(userId, exerciseName, from, to)
			.stream()
			.filter(row -> !row.warmup() && row.reps() > 0)
			.toList();
		return groupBy(workingSets, SetRow::date).stream().map(rows -> toExerciseDay(rows, bodyWeight)).toList();
	}

	/** 지우지 않은 종목과, 지웠지만 기록이 남아 있는 종목의 이름 */
	public List<String> exerciseNames(UUID userId) {
		return queries.exerciseNames(userId);
	}

	private static ExerciseDay toExerciseDay(List<SetRow> rows, Function<LocalDate, Double> bodyWeight) {
		Double average = bodyWeight.apply(rows.getFirst().date());
		SetRow best = rows.stream().max(Comparator.<SetRow>comparingDouble(row -> {
			Double oneRepMax = SetCalculator.estimatedOneRepMax(row.performed(average));
			return (oneRepMax != null) ? oneRepMax : Double.NEGATIVE_INFINITY;
		}).thenComparing(SetRow::weightKg).thenComparing(SetRow::reps)).orElseThrow();
		List<PerformedSet> sets = performed(rows, bodyWeight);
		OptionalDouble rpe = rows.stream().filter(row -> row.rpe() != null).mapToInt(SetRow::rpe).average();
		return new ExerciseDay(best.date(), best.weightKg(), best.reps(), SetCalculator.bestOneRepMax(sets),
				SetCalculator.totalVolume(sets), rows.size(), rpe.isPresent() ? rpe.getAsDouble() : null);
	}

	private static Workout toWorkout(List<SetRow> rows, Function<LocalDate, Double> bodyWeight) {
		SetRow session = rows.getFirst();
		Integer minutes = (session.startedAt() != null && session.endedAt() != null)
				? (int) Duration.between(session.startedAt(), session.endedAt()).toMinutes() : null;
		List<Exercise> exercises = groupBy(rows.stream().filter(row -> row.sessionExerciseId() != null).toList(),
				SetRow::sessionExerciseId)
			.stream()
			.map(sets -> toExercise(sets, bodyWeight))
			.toList();
		return new Workout(session.date(), session.routine(), minutes,
				SetCalculator.totalVolume(performed(rows, bodyWeight)), exercises);
	}

	private static Exercise toExercise(List<SetRow> rows, Function<LocalDate, Double> bodyWeight) {
		SetRow exercise = rows.getFirst();
		List<PerformedSet> sets = performed(rows, bodyWeight);
		return new Exercise(exercise.exercise(), exercise.bodyPart(), exercise.equipment(), exercise.status(),
				exercise.targetSets(), exercise.minReps(), exercise.maxReps(), SetCalculator.totalVolume(sets),
				SetCalculator.bestOneRepMax(sets),
				rows.stream()
					.filter(SetRow::hasSet)
					.map(row -> new Set(row.weightKg(), row.reps(), row.warmup(), row.rpe()))
					.toList());
	}

	private static List<PerformedSet> performed(List<SetRow> rows, Function<LocalDate, Double> bodyWeight) {
		return rows.stream()
			.filter(SetRow::hasSet)
			.map(row -> row.performed(bodyWeight.apply(row.date())))
			.toList();
	}

	/** 조회한 순서를 지키며 묶는다. */
	private static <K> Collection<List<SetRow>> groupBy(List<SetRow> rows, Function<SetRow, K> key) {
		Map<K, List<SetRow>> groups = rows.stream()
			.collect(Collectors.groupingBy(key, LinkedHashMap::new, Collectors.toList()));
		return groups.values();
	}

}
