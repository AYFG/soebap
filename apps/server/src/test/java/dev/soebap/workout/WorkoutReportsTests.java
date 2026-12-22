package dev.soebap.workout;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import dev.soebap.common.sync.SyncHandler;
import dev.soebap.common.sync.SyncRecord;
import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.workout.api.BodyPart;
import dev.soebap.workout.api.CardioKind;
import dev.soebap.workout.api.Equipment;
import dev.soebap.workout.api.SessionExerciseStatus;
import dev.soebap.workout.api.WorkoutCardioData;
import dev.soebap.workout.api.WorkoutExerciseData;
import dev.soebap.workout.api.WorkoutReports;
import dev.soebap.workout.api.WorkoutReports.ExerciseDay;
import dev.soebap.workout.api.WorkoutReports.Summary;
import dev.soebap.workout.api.WorkoutReports.Workout;
import dev.soebap.workout.api.WorkoutRoutineData;
import dev.soebap.workout.api.WorkoutSessionData;
import dev.soebap.workout.api.WorkoutSessionExerciseData;
import dev.soebap.workout.api.WorkoutSetData;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.modulith.test.ApplicationModuleTest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

/** 통계 SQL을 실제 MariaDB에서 조회 전용 계정으로 실행한다. */
@ApplicationModuleTest
@Import(DatabaseConfiguration.class)
class WorkoutReportsTests {

	private static final LocalDate MONDAY = LocalDate.parse("2030-01-28");

	private static final LocalDate WEDNESDAY = MONDAY.plusDays(2);

	@Autowired
	WorkoutReports reports;

	@Autowired
	SyncHandler<WorkoutExerciseData> exercises;

	@Autowired
	SyncHandler<WorkoutRoutineData> routines;

	@Autowired
	SyncHandler<WorkoutSessionData> sessions;

	@Autowired
	SyncHandler<WorkoutSessionExerciseData> sessionExercises;

	@Autowired
	SyncHandler<WorkoutSetData> sets;

	@Autowired
	SyncHandler<WorkoutCardioData> cardios;

	private UUID user;

	private UUID routine;

	private UUID bench;

	private UUID pullUp;

	/** 월: 벤치프레스와 풀업, 수: 벤치프레스. 지운 세트와 지운 운동, 다른 사용자의 운동도 섞는다. */
	@BeforeEach
	void setUp() {
		user = UUID.randomUUID();
		routine = save(routines, false, new WorkoutRoutineData("가슴·등", 0));
		bench = save(exercises, false, exercise("벤치프레스", BodyPart.CHEST, Equipment.BARBELL));
		pullUp = save(exercises, false, exercise("풀업", BodyPart.BACK, Equipment.BODYWEIGHT));

		UUID monday = save(sessions, false, new WorkoutSessionData(routine, MONDAY,
				Instant.parse("2030-01-28T10:00:00Z"), Instant.parse("2030-01-28T10:50:00Z"), false));
		UUID mondayBench = performed(monday, bench, 0);
		set(mondayBench, 1, "40", 10, true, null, false);
		set(mondayBench, 2, "60", 10, false, 8, false);
		set(mondayBench, 3, "65", 6, false, 9, false);
		set(mondayBench, 4, "200", 10, false, 9, true);
		set(performed(monday, pullUp, 1), 1, "10", 5, false, null, false);

		UUID wednesday = save(sessions, false, new WorkoutSessionData(routine, WEDNESDAY, null, null, false));
		set(performed(wednesday, bench, 0), 1, "70", 5, false, null, false);
		UUID removed = save(sessions, true, new WorkoutSessionData(routine, WEDNESDAY, null, null, false));
		set(performed(removed, bench, 0), 1, "300", 5, false, null, false);

		save(cardios, false, new WorkoutCardioData(CardioKind.TREADMILL, MONDAY, 1800, 5000, null, null, null, null));
		save(cardios, false,
				new WorkoutCardioData(CardioKind.STAIR_CLIMBER, WEDNESDAY, 600, null, null, null, null, null));
		save(cardios, true, new WorkoutCardioData(CardioKind.CYCLE, MONDAY, 6000, 9000, null, null, null, null));
	}

	@Test
	void 워밍업과_지운_기록을_빼고_합친다() {
		Summary summary = reports.summary(user, MONDAY, MONDAY.plusDays(6), date -> 70.0);
		// 60×10 + 65×6 + (70+10)×5 + 70×5
		assertThat(summary).isEqualTo(new Summary(2, 4, 600 + 390 + 400 + 350, 0, 2, 40, 5.0));
		assertThat(reports.summary(UUID.randomUUID(), MONDAY, MONDAY.plusDays(6), date -> 70.0))
			.isEqualTo(new Summary(0, 0, 0, 0, 0, 0, 0));
	}

	@Test
	void 체중을_모르면_맨몸_세트를_빼고_몇_개인지_알린다() {
		Summary summary = reports.summary(user, MONDAY, MONDAY, date -> null);
		assertThat(summary.volumeKg()).isEqualTo(990);
		assertThat(summary.setsWithoutVolume()).isEqualTo(1);
	}

	@Test
	void 종목의_날짜별_최고_세트를_고른다() {
		var days = reports.progress(user, "벤치프레스", MONDAY, WEDNESDAY, date -> null);
		assertThat(days).extracting(ExerciseDay::date).containsExactly(MONDAY, WEDNESDAY);
		ExerciseDay monday = days.getFirst();
		// 60×10회는 80, 65×6회는 78이라 가벼운 쪽이 최고 세트다.
		assertThat(monday.bestWeightKg()).isEqualByComparingTo("60");
		assertThat(monday.bestReps()).isEqualTo(10);
		assertThat(monday.estimatedOneRepMaxKg()).isCloseTo(80, within(0.001));
		assertThat(monday.volumeKg()).isEqualTo(990);
		assertThat(monday.sets()).isEqualTo(2);
		assertThat(monday.avgRpe()).isEqualTo(8.5);
		assertThat(days.getLast().avgRpe()).isNull();
		assertThat(reports.progress(user, "벤치프레스", WEDNESDAY, WEDNESDAY, date -> null)).hasSize(1);
	}

	@Test
	void 운동을_종목과_세트까지_순서대로_읽는다() {
		UUID empty = save(sessions, false, new WorkoutSessionData(routine, WEDNESDAY.plusDays(1), null, null, false));
		assertThat(empty).isNotNull();
		var workouts = reports.workouts(user, MONDAY, MONDAY.plusDays(6), date -> 70.0);
		assertThat(workouts).extracting(Workout::date)
			.containsExactly(MONDAY, WEDNESDAY, WEDNESDAY.plusDays(1));
		Workout monday = workouts.getFirst();
		assertThat(monday.routine()).isEqualTo("가슴·등");
		assertThat(monday.durationMinutes()).isEqualTo(50);
		assertThat(monday.volumeKg()).isEqualTo(1390);
		assertThat(monday.exercises()).extracting(WorkoutReports.Exercise::name).containsExactly("벤치프레스", "풀업");
		assertThat(monday.exercises().getFirst().sets()).extracting(WorkoutReports.Set::reps)
			.containsExactly(10, 10, 6);
		assertThat(workouts.get(1).durationMinutes()).isNull();
		assertThat(workouts.getLast().exercises()).isEmpty();
	}

	@Test
	void 지운_종목도_기록이_있으면_이름을_찾는다() {
		save(exercises, true, exercise("지운 종목", BodyPart.LEGS, Equipment.OTHER));
		exercises.apply(user, new SyncRecord<>(pullUp, 2, true, exercise("풀업", BodyPart.BACK, Equipment.BODYWEIGHT)));
		assertThat(reports.exerciseNames(user)).containsExactly("벤치프레스", "풀업");
	}

	private static WorkoutExerciseData exercise(String name, BodyPart bodyPart, Equipment equipment) {
		return new WorkoutExerciseData(name, bodyPart, equipment, null, 120, new BigDecimal("2.5"));
	}

	private UUID performed(UUID session, UUID exercise, int position) {
		return save(sessionExercises, false, new WorkoutSessionExerciseData(session, exercise, position, 3, 8, 12,
				SessionExerciseStatus.ACTIVE));
	}

	private void set(UUID sessionExercise, int number, String weight, int reps, boolean warmup, Integer rpe,
			boolean deleted) {
		save(sets, deleted,
				new WorkoutSetData(sessionExercise, number, new BigDecimal(weight), reps, warmup, rpe, null));
	}

	private <D> UUID save(SyncHandler<D> handler, boolean deleted, D data) {
		UUID id = UUID.randomUUID();
		handler.apply(user, new SyncRecord<>(id, 1, deleted, data));
		return id;
	}

}
