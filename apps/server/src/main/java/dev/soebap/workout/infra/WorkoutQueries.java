package dev.soebap.workout.infra;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import dev.soebap.common.api.ReadOnlyDatabase;
import dev.soebap.workout.api.BodyPart;
import dev.soebap.workout.api.Equipment;
import dev.soebap.workout.api.SessionExerciseStatus;
import dev.soebap.workout.api.WorkoutReports.Cardio;
import dev.soebap.workout.domain.SetCalculator.PerformedSet;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class WorkoutQueries {

	/** 세트마다 한 줄. 종목이나 세트가 없는 운동은 그 칸이 비어 있다. */
	public record SetRow(UUID sessionId, LocalDate date, String routine, LocalDateTime startedAt,
			LocalDateTime endedAt, UUID sessionExerciseId, SessionExerciseStatus status, Integer targetSets,
			Integer minReps, Integer maxReps, String exercise, BodyPart bodyPart, Equipment equipment,
			BigDecimal weightKg, Integer reps, Boolean warmup, Integer rpe) {

		public boolean hasSet() {
			return reps != null;
		}

		public PerformedSet performed(Double bodyWeightAvgKg) {
			return new PerformedSet(equipment, bodyPart, weightKg.doubleValue(), reps, warmup, bodyWeightAvgKg);
		}

	}

	private static final String COLUMNS = """
			select s.id as session_id, s.date, r.name as routine, s.started_at, s.ended_at,
			  se.id as session_exercise_id, se.status, se.target_sets, se.min_reps, se.max_reps,
			  e.name as exercise, e.body_part, e.equipment, t.weight_kg, t.reps, t.warmup, t.rpe
			from workout_session s
			left join workout_routine r on r.id = s.routine_id
			""";

	private static final String PERIOD_AND_ORDER = """
			where s.user_id = :user and s.deleted = false and s.date between :from and :to
			order by s.date, s.id, se.position, se.id, t.set_number, t.id
			""";

	private final JdbcClient jdbc;

	WorkoutQueries(@ReadOnlyDatabase JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public List<SetRow> sets(UUID userId, LocalDate from, LocalDate to) {
		return jdbc.sql(COLUMNS + """
				left join workout_session_exercise se on se.session_id = s.id and se.deleted = false
				left join workout_exercise e on e.id = se.exercise_id
				left join workout_set t on t.session_exercise_id = se.id and t.deleted = false
				""" + PERIOD_AND_ORDER)
			.param("user", userId)
			.param("from", from)
			.param("to", to)
			.query(SetRow.class)
			.list();
	}

	public List<SetRow> setsOf(UUID userId, String exerciseName, LocalDate from, LocalDate to) {
		return jdbc.sql(COLUMNS + """
				join workout_session_exercise se on se.session_id = s.id and se.deleted = false
				join workout_exercise e on e.id = se.exercise_id and e.name = :name
				join workout_set t on t.session_exercise_id = se.id and t.deleted = false
				""" + PERIOD_AND_ORDER)
			.param("user", userId)
			.param("name", exerciseName)
			.param("from", from)
			.param("to", to)
			.query(SetRow.class)
			.list();
	}

	public List<Cardio> cardio(UUID userId, LocalDate from, LocalDate to) {
		return jdbc.sql("""
				select date, kind, duration_seconds, distance_meters, speed_level, incline, resistance
				from workout_cardio
				where user_id = :user and deleted = false and date between :from and :to
				order by date, id
				""").param("user", userId).param("from", from).param("to", to).query(Cardio.class).list();
	}

	public List<String> exerciseNames(UUID userId) {
		return jdbc.sql("""
				select distinct e.name
				from workout_exercise e
				where e.user_id = :user and (e.deleted = false or exists (
				  select 1 from workout_session_exercise se where se.exercise_id = e.id and se.deleted = false))
				order by e.name
				""").param("user", userId).query(String.class).list();
	}

}
