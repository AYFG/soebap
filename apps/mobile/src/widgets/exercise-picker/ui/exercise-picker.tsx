import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Image, Pressable, SectionList, TextInput, View } from 'react-native';

import { BODY_PART_LABELS, BODY_PARTS, exercisePicturesQuery, exercisesQuery } from '@/entities/exercise';
import { CreateExerciseForm } from '@/features/create-exercise';
import { colors, fonts } from '@/shared/config';
import { matchesSearch } from '@/shared/lib';
import { Button, Header, Txt } from '@/shared/ui';

import { PICTURES } from './pictures';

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
  const { data: pictures } = useQuery(exercisePicturesQuery);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const sections = useMemo(
    () =>
      BODY_PARTS.map((part) => ({
        part,
        data: exercises.filter((e) => e.bodyPart === part && !excludeIds.includes(e.id) && matchesSearch(e.name, search)),
      })).filter((s) => s.data.length > 0),
    [exercises, excludeIds, search],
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
          initialName={/[ㄱ-ㅎ]/.test(search) ? '' : search.trim()}
          onCreated={(id) => {
            setCreating(false);
            setSearch('');
            pick(id);
          }}
        />
      </>
    );
  }

  return (
    <>
      <Header title={title} onBack={onCancel} right={<Button label="종목 만들기" onPress={() => setCreating(true)} />} />
      <View className="min-h-[48px] flex-row items-center pl-6 pr-3">
        <TextInput
          accessibilityLabel="종목 찾기"
          placeholder="종목 찾기"
          placeholderTextColor={colors.muted}
          selectionColor={colors.ink}
          autoCorrect={false}
          returnKeyType="search"
          maxLength={50}
          value={search}
          onChangeText={setSearch}
          style={{ flex: 1, minHeight: 48, padding: 0, fontSize: 18, fontFamily: fonts.regular, color: colors.ink }}
        />
        {search === '' ? null : <Button label="지우기" accessibilityLabel="찾는 말 지우기" onPress={() => setSearch('')} />}
      </View>
      <SectionList
        className="flex-1"
        sections={sections}
        keyExtractor={(e) => e.id}
        extraData={[selected, pictures]}
        stickySectionHeadersEnabled
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          search.trim() === '' ? undefined : (
            <View className="items-start gap-3 px-6 pt-5">
              <Txt className="text-muted">고를 수 있는 종목이 없습니다.</Txt>
              <Button label="종목 만들기" variant="line" onPress={() => setCreating(true)} />
            </View>
          )
        }
        renderSectionHeader={({ section }) => (
          <Txt className="border-b border-line bg-background px-6 pb-2 pt-5 text-muted">{BODY_PART_LABELS[section.part]}</Txt>
        )}
        renderItem={({ item }) => {
          const on = selected.includes(item.id);
          const picture = pictures?.get(item.id);
          return (
            <Pressable
              accessibilityRole={single ? 'button' : 'checkbox'}
              accessibilityState={single ? undefined : { checked: on }}
              onPress={() => pick(item.id)}
              className="min-h-[56px] flex-row items-center gap-3 px-6 py-1 active:opacity-60"
            >
              {/* 그림이 없는 종목도 이름의 자리를 맞춘다. */}
              <View style={{ width: 48, height: 48 }}>
                {picture ? <Image source={PICTURES[picture]} fadeDuration={0} style={{ width: 48, height: 48 }} /> : null}
              </View>
              <Txt className={`flex-1 text-lg ${on ? 'font-black' : ''}`}>{item.name}</Txt>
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
