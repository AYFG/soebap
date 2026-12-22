import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Pressable, SectionList, View } from 'react-native';

import { BODY_PART_LABELS, BODY_PARTS, exercisesQuery } from '@/entities/exercise';
import { CreateExerciseForm } from '@/features/create-exercise';
import { Button, Header, Txt } from '@/shared/ui';

type Props = {
  title: string;
  /** 이미 들어 있어 고를 수 없는 종목 */
  excludeIds: readonly string[];
  /** 하나만 고르면 누르자마자 끝난다. */
  single?: boolean;
  onDone: (exerciseIds: string[]) => void;
  onCancel: () => void;
};

/** 부위별 목록에서 종목을 고른다. 없는 종목은 바로 만들어 고른다. */
export function ExercisePicker({ title, excludeIds, single, onDone, onCancel }: Props) {
  const { data: exercises = [] } = useQuery(exercisesQuery);
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const sections = useMemo(
    () =>
      BODY_PARTS.map((part) => ({
        part,
        data: exercises.filter((e) => e.bodyPart === part && !excludeIds.includes(e.id)),
      })).filter((s) => s.data.length > 0),
    [exercises, excludeIds],
  );

  const pick = (id: string) =>
    single
      ? onDone([id])
      : setSelected((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  if (creating) {
    return (
      <>
        <Header title="종목 만들기" onBack={() => setCreating(false)} />
        <CreateExerciseForm
          onCreated={(id) => {
            setCreating(false);
            pick(id);
          }}
        />
      </>
    );
  }

  return (
    <>
      <Header title={title} onBack={onCancel} right={<Button label="종목 만들기" onPress={() => setCreating(true)} />} />
      <SectionList
        className="flex-1"
        sections={sections}
        keyExtractor={(e) => e.id}
        extraData={selected}
        stickySectionHeadersEnabled
        renderSectionHeader={({ section }) => (
          <Txt className="border-b border-line bg-background px-6 pb-2 pt-5 text-muted">{BODY_PART_LABELS[section.part]}</Txt>
        )}
        renderItem={({ item }) => {
          const on = selected.includes(item.id);
          return (
            <Pressable
              accessibilityRole={single ? 'button' : 'checkbox'}
              accessibilityState={single ? undefined : { checked: on }}
              onPress={() => pick(item.id)}
              className="min-h-[56px] flex-row items-center justify-between px-6 active:opacity-60"
            >
              <Txt className={`text-lg ${on ? 'font-black' : ''}`}>{item.name}</Txt>
              {on ? <Txt className="text-lg font-black">✓</Txt> : null}
            </Pressable>
          );
        }}
      />
      {single ? null : (
        <View className="px-6 pt-2">
          <Button
            label={selected.length > 0 ? `${selected.length}개 넣기` : '종목을 고르세요'}
            variant="solid"
            disabled={selected.length === 0}
            onPress={() => onDone(selected)}
          />
        </View>
      )}
    </>
  );
}
