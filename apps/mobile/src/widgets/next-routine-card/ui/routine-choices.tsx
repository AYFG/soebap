import { ScrollView, View } from 'react-native';

import type { Routine } from '@/entities/routine';
import { routineLetter } from '@/shared/lib';
import { Button } from '@/shared/ui';

type Props = {
  routines: Routine[];
  selectedId: string | null;
  open: boolean;
  onOpen: () => void;
  onSelect: (id: string) => void;
  /** 빼면 '자유 운동'을 보이지 않는다. */
  onFree?: () => void;
};

/** 다음 차례가 아닌 운동을 고르는 줄. 고를 루틴이 둘 이상이면 접어 둔다. */
export function RoutineChoices({ routines, selectedId, open, onOpen, onSelect, onFree }: Props) {
  const many = routines.length > 1;
  if (!many && !onFree) return null;
  if (many && !open) {
    return (
      <View className="mb-3 flex-row">
        <Button label="다른 운동" className="-ml-3" onPress={onOpen} />
      </View>
    );
  }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} className={`mb-3 flex-grow-0 ${many ? '' : '-ml-3'}`}>
      {many
        ? routines.map((r) => (
            <Button
              key={r.id}
              label={routineLetter(r.position)}
              accessibilityLabel={`루틴 ${routineLetter(r.position)}, ${r.name}`}
              selected={r.id === selectedId}
              onPress={() => onSelect(r.id)}
            />
          ))
        : null}
      {onFree ? <Button label="자유 운동" onPress={onFree} /> : null}
    </ScrollView>
  );
}
