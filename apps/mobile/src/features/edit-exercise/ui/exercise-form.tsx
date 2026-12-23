import { useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { BAR_WEIGHT_ROW, BODY_PART_LABELS, BODY_PARTS, EQUIPMENT_LABELS, findSameName, REST_STEP_SECONDS, sameNameNotice, type Exercise } from '@/entities/exercise';
import { formatClock, formatWeight } from '@/shared/lib';
import { Button, Stepper, TextField, Txt, ValueRow } from '@/shared/ui';

import { saveExercise, type ExerciseValues } from '../model/edit-exercise';

type Props = { exercise: Exercise; children?: ReactNode; onSaved: (undo: () => void) => void };

export function ExerciseForm({ exercise, children, onSaved }: Props) {
  const [draft, setDraft] = useState<ExerciseValues>(() => {
    const { name, bodyPart, restSeconds, incrementKg, barWeightKg } = exercise;
    return { name, bodyPart, restSeconds, incrementKg, barWeightKg };
  });
  const [barOpen, setBarOpen] = useState(false);
  const set = (part: Partial<ExerciseValues>) => setDraft({ ...draft, ...part });
  const name = draft.name.trim();
  // 전부터 이름이 같던 종목은 이름을 그대로 두면 다른 값을 고칠 수 있다.
  const same = name === '' || name === exercise.name ? undefined : findSameName(name, exercise.id);
  const absChanged = exercise.equipment === 'BODYWEIGHT' && (draft.bodyPart === 'ABS') !== (exercise.bodyPart === 'ABS');
  return (
    <View className="flex-1">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <TextField label="종목 이름" value={draft.name} maxLength={50} onChange={(text) => set({ name: text })} />
        {same ? <Txt className="mt-2 text-sm text-muted">{sameNameNotice(same)}</Txt> : null}
        <Txt className="mb-2 mt-6 text-muted">부위</Txt>
        <View className="flex-row flex-wrap gap-2">
          {BODY_PARTS.map((p) => (
            <Button key={p} label={BODY_PART_LABELS[p]} variant="line" selected={p === draft.bodyPart} onPress={() => set({ bodyPart: p })} />
          ))}
        </View>
        {absChanged ? (
          <Txt className="mt-2 text-sm text-muted">맨몸 종목은 복근이면 체중을 더하지 않고 계산합니다. 저장하면 지난 볼륨과 추정 1RM도 바뀝니다.</Txt>
        ) : null}
        <View className="mt-6 min-h-[48px] flex-row items-center justify-between">
          <Txt className="text-muted">기구</Txt>
          <Txt className="font-semibold">{EQUIPMENT_LABELS[exercise.equipment]}</Txt>
        </View>
        <Stepper label="휴식" value={draft.restSeconds} step={REST_STEP_SECONDS} min={REST_STEP_SECONDS} max={900} format={formatClock} onChange={(restSeconds) => set({ restSeconds })} />
        <Stepper label="증량 단위" value={draft.incrementKg} step={0.5} min={0.5} max={20} format={(v) => `${formatWeight(v)}kg`} onChange={(incrementKg) => set({ incrementKg })} />
        {exercise.equipment === 'BARBELL' ? (
          <ValueRow {...BAR_WEIGHT_ROW} value={draft.barWeightKg ?? 0} open={barOpen} onOpenChange={setBarOpen} onPick={(barWeightKg) => set({ barWeightKg })} />
        ) : null}
        {children}
      </ScrollView>
      <View className="px-6 pt-2">
        <Button label="저장" variant="solid" disabled={name === '' || !!same} onPress={() => onSaved(saveExercise(exercise.id, draft))} />
      </View>
    </View>
  );
}
