import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// 이름과 컬럼은 docs/sync.md 를 따른다. user_id 는 서버가 채우므로 앱에는 두지 않는다.
// 시각은 UTC 밀리초, 날짜는 기록 당시 휴대폰 기준 YYYY-MM-DD.
const syncColumns = {
  id: text('id').primaryKey(),
  revision: integer('revision').notNull().default(1),
  deleted: integer('deleted', { mode: 'boolean' }).notNull().default(false),
  /** 서버에 올린 마지막 revision. 앱에만 있다. */
  uploadedRevision: integer('uploaded_revision').notNull().default(0),
};

export const BODY_PARTS = ['CHEST', 'BACK', 'SHOULDERS', 'LEGS', 'BICEPS', 'TRICEPS', 'ABS'] as const;
export const EQUIPMENTS = ['BARBELL', 'DUMBBELL', 'BODYWEIGHT', 'OTHER'] as const;
export const CARDIO_KINDS = ['TREADMILL', 'OUTDOOR_RUN', 'CYCLE', 'ROWING', 'STAIR_CLIMBER'] as const;
export const SESSION_EXERCISE_STATUSES = ['ACTIVE', 'SKIPPED', 'SWAPPED'] as const;

export const workoutExercise = sqliteTable('workout_exercise', {
  ...syncColumns,
  name: text('name').notNull(),
  bodyPart: text('body_part', { enum: BODY_PARTS }).notNull(),
  equipment: text('equipment', { enum: EQUIPMENTS }).notNull(),
  barWeightKg: real('bar_weight_kg'),
  restSeconds: integer('rest_seconds').notNull(),
  incrementKg: real('increment_kg').notNull(),
});

export const workoutRoutine = sqliteTable('workout_routine', {
  ...syncColumns,
  name: text('name').notNull(),
  position: integer('position').notNull(),
});

export const workoutRoutineExercise = sqliteTable(
  'workout_routine_exercise',
  {
    ...syncColumns,
    routineId: text('routine_id')
      .notNull()
      .references(() => workoutRoutine.id),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => workoutExercise.id),
    position: integer('position').notNull(),
    targetSets: integer('target_sets').notNull(),
    minReps: integer('min_reps').notNull(),
    maxReps: integer('max_reps').notNull(),
  },
  (t) => [index('workout_routine_exercise_routine_idx').on(t.routineId)],
);

export const workoutSession = sqliteTable(
  'workout_session',
  {
    ...syncColumns,
    routineId: text('routine_id')
      .notNull()
      .references(() => workoutRoutine.id),
    startedAt: integer('started_at'),
    endedAt: integer('ended_at'),
    autoEnded: integer('auto_ended', { mode: 'boolean' }).notNull().default(false),
    date: text('date').notNull(),
  },
  (t) => [index('workout_session_date_idx').on(t.date)],
);

export const workoutSessionExercise = sqliteTable(
  'workout_session_exercise',
  {
    ...syncColumns,
    sessionId: text('session_id')
      .notNull()
      .references(() => workoutSession.id),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => workoutExercise.id),
    position: integer('position').notNull(),
    targetSets: integer('target_sets').notNull(),
    minReps: integer('min_reps').notNull(),
    maxReps: integer('max_reps').notNull(),
    status: text('status', { enum: SESSION_EXERCISE_STATUSES }).notNull().default('ACTIVE'),
  },
  (t) => [
    index('workout_session_exercise_session_idx').on(t.sessionId),
    index('workout_session_exercise_exercise_idx').on(t.exerciseId),
  ],
);

export const workoutSet = sqliteTable(
  'workout_set',
  {
    ...syncColumns,
    sessionExerciseId: text('session_exercise_id')
      .notNull()
      .references(() => workoutSessionExercise.id),
    setNumber: integer('set_number').notNull(),
    weightKg: real('weight_kg').notNull(),
    reps: integer('reps').notNull(),
    isWarmup: integer('is_warmup', { mode: 'boolean' }).notNull().default(false),
    rpe: integer('rpe'),
    completedAt: integer('completed_at'),
  },
  (t) => [index('workout_set_session_exercise_idx').on(t.sessionExerciseId)],
);

export const workoutCardio = sqliteTable(
  'workout_cardio',
  {
    ...syncColumns,
    kind: text('kind', { enum: CARDIO_KINDS }).notNull(),
    date: text('date').notNull(),
    durationSeconds: integer('duration_seconds').notNull(),
    distanceMeters: integer('distance_meters'),
    speedLevel: real('speed_level'),
    incline: real('incline'),
    resistance: real('resistance'),
    /** 묶인 운동. 따로 기록했으면 비운다. */
    sessionId: text('session_id').references(() => workoutSession.id),
  },
  (t) => [index('workout_cardio_date_idx').on(t.date)],
);

export const bodyWeight = sqliteTable(
  'body_weight',
  {
    ...syncColumns,
    measuredAt: integer('measured_at'),
    weightKg: real('weight_kg').notNull(),
    date: text('date').notNull(),
  },
  (t) => [index('body_weight_date_idx').on(t.date)],
);

// 아래 local_ 테이블은 이 휴대폰에만 있고 동기화하지 않는다.

/** 진행 중인 운동의 화면 상태와 타이머. 운동마다 한 줄이고 끝나면 지운다. */
export const localWorkoutState = sqliteTable('local_workout_state', {
  sessionId: text('session_id')
    .primaryKey()
    .references(() => workoutSession.id),
  /** 순서를 정하고 '시작'을 눌렀는지 */
  ordered: integer('ordered', { mode: 'boolean' }).notNull().default(false),
  lastInputAt: integer('last_input_at').notNull(),
  restStartedAt: integer('rest_started_at'),
  restEndsAt: integer('rest_ends_at'),
  /** 방금 완료해 되돌릴 수 있는 세트 */
  restSetId: text('rest_set_id'),
  /** 사용자가 바꾼 워밍업 세트 수. { 운동종목 id: 세트 수 } */
  warmupCounts: text('warmup_counts', { mode: 'json' })
    .$type<Record<string, number>>()
    .notNull()
    .default({}),
});

export const localSetting = sqliteTable('local_setting', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
