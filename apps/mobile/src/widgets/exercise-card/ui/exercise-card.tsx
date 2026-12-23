import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { WEIGHT_BASIS_LABELS } from '@/entities/exercise';
import { touchState, type ActiveWorkout, type SessionExercise } from '@/entities/workout';
import { exerciseHistoryQuery, type PastWorkout } from '@/entities/workout-set';
import { suggestWeight } from '@/features/apply-progression';
import { completeSet } from '@/features/complete-set';
import { TargetSets } from '@/features/adjust-target-sets';
import { REPS_FORMAT, useSetDraft, weightFormat } from '@/features/edit-set';
import { formatWeight } from '@/shared/lib';
import { BigValue, Button, Txt, useKeyboardVisible, ValuePicker } from '@/shared/ui';

import { planSet } from '../model/plan-set';

type Props = {
  active: ActiveWorkout;
  item: SessionExercise;
  bodyWeightAvgKg: number | null;
  /** 휴식이 막 끝나 화면 색이 바뀌어 있는지 */
  onColor: boolean;
  onFinished: (sessionId: string) => void;
};

const RPES = [7, 8, 9, 10] as const;

export function ExerciseCard(props: Props) {
  const { data: history } = useQuery(exerciseHistoryQuery(props.item.exerciseId, props.active.session.id));
  return history ? <SetForm {...props} history={history} /> : <View className="flex-1" />;
}

function SetForm({ active, item, bodyWeightAvgKg, onColor, onFinished, history }: Props & { history: PastWorkout[] }) {
  const draft = useSetDraft();
  const plan = planSet(active, item, history, draft.drafts);
  const { exercise } = item;
  const signed = exercise.equipment === 'BODYWEIGHT';
  const picking = draft.openKey === plan.key ? draft.picking : null;
  // 키보드가 올라오면 고르는 값만 남겨 글자가 겹치지 않게 한다.
  const typing = useKeyboardVisible() ? picking : null;
  const muted = onColor ? 'text-rest-done-text' : 'text-muted';
  const isFirstWorkingSet = !plan.isWarmup && plan.index === 0;
  const suggestion = isFirstWorkingSet
    ? suggestWeight({ exercise, minReps: item.minReps, maxReps: item.maxReps, weightKg: plan.weightKg, history, bodyWeightAvgKg })
    : null;

  const touch = () => touchState(active.session.id);

  const complete = (rpe: number | null) => {
    const result = completeSet({
      sessionExerciseId: item.id,
      weightKg: plan.weightKg,
      reps: plan.reps,
      isWarmup: plan.isWarmup,
      rpe,
    });
    if (result.kind === 'FINISHED') onFinished(result.sessionId);
  };

  const setWarmups = (count: number) =>
    touchState(active.session.id, undefined, { warmupCounts: { ...active.state.warmupCounts, [item.id]: count } });

  // 무게를 바꾸면 그 무게로 했던 횟수를 다시 채우고, 횟수를 이어서 고르게 한다.
  const pickWeight = (weightKg: number) => {
    draft.set(plan.key, plan.isWarmup ? { weightKg } : { weightKg, reps: undefined }, 'reps');
    touch();
  };

  const plates =
    exercise.equipment === 'BARBELL' && exercise.barWeightKg !== null && plan.weightKg > exercise.barWeightKg
      ? `한쪽 ${formatWeight((plan.weightKg - exercise.barWeightKg) / 2)}kg`
      : null;

  return (
    <View className="flex-1 px-6">
      <View className="min-h-[48px] flex-row items-center justify-between">
        <Txt className={`flex-1 ${muted}`}>
          {plan.isWarmup ? '워밍업 ' : ''}
          {plan.index + 1} / {plan.total} 세트
          {plan.isWarmup ? '' : ` · 목표 ${item.minReps}–${item.maxReps}회`}
        </Txt>
        {plan.isWarmup ? null : <TargetSets item={item} onColor={onColor} />}
      </View>

      <View className="flex-1 justify-center">
        {typing === 'reps' ? null : (
          <BigValue
            text={formatWeight(plan.weightKg, signed)}
            unit="kg"
            note={[WEIGHT_BASIS_LABELS[exercise.equipment], plates].filter(Boolean).join(' · ')}
            label="무게 바꾸기"
            active={picking === 'weight'}
            onColor={onColor}
            onPress={() => {
              draft.open(plan.key, 'weight');
              touch();
            }}
          />
        )}
        {typing === 'weight' ? null : (
          <BigValue
            text={String(plan.reps)}
            unit="회"
            label="횟수 바꾸기"
            active={picking === 'reps'}
            onColor={onColor}
            onPress={() => {
              draft.open(plan.key, 'reps');
              touch();
            }}
          />
        )}
      </View>

      {picking ? (
        <ValuePicker
          key={picking}
          label={picking === 'weight' ? '무게' : '횟수'}
          value={picking === 'weight' ? plan.weightKg : plan.reps}
          format={picking === 'weight' ? weightFormat(exercise) : REPS_FORMAT}
          onColor={onColor}
          onPick={(v) => {
            if (picking === 'weight') return pickWeight(v);
            draft.set(plan.key, { reps: v });
            touch();
          }}
          onClose={draft.close}
        />
      ) : (
        <View className="gap-2">
          {suggestion?.kind === 'KEEP' ? (
            <Txt className={muted}>지난번 최소 횟수를 못 채움. 같은 무게 유지</Txt>
          ) : suggestion ? (
            <View className="flex-row items-center justify-between">
              <Txt className={`flex-1 ${muted}`}>
                {suggestion.kind === 'RAISE' ? '지난번 모두 최대 횟수' : '두 번 연속 최소 횟수를 못 채움'}
              </Txt>
              <Button
                label={`${formatWeight(suggestion.weightKg, signed)}kg으로`}
                variant="line"
                onColor={onColor}
                onPress={() => {
                  draft.set(plan.key, { weightKg: suggestion.weightKg, reps: undefined });
                  touch();
                }}
              />
            </View>
          ) : null}

          {plan.isWarmup ? (
            <>
              <Button label="완료" variant="solid" onPress={() => complete(null)} />
              <Button label="워밍업 건너뛰기" onColor={onColor} onPress={() => setWarmups(item.warmups.length)} />
            </>
          ) : (
            <>
              <Txt className={muted}>RPE를 누르면 세트 완료</Txt>
              <View className="flex-row gap-2">
                {RPES.map((rpe) => (
                  <Button
                    key={rpe}
                    label={String(rpe)}
                    accessibilityLabel={`RPE ${rpe}로 세트 완료`}
                    variant="solid"
                    className="min-h-[72px] flex-1"
                    onPress={() => complete(rpe)}
                  />
                ))}
              </View>
              <View className="-mx-3 flex-row justify-between">
                <Button label="RPE 없이 완료" onColor={onColor} onPress={() => complete(null)} />
                {isFirstWorkingSet ? (
                  <Button label="워밍업 추가" onColor={onColor} onPress={() => setWarmups(item.warmups.length + 1)} />
                ) : null}
              </View>
            </>
          )}
        </View>
      )}
    </View>
  );
}
