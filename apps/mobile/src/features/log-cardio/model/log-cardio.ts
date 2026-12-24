import {
  createCardio,
  getLastCardio,
  setCardioDeleted,
  updateCardio,
  type Cardio,
  type CardioInput,
  type CardioKind,
  type CardioValues,
} from '@/entities/cardio';
import { getActiveWorkout, touchState } from '@/entities/workout';
import { addDays, localDate } from '@/shared/lib';

const FIRST_VALUES: CardioValues = {
  durationSeconds: 30 * 60,
  distanceMeters: null,
  speedLevel: null,
  incline: null,
  resistance: null,
};

/** 지난 날짜에 추가할 때는 그날보다 앞선 기록으로, 오늘은 오늘 것까지 보고 채운다. */
const lastFor = (date: string, kind?: CardioKind) =>
  getLastCardio(date === localDate(Date.now()) ? date : addDays(date, -1), kind);

export const prefillKind = (date: string): CardioKind => lastFor(date)?.kind ?? 'TREADMILL';

export const prefillCardio = (date: string, kind: CardioKind): CardioValues => lastFor(date, kind) ?? FIRST_VALUES;

/** 새로 기록하거나 고친다. 되돌리는 함수를 돌려준다. */
export function saveCardio(input: CardioInput, original: Cardio | null): () => void {
  if (original) {
    updateCardio(original.id, input);
    return () => updateCardio(original.id, original);
  }
  const id = createCardio(input);
  // 유산소를 오래 한 뒤에도 입력이 없던 운동으로 보고 끝내지 않는다.
  const activeId = getActiveWorkout()?.session.id;
  if (activeId && activeId === input.sessionId) touchState(activeId);
  return () => setCardioDeleted(id, true);
}

export function deleteCardio(id: string): () => void {
  setCardioDeleted(id, true);
  return () => setCardioDeleted(id, false);
}
