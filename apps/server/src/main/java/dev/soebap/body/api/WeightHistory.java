package dev.soebap.body.api;

import java.time.LocalDate;
import java.util.List;

import dev.soebap.body.domain.BodyWeightAverage;
import dev.soebap.body.domain.BodyWeightAverage.DailyWeight;

/** 한 기간의 체중. 기간의 첫날에도 7일 평균을 낼 수 있게 앞선 6일을 함께 담고 있다. */
public final class WeightHistory {

	private final LocalDate from;

	private final List<DailyWeight> records;

	WeightHistory(LocalDate from, List<DailyWeight> records) {
		this.from = from;
		this.records = List.copyOf(records);
	}

	/** 기준일의 7일 평균. 최근 7일에 기록이 없으면 {@code null} */
	public Double averageAt(LocalDate date) {
		return BodyWeightAverage.at(date, records);
	}

	/** 기간 안에서 체중을 잰 날 */
	public List<LocalDate> recordedDates() {
		return records.stream().map(DailyWeight::date).filter(date -> !date.isBefore(from)).toList();
	}

}
