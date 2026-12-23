import { getMeal, getMealItem, type MealItem, type MealSlot } from '@/entities/meal';
import { getQuestion, listQuestions, updateSuggestion, type MealSuggestion } from '@/entities/question';
import { transact } from '@/shared/db';

import { addFoods, removeFood } from './log-meal';

export type SuggestionRef = { questionId: string; index: number };

/** 음식이 식단에 보이는 자리. 음식이나 끼니를 지웠으면 null */
function placeOf(itemId: string): { item: MealItem; date: string; slot: MealSlot } | null {
  const item = getMealItem(itemId);
  const meal = item && !item.deleted ? getMeal(item.mealId) : null;
  return item && meal && !meal.deleted ? { item, date: meal.date, slot: meal.slot } : null;
}

/** 같은 대화에서 이미 그 끼니에 넣은 다른 제안. 고쳐 말하면 끼니 전체를 다시 제안하므로 그대로 더하면 두 번 들어간다. */
export function findAddedAt({ questionId, index }: SuggestionRef, date: string, slot: MealSlot): (SuggestionRef & { liveIds: string[] })[] {
  const question = getQuestion(questionId);
  if (!question) return [];
  return listQuestions(question.conversationId).flatMap((q) =>
    (q.mealSuggestions ?? []).flatMap((s, i) => {
      if (s.state !== 'ADDED' || (q.id === questionId && i === index)) return [];
      const liveIds = s.itemIds.filter((id) => {
        const place = placeOf(id);
        return place?.date === date && place.slot === slot;
      });
      return liveIds.length > 0 ? [{ questionId: q.id, index: i, liveIds }] : [];
    }),
  );
}

/** 같은 대화의 다른 답에서 이름이 같은 음식을 이미 넣은 다른 끼니. 날짜나 끼니를 고쳐 말하면 두 곳에 들어갈 수 있다. */
export function findAddedElsewhere({ questionId }: SuggestionRef, { date, slot, foods }: Pick<MealSuggestion, 'date' | 'slot' | 'foods'>): { date: string; slot: MealSlot } | null {
  const question = getQuestion(questionId);
  if (!question) return null;
  const names = new Set(foods.map((f) => f.name));
  const places = listQuestions(question.conversationId)
    .filter((q) => q.id !== questionId)
    .flatMap((q) => q.mealSuggestions ?? [])
    .filter((s) => s.state === 'ADDED')
    .flatMap((s) => s.itemIds.map(placeOf));
  const found = places.find((p) => p && names.has(p.item.name) && (p.date !== date || p.slot !== slot));
  return found ? { date: found.date, slot: found.slot } : null;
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
    // 음식을 빼면서 빈 끼니도 지울 수 있으므로, 되살릴 때도 끼니까지 되살린다.
    const restore: (() => void)[] = [];
    for (const r of replaced) {
      for (const id of r.liveIds) restore.unshift(removeFood(id));
      updateSuggestion(r.questionId, r.index, { state: 'REPLACED' });
    }
    updateSuggestion(ref.questionId, ref.index, { state: 'ADDED', itemIds });
    return () =>
      transact(() => {
        for (const undoRemove of restore) undoRemove();
        for (const r of replaced) updateSuggestion(r.questionId, r.index, { state: 'ADDED' });
        undo();
        updateSuggestion(ref.questionId, ref.index, { state: null, itemIds: [] });
      });
  });
}
