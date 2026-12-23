package dev.soebap.report.application;

import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.Map;
import java.util.UUID;

import dev.soebap.common.sync.ErasureLock;
import dev.soebap.report.api.WeekSummary;
import dev.soebap.report.infra.WeeklySummaryStore;
import dev.soebap.sync.api.RecordsUploaded;
import dev.soebap.sync.api.SyncStatus;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.modulith.events.FailedEventPublications;
import org.springframework.modulith.events.ResubmissionOptions;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * 휴대폰이 기록을 올리면 뒤에서 최근 1년의 요약을 다시 만든다.
 *
 * <p>어느 주가 바뀌었는지 따지지 않는다. 체중은 뒤의 6일에, 목표와 종목은 여러 주에 영향을 주고, 날짜를 옮긴 기록은 두 주를
 * 바꾼다. 전부 다시 만들면 이런 경우를 하나도 놓치지 않는다.
 */
@Component
class WeeklySummaryBuilder {

	private static final Logger log = LoggerFactory.getLogger(WeeklySummaryBuilder.class);

	/** 이보다 오래된 주는 물어볼 때 계산한다. */
	static final int WEEKS = 52;

	private final WeekCalculator calculator;

	private final WeeklySummaryStore store;

	private final FailedEventPublications failedEvents;

	private final SyncStatus syncStatus;

	private final ErasureLock lock;

	private final Clock clock;

	private final ZoneId zone;

	WeeklySummaryBuilder(WeekCalculator calculator, WeeklySummaryStore store, FailedEventPublications failedEvents,
			SyncStatus syncStatus, ErasureLock lock, Clock clock, @Value("${soebap.time-zone}") ZoneId zone) {
		this.calculator = calculator;
		this.store = store;
		this.failedEvents = failedEvents;
		this.syncStatus = syncStatus;
		this.lock = lock;
		this.clock = clock;
		this.zone = zone;
	}

	/**
	 * 같은 이벤트가 두 번 와도, 늦게 와도 괜찮다. 그 업로드 뒤에 이미 만들었으면 할 일이 없다. 처음 백업할 때처럼 업로드가
	 * 이어져도 밀린 이벤트는 대부분 여기서 끝난다.
	 *
	 * <p>계산하는 동안 트랜잭션을 열지 않으려고 {@code @ApplicationModuleListener} 대신 나눠서 붙였다. {@code id}는 DB에
	 * 남으므로 바꾸지 않는다.
	 */
	@Async
	@TransactionalEventListener(id = "report.weekly-summary")
	public void on(RecordsUploaded event) {
		Instant builtAt = store.builtAt(event.userId()).orElse(Instant.MIN);
		if (builtAt.isAfter(event.uploadedAt())) {
			return;
		}
		// 그사이 기록을 모두 지웠으면 만들 것이 없다. 계산하는 중에 지워서 옛 값이 다시 남는 일도 막는다.
		lock.using(() -> {
			if (syncStatus.lastSyncedAt(event.userId()).isPresent()) {
				rebuild(event);
			}
			return null;
		});
	}

	private void rebuild(RecordsUploaded event) {
		// 계산하는 사이에 올라온 기록은 빠질 수 있으므로, 끝난 때가 아니라 시작한 때를 적는다.
		Instant now = clock.instant();
		Instant afterUpload = event.uploadedAt().plusMillis(1);
		build(event.userId(), now.isAfter(afterUpload) ? now : afterUpload);
	}

	private void build(UUID userId, Instant startedAt) {
		LocalDate thisMonday = LocalDate.ofInstant(startedAt, zone)
			.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
		// 이번 주는 넣지 않는다. 기록이 그대로여도 날이 지나면 값이 달라진다.
		Map<LocalDate, WeekSummary> weeks = calculator.calculateAll(userId, thisMonday.minusWeeks(WEEKS), WEEKS);
		store.replace(userId, weeks, startedAt);
		log.info("주간 요약 {}주를 {}ms에 만들었습니다", weeks.size(), Duration.between(startedAt, clock.instant()).toMillis());
	}

	/** 실패한 이벤트를 다시 처리한다. 다섯 번 다시 해도 안 되면 지우고 로그에만 남긴다. 다음 업로드가 새 이벤트를 만든다. */
	@Scheduled(initialDelayString = "PT1M", fixedDelayString = "PT5M")
	void retryFailed() {
		failedEvents.resubmit(ResubmissionOptions.defaults().withMinAge(Duration.ofMinutes(1)));
	}

}
