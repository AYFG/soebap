import type { Question as Answered } from '@/shared/api';

import type { MealSuggestion, SuggestedFood } from '../api/questions';

type Received = NonNullable<Answered['mealSuggestions']>[number];

/** 서버의 식단 제안을 앱에 적어 둘 모양으로 바꾼다. 제안이 없거나 제안을 모르는 서버면 null */
export const fromAnswer = ({ mealSuggestions }: Answered): MealSuggestion[] | null =>
  mealSuggestions?.map(({ date, slot, foods }) => ({ date, slot: slot ?? null, foods: foods.map(toFood), state: null, itemIds: [] })) ?? null;

const NUTRIENTS = ['kcal', 'proteinG', 'carbsG', 'fatG'] as const;

function toFood({ name, grams, gramsEstimated, statedValues, ...values }: Received['foods'][number]): SuggestedFood {
  const estimated = NUTRIENTS.filter((key) => values[key] != null && !statedValues.includes(key));
  return {
    name,
    amount: `${grams}g`,
    kcal: values.kcal ?? null,
    proteinG: values.proteinG ?? null,
    carbsG: values.carbsG ?? null,
    fatG: values.fatG ?? null,
    source: sourceOf(statedValues, estimated),
    amountGuessed: gramsEstimated,
    estimated,
  };
}

/** 말한 값은 음식 입력 화면에 직접 적은 값과 같게 본다. 말한 값이 없으면 추정하지 못했어도 AI 다. */
function sourceOf(stated: readonly string[], estimated: readonly string[]): SuggestedFood['source'] {
  if (stated.length === 0) return 'AI';
  return estimated.includes('kcal') || estimated.includes('proteinG') ? 'AI_EDITED' : 'MANUAL';
}
