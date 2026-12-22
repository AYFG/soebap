package dev.soebap.workout;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import dev.soebap.common.sync.RejectionCode;
import dev.soebap.common.sync.SyncHandler;
import dev.soebap.common.sync.SyncRecord;
import dev.soebap.common.sync.SyncRejectedException;
import dev.soebap.support.DatabaseConfiguration;
import dev.soebap.workout.api.BodyPart;
import dev.soebap.workout.api.CardioKind;
import dev.soebap.workout.api.Equipment;
import dev.soebap.workout.api.SessionExerciseStatus;
import dev.soebap.workout.api.WorkoutCardioData;
import dev.soebap.workout.api.WorkoutExerciseData;
import dev.soebap.workout.api.WorkoutRoutineData;
import dev.soebap.workout.api.WorkoutRoutineExerciseData;
import dev.soebap.workout.api.WorkoutSessionData;
import dev.soebap.workout.api.WorkoutSessionExerciseData;
import dev.soebap.workout.api.WorkoutSetData;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.modulith.test.ApplicationModuleTest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

/** 운동 모듈과 common만 띄우고 실제 MariaDB에 저장한다. 웹, 로그인, sync는 없다. */
@ApplicationModuleTest
@Import(DatabaseConfiguration.class)
class WorkoutModuleTests {

	private static final UUID BEFORE_FIRST = new UUID(0, 0);

	private UUID user;

	@Autowired
	SyncHandler<WorkoutExerciseData> exercises;

	@Autowired
	SyncHandler<WorkoutRoutineData> routines;

	@Autowired
	SyncHandler<WorkoutRoutineExerciseData> routineExercises;

	@Autowired
	SyncHandler<WorkoutSessionData> sessions;

	@Autowired
	SyncHandler<WorkoutSessionExerciseData> sessionExercises;

	@Autowired
	SyncHandler<WorkoutSetData> sets;

	@Autowired
	SyncHandler<WorkoutCardioData> cardios;

	/** 모듈 테스트는 객체 하나를 모든 메서드가 함께 쓰므로, 기록이 섞이지 않게 매번 새 사용자로 시작한다. */
	@BeforeEach
	void newUser() {
		user = UUID.randomUUID();
	}

	@Test
	void 모든_종류를_저장하고_그대로_읽는다() {
		var exercise = saved(exercises, new WorkoutExerciseData("벤치프레스", BodyPart.CHEST, Equipment.BARBELL,
				new BigDecimal("20.00"), 120, new BigDecimal("2.50")));
		var routine = saved(routines, new WorkoutRoutineData("가슴", 0));
		saved(routineExercises, new WorkoutRoutineExerciseData(routine, exercise, 0, 3, 8, 12));
		var session = saved(sessions, new WorkoutSessionData(routine, LocalDate.parse("2030-01-28"),
				Instant.parse("2030-01-28T12:10:00.123Z"), null, false));
		var sessionExercise = saved(sessionExercises,
				new WorkoutSessionExerciseData(session, exercise, 0, 3, 8, 12, SessionExerciseStatus.ACTIVE));
		saved(sets, new WorkoutSetData(sessionExercise, 1, new BigDecimal("-20.25"), 8, false, 9,
				Instant.parse("2030-01-28T12:15:00.456Z")));
		saved(sets, new WorkoutSetData(sessionExercise, 2, new BigDecimal("62.50"), 8, true, null, null));
		saved(cardios, new WorkoutCardioData(CardioKind.STAIR_CLIMBER, LocalDate.parse("2030-01-28"), 1200, null,
				new BigDecimal("7.5"), null, null, session));
		saved(cardios, new WorkoutCardioData(CardioKind.OUTDOOR_RUN, LocalDate.parse("2030-01-29"), 1800, 5000, null,
				null, null, null));
	}

	@Test
	void 더_큰_revision만_덮어쓴다() {
		UUID id = UUID.randomUUID();
		routines.apply(user, new SyncRecord<>(id, 2, false, new WorkoutRoutineData("둘째", 0)));
		routines.apply(user, new SyncRecord<>(id, 1, false, new WorkoutRoutineData("첫째", 0)));
		routines.apply(user, new SyncRecord<>(id, 2, true, new WorkoutRoutineData("같은 번호", 0)));
		assertThat(all(routines)).singleElement().extracting(record -> record.data().name()).isEqualTo("둘째");

		routines.apply(user, new SyncRecord<>(id, 3, true, new WorkoutRoutineData("셋째", 1)));
		assertThat(all(routines))
			.containsExactly(new SyncRecord<>(id, 3, true, new WorkoutRoutineData("셋째", 1)));
	}

	@Test
	void 상위_기록이_없거나_남의_것이면_거절한다() {
		LocalDate date = LocalDate.parse("2030-01-28");
		assertRejected(RejectionCode.PARENT_NOT_FOUND, () -> sessions.apply(user, first(
				new WorkoutSessionData(UUID.randomUUID(), date, null, null, false))));

		UUID othersRoutine = UUID.randomUUID();
		routines.apply(UUID.randomUUID(),
				new SyncRecord<>(othersRoutine, 1, false, new WorkoutRoutineData("남의 루틴", 0)));
		assertRejected(RejectionCode.PARENT_NOT_FOUND,
				() -> sessions.apply(user, first(new WorkoutSessionData(othersRoutine, date, null, null, false))));
		assertRejected(RejectionCode.ID_CONFLICT, () -> routines.apply(user,
				new SyncRecord<>(othersRoutine, 9, false, new WorkoutRoutineData("빼앗기", 0))));
		assertThat(all(routines)).isEmpty();
	}

	@Test
	void id_순서로_나눠_읽는다() {
		for (int i = 5; i >= 1; i--) {
			UUID id = UUID.fromString("0189000%d-0000-7000-8000-%s".formatted(i, user.toString().substring(24)));
			routines.apply(user, new SyncRecord<>(id, 1, false, new WorkoutRoutineData("루틴 " + i, i)));
		}
		var firstPage = routines.read(user, BEFORE_FIRST, 2);
		var rest = routines.read(user, firstPage.getLast().id(), 10);
		assertThat(firstPage).extracting(record -> record.data().position()).containsExactly(1, 2);
		assertThat(rest).extracting(record -> record.data().position()).containsExactly(3, 4, 5);
	}

	@Test
	void 동시에_올려도_가장_큰_revision이_남는다() throws Exception {
		UUID id = UUID.randomUUID();
		routines.apply(user, new SyncRecord<>(id, 1, false, new WorkoutRoutineData("처음", 1)));
		List<Callable<Void>> uploads = new ArrayList<>();
		for (int revision = 2; revision <= 21; revision++) {
			int n = revision;
			uploads.add(() -> {
				routines.apply(user, new SyncRecord<>(id, n, false, new WorkoutRoutineData("고침", n)));
				return null;
			});
		}
		Collections.shuffle(uploads);
		try (ExecutorService executor = Executors.newFixedThreadPool(5)) {
			for (Future<Void> result : executor.invokeAll(uploads)) {
				result.get();
			}
		}
		assertThat(all(routines))
			.containsExactly(new SyncRecord<>(id, 21, false, new WorkoutRoutineData("고침", 21)));
	}

	private <D> UUID saved(SyncHandler<D> handler, D data) {
		SyncRecord<D> record = first(data);
		handler.apply(user, record);
		assertThat(all(handler)).contains(record);
		return record.id();
	}

	private static <D> SyncRecord<D> first(D data) {
		return new SyncRecord<>(UUID.randomUUID(), 1, false, data);
	}

	private <D> List<SyncRecord<D>> all(SyncHandler<D> handler) {
		return handler.read(user, BEFORE_FIRST, 100);
	}

	private static void assertRejected(RejectionCode code, ThrowingCallable call) {
		assertThatExceptionOfType(SyncRejectedException.class).isThrownBy(call)
			.satisfies(ex -> assertThat(ex.code()).isEqualTo(code));
	}

}
