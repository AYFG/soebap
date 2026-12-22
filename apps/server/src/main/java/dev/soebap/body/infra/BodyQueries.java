package dev.soebap.body.infra;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import dev.soebap.body.api.BodyReports.Goal;
import dev.soebap.body.domain.BodyWeightAverage.DailyWeight;
import dev.soebap.common.api.ReadOnlyDatabase;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class BodyQueries {

	private final JdbcClient jdbc;

	BodyQueries(@ReadOnlyDatabase JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public List<DailyWeight> weights(UUID userId, LocalDate from, LocalDate to) {
		return jdbc.sql("""
				select date, avg(weight_kg) as weight_kg
				from body_weight
				where user_id = :user and deleted = false and date between :from and :to
				group by date
				order by date
				""").param("user", userId).param("from", from).param("to", to).query(DailyWeight.class).list();
	}

	public Optional<Goal> goalAt(UUID userId, LocalDate date) {
		return jdbc.sql("""
				select start_date, target_weight_kg, weekly_loss_kg, kcal, protein_g
				from body_goal
				where user_id = :user and deleted = false and start_date <= :date
				order by start_date desc, id desc
				limit 1
				""").param("user", userId).param("date", date).query(Goal.class).optional();
	}

}
