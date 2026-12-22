import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import ReorderableList, { useReorderableDrag } from 'react-native-reorderable-list';

import { move } from '@/shared/lib';

import { Txt } from './text';

type Props<T> = {
  items: T[];
  renderItem: (item: T, index: number) => ReactElement;
  onReorder: (items: T[]) => void;
  header?: ReactElement;
  footer?: ReactElement;
};

/** 오른쪽 손잡이를 길게 눌러 끌어 옮기는 목록 */
export function DragList<T extends { id: string }>({ items, renderItem, onReorder, header, footer }: Props<T>) {
  const reducedMotion = useReducedMotion();
  // DB 에서 다시 읽어 올 때까지 놓은 자리가 튀지 않게 순서를 잠시 들고 있는다.
  const [source, setSource] = useState(items);
  const [shown, setShown] = useState(items);
  if (source !== items) {
    setSource(items);
    setShown(items);
  }
  return (
    <ReorderableList
      style={{ flex: 1 }}
      data={shown}
      keyExtractor={(item) => item.id}
      animationDuration={reducedMotion ? 0 : 150}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      renderItem={({ item, index }) => <Row>{renderItem(item, index)}</Row>}
      onReorder={({ from, to }) => {
        const next = move(shown, from, to);
        setShown(next);
        onReorder(next);
      }}
    />
  );
}

function Row({ children }: { children: ReactElement }) {
  const drag = useReorderableDrag();
  return (
    <View className="flex-row border-b border-line bg-background">
      <View className="flex-1">{children}</View>
      <Pressable
        accessibilityLabel="끌어서 순서 바꾸기"
        delayLongPress={120}
        onLongPress={drag}
        className="min-h-[64px] w-14 items-center justify-center self-start"
      >
        <Txt className="text-xl text-muted">≡</Txt>
      </Pressable>
    </View>
  );
}
