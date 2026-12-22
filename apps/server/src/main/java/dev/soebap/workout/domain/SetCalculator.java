package dev.soebap.workout.domain;

import java.util.Collection;
import java.util.Objects;
import java.util.OptionalDouble;

import dev.soebap.workout.api.BodyPart;
import dev.soebap.workout.api.Equipment;

/**
 * 추정 1RM과 볼륨. 앱에도 같은 계산이 있으며, 두 결과가 같은지 저장소의 fixtures로 검사한다.
 *
 * <p>계산할 수 없으면 {@code null}이다. 0과 다르다.
 */
public final class SetCalculator {

	private static final int MAX_REPS_FOR_ONE_REP_MAX = 12;

	/** @param bodyWeightAvgKg 운동한 날의 체중 7일 평균. 기록이 없으면 {@code null} */
	public record PerformedSet(Equipment equipment, BodyPart bodyPart, double weightKg, int reps, boolean isWarmup,
			Double bodyWeightAvgKg) {

		/** 크런치와 레그레이즈처럼 체중을 더하지 않는 맨몸 종목 */
		private boolean ignoresBodyWeight() {
			return equipment == Equipment.BODYWEIGHT && bodyPart == BodyPart.ABS;
		}

		private Double liftedKg() {
			if (equipment != Equipment.BODYWEIGHT || ignoresBodyWeight()) {
				return weightKg;
			}
			return bodyWeightAvgKg == null ? null : bodyWeightAvgKg + weightKg;
		}

	}

	private SetCalculator() {
	}

	/** Epley 식: 무게 × (1 + 횟수 ÷ 30). 1회는 든 무게를 그대로 쓴다. */
	public static Double estimatedOneRepMax(PerformedSet set) {
		if (set.isWarmup() || set.reps() < 1 || set.reps() > MAX_REPS_FOR_ONE_REP_MAX || set.ignoresBodyWeight()) {
			return null;
		}
		Double lifted = set.liftedKg();
		if (lifted == null || set.reps() == 1) {
			return lifted;
		}
		return lifted * (1 + set.reps() / 30.0);
	}

	/** 그날의 본 세트 가운데 가장 높은 값 */
	public static Double bestOneRepMax(Collection<PerformedSet> sets) {
		OptionalDouble best = sets.stream()
			.map(SetCalculator::estimatedOneRepMax)
			.filter(Objects::nonNull)
			.mapToDouble(Double::doubleValue)
			.max();
		return best.isPresent() ? best.getAsDouble() : null;
	}

	public static Double volume(PerformedSet set) {
		if (set.isWarmup() || set.reps() == 0) {
			return 0.0;
		}
		Double lifted = set.liftedKg();
		if (lifted == null) {
			return null;
		}
		int hands = (set.equipment() == Equipment.DUMBBELL) ? 2 : 1;
		return lifted * hands * set.reps();
	}

	/** 계산할 수 없는 세트는 빼고 더한다. */
	public static double totalVolume(Collection<PerformedSet> sets) {
		return sets.stream()
			.map(SetCalculator::volume)
			.filter(Objects::nonNull)
			.mapToDouble(Double::doubleValue)
			.sum();
	}

}
