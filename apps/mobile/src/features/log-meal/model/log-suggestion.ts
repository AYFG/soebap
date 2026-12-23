import { getMeal, getMealItem, updateMealItem, type MealSlot } from '@/entities/meal';
import { getQuestion, listQuestions, updateSuggestion, type MealSuggestion } from '@/entities/question';
import { transact } from '@/shared/db';

import { addFoods, removeFood } from './log-meal';

export type SuggestionRef = { questionId: string; index: number };

/** 같은 대화에서 이미 그 끼니에 넣은 다른 제안. 고쳐 말하면 끼니 전체를 다시 제안하므로 그대로 더하면 두 번 들어간다. */
export function findAddedAt({ questionId, index }: SuggestionRef, date: string, slot: MealSlot): (SuggestionRef & { liveIds: string[] })[] {
  const question = getQuestion(questionId);
  if (!question) return [];
  return listQuestions(question.conversationId).flatMap((q) =>
    (q.mealSuggestions ?? []).flatMap((s, i) => {
      if (s.state !== 'ADDED' || (q.id === questionId && i === index)) return [];
      const liveIds = s.itemIds.filter((id) => {
        const item = getMealItem(id);
        const meal = item && !item.deleted ? getMeal(item.mealId) : null;
        return meal?.date === date && meal.slot === slot;
      });
      return liveIds.length > 0 ? [{ questionId: q.id, index: i, liveIds }] : [];
    }),
  );
}

/**
 * 제안을 식단에 넣고 넣었다고 적는다. 되돌리는 함수를 돌려주고, 이미 넣었거나 넣을 수 없으면 null
 * @param replace 같은 끼니에 앞서 넣은 제안의 음식을 빼고 넣는다
 */
export function logSuggestion(ref: SuggestionRef, { replace }: { replace: boolean }): (() => void) | null {
  return transact(() => {
    const suggestion: MealSuggestion | undefined = getQuestion(ref.questionId)?.mealSuggestions?.[ref.index];
    if (!suggestion || suggestion.state !== null || suggestion.slot === null || suggestion.foods.length === 0) return null;
    const { date, slot, foods } = suggestion;
    const replaced = replace ? findAddedAt(ref, date, slot) : [];
    // 새 음식을 먼저 넣어야 끼니가 비어 지워졌다 다시 생기지 않는다.
    const { itemIds, undo } = addFoods({ date, slot, eatenAt: null }, foods.map(({ amountGuessed: _, ...food }) => food));
    for (const r of replaced) {
      for (const id of r.liveIds) removeFood(id);
      updateSuggestion(r.questionId, r.index, { state: 'REPLACED' });
    }
    updateSuggestion(ref.questionId, ref.index, { state: 'ADDED', itemIds });
    return () =>
      transact(() => {
        for (const r of replaced) {
          for (const id of r.liveIds) updateMealItem(id, { deleted: false });
          updateSuggestion(r.questionId, r.index, { state: 'ADDED' });
        }
        undo();
        updateSuggestion(ref.questionId, ref.index, { state: null, itemIds: [] });
      });
  });
}
