import { changeAmount, FOOD_AMOUNTS, NUTRIENTS, type Food, type MealItem, type Nutrient } from '@/entities/meal';

/** 칸의 값이 어디서 왔는지. 직접 적거나 지운 칸(HAND)은 추정이나 중량을 바꿔도 덮어쓰지 않는다. */
type Cell = { text: string; by: 'NONE' | 'SAVED' | 'HAND' | 'ESTIMATE' };
export type Estimate = Record<Nutrient, number | null>;
export type EstimateTarget = { name: string; amount: string };

/** 음식 입력 화면에서 적고 있는 값 */
export type FoodDraft = {
  name: string;
  /** 고른 인분이나 전에 적은 양. 중량을 적으면 쓰지 않는다. */
  serving: string;
  gramsText: string;
  /** 전에 적힌 '약 150g'. 중량을 바꾸지 않으면 그대로 저장한다. */
  saved: string | null;
  /** 이름이나 중량을 적었는지. 이전 음식을 열기만 해서는 추정하지 않는다. */
  touched: boolean;
  /** 이 중량일 때의 값. 중량을 바꾸면 여기에 비례해 바꾼다. */
  basis: ({ grams: number } & Record<Nutrient, number | null>) | null;
} & Record<Nutrient, Cell>;

const DECIMALS = { kcal: 0, proteinG: 1, carbsG: 1, fatG: 1 } as const;
const MAX = { kcal: 20_000, proteinG: 999.9, carbsG: 999.9, fatG: 999.9 } as const;
const MAX_GRAMS = 9_999;

/** 빈 칸은 모르는 것(null), 읽을 수 없거나 범위를 벗어나면 undefined */
function parseOptional(text: string, max: number, decimals: 0 | 1): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > max) return undefined;
  return Number(n.toFixed(decimals));
}

const parseCell = (draft: FoodDraft, key: Nutrient) => parseOptional(draft[key].text, MAX[key], DECIMALS[key]);

const RANGE_NOTICES: Record<Nutrient, string> = {
  kcal: '칼로리는 0–20000 사이의 정수로 적으세요.',
  proteinG: '단백질은 0–999.9 사이의 숫자로, 소수 첫째 자리까지 적으세요.',
  carbsG: '탄수화물은 0–999.9 사이의 숫자로, 소수 첫째 자리까지 적으세요.',
  fatG: '지방은 0–999.9 사이의 숫자로, 소수 첫째 자리까지 적으세요.',
};

/** 저장할 수 없는 값이 있으면 그 까닭 */
export function rangeNotice(draft: FoodDraft): string | null {
  const wrong = NUTRIENTS.find((key) => parseCell(draft, key) === undefined);
  return wrong ? RANGE_NOTICES[wrong] : null;
}

/** 적은 중량(g). 비었으면 null, 쓸 수 없는 값이면 undefined */
function parseGrams(text: string): number | null | undefined {
  const grams = parseOptional(text, MAX_GRAMS, 0);
  return grams === 0 ? undefined : grams;
}

/** 중량이 아주 크면 기록할 수 있는 범위를 넘을 수 있다. */
const clamp = (key: Nutrient, value: number) => Math.min(MAX[key], Number(value.toFixed(DECIMALS[key])));

const toCell = (value: number | null, by: Cell['by']): Cell => (value === null ? { text: '', by: 'NONE' } : { text: String(value), by });

export function startDraft(initial: Food | null): FoodDraft {
  const grams = /^(?:약 )?(\d{1,4})g$/.exec(initial?.amount ?? '')?.[1];
  return {
    name: initial?.name ?? '',
    serving: grams || !initial ? '1인분' : initial.amount,
    gramsText: grams ?? '',
    saved: grams && initial ? initial.amount : null,
    touched: false,
    kcal: toCell(initial?.kcal ?? null, 'SAVED'),
    proteinG: toCell(initial?.proteinG ?? null, 'SAVED'),
    carbsG: toCell(initial?.carbsG ?? null, 'SAVED'),
    fatG: toCell(initial?.fatG ?? null, 'SAVED'),
    basis: initial && Number(grams) > 0 ? { grams: Number(grams), kcal: initial.kcal, proteinG: initial.proteinG, carbsG: initial.carbsG, fatG: initial.fatG } : null,
  };
}

/** 이름을 바꾸면 전 이름으로 추정한 값은 버린다. */
export function setName(draft: FoodDraft, name: string): FoodDraft {
  if (name.trim() === draft.name.trim()) return { ...draft, name };
  const next: FoodDraft = { ...draft, name, touched: true };
  for (const key of NUTRIENTS) {
    if (draft[key].by !== 'ESTIMATE') continue;
    next[key] = toCell(null, 'NONE');
    next.basis = null;
  }
  return next;
}

export function setGrams(draft: FoodDraft, gramsText: string): FoodDraft {
  const next = { ...draft, gramsText, touched: true };
  const grams = parseGrams(gramsText);
  // 인분으로 추정한 값은 중량에 맞춰 바꿀 수 없으므로 버리고 다시 추정한다.
  if (!draft.basis) {
    for (const key of NUTRIENTS) if (draft[key].by === 'ESTIMATE') next[key] = toCell(null, 'NONE');
  }
  if (!grams || !draft.basis) return next;
  for (const key of NUTRIENTS) {
    const base = draft.basis[key];
    if (base === null || draft[key].by === 'HAND' || draft[key].by === 'NONE') continue;
    next[key] = { ...draft[key], text: String(clamp(key, (base * grams) / draft.basis.grams)) };
  }
  return next;
}

/** 인분을 고르면 중량을 비우고, 적혀 있던 값도 같은 비율로 바꾼다. */
export function setServing(draft: FoodDraft, serving: string): FoodDraft {
  const value = (key: Nutrient) => parseCell(draft, key) ?? null;
  const changed = changeAmount(
    { amount: amountOf(draft) ?? draft.serving, kcal: value('kcal'), proteinG: value('proteinG'), carbsG: value('carbsG'), fatG: value('fatG') },
    serving,
  );
  const next: FoodDraft = { ...draft, serving, gramsText: '', basis: null };
  for (const key of NUTRIENTS) if (changed[key] !== null) next[key] = { ...draft[key], text: String(changed[key]) };
  return next;
}

export const setNutrient = (draft: FoodDraft, key: Nutrient, text: string): FoodDraft => ({
  ...draft,
  [key]: { text, by: 'HAND' },
});

const isBlank = (cell: Cell) => cell.text.trim() === '';

/** 추정할 음식. 이름이 있고 빈 칸이 있을 때만 */
export function estimateTarget(draft: FoodDraft): EstimateTarget | null {
  const name = draft.name.trim();
  const amount = amountOf(draft);
  return name && amount !== null && NUTRIENTS.some((key) => isBlank(draft[key])) ? { name, amount } : null;
}

/** 비운 채 저장하면 뒤에서 채울 칸. 일부러 지운 칸은 빠진다. */
export const cellsToFill = (draft: FoodDraft): Nutrient[] =>
  estimatesItself(draft) ? NUTRIENTS.filter((key) => isBlank(draft[key]) && draft[key].by === 'NONE') : [];

/** 시키지 않아도 추정할지. 탄수화물과 지방만 비어 있는 이전 음식이나 일부러 지운 칸은 시킬 때만 채운다. */
export const estimatesItself = (draft: FoodDraft): boolean =>
  draft.touched && estimateTarget(draft) !== null && (draft.kcal.by === 'NONE' || draft.proteinG.by === 'NONE');

/** 사용자가 시키면 지운 칸도 채운다. */
export function allowBlanks(draft: FoodDraft): FoodDraft {
  const next = { ...draft };
  for (const key of NUTRIENTS) if (isBlank(draft[key])) next[key] = toCell(null, 'NONE');
  return next;
}

/** 추정한 값으로 빈 칸만 채운다. 그 사이 이름이나 중량이 바뀌었으면 버린다. */
export function fillEstimate(draft: FoodDraft, target: EstimateTarget, estimate: Estimate): FoodDraft {
  const now = estimateTarget(draft);
  if (now?.name !== target.name || now.amount !== target.amount) return draft;
  const next: FoodDraft = { ...draft };
  for (const key of NUTRIENTS) {
    const value = estimate[key];
    if (draft[key].by === 'NONE' && value !== null) next[key] = toCell(clamp(key, value), 'ESTIMATE');
  }
  const value = (key: Nutrient) => parseCell(next, key) ?? null;
  const grams = parseGrams(draft.gramsText);
  next.basis = grams ? { grams, kcal: value('kcal'), proteinG: value('proteinG'), carbsG: value('carbsG'), fatG: value('fatG') } : null;
  return next;
}

/** 칼로리나 단백질을 추정했으면 음식의 출처. 네 값 가운데 하나라도 추정한 그대로가 아니면 고친 것으로 본다. */
export function sourceOf(draft: FoodDraft): Exclude<MealItem['source'], 'MANUAL'> | null {
  if (draft.kcal.by !== 'ESTIMATE' && draft.proteinG.by !== 'ESTIMATE') return null;
  return NUTRIENTS.every((key) => draft[key].by === 'ESTIMATE') ? 'AI' : 'AI_EDITED';
}

/** 저장할 때 추정한 값인 칸. before 는 화면을 열 때 추정한 값이던 칸이고, 직접 적은 칸은 빠진다. */
export const estimatedCells = (draft: FoodDraft, before: readonly Nutrient[]): Nutrient[] =>
  NUTRIENTS.filter((key) => !isBlank(draft[key]) && (draft[key].by === 'ESTIMATE' || (draft[key].by === 'SAVED' && before.includes(key))));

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
  const [kcal, proteinG, carbsG, fatG] = NUTRIENTS.map((key) => parseCell(draft, key));
  if (!name || amount === null || kcal === undefined || proteinG === undefined || carbsG === undefined || fatG === undefined) return null;
  return { name, amount, kcal, proteinG, carbsG, fatG };
}

/** 고를 수 있는 인분. '1공기'처럼 전에 적은 양이 있으면 함께 보여준다. */
export const servingChoices = (initial: Food | null): string[] => {
  const own = initial && startDraft(initial).gramsText === '' && !FOOD_AMOUNTS.some((a) => a === initial.amount) ? [initial.amount] : [];
  return [...own, ...FOOD_AMOUNTS];
};
