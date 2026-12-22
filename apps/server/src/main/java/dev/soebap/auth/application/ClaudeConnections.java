package dev.soebap.auth.application;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 사용자가 승인한 Claude 연결을 보여주고 끊는다. 표는 Spring Authorization Server가 정한 것을 그대로 읽는다. */
@Service
public class ClaudeConnections {

	private static final Duration UNAPPROVED_LIFETIME = Duration.ofDays(1);

	/** @param lastIssuedAt 마지막으로 토큰을 받아 간 때. 아직 받지 않았으면 null */
	public record Connection(String id, String name, Instant registeredAt, Instant lastIssuedAt) {
	}

	private final JdbcClient jdbc;

	private final Clock clock;

	ClaudeConnections(JdbcClient jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public List<Connection> findAll(UUID userId) {
		return jdbc.sql("""
				select c.id, c.client_name, c.client_id_issued_at, max(a.access_token_issued_at) as last_issued_at
				from oauth2_authorization_consent s
				join oauth2_registered_client c on c.id = s.registered_client_id
				left join oauth2_authorization a
				  on a.registered_client_id = c.id and a.principal_name = s.principal_name
				where s.principal_name = :user
				group by c.id, c.client_name, c.client_id_issued_at
				order by c.client_id_issued_at desc
				""").param("user", userId.toString()).query((row, number) -> {
			Timestamp lastIssuedAt = row.getTimestamp("last_issued_at");
			return new Connection(row.getString("id"), row.getString("client_name"),
					row.getTimestamp("client_id_issued_at").toInstant(),
					(lastIssuedAt != null) ? lastIssuedAt.toInstant() : null);
		}).list();
	}

	/** 갱신 토큰까지 지운다. 이미 준 접근 토큰은 만료될 때까지 최대 한 시간 남는다. */
	@Transactional
	public void disconnect(UUID userId, String id) {
		int removed = jdbc.sql("""
				delete from oauth2_authorization_consent
				where registered_client_id = :id and principal_name = :user
				""").param("id", id).param("user", userId.toString()).update();
		if (removed > 0) {
			jdbc.sql("delete from oauth2_authorization where registered_client_id = :id and principal_name = :user")
				.param("id", id)
				.param("user", userId.toString())
				.update();
		}
	}

	/** 등록은 누구나 할 수 있으므로, 승인받지 못한 등록과 만료된 토큰을 한 시간마다 치운다. */
	@Scheduled(fixedDelayString = "PT1H")
	@Transactional
	public void cleanUp() {
		Timestamp now = Timestamp.from(clock.instant());
		jdbc.sql("delete from oauth2_authorization where refresh_token_expires_at < :now")
			.param("now", now)
			.update();
		jdbc.sql("""
				delete from oauth2_authorization
				where access_token_value is null and authorization_code_expires_at < :now
				""").param("now", now).update();
		String unapproved = """
				from oauth2_registered_client c
				where c.client_id_issued_at < :before and not exists (
				  select 1 from oauth2_authorization_consent s where s.registered_client_id = c.id)
				""";
		Timestamp before = Timestamp.from(clock.instant().minus(UNAPPROVED_LIFETIME));
		jdbc.sql("delete from oauth2_authorization where registered_client_id in (select c.id " + unapproved + ")")
			.param("before", before)
			.update();
		jdbc.sql("delete c " + unapproved).param("before", before).update();
	}

}
