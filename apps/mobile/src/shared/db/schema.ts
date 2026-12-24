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
export const MEAL_SLOTS = ['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK'] as const;
export const MEAL_STATUSES = ['EATEN', 'SKIPPED'] as const;
export const FOOD_SOURCES = ['MANUAL', 'AI', 'AI_EDITED'] as const;
export const SEXES = ['MALE', 'FEMALE'] as const;
export const ACTIVITIES = ['LOW', 'NORMAL', 'HIGH'] as const;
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
    /** 루틴 없이 한 운동이면 null */
    routineId: text('routine_id').references(() => workoutRoutine.id),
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

export const bodyGoal = sqliteTable('body_goal', {
  ...syncColumns,
  startDate: text('start_date').notNull(),
  kcal: integer('kcal').notNull(),
  // 나머지는 칼로리만 정한 목표에서 비어 있다.
  targetWeightKg: real('target_weight_kg'),
  /** 늘리는 목표면 음수 */
  weeklyLossKg: real('weekly_loss_kg'),
  proteinG: integer('protein_g'),
  sex: text('sex', { enum: SEXES }),
  heightCm: real('height_cm'),
  birthYear: integer('birth_year'),
  activity: text('activity', { enum: ACTIVITIES }),
});

export const nutritionMeal = sqliteTable(
  'nutrition_meal',
  {
    ...syncColumns,
    slot: text('slot', { enum: MEAL_SLOTS }).notNull(),
    status: text('status', { enum: MEAL_STATUSES }).notNull(),
    date: text('date').notNull(),
    eatenAt: integer('eaten_at'),
    note: text('note'),
  },
  (t) => [index('nutrition_meal_date_idx').on(t.date)],
);

export const nutritionMealItem = sqliteTable(
  'nutrition_meal_item',
  {
    ...syncColumns,
    mealId: text('meal_id')
      .notNull()
      .references(() => nutritionMeal.id),
    name: text('name').notNull(),
    amount: text('amount').notNull(),
    kcal: integer('kcal'),
    proteinG: real('protein_g'),
    carbsG: real('carbs_g'),
    fatG: real('fat_g'),
    source: text('source', { enum: FOOD_SOURCES }).notNull(),
  },
  (t) => [index('nutrition_meal_item_meal_idx').on(t.mealId)],
);

export const nutritionSavedFood = sqliteTable('nutrition_saved_food', {
  ...syncColumns,
  name: text('name').notNull(),
  amount: text('amount').notNull(),
  kcal: integer('kcal'),
  proteinG: real('protein_g'),
  carbsG: real('carbs_g'),
  fatG: real('fat_g'),
});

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

/** 서버가 사진에서 찾은 음식. 탄수화물과 지방은 그 값을 주기 전에 분석한 사진이면 없다. */
export type AnalyzedFood = { name: string; amount: string; kcal: number; proteinG: number; carbsG?: number; fatG?: number; confidence: 'HIGH' | 'MEDIUM' | 'LOW' };

/** 사진 확인 화면에서 고친 음식. unsure 는 분석이 자신 없어 한 음식 */
export type PhotoFood = { name: string; amount: string; kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null; source: (typeof FOOD_SOURCES)[number]; unsure?: boolean; /** 추정한 값인 칸. 없으면 출처로 안다. */ estimated?: ('kcal' | 'proteinG' | 'carbsG' | 'fatG')[] };

/** 음식 사진. 파일은 앱의 문서 폴더에 있고, 확인하기 전에는 기록으로 치지 않는다. */
export const localMealPhoto = sqliteTable('local_meal_photo', {
  id: text('id').primaryKey(),
  date: text('date').notNull(),
  /** 찍은 시각을 몰라 아직 고르지 않았으면 비운다. */
  slot: text('slot', { enum: MEAL_SLOTS }),
  takenAt: integer('taken_at'),
  /** 확인을 마친 시각. 비어 있으면 '확인할 사진'이다. */
  confirmedAt: integer('confirmed_at'),
  /** 분석한 음식. 찾지 못했으면 빈 배열, 아직 분석하지 않았으면 비운다. */
  foods: text('foods', { mode: 'json' }).$type<AnalyzedFood[]>(),
  /** 확인 화면에서 고쳤지만 아직 저장하지 않은 목록. 손대지 않았으면 비운다. */
  draft: text('draft', { mode: 'json' }).$type<PhotoFood[]>(),
  /** 이 사진에서 기록한 음식(nutrition_meal_item). 확인하기 전이거나 이어 두기 전에 확인한 사진이면 비운다. */
  itemIds: text('item_ids', { mode: 'json' }).$type<string[]>(),
  /** 분석하지 못한 까닭. 있으면 사용자가 다시 시킬 때까지 보내지 않는다. */
  analysisError: text('analysis_error'),
});

type NutrientKey = 'kcal' | 'proteinG' | 'carbsG' | 'fatG';

/** 음식마다 추정에 관해 적어 두는 것. 추정한 적도 할 것도 없는 음식에는 없다. */
export const localFoodEstimate = sqliteTable('local_food_estimate', {
  itemId: text('item_id').primaryKey(),
  /** 뒤에서 추정해 채울 칸. 다 채웠으면 빈 배열 */
  wanted: text('wanted', { mode: 'json' }).$type<NutrientKey[]>().notNull(),
  /** 추정하지 못한 까닭. 있으면 사용자가 다시 시킬 때까지 묻지 않는다. */
  error: text('error'),
  /** 값이 추정한 그대로인 칸. 직접 고치면 빠진다. */
  estimated: text('estimated', { mode: 'json' }).$type<NutrientKey[]>().notNull(),
  /** 중량을 적지 않아 서버가 짐작한 전체 중량(g) */
  grams: integer('grams'),
  /** 서버가 다르게 알아들은 이름 */
  understoodAs: text('understood_as'),
});

/** 서버가 거절한 기록. 받아들여지면 지운다. */
export const localSyncRejection = sqliteTable('local_sync_rejection', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  revision: integer('revision').notNull(),
  code: text('code').notNull(),
  message: text('message').notNull(),
});

/**
 * 제안한 음식. amountGuessed 는 말하지 않아 짐작한 중량
 * estimated 는 추정한 값. 직접 말하거나 적은 값은 빠진다. 이것을 적기 전에 받은 제안에는 없다.
 */
export type SuggestedFood = Omit<PhotoFood, 'unsure'> & { amountGuessed: boolean };

/** 답과 함께 온 식단 제안. 고친 값도 여기에 적는다. */
export type MealSuggestion = {
  date: string;
  /** 말하지 않아 아직 고르지 않았으면 null */
  slot: (typeof MEAL_SLOTS)[number] | null;
  foods: SuggestedFood[];
  /** ADDED: 기록에 넣음, REPLACED: 넣었다가 다른 제안으로 바꿈 */
  state: 'ADDED' | 'REPLACED' | null;
  /** 기록에 넣은 음식(nutrition_meal_item) */
  itemIds: string[];
};

/** 앱에서 묻고 받은 답. 답도 오류도 없으면 아직 답을 받지 못한 질문이다. */
export const localQuestion = sqliteTable('local_question', {
  id: text('id').primaryKey(),
  conversationId: text('conversation_id').notNull(),
  question: text('question').notNull(),
  answer: text('answer'),
  /** 답을 받지 못한 까닭. ApiError 의 code */
  error: text('error'),
  /** 먹은 음식을 말했을 때만 있다. */
  mealSuggestions: text('meal_suggestions', { mode: 'json' }).$type<MealSuggestion[]>(),
  askedAt: integer('asked_at').notNull(),
});
