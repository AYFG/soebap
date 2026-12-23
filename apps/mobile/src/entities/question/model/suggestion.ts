import type { Question as Answered } from '@/shared/api';

import type { MealSuggestion, SuggestedFood } from '../api/questions';

type Received = NonNullable<Answered['mealSuggestions']>[number];

/** 서버의 식단 제안을 앱에 적어 둘 모양으로 바꾼다. 제안이 없거나 제안을 모르는 서버면 null */
export const fromAnswer = ({ mealSuggestions }: Answered): MealSuggestion[] | null =>
  mealSuggestions?.map(({ date, slot, foods }) => ({ date, slot: slot ?? null, foods: foods.map(toFood), state: null, itemIds: [] })) ?? null;

function toFood({ name, grams, gramsEstimated, kcal, proteinG, carbsG, fatG }: Received['foods'][number]): SuggestedFood {
  return {
    name,
    amount: `${grams}g`,
    kcal: kcal ?? null,
    proteinG: proteinG ?? null,
    carbsG: carbsG ?? null,
    fatG: fatG ?? null,
    source: 'AI',
    amountGuessed: gramsEstimated,
  };
}
