package dev.soebap.assistant.infra;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import dev.soebap.assistant.application.TokenUsage;
import dev.soebap.common.api.UtcTime;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Claude를 부른 기록. 질문 하나에 여러 번 부르므로, 중간에 실패해도 그때까지 쓴 금액이 남게 부를 때마다 적는다. */
@Repository
public class ModelCallLog {

	public record Total(long questions, long inputTokens, long outputTokens, BigDecimal costUsd) {
	}

	private final JdbcClient jdbc;

	ModelCallLog(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public void add(UUID userId, UUID questionId, Instant now, String model, String outcome, TokenUsage usage,
			BigDecimal costUsd) {
		jdbc.sql("""
				insert into assistant_model_call (id, user_id, question_id, called_at, model, outcome,
					input_tokens, cache_write_tokens, cache_read_tokens, output_tokens, cost_usd)
				values (:id, :user, :question, :now, :model, :outcome, :input, :cacheWrite, :cacheRead, :output, :cost)
				""")
			.param("id", UUID.randomUUID())
			.param("user", userId)
			.param("question", questionId)
			.param("now", UtcTime.toColumn(now))
			.param("model", model)
			.param("outcome", outcome)
			.param("input", (usage != null) ? usage.input() : null)
			.param("cacheWrite", (usage != null) ? usage.cacheWrite() : null)
			.param("cacheRead", (usage != null) ? usage.cacheRead() : null)
			.param("output", (usage != null) ? usage.output() : null)
			.param("cost", costUsd)
			.update();
	}

	/** 입력 토큰은 캐시에 쓰고 읽은 것까지 더한 값이다. */
	public Total total(UUID userId, Instant from, Instant until) {
		return jdbc.sql("""
				select count(distinct question_id) as questions,
					coalesce(sum(input_tokens + cache_write_tokens + cache_read_tokens), 0) as input_tokens,
					coalesce(sum(output_tokens), 0) as output_tokens,
					coalesce(sum(cost_usd), 0) as cost_usd
				from assistant_model_call
				where user_id = :user and called_at >= :from and called_at < :until
				""")
			.param("user", userId)
			.param("from", UtcTime.toColumn(from))
			.param("until", UtcTime.toColumn(until))
			.query(Total.class)
			.single();
	}

}
