import * as schema from './schema';

/** 동기화하는 테이블. 상위 데이터부터 적는다. 이름은 docs/sync.md 의 type 과 같다. */
export const SYNC_TABLES = [
  { type: 'workout_exercise', table: schema.workoutExercise },
  { type: 'workout_routine', table: schema.workoutRoutine },
  { type: 'workout_routine_exercise', table: schema.workoutRoutineExercise },
  { type: 'workout_session', table: schema.workoutSession },
  { type: 'workout_session_exercise', table: schema.workoutSessionExercise },
  { type: 'workout_set', table: schema.workoutSet },
  { type: 'workout_cardio', table: schema.workoutCardio },
  { type: 'nutrition_meal', table: schema.nutritionMeal },
  { type: 'nutrition_meal_item', table: schema.nutritionMealItem },
  { type: 'nutrition_saved_food', table: schema.nutritionSavedFood },
  { type: 'body_weight', table: schema.bodyWeight },
  { type: 'body_goal', table: schema.bodyGoal },
] as const;
