import { formatWeight } from '@/shared/lib';
import type { ValueFormat } from '@/shared/ui';

const MAX_WEIGHT_KG = 999;

export const REPS_FORMAT: ValueFormat = { step: 1, min: 1, max: 200, decimals: 0, show: String };

/** 맨몸 종목은 체중에 더한 무게라 부호를 붙이고 음수도 받는다. */
export const weightFormat = (e: { equipment: string; incrementKg: number }): ValueFormat => {
  const signed = e.equipment === 'BODYWEIGHT';
  return {
    step: e.incrementKg,
    min: signed ? -MAX_WEIGHT_KG : 0,
    max: MAX_WEIGHT_KG,
    decimals: 2,
    show: (kg) => formatWeight(kg, signed),
  };
};
