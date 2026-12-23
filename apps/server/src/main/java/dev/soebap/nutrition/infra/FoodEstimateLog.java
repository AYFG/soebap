package dev.soebap.nutrition.infra;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Optional;
import java.util.UUID;

import dev.soebap.common.api.UtcTime;
import dev.soebap.common.claude.TokenUsage;
import dev.soebap.nutrition.api.FoodEstimateUsage.Total;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** 영양을 추정하려고 Claude를 부른 횟수와 금액. 메서드마다 문장 하나로 끝나고 바로 커밋된다. */
@Repository
public class FoodEstimateLog {

	/** 부르다 서버가 꺼지면 {@code STARTED}로 남는다. 요금이 나왔을 수 있어 횟수에 넣는다. */
	public enum Status {

		STARTED, SUCCEEDED, FAILED, TIMED_OUT, UNAVAILABLE

	}

	private final JdbcClient jdbc;

	FoodEstimateLog(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * 부르기 전에 먼저 한 번을 쓴다. 확인과 기록을 한 번에 하나씩 해야 동시에 온 요청이 한도를 넘지 않는다. 서버가 한 대뿐이라 자바의
	 * 잠금으로 충분하다.
	 * @return 오늘 한도를 다 썼으면 비어 있다
	 */
	public synchronized Optional<UUID> start(UUID userId, LocalDate date, Instant now, String model, int limit) {
		if (total(userId, YearMonth.from(date), date, limit).callsToday() >= limit) {
			return Optional.empty();
		}
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into nutrition_food_estimate_call (id, user_id, date, requested_at, model, status)
				values (:id, :user, :date, :now, :model, 'STARTED')
				""")
			.param("id", id)
			.param("user", userId)
			.param("date", date)
			.param("now", UtcTime.toColumn(now))
			.param("model", model)
			.update();
		return Optional.of(id);
	}

	public void finish(UUID id, Status status, TokenUsage usage, BigDecimal costUsd) {
		jdbc.sql("""
				update nutrition_food_estimate_call
				set status = :status, input_tokens = :input, output_tokens = :output, cost_usd = :cost
				where id = :id
				""")
			.param("id", id)
			.param("status", status.name())
			.param("input", (usage != null) ? usage.prompt() : null)
			.param("output", (usage != null) ? usage.output() : null)
			.param("cost", costUsd)
			.update();
	}

	/** 답을 만들기 시작하지 못한 것은 세지 않는다. */
	public Total total(UUID userId, YearMonth month, LocalDate today, int dailyLimit) {
		return jdbc.sql("""
				select count(*) as calls,
					coalesce(sum(input_tokens), 0) as input_tokens,
					coalesce(sum(output_tokens), 0) as output_tokens,
					coalesce(sum(cost_usd), 0) as cost_usd,
					count(case when date = :today then 1 end) as calls_today,
					:limit as daily_limit
				from nutrition_food_estimate_call
				where user_id = :user and date between :from and :to and status <> 'UNAVAILABLE'
				""")
			.param("user", userId)
			.param("from", month.atDay(1))
			.param("to", month.atEndOfMonth())
			.param("today", today)
			.param("limit", dailyLimit)
			.query(Total.class)
			.single();
	}

}
