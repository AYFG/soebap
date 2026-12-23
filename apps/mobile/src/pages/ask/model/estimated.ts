import { NUTRIENTS, type Nutrient } from '@/entities/meal';
import type { SuggestedFood } from '@/entities/question';

const LABELS: Record<Nutrient, string> = { kcal: '칼로리', proteinG: '단백질', carbsG: '탄수화물', fatG: '지방' };

export const estimatedOf = (food: SuggestedFood): Nutrient[] => food.estimated ?? NUTRIENTS.filter((key) => food[key] !== null);

const isAllEstimated = (food: SuggestedFood) => NUTRIENTS.every((key) => food[key] === null || estimatedOf(food).includes(key));

/** 어느 값이 추정한 것인지. 모두 추정했으면 all 로 한 번만 적고, 말한 값이 섞였으면 음식마다 적는다. */
export function describeEstimated(foods: readonly SuggestedFood[]): { all: boolean; noteOf: (food: SuggestedFood) => string } {
  const all = foods.every(isAllEstimated);
  return {
    all: all && foods.some((f) => estimatedOf(f).length > 0),
    noteOf: (food) => {
      const keys = estimatedOf(food);
      return all || keys.length === 0 ? '' : ` · 추정: ${keys.map((key) => LABELS[key]).join(', ')}`;
    },
  };
}
