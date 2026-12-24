import { changeAmount, FOOD_AMOUNTS, NUTRIENTS, quantityIn, servings, sourceFrom, type Food, type MealItem, type Nutrient } from '@/entities/meal';

/** 칸의 값이 어디서 왔는지. 직접 적거나 지운 칸(HAND)은 추정이나 중량을 바꿔도 덮어쓰지 않는다. */
type Cell = { text: string; by: 'NONE' | 'SAVED' | 'HAND' | 'ESTIMATE' };
type Guess = {
  /** 중량을 적지 않아 서버가 짐작한 전체 중량(g) */
  grams: number | null;
  /** 서버가 다르게 알아들은 이름 */
  understoodAs: string | null;
};
export type Estimate = Record<Nutrient, number | null> & Guess;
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
  /** 무엇을 기준으로 추정했는지 */
  guess: Guess | null;
  /** 이 화면에서 추정한 값을 넣었는지 */
  fresh: boolean;
  /** 이름이나 중량이 바뀌어 추정한 값을 비웠는지. 비운 칸은 모두 다시 추정한다. */
  cleared: boolean;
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

type Opened = {
  /** initial 에서 추정한 값인 칸 */
  estimated?: readonly Nutrient[];
  guess?: Guess | null;
  /** 뒤에서 채우는 중이었으면 이 화면에서 바로 추정한다. */
  filling?: boolean;
};

export function startDraft(initial: Food | null, { estimated = [], guess = null, filling = false }: Opened = {}): FoodDraft {
  const grams = /^(?:약 )?(\d{1,4})g$/.exec(initial?.amount ?? '')?.[1];
  const known = Number(grams) || guess?.grams;
  const cell = (key: Nutrient) => toCell(initial?.[key] ?? null, estimated.includes(key) ? 'ESTIMATE' : 'SAVED');
  return {
    name: initial?.name ?? '',
    serving: grams || !initial ? '1인분' : initial.amount,
    gramsText: grams ?? '',
    saved: grams && initial ? initial.amount : null,
    touched: filling,
    // 적어 둔 줄을 통째로 받아도 이 둘만 쓴다.
    guess: guess && (guess.grams || guess.understoodAs) ? { grams: guess.grams, understoodAs: guess.understoodAs } : null,
    fresh: false,
    cleared: false,
    kcal: cell('kcal'),
    proteinG: cell('proteinG'),
    carbsG: cell('carbsG'),
    fatG: cell('fatG'),
    basis: initial && known ? { grams: known, kcal: initial.kcal, proteinG: initial.proteinG, carbsG: initial.carbsG, fatG: initial.fatG } : null,
  };
}

/** 이름을 바꾸면 전 이름으로 추정한 값은 버린다. */
export function setName(draft: FoodDraft, name: string): FoodDraft {
  if (name.trim() === draft.name.trim()) return { ...draft, name };
  return { ...withoutEstimates(draft), name, touched: true, guess: null };
}

/** 추정한 칸을 비운다. 추정한 칸이 있었으면 기준 중량도 버린다. */
function withoutEstimates(draft: FoodDraft): FoodDraft {
  const next = { ...draft };
  for (const key of NUTRIENTS) {
    if (draft[key].by !== 'ESTIMATE') continue;
    next[key] = toCell(null, 'NONE');
    next.basis = null;
    next.cleared = true;
  }
  return next;
}

/**
 * 직접 적은 중량을 바꾸면 값을 비례해 바꾼다.
 * 서버가 짐작한 중량이었으면 비우고 다시 추정한다. 라면 550g(끓인 뒤)과 120g(끓이기 전)처럼 같은 음식이라도 비례하지 않는다.
 */
export function setGrams(draft: FoodDraft, gramsText: string): FoodDraft {
  if (gramsText === draft.gramsText) return draft;
  if (!draft.basis || draft.guess?.grams) return { ...withoutEstimates(draft), gramsText, touched: true, guess: null, basis: null };
  const next: FoodDraft = { ...draft, gramsText, touched: true };
  const grams = parseGrams(gramsText);
  if (!grams) return next;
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
  const ratio = servings(serving) / servings(amountOf(draft) ?? draft.serving);
  const guess = draft.guess && { ...draft.guess, grams: draft.guess.grams && Math.round(draft.guess.grams * ratio) };
  const next: FoodDraft = { ...draft, serving, gramsText: '', guess, touched: true, basis: null };
  for (const key of NUTRIENTS) if (changed[key] !== null) next[key] = { ...draft[key], text: String(changed[key]) };
  if (guess?.grams) next.basis = { grams: guess.grams, kcal: changed.kcal, proteinG: changed.proteinG, carbsG: changed.carbsG, fatG: changed.fatG };
  return next;
}

export const setNutrient = (draft: FoodDraft, key: Nutrient, text: string): FoodDraft => ({
  ...draft,
  [key]: { text, by: 'HAND' },
});

const isBlank = (cell: Cell) => cell.text.trim() === '';

/** 추정할 음식. 이름이 없거나 중량이 잘못됐으면 null */
export function estimateTarget(draft: FoodDraft): EstimateTarget | null {
  const name = draft.name.trim();
  const amount = amountOf(draft);
  return name && amount !== null ? { name, amount } : null;
}

const hasOwn = (draft: FoodDraft) => NUTRIENTS.some((key) => !isBlank(draft[key]) && (draft[key].by === 'SAVED' || draft[key].by === 'HAND'));

/** 이름을 바꿨지만 직접 적은 값이 남아 있어, 그 값도 다시 계산할지 물어야 하는지 */
export const asksAgain = (draft: FoodDraft, opened: string | null): boolean =>
  opened !== null && draft.name.trim() !== opened && estimateTarget(draft) !== null && hasOwn(draft);

/** '다시 계산'이 바꿀 칸. own 이면 직접 적은 값도 바꾼다. */
export const cellsToRedo = (draft: FoodDraft, own: boolean): Nutrient[] => NUTRIENTS.filter((key) => own || isBlank(draft[key]) || draft[key].by === 'ESTIMATE');

/** 비운 채 저장하면 뒤에서 채울 칸. 일부러 지운 칸은 빠진다. */
export const cellsToFill = (draft: FoodDraft): Nutrient[] =>
  estimatesItself(draft) ? NUTRIENTS.filter((key) => isBlank(draft[key]) && draft[key].by === 'NONE') : [];

/** 시키지 않아도 추정할지. 탄수화물과 지방만 비어 있는 이전 음식이나 일부러 지운 칸은 시킬 때만 채운다. */
export const estimatesItself = (draft: FoodDraft): boolean =>
  draft.touched && estimateTarget(draft) !== null && (draft.cleared ? NUTRIENTS : (['kcal', 'proteinG'] as const)).some((key) => draft[key].by === 'NONE' && isBlank(draft[key]));

/**
 * 추정한 값으로 빈 칸을 채운다. 그 사이 이름이나 양이 바뀌었으면 버린다.
 * @param redo 값이 있어도 바꿀 칸. 다시 시켰을 때만 준다
 */
export function fillEstimate(draft: FoodDraft, target: EstimateTarget, estimate: Estimate, redo: readonly Nutrient[] = []): FoodDraft {
  const now = estimateTarget(draft);
  if (now?.name !== target.name || now.amount !== target.amount) return draft;
  const { grams: guessed, understoodAs } = estimate;
  const next: FoodDraft = { ...draft, fresh: true, cleared: false, guess: guessed || understoodAs ? { grams: guessed, understoodAs } : null };
  for (const key of NUTRIENTS) {
    const value = estimate[key];
    if ((draft[key].by === 'NONE' || redo.includes(key)) && value !== null) next[key] = toCell(clamp(key, value), 'ESTIMATE');
  }
  const value = (key: Nutrient) => parseCell(next, key) ?? null;
  const grams = parseGrams(draft.gramsText) ?? guessed;
  next.basis = grams ? { grams, kcal: value('kcal'), proteinG: value('proteinG'), carbsG: value('carbsG'), fatG: value('fatG') } : null;
  return next;
}

/** 이 화면에서 추정한 값을 넣었으면 음식의 출처 */
export function sourceOf(draft: FoodDraft): Exclude<MealItem['source'], 'MANUAL'> | null {
  return draft.fresh ? sourceFrom(estimatedCells(draft)) : null;
}

/** 저장할 때 추정한 값인 칸 */
export const estimatedCells = (draft: FoodDraft): Nutrient[] => NUTRIENTS.filter((key) => !isBlank(draft[key]) && draft[key].by === 'ESTIMATE');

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

/** 중량을 적었거나 이름에 양이 있으면('계란 2개') 인분을 고를 일이 없다. 이미 다른 인분을 골랐으면 보여준다. */
export const asksServing = (draft: FoodDraft): boolean =>
  draft.gramsText.trim() === '' && (draft.serving !== '1인분' || quantityIn(draft.name) === null);

/** 고를 수 있는 인분. '1공기'처럼 전에 적은 양이 있으면 함께 보여준다. */
export const servingChoices = (initial: Food | null): string[] => {
  const own = initial && startDraft(initial).gramsText === '' && !FOOD_AMOUNTS.some((a) => a === initial.amount) ? [initial.amount] : [];
  return [...own, ...FOOD_AMOUNTS];
};
