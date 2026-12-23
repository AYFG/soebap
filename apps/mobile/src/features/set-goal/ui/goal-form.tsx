import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { isFastLoss, KCAL_STEP, MIN_KCAL, PROTEIN_STEP, saveGoal, type Activity, type Goal, type Sex } from '@/entities/goal';
import { formatKg1, formatVolume, localDate } from '@/shared/lib';
import { BigText, Button, ChoiceRow, Stepper, Txt, ValueRow, type ValueFormat } from '@/shared/ui';

import { completeGoal, draftFrom, suggest, type GoalDraft } from '../model/goal-draft';

type Props = {
  goal: Goal | null;
  /** 체중 7일 평균. 최근 7일 기록이 없으면 null */
  weightKg: number | null;
  today: string;
  onSaved: (undo: () => void) => void;
};

type NumberField = 'targetWeightKg' | 'weeklyLossKg' | 'heightCm' | 'birthYear';

const SEXES: readonly (readonly [Sex, string])[] = [['MALE', '남성'], ['FEMALE', '여성']];
const ACTIVITIES: readonly (readonly [Activity, string])[] = [['LOW', '적음'], ['NORMAL', '보통'], ['HIGH', '많음']];

const ROWS: { field: NumberField; label: string; unit: string; start: number; format: ValueFormat }[] = [
  { field: 'targetWeightKg', label: '목표 체중', unit: 'kg', start: 70, format: { step: 1, min: 1, max: 999, decimals: 1, show: formatKg1 } },
  { field: 'weeklyLossKg', label: '한 주에 줄일 체중', unit: 'kg', start: 0.5, format: { step: 0.1, min: 0, max: 99, decimals: 2, show: (v) => String(Math.round(v * 100) / 100) } },
  { field: 'heightCm', label: '키', unit: 'cm', start: 170, format: { step: 1, min: 1, max: 299.9, decimals: 1, show: (v) => String(Math.round(v * 10) / 10) } },
  { field: 'birthYear', label: '태어난 해', unit: '년', start: 1990, format: { step: 1, min: 1900, max: 2100, decimals: 0, show: String } },
];

export function GoalForm({ goal, weightKg, today, onSaved }: Props) {
  const year = Number(today.slice(0, 4));
  const [draft, setDraft] = useState<GoalDraft>(() => draftFrom(goal, weightKg, year));
  const [open, setOpen] = useState<NumberField | null>(null);
  const suggestion = suggest(draft, weightKg, year);
  const values = completeGoal(draft, suggestion);
  const set = (part: Partial<GoalDraft>) => setDraft({ ...draft, ...part });

  const kcal = values?.kcal ?? draft.kcal ?? suggestion.kcal;
  const proteinG = draft.proteinG ?? suggestion.proteinG;
  const minKcal = MIN_KCAL[draft.sex ?? 'FEMALE'];
  const fast =
    weightKg !== null && draft.weeklyLossKg !== null && draft.targetWeightKg !== null &&
    isFastLoss(draft.weeklyLossKg, weightKg, draft.targetWeightKg);

  return (
    <View className="flex-1">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <Txt className="text-muted">하루 칼로리</Txt>
        {kcal === null ? (
          <Txt className="mt-2 text-2xl font-semibold">
            {weightKg === null ? '최근 7일 안에 체중을 적으면 계산합니다.' : '아래 몸 정보를 채우면 계산합니다.'}
          </Txt>
        ) : (
          <>
            <View className="flex-row items-end">
              <BigText max={120} reservedWidth={120}>{formatVolume(kcal)}</BigText>
              <Txt className="pb-3 pl-2 text-xl">kcal</Txt>
            </View>
            <View className="mt-3 flex-row gap-2">
              <Button label={`−${KCAL_STEP}`} variant="line" className="flex-1" disabled={kcal - KCAL_STEP < minKcal} onPress={() => set({ kcal: kcal - KCAL_STEP })} />
              <Button label={`+${KCAL_STEP}`} variant="line" className="flex-1" onPress={() => set({ kcal: kcal + KCAL_STEP })} />
            </View>
            <Suggested value={suggestion.kcal} unit="kcal" differs={kcal !== suggestion.kcal} onApply={() => set({ kcal: null })} />
          </>
        )}
        {proteinG === null ? null : (
          <View className="mt-4">
            <Stepper label="하루 단백질" value={proteinG} step={PROTEIN_STEP} min={0} max={1000} format={(v) => `${v}g`} onChange={(v) => set({ proteinG: v })} />
            <Suggested value={suggestion.proteinG} unit="g" differs={proteinG !== suggestion.proteinG} onApply={() => set({ proteinG: null })} />
          </View>
        )}

        <View className="mt-6 border-t border-line">
          {ROWS.slice(0, 2).map((r) => row(r))}
        </View>
        {fast ? <Txt className="mt-3 text-muted">한 주에 체중의 1%를 넘게 줄이면 근력이 떨어지기 쉽습니다.</Txt> : null}
        <Txt className="pb-2 pt-8 text-muted">몸 정보</Txt>
        <View className="border-t border-line">
          <ChoiceRow label="성별" options={SEXES} value={draft.sex} onChange={(sex) => set({ sex })} />
          {ROWS.slice(2).map((r) => row(r))}
          <ChoiceRow label="활동량" options={ACTIVITIES} value={draft.activity} onChange={(activity) => set({ activity })} />
        </View>
        <Txt className="mt-3 text-sm text-muted">
          활동량은 운동을 포함합니다. 계산한 값은 추정치이므로 실제 체중 변화를 보고 조정하세요.
        </Txt>
      </ScrollView>
      {/* 값을 고르는 동안에는 키보드 위에 '확인'이 보이도록 자리를 비운다. */}
      {open === null ? (
        <View className="px-6 pt-2">
          <Button label="저장" variant="solid" disabled={!values} onPress={() => values && onSaved(saveGoal(localDate(Date.now()), values))} />
        </View>
      ) : null}
    </View>
  );

  function row({ field, label, unit, start, format }: (typeof ROWS)[number]) {
    return (
      <ValueRow
        key={field}
        label={label}
        unit={unit}
        value={draft[field]}
        start={start}
        format={format}
        open={open === field}
        onOpenChange={(o) => setOpen(o ? field : null)}
        onPick={(v) => set({ [field]: v })}
      />
    );
  }
}

type SuggestedProps = { value: number | null; unit: string; differs: boolean; onApply: () => void };

function Suggested({ value, unit, differs, onApply }: SuggestedProps) {
  if (value === null || !differs) return null;
  return (
    <View className="flex-row items-center justify-between">
      <Txt className="text-muted">{`제안 ${formatVolume(value)}${unit}`}</Txt>
      <Button label="제안대로" className="-mr-3" onPress={onApply} />
    </View>
  );
}
