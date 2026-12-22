package dev.soebap.body.domain;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.OptionalDouble;

/** 체중 7일 평균. 앱에도 같은 계산이 있으며, 두 결과가 같은지 저장소의 fixtures로 검사한다. */
public final class BodyWeightAverage {

	private static final int DAYS = 7;

	public record DailyWeight(LocalDate date, BigDecimal weightKg) {
	}

	private BodyWeightAverage() {
	}

	/**
	 * 기준일을 포함한 최근 7일 가운데 기록한 날만으로 계산한다.
	 * @return 기록이 하나도 없으면 {@code null}
	 */
	public static Double at(LocalDate asOf, Collection<DailyWeight> records) {
		LocalDate from = asOf.minusDays(DAYS - 1);
		OptionalDouble average = records.stream()
			.filter(record -> !record.date().isBefore(from) && !record.date().isAfter(asOf))
			.mapToDouble(record -> record.weightKg().doubleValue())
			.average();
		return average.isPresent() ? average.getAsDouble() : null;
	}

}
