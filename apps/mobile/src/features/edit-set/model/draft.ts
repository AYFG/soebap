import { create } from 'zustand';

import type { SetValue } from '@/entities/workout-set';

type Field = 'weight' | 'reps';

type DraftStore = {
  /** 입력 중인 세트. 다른 세트로 넘어가면 key 가 달라져 버려진다. */
  key: string | null;
  values: Partial<SetValue>;
  /** 열려 있는 값 고르기 */
  picking: Field | null;
  open: (key: string, field: Field) => void;
  close: () => void;
  set: (key: string, values: Partial<SetValue>, next?: Field | null) => void;
};

export const useSetDraft = create<DraftStore>((set) => ({
  key: null,
  values: {},
  picking: null,
  open: (key, field) => set((s) => ({ key, picking: field, values: s.key === key ? s.values : {} })),
  close: () => set({ picking: null }),
  set: (key, values, next = null) =>
    set((s) => ({ key, picking: next, values: s.key === key ? { ...s.values, ...values } : values })),
}));

/** 세트마다 다른 이름. 같은 종목의 워밍업과 본 세트도 구분한다. */
export const setKey = (sessionExerciseId: string, isWarmup: boolean, index: number) =>
  `${sessionExerciseId}:${isWarmup ? 'warmup' : 'work'}:${index}`;
