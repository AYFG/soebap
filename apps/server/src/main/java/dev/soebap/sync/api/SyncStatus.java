package dev.soebap.sync.api;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

import dev.soebap.common.api.UtcTime;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 휴대폰이 마지막으로 기록을 올린 때. 서버의 기록이 얼마나 최신인지 알려준다. */
@Service
public class SyncStatus {

	private final JdbcClient jdbc;

	private final ApplicationEventPublisher events;

	private final Clock clock;

	SyncStatus(JdbcClient jdbc, ApplicationEventPublisher events, Clock clock) {
		this.jdbc = jdbc;
		this.events = events;
		this.clock = clock;
	}

	public Optional<Instant> lastSyncedAt(UUID userId) {
		return jdbc.sql("select last_synced_at from sync_status where user_id = ?")
			.param(userId)
			.query(LocalDateTime.class)
			.optional()
			.map(UtcTime::fromColumn);
	}

	/** 시각과 이벤트를 한 트랜잭션에 적는다. 하나만 남는 일이 없어, 서버가 꺼져도 다시 켜면 이벤트를 처리한다. */
	@Transactional
	public void markSynced(UUID userId) {
		Instant now = clock.instant().truncatedTo(ChronoUnit.MILLIS);
		jdbc.sql("""
				insert into sync_status (user_id, last_synced_at) values (:user, :now)
				on duplicate key update last_synced_at = greatest(last_synced_at, values(last_synced_at))
				""").param("user", userId).param("now", UtcTime.toColumn(now)).update();
		events.publishEvent(new RecordsUploaded(userId, now));
	}

}
