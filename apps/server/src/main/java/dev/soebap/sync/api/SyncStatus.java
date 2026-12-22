package dev.soebap.sync.api;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** 휴대폰이 마지막으로 기록을 올린 때. 서버의 기록이 얼마나 최신인지 알려준다. */
@Service
public class SyncStatus {

	private final JdbcClient jdbc;

	private final Clock clock;

	SyncStatus(JdbcClient jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	public Optional<Instant> lastSyncedAt(UUID userId) {
		return jdbc.sql("select last_synced_at from sync_status where user_id = ?")
			.param(userId)
			.query(Timestamp.class)
			.optional()
			.map(Timestamp::toInstant);
	}

	public void markSynced(UUID userId) {
		jdbc.sql("""
				insert into sync_status (user_id, last_synced_at) values (:user, :now)
				on duplicate key update last_synced_at = greatest(last_synced_at, values(last_synced_at))
				""").param("user", userId).param("now", Timestamp.from(clock.instant())).update();
	}

}
