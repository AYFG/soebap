import type { Nutrient } from '@/entities/meal';
import { LAYOUT } from '@/shared/config';

/** 식단 목록에 보일 값. 탄수화물과 지방은 오늘 합계와 음식을 누른 화면에서 본다. */
export const listed = <T extends Record<Nutrient, number | null>>(food: T): T => (LAYOUT.fullNutritionInMeals ? food : { ...food, carbsG: null, fatG: null });
