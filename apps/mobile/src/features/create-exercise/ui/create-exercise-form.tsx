import { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

import {
  BODY_PART_LABELS,
  BODY_PARTS,
  createExercise,
  EQUIPMENT_LABELS,
  EQUIPMENTS,
  findSameName,
  sameNameNotice,
  type BodyPart,
  type Equipment,
} from '@/entities/exercise';
import { colors, fonts } from '@/shared/config';
import { Button, Txt } from '@/shared/ui';

type Props = { initialName?: string; onCreated: (id: string) => void };

export function CreateExerciseForm({ initialName = '', onCreated }: Props) {
  const [name, setName] = useState(initialName);
  const [bodyPart, setBodyPart] = useState<BodyPart>('CHEST');
  const [equipment, setEquipment] = useState<Equipment>('BARBELL');
  const trimmed = name.trim();
  const same = trimmed === '' ? undefined : findSameName(trimmed);
  return (
    <View className="flex-1 px-6">
      <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
        <TextInput
          autoFocus
          accessibilityLabel="종목 이름"
          placeholder="종목 이름"
          placeholderTextColor={colors.muted}
          selectionColor={colors.ink}
          maxLength={50}
          value={name}
          onChangeText={setName}
          style={{
            minHeight: 56,
            fontSize: 24,
            fontFamily: fonts.semibold,
            color: colors.ink,
            borderBottomWidth: 1,
            borderBottomColor: colors.line,
          }}
        />
        {same ? <Txt className="mt-2 text-sm text-muted">{sameNameNotice(same)}</Txt> : null}
        <Txt className="mb-2 mt-6 text-muted">부위</Txt>
        <View className="flex-row flex-wrap gap-2">
          {BODY_PARTS.map((p) => (
            <Button key={p} label={BODY_PART_LABELS[p]} variant="line" selected={p === bodyPart} onPress={() => setBodyPart(p)} />
          ))}
        </View>
        <Txt className="mb-2 mt-6 text-muted">기구</Txt>
        <View className="flex-row flex-wrap gap-2">
          {EQUIPMENTS.map((e) => (
            <Button key={e} label={EQUIPMENT_LABELS[e]} variant="line" selected={e === equipment} onPress={() => setEquipment(e)} />
          ))}
        </View>
      </ScrollView>
      <Button
        label="추가"
        variant="solid"
        disabled={trimmed === '' || !!same}
        onPress={() => onCreated(createExercise({ name: trimmed, bodyPart, equipment }))}
      />
    </View>
  );
}
