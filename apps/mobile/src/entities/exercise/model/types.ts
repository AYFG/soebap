import { schema } from '@/shared/db';
import { formatWeight } from '@/shared/lib';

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

/** 이름이 겹칠 때 알리는 말 */
export const sameNameNotice = (same: Pick<Exercise, 'deleted'>): string =>
  same.deleted ? '숨긴 종목에 같은 이름이 있습니다. 설정의 종목에서 다시 꺼내세요.' : '같은 이름의 종목이 있습니다.';

export const REST_STEP_SECONDS = 15;
/** 서버가 받는 가장 긴 휴식 */
export const MAX_REST_SECONDS = 3600;

/** 바 무게를 고르는 줄. 가까운 값에서 고르거나 직접 적는다. */
export const BAR_WEIGHT_ROW = {
  label: '바 무게',
  unit: 'kg',
  start: 20,
  format: { step: 2.5, min: 0, max: 50, decimals: 2, show: formatWeight },
};
