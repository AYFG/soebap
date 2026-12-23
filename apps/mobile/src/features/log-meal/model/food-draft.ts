import { changeAmount, FOOD_AMOUNTS, type Food, type MealItem } from '@/entities/meal';

/** 칸의 값이 어디서 왔는지. 직접 적은 값은 추정이나 중량을 바꿔도 덮어쓰지 않는다. */
type Cell = { text: string; by: 'NONE' | 'SAVED' | 'HAND' | 'ESTIMATE' };
export type Nutrient = 'kcal' | 'proteinG';
export type Estimate = { kcal: number; proteinG: number; carbsG: number | null; fatG: number | null };
export type EstimateTarget = { name: string; grams: number };

/** 음식 입력 화면에서 적고 있는 값 */
export type FoodDraft = {
  name: string;
  /** 고른 인분이나 전에 적은 양. 중량을 적으면 쓰지 않는다. */
  serving: string;
  gramsText: string;
  /** 전에 적힌 '약 150g'. 중량을 바꾸지 않으면 그대로 저장한다. */
  saved: string | null;
  kcal: Cell;
  proteinG: Cell;
  /** 이 중량일 때의 값. 중량을 바꾸면 여기에 비례해 바꾼다. */
  basis: { grams: number; kcal: number | null; proteinG: number | null } | null;
  /** 추정한 탄수화물과 지방. 식단에 적을 칸이 없어 보여주기만 한다. */
  extra: { grams: number; carbsG: number; fatG: number } | null;
};

const DECIMALS = { kcal: 0, proteinG: 1 } as const;
const MAX = { kcal: 20_000, proteinG: 999.9 } as const;
const MAX_GRAMS = 9_999;
const NUTRIENTS = ['kcal', 'proteinG'] as const;

/** 빈 칸은 모르는 것(null), 읽을 수 없거나 범위를 벗어나면 undefined */
function parseOptional(text: string, max: number, decimals: 0 | 1): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > max) return undefined;
  return Number(n.toFixed(decimals));
}

const parseCell = (draft: FoodDraft, key: Nutrient) => parseOptional(draft[key].text, MAX[key], DECIMALS[key]);

/** 적은 중량(g). 비었으면 null, 쓸 수 없는 값이면 undefined */
function parseGrams(text: string): number | null | undefined {
  const grams = parseOptional(text, MAX_GRAMS, 0);
  return grams === 0 ? undefined : grams;
}

const toCell = (value: number | null, by: Cell['by']): Cell => (value === null ? { text: '', by: 'NONE' } : { text: String(value), by });

export function startDraft(initial: Food | null): FoodDraft {
  const grams = /^(?:약 )?(\d{1,4})g$/.exec(initial?.amount ?? '')?.[1];
  return {
    name: initial?.name ?? '',
    serving: grams || !initial ? '1인분' : initial.amount,
    gramsText: grams ?? '',
    saved: grams && initial ? initial.amount : null,
    kcal: toCell(initial?.kcal ?? null, 'SAVED'),
    proteinG: toCell(initial?.proteinG ?? null, 'SAVED'),
    basis: initial && Number(grams) > 0 ? { grams: Number(grams), kcal: initial.kcal, proteinG: initial.proteinG } : null,
    extra: null,
  };
}

/** 이름을 바꾸면 전 이름으로 추정한 값은 버린다. */
export function setName(draft: FoodDraft, name: string): FoodDraft {
  if (name.trim() === draft.name.trim()) return { ...draft, name };
  const next: FoodDraft = { ...draft, name, extra: null };
  for (const key of NUTRIENTS) {
    if (draft[key].by !== 'ESTIMATE') continue;
    next[key] = toCell(null, 'NONE');
    next.basis = null;
  }
  return next;
}

export function setGrams(draft: FoodDraft, gramsText: string): FoodDraft {
  const next = { ...draft, gramsText };
  const grams = parseGrams(gramsText);
  if (!grams || !draft.basis) return next;
  for (const key of NUTRIENTS) {
    const base = draft.basis[key];
    if (base === null || draft[key].by === 'HAND' || draft[key].by === 'NONE') continue;
    const value = Math.min(MAX[key], Number(((base * grams) / draft.basis.grams).toFixed(DECIMALS[key])));
    next[key] = { ...draft[key], text: String(value) };
  }
  return next;
}

/** 인분을 고르면 중량을 비우고, 적혀 있던 값도 같은 비율로 바꾼다. */
export function setServing(draft: FoodDraft, serving: string): FoodDraft {
  const changed = changeAmount({ amount: amountOf(draft) ?? draft.serving, kcal: parseCell(draft, 'kcal') ?? null, proteinG: parseCell(draft, 'proteinG') ?? null }, serving);
  const next: FoodDraft = { ...draft, serving, gramsText: '', basis: null, extra: null };
  for (const key of NUTRIENTS) if (changed[key] !== null) next[key] = { ...draft[key], text: String(changed[key]) };
  return next;
}

export const setNutrient = (draft: FoodDraft, key: Nutrient, text: string): FoodDraft => ({
  ...draft,
  [key]: { text, by: text.trim() === '' ? 'NONE' : 'HAND' },
});

/** 추정을 부탁할 음식. 이름과 중량이 있고 빈 칸이 있을 때만 */
export function estimateTarget(draft: FoodDraft): EstimateTarget | null {
  const name = draft.name.trim();
  const grams = parseGrams(draft.gramsText);
  return name && grams && NUTRIENTS.some((key) => draft[key].by === 'NONE') ? { name, grams } : null;
}

/** 추정한 값으로 빈 칸만 채운다. 그 사이 이름이나 중량이 바뀌었으면 버린다. */
export function fillEstimate(draft: FoodDraft, target: EstimateTarget, estimate: Estimate): FoodDraft {
  const now = estimateTarget(draft);
  if (now?.name !== target.name || now.grams !== target.grams) return draft;
  const next: FoodDraft = { ...draft, basis: { grams: target.grams, kcal: null, proteinG: null } };
  const { carbsG, fatG } = estimate;
  next.extra = carbsG === null || fatG === null ? null : { grams: target.grams, carbsG, fatG };
  for (const key of NUTRIENTS) {
    if (draft[key].by === 'NONE') next[key] = toCell(estimate[key], 'ESTIMATE');
    next.basis![key] = parseCell(next, key) ?? null;
  }
  return next;
}

/** '탄수화물 69.3g · 지방 0.6g'. 지금 적은 중량에 맞춘다. */
export function describeExtra({ extra, gramsText }: FoodDraft): string | null {
  const grams = parseGrams(gramsText);
  if (!extra || !grams) return null;
  const scale = (value: number) => Math.round((value * grams * 10) / extra.grams) / 10;
  return `탄수화물 ${scale(extra.carbsG)}g · 지방 ${scale(extra.fatG)}g`;
}

/** 추정한 값이 있으면 음식의 출처. 하나라도 직접 적었으면 고친 것으로 본다. */
export function sourceOf(draft: FoodDraft): Exclude<MealItem['source'], 'MANUAL'> | null {
  if (!isEstimated(draft)) return null;
  return NUTRIENTS.every((key) => draft[key].by === 'ESTIMATE') ? 'AI' : 'AI_EDITED';
}

export const isEstimated = (draft: FoodDraft): boolean => NUTRIENTS.some((key) => draft[key].by === 'ESTIMATE');

/** 저장할 양. 중량을 적었으면 '200g', 쓸 수 없는 중량이면 null */
export function amountOf(draft: FoodDraft): string | null {
  const grams = parseGrams(draft.gramsText);
  if (grams === undefined) return null;
  if (grams === null) return draft.serving;
  return draft.saved === `약 ${grams}g` ? draft.saved : `${grams}g`;
}

/** 저장할 음식. 아직 저장할 수 없으면 null */
export function toFood(draft: FoodDraft): Food | null {
  const name = draft.name.trim();
  const amount = amountOf(draft);
  const kcal = parseCell(draft, 'kcal');
  const proteinG = parseCell(draft, 'proteinG');
  return name && amount !== null && kcal !== undefined && proteinG !== undefined ? { name, amount, kcal, proteinG } : null;
}

/** 고를 수 있는 인분. '1공기'처럼 전에 적은 양이 있으면 함께 보여준다. */
export const servingChoices = (initial: Food | null): string[] => {
  const own = initial && startDraft(initial).gramsText === '' && !FOOD_AMOUNTS.some((a) => a === initial.amount) ? [initial.amount] : [];
  return [...own, ...FOOD_AMOUNTS];
};
