import { schema } from '@/shared/db';

export type Exercise = typeof schema.workoutExercise.$inferSelect;
export type BodyPart = Exercise['bodyPart'];
export type Equipment = Exercise['equipment'];

export const BODY_PARTS = schema.BODY_PARTS;
export const EQUIPMENTS = schema.EQUIPMENTS;

export const BODY_PART_LABELS: Record<BodyPart, string> = {
  CHEST: '가슴',
  BACK: '등',
  SHOULDERS: '어깨',
  LEGS: '하체',
  BICEPS: '이두',
  TRICEPS: '삼두',
  ABS: '복근',
};

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  BARBELL: '바벨',
  DUMBBELL: '덤벨',
  BODYWEIGHT: '맨몸',
  OTHER: '기타',
};

/** 적는 무게의 기준을 알리는 짧은 말 */
export const WEIGHT_BASIS_LABELS: Record<Equipment, string> = {
  BARBELL: '바 포함',
  DUMBBELL: '한 손',
  BODYWEIGHT: '더한 무게',
  OTHER: '기구 표시',
};

export const REST_STEP_SECONDS = 15;
