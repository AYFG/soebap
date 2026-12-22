import { deleteBodyWeight, getBodyWeight, getLastBodyWeight, setBodyWeight } from '@/entities/body-weight';

const FIRST_WEIGHT_KG = 70;

/** 그날 적은 값, 없으면 그 앞의 마지막 값으로 채운다. */
export const prefillBodyWeight = (date: string): number => getLastBodyWeight(date)?.weightKg ?? FIRST_WEIGHT_KG;

/** 저장하고, 되돌리는 함수를 돌려준다. 지난 날짜에 채운 값은 잰 시각을 모르므로 비운다. */
export function saveBodyWeight(date: string, weightKg: number, measuredAt: number | null): () => void {
  const before = getBodyWeight(date);
  setBodyWeight(date, weightKg, measuredAt);
  return () => {
    if (before) return setBodyWeight(date, before.weightKg, before.measuredAt);
    const added = getBodyWeight(date);
    if (added) deleteBodyWeight(added.id);
  };
}

export function removeBodyWeight(date: string): () => void {
  const record = getBodyWeight(date);
  if (!record) return () => {};
  deleteBodyWeight(record.id);
  return () => setBodyWeight(date, record.weightKg, record.measuredAt);
}
