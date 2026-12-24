import { useState } from 'react';
import { View } from 'react-native';

import { isTooFast, isTowardTarget, KCAL_STEP, MIN_KCAL, PROTEIN_STEP, saveGoal, type Activity, type Goal, type Sex } from '@/entities/goal';
import { formatKg1, formatVolume, localDate } from '@/shared/lib';
import { BigText, Button, ChoiceRow, FoldRow, FormScroll, Stepper, Txt, ValueRow, type ValueFormat } from '@/shared/ui';

import { completeGoal, DEFAULT_WEEKLY_LOSS, directionOf, draftFrom, suggest, withPace, type Direction, type GoalDraft } from '../model/goal-draft';

type Props = {
  goal: Goal | null;
  /** 체중 7일 평균. 최근 7일 기록이 없으면 null */
  weightKg: number | null;
  today: string;
  onSaved: (undo: () => void) => void;
};

type NumberField = 'targetWeightKg' | 'weeklyLossKg' | 'heightCm' | 'birthYear';

const SEXES: readonly (readonly [Sex, string])[] = [['MALE', '남성'], ['FEMALE', '여성']];
const DIRECTIONS: readonly (readonly [Direction, string])[] = [['LOSS', '줄이기'], ['KEEP', '유지'], ['GAIN', '늘리기']];
const ACTIVITIES: readonly (readonly [Activity, string])[] = [['LOW', '적음'], ['NORMAL', '보통'], ['HIGH', '많음']];

const ROWS: Record<NumberField, { label: string; unit: string; start: number; format: ValueFormat }> = {
  targetWeightKg: { label: '목표 체중', unit: 'kg', start: 70, format: { step: 1, min: 1, max: 999, decimals: 1, show: formatKg1 } },
  // 늘릴 때도 화면에는 양수로 보여준다.
  weeklyLossKg: { label: '한 주에 줄일 체중', unit: 'kg', start: 0.5, format: { step: 0.1, min: 0.01, max: 99, decimals: 2, show: (v) => String(Math.round(v * 100) / 100) } },
  heightCm: { label: '키', unit: 'cm', start: 170, format: { step: 1, min: 1, max: 299.9, decimals: 1, show: (v) => String(Math.round(v * 10) / 10) } },
  birthYear: { label: '태어난 해', unit: '년', start: 1990, format: { step: 1, min: 1900, max: 2100, decimals: 0, show: String } },
};

export function GoalForm({ goal, weightKg, today, onSaved }: Props) {
  const year = Number(today.slice(0, 4));
  const [draft, setDraft] = useState<GoalDraft>(() => draftFrom(goal, weightKg, year));
  const [open, setOpen] = useState<NumberField | null>(null);
  const [bodyOpen, setBodyOpen] = useState(false);
  const suggestion = suggest(draft, weightKg, year);
  const values = completeGoal(draft, suggestion);
  const set = (part: Partial<GoalDraft>) => setDraft({ ...draft, ...part });

  const kcal = values?.kcal ?? draft.kcal ?? suggestion.kcal;
  const proteinG = draft.proteinG ?? suggestion.proteinG;
  const minKcal = MIN_KCAL[draft.sex ?? 'FEMALE'];
  const direction = directionOf(draft.weeklyLossKg);
  const gaining = direction === 'GAIN';
  const note = paceNote(draft, weightKg);

  /** 한 번 채우면 바꿀 일이 드물어 접어 둔다. */
  const body = (
    <>
      <ChoiceRow label="성별" options={SEXES} value={draft.sex} onChange={(sex) => set({ sex })} />
      {row('heightCm')}
      {row('birthYear')}
      <ChoiceRow label="활동량" options={ACTIVITIES} value={draft.activity} onChange={(activity) => set({ activity })} />
      <Txt className="mt-3 text-sm text-muted">활동량은 운동을 포함합니다. 계산한 값은 추정치이므로 실제 체중 변화를 보고 조정하세요.</Txt>
    </>
  );

  return (
    <View className="flex-1">
      <FormScroll>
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
            {weightKg === null ? (
              <Txt className="mt-2 text-muted">
                최근 7일 안에 적은 체중이 없어 제안을 계산하지 못했습니다. 방향을 바꿔도 칼로리는 그대로이니, 체중을 적은 뒤 제안을 확인하세요.
              </Txt>
            ) : null}
          </>
        )}
        {proteinG === null ? null : (
          <View className="mt-4">
            <Stepper label="하루 단백질" value={proteinG} step={PROTEIN_STEP} min={0} max={1000} format={(v) => `${v}g`} onChange={(v) => set({ proteinG: v })} />
            <Suggested value={suggestion.proteinG} unit="g" differs={proteinG !== suggestion.proteinG} onApply={() => set({ proteinG: null })} />
          </View>
        )}

        <View className="mt-6 border-t border-line">
          {row('targetWeightKg')}
          <ChoiceRow label="방향" options={DIRECTIONS} value={direction} onChange={(d) => d !== direction && set({ weeklyLossKg: DEFAULT_WEEKLY_LOSS[d] })} />
          {direction === null || direction === 'KEEP'
            ? null
            : row('weeklyLossKg', {
                label: gaining ? '한 주에 늘릴 체중' : '한 주에 줄일 체중',
                value: Math.abs(draft.weeklyLossKg!),
                onPick: (v) => setDraft(withPace(draft, v)),
              })}
        </View>
        {note ? <Txt className="mt-3 text-muted">{note}</Txt> : null}
        {goal ? (
          <View className={note ? 'mt-3 border-t border-line' : ''}>
            <FoldRow label="몸 정보" open={bodyOpen} onToggle={() => setBodyOpen(!bodyOpen)}>
              {body}
            </FoldRow>
          </View>
        ) : (
          <>
            <Txt className="pb-2 pt-8 text-muted">몸 정보</Txt>
            <View className="border-t border-line">{body}</View>
          </>
        )}
      </FormScroll>
      {/* 값을 고르는 동안에는 키보드 위에 '확인'이 보이도록 자리를 비운다. */}
      {open === null ? (
        <View className="px-6 pt-2">
          <Button label="저장" variant="solid" disabled={!values} onPress={() => values && onSaved(saveGoal(localDate(Date.now()), values))} />
        </View>
      ) : null}
    </View>
  );

  function row(field: NumberField, own: { label?: string; value?: number; onPick?: (v: number) => void } = {}) {
    const { label, unit, start, format } = ROWS[field];
    return (
      <ValueRow
        key={field}
        label={own.label ?? label}
        unit={unit}
        value={own.value ?? draft[field]}
        start={start}
        // 태어난 해는 올해까지
        format={field === 'birthYear' ? { ...format, max: year } : format}
        open={open === field}
        onOpenChange={(o) => setOpen(o ? field : null)}
        onPick={own.onPick ?? ((v) => set({ [field]: v }))}
      />
    );
  }
}

/** 정한 속도가 너무 빠르거나 목표 체중과 방향이 다를 때 알릴 말 */
function paceNote({ weeklyLossKg, targetWeightKg }: GoalDraft, weightKg: number | null): string | null {
  if (!weeklyLossKg || targetWeightKg === null || weightKg === null) return null;
  const gaining = weeklyLossKg < 0;
  if (!isTowardTarget(weeklyLossKg, weightKg, targetWeightKg)) {
    return gaining
      ? '목표 체중이 지금보다 높지 않아 늘리는 칼로리를 더하지 않았습니다.'
      : '목표 체중이 지금보다 낮지 않아 줄이는 칼로리를 빼지 않았습니다.';
  }
  if (!isTooFast(weeklyLossKg, weightKg, targetWeightKg)) return null;
  return gaining ? '한 주에 0.5kg을 넘게 늘리면 지방이 많이 늘기 쉽습니다.' : '한 주에 체중의 1%를 넘게 줄이면 근력이 떨어지기 쉽습니다.';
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
