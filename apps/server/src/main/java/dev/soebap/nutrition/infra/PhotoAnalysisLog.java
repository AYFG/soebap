package dev.soebap.nutrition.infra;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import dev.soebap.common.api.UtcTime;
import dev.soebap.nutrition.application.MealPhotoAnalyzer.TokenUsage;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** 사진 분석 횟수와 토큰 사용량. 메서드마다 문장 하나로 끝나고 바로 커밋된다. */
@Repository
public class PhotoAnalysisLog {

	/** 분석하다 서버가 꺼지면 {@code STARTED}로 남는다. 요금이 나왔을 수 있어 횟수에 넣는다. */
	public enum Status {

		STARTED, SUCCEEDED, FAILED, TIMED_OUT, UNAVAILABLE

	}

	private final JdbcClient jdbc;

	PhotoAnalysisLog(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * 분석하기 전에 먼저 한 번을 쓴다. 확인과 기록을 한 번에 하나씩 해야 동시에 온 요청이 한도를 넘지 않는다. 서버가 한 대뿐이라
	 * 자바의 잠금으로 충분하다.
	 * @return 오늘 한도를 다 썼으면 비어 있다
	 */
	public synchronized Optional<UUID> start(UUID userId, LocalDate date, Instant now, String model, int limit) {
		int used = jdbc.sql("""
				select count(*) from nutrition_photo_analysis
				where user_id = :user and date = :date and status <> 'UNAVAILABLE'
				""").param("user", userId).param("date", date).query(Integer.class).single();
		if (used >= limit) {
			return Optional.empty();
		}
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into nutrition_photo_analysis (id, user_id, date, requested_at, model, status)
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

	public void finish(UUID id, Status status, TokenUsage usage) {
		jdbc.sql("""
				update nutrition_photo_analysis
				set status = :status, input_tokens = :input, output_tokens = :output
				where id = :id
				""")
			.param("id", id)
			.param("status", status.name())
			.param("input", (usage != null) ? usage.inputTokens() : null)
			.param("output", (usage != null) ? usage.outputTokens() : null)
			.update();
	}

}
