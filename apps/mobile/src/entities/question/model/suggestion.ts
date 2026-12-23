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
    source: sourceOf(statedValues),
    amountGuessed: gramsEstimated,
    estimated,
  };
}

/** 칼로리와 단백질을 둘 다 직접 말했을 때만 직접 적은 것으로 본다. */
const sourceOf = (stated: readonly string[]): SuggestedFood['source'] => (stated.includes('kcal') && stated.includes('proteinG') ? 'MANUAL' : 'AI');
