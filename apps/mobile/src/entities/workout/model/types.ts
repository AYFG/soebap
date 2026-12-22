import type { Exercise } from '@/entities/exercise/@x/workout';
import type { WorkoutSet } from '@/entities/workout-set/@x/workout';
import type { schema } from '@/shared/db';

export type WorkoutSession = typeof schema.workoutSession.$inferSelect;
export type WorkoutState = typeof schema.localWorkoutState.$inferSelect;
export type SessionExercise = typeof schema.workoutSessionExercise.$inferSelect & {
  exercise: Exercise;
  /** 완료한 본 세트 */
  sets: WorkoutSet[];
  /** 완료한 워밍업 세트 */
  warmups: WorkoutSet[];
};
export type Workout = { session: WorkoutSession; exercises: SessionExercise[] };
export type ActiveWorkout = Workout & { state: WorkoutState };
