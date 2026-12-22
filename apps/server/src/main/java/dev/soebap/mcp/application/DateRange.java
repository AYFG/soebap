package dev.soebap.mcp.application;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;

/** 조회할 기간. 첫날과 마지막 날을 모두 포함한다. */
record DateRange(LocalDate from, LocalDate to) {

	/**
	 * Claude가 준 값으로 기간을 만든다. 빠진 값은 오늘까지의 기본 기간으로 채운다.
	 * @throws IllegalArgumentException Claude가 고쳐서 다시 부를 수 있게 이유를 적는다
	 */
	static DateRange of(String from, String to, int defaultDays, int maxDays, LocalDate today) {
		LocalDate end = isBlank(to) ? today : parse("to", to);
		LocalDate start = isBlank(from) ? end.minusDays(defaultDays - 1) : parse("from", from);
		if (end.isAfter(today)) {
			end = today;
		}
		if (start.isAfter(end)) {
			throw new IllegalArgumentException("from은 to나 오늘(%s)보다 늦을 수 없습니다.".formatted(today));
		}
		DateRange range = new DateRange(start, end);
		if (range.days() > maxDays) {
			throw new IllegalArgumentException("한 번에 %d일까지 조회할 수 있습니다. 기간을 나눠 부르세요.".formatted(maxDays));
		}
		return range;
	}

	static LocalDate parse(String name, String date) {
		try {
			return LocalDate.parse(date);
		}
		catch (DateTimeParseException ex) {
			throw new IllegalArgumentException("%s는 2030-01-28 같은 날짜여야 합니다.".formatted(name));
		}
	}

	static boolean isBlank(String text) {
		return text == null || text.isBlank();
	}

	int days() {
		return (int) ChronoUnit.DAYS.between(from, to) + 1;
	}

}
