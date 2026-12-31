import { create } from 'zustand';

import { listSets, type SetValue, type WorkoutSet } from '@/entities/workout-set';

type Field = 'weight' | 'reps';

export type Drafts = Readonly<Record<string, Partial<SetValue>>>;

type DraftStore = {
  /** 세트마다 바꾼 값. 본 세트의 무게를 바꾸고 워밍업을 먼저 해도 남는다. */
  drafts: Drafts;
  /** 값 고르기를 연 세트 */
  openKey: string | null;
  picking: Field | null;
  open: (key: string, field: Field) => void;
  close: () => void;
  set: (key: string, values: Partial<SetValue>, next?: Field | null) => void;
};

export const useSetDraft = create<DraftStore>((set) => ({
  drafts: {},
  openKey: null,
  picking: null,
  open: (openKey, picking) => set({ openKey, picking }),
  close: () => set({ picking: null }),
  set: (key, values, next = null) =>
    set((s) => ({ openKey: key, picking: next, drafts: { ...s.drafts, [key]: { ...s.drafts[key], ...values } } })),
}));

/** 세트마다 다른 이름. 같은 종목의 워밍업과 본 세트도 구분한다. */
export const setKey = (sessionExerciseId: string, isWarmup: boolean, index: number) =>
  `${sessionExerciseId}:${isWarmup ? 'warmup' : 'work'}:${index}`;

/** 끝낸 세트를 지우면 다음 세트의 차례가 앞으로 당겨진다. 그 차례에 전에 적었던 값이 되살아나지 않게 버린다. */
export function dropDrafts({ sessionExerciseId, isWarmup }: Pick<WorkoutSet, 'sessionExerciseId' | 'isWarmup'>): void {
  const prefix = setKey(sessionExerciseId, isWarmup, 0).slice(0, -1);
  useSetDraft.setState((s) => ({
    drafts: Object.fromEntries(Object.entries(s.drafts).filter(([key]) => !key.startsWith(prefix))),
    openKey: null,
    picking: null,
  }));
}

/** 되돌린 세트의 무게와 횟수를 입력에 다시 채운다. 그 뒤 세트에 적던 값은 버린다. */
export function restoreDraft(set: WorkoutSet): void {
  const index = listSets(set.sessionExerciseId).filter((s) => s.isWarmup === set.isWarmup).length;
  const key = setKey(set.sessionExerciseId, set.isWarmup, index);
  useSetDraft.setState({ drafts: { [key]: { weightKg: set.weightKg, reps: set.reps } }, openKey: null, picking: null });
}
