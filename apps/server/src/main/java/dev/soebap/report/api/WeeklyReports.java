package dev.soebap.report.api;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.UUID;

import dev.soebap.report.application.WeekCalculator;
import dev.soebap.report.infra.WeeklySummaryStore;
import dev.soebap.sync.api.SyncStatus;

import org.springframework.stereotype.Service;

/**
 * 주간 요약 조회. 미리 계산한 값이 마지막 동기화까지 담고 있으면 그것을 쓰고, 아니면 바로 계산한다. 그래서 뒤에서 하는 계산이
 * 늦거나 실패하면 느려질 뿐 틀린 값이 나가지는 않는다.
 */
@Service
public class WeeklyReports {

	private final WeeklySummaryStore store;

	private final WeekCalculator calculator;

	private final SyncStatus syncStatus;

	WeeklyReports(WeeklySummaryStore store, WeekCalculator calculator, SyncStatus syncStatus) {
		this.store = store;
		this.calculator = calculator;
		this.syncStatus = syncStatus;
	}

	/**
	 * @param monday 그 주의 월요일
	 * @param to 마지막 날. 아직 끝나지 않은 주면 오늘
	 */
	public WeekSummary week(UUID userId, LocalDate monday, LocalDate to) {
		if (monday.getDayOfWeek() != DayOfWeek.MONDAY || to.isBefore(monday) || to.isAfter(monday.plusDays(6))) {
			throw new IllegalArgumentException("한 주는 월요일부터 일요일까지입니다");
		}
		if (to.getDayOfWeek() != DayOfWeek.SUNDAY) {
			return calculator.calculate(userId, monday, to);
		}
		return syncStatus.lastSyncedAt(userId)
			.flatMap(syncedAt -> store.find(userId, monday, syncedAt))
			.orElseGet(() -> calculator.calculate(userId, monday, to));
	}

}
