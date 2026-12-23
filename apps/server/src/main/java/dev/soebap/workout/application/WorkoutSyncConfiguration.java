package dev.soebap.workout.application;

import dev.soebap.common.sync.JpaSyncHandler;
import dev.soebap.common.sync.JpaSyncHandler.Parent;
import dev.soebap.common.sync.RecordEraser;
import dev.soebap.common.sync.SyncHandler;
import dev.soebap.workout.api.WorkoutCardioData;
import dev.soebap.workout.api.WorkoutExerciseData;
import dev.soebap.workout.api.WorkoutRoutineData;
import dev.soebap.workout.api.WorkoutRoutineExerciseData;
import dev.soebap.workout.api.WorkoutSessionData;
import dev.soebap.workout.api.WorkoutSessionExerciseData;
import dev.soebap.workout.api.WorkoutSetData;
import dev.soebap.workout.domain.WorkoutCardio;
import dev.soebap.workout.domain.WorkoutExercise;
import dev.soebap.workout.domain.WorkoutRoutine;
import dev.soebap.workout.domain.WorkoutRoutineExercise;
import dev.soebap.workout.domain.WorkoutSession;
import dev.soebap.workout.domain.WorkoutSessionExercise;
import dev.soebap.workout.domain.WorkoutSet;
import dev.soebap.workout.infra.WorkoutCardioRepository;
import dev.soebap.workout.infra.WorkoutExerciseRepository;
import dev.soebap.workout.infra.WorkoutRoutineExerciseRepository;
import dev.soebap.workout.infra.WorkoutRoutineRepository;
import dev.soebap.workout.infra.WorkoutSessionExerciseRepository;
import dev.soebap.workout.infra.WorkoutSessionRepository;
import dev.soebap.workout.infra.WorkoutSetRepository;
import jakarta.persistence.EntityManager;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 운동 모듈이 동기화하는 기록 종류. {@code @Order}는 상위 데이터가 먼저 오는 순서다. */
@Configuration(proxyBeanMethods = false)
class WorkoutSyncConfiguration {

	@Bean
	@Order(101)
	SyncHandler<WorkoutExerciseData> workoutExerciseSync(WorkoutExerciseRepository exercises, EntityManager em) {
		return new JpaSyncHandler<>("workout_exercise", WorkoutExerciseData.class, WorkoutExercise::new, exercises, em);
	}

	@Bean
	@Order(102)
	SyncHandler<WorkoutRoutineData> workoutRoutineSync(WorkoutRoutineRepository routines, EntityManager em) {
		return new JpaSyncHandler<>("workout_routine", WorkoutRoutineData.class, WorkoutRoutine::new, routines, em);
	}

	@Bean
	@Order(103)
	SyncHandler<WorkoutRoutineExerciseData> workoutRoutineExerciseSync(
			WorkoutRoutineExerciseRepository routineExercises, WorkoutRoutineRepository routines,
			WorkoutExerciseRepository exercises, EntityManager em) {
		return new JpaSyncHandler<>("workout_routine_exercise", WorkoutRoutineExerciseData.class,
				WorkoutRoutineExercise::new, routineExercises, em,
				new Parent<>("routineId", WorkoutRoutineExerciseData::routineId, routines),
				new Parent<>("exerciseId", WorkoutRoutineExerciseData::exerciseId, exercises));
	}

	@Bean
	@Order(104)
	SyncHandler<WorkoutSessionData> workoutSessionSync(WorkoutSessionRepository sessions,
			WorkoutRoutineRepository routines, EntityManager em) {
		return new JpaSyncHandler<>("workout_session", WorkoutSessionData.class, WorkoutSession::new, sessions, em,
				new Parent<>("routineId", WorkoutSessionData::routineId, routines));
	}

	@Bean
	@Order(105)
	SyncHandler<WorkoutSessionExerciseData> workoutSessionExerciseSync(
			WorkoutSessionExerciseRepository sessionExercises, WorkoutSessionRepository sessions,
			WorkoutExerciseRepository exercises, EntityManager em) {
		return new JpaSyncHandler<>("workout_session_exercise", WorkoutSessionExerciseData.class,
				WorkoutSessionExercise::new, sessionExercises, em,
				new Parent<>("sessionId", WorkoutSessionExerciseData::sessionId, sessions),
				new Parent<>("exerciseId", WorkoutSessionExerciseData::exerciseId, exercises));
	}

	@Bean
	@Order(106)
	SyncHandler<WorkoutSetData> workoutSetSync(WorkoutSetRepository sets,
			WorkoutSessionExerciseRepository sessionExercises, EntityManager em) {
		return new JpaSyncHandler<>("workout_set", WorkoutSetData.class, WorkoutSet::new, sets, em,
				new Parent<>("sessionExerciseId", WorkoutSetData::sessionExerciseId, sessionExercises));
	}

	@Bean
	@Order(107)
	SyncHandler<WorkoutCardioData> workoutCardioSync(WorkoutCardioRepository cardios,
			WorkoutSessionRepository sessions, EntityManager em) {
		return new JpaSyncHandler<>("workout_cardio", WorkoutCardioData.class, WorkoutCardio::new, cardios, em,
				new Parent<>("sessionId", WorkoutCardioData::sessionId, sessions));
	}

	@Bean
	RecordEraser workoutEraser(JdbcClient jdbc) {
		return new RecordEraser(jdbc, "workout_cardio", "workout_set", "workout_session_exercise", "workout_session",
				"workout_routine_exercise", "workout_routine", "workout_exercise");
	}

}
