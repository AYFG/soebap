package dev.soebap.body.api;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import dev.soebap.body.infra.BodyQueries;

import org.springframework.stereotype.Service;

/** 체중과 목표 조회. */
@Service
public class BodyReports {

	/**
	 * 칼로리 말고는 정하지 않았으면 {@code null}
	 * @param startDate 이 목표를 적용하기 시작한 날
	 * @param weeklyLossKg 늘리는 목표면 음수
	 */
	public record Goal(LocalDate startDate, BigDecimal targetWeightKg, BigDecimal weeklyLossKg, int kcal,
			Integer proteinG) {
	}

	private final BodyQueries queries;

	BodyReports(BodyQueries queries) {
		this.queries = queries;
	}

	public WeightHistory weights(UUID userId, LocalDate from, LocalDate to) {
		return new WeightHistory(from, queries.weights(userId, from.minusDays(6), to));
	}

	/** 그날 적용되던 목표 */
	public Optional<Goal> goalAt(UUID userId, LocalDate date) {
		return queries.goalAt(userId, date);
	}

}
