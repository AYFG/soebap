package dev.soebap.report.infra;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import dev.soebap.common.api.ReadOnlyDatabase;
import dev.soebap.common.api.UtcTime;
import dev.soebap.report.api.WeekSummary;

import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.jdbc.core.namedparam.SimplePropertySqlParameterSource;
import org.springframework.jdbc.core.namedparam.SqlParameterSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** 미리 계산한 요약의 저장과 조회. */
@Repository
public class WeeklySummaryStore {

	private final NamedParameterJdbcTemplate jdbc;

	private final JdbcClient readOnly;

	WeeklySummaryStore(NamedParameterJdbcTemplate jdbc, @ReadOnlyDatabase JdbcClient readOnly) {
		this.jdbc = jdbc;
		this.readOnly = readOnly;
	}

	/** {@code syncedAt} 뒤에 만든 것만 찾는다. */
	public Optional<WeekSummary> find(UUID userId, LocalDate monday, Instant syncedAt) {
		return readOnly.sql("""
				select s.*
				from report_weekly_summary s
				join report_weekly_build b on b.user_id = s.user_id
				where s.user_id = :user and s.week_start = :monday and b.built_at > :synced
				""")
			.param("user", userId)
			.param("monday", monday)
			.param("synced", UtcTime.toColumn(syncedAt))
			.query(WeekSummary.class)
			.optional();
	}

	public Optional<Instant> builtAt(UUID userId) {
		return readOnly.sql("select built_at from report_weekly_build where user_id = :user")
			.param("user", userId)
			.query(LocalDateTime.class)
			.optional()
			.map(UtcTime::fromColumn);
	}

	/** 한 사용자의 요약을 모두 바꾼다. 조회하는 쪽은 이전 것이나 새 것 가운데 하나를 온전히 본다. */
	@Transactional
	public void replace(UUID userId, Map<LocalDate, WeekSummary> weeks, Instant builtAt) {
		MapSqlParameterSource user = new MapSqlParameterSource("user", userId).addValue("built",
				UtcTime.toColumn(builtAt));
		jdbc.update("""
				insert into report_weekly_build (user_id, built_at) values (:user, :built)
				on duplicate key update built_at = values(built_at)
				""", user);
		jdbc.update("delete from report_weekly_summary where user_id = :user", user);
		jdbc.batchUpdate("""
				insert into report_weekly_summary (user_id, week_start, workouts, sets, volume_kg, sets_without_volume,
				  cardio_count, cardio_minutes, cardio_km, avg_kcal, avg_protein_g, avg_carbs_g, avg_fat_g, carbs_fat_days, ai_estimated_share,
				  foods_without_kcal, complete_days, target_kcal, target_protein_g, weight_before_kg, weight_kg)
				values (:userId, :monday, :week.workouts, :week.sets, :week.volumeKg, :week.setsWithoutVolume,
				  :week.cardioCount, :week.cardioMinutes, :week.cardioKm, :week.avgKcal, :week.avgProteinG,
				  :week.avgCarbsG, :week.avgFatG, :week.carbsFatDays,
				  :week.aiEstimatedShare, :week.foodsWithoutKcal, :week.completeDays, :week.targetKcal,
				  :week.targetProteinG, :week.weightBeforeKg, :week.weightKg)
				""", weeks.entrySet()
			.stream()
			.map(entry -> row(userId, entry.getKey(), entry.getValue()))
			.toArray(SqlParameterSource[]::new));
	}

	private static SqlParameterSource row(UUID userId, LocalDate monday, WeekSummary week) {
		SimplePropertySqlParameterSource values = new SimplePropertySqlParameterSource(week);
		MapSqlParameterSource row = new MapSqlParameterSource("userId", userId).addValue("monday", monday);
		for (var component : WeekSummary.class.getRecordComponents()) {
			row.addValue("week." + component.getName(), values.getValue(component.getName()));
		}
		return row;
	}

}
