import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { Button } from './button';
import { Txt } from './text';

const VISIBLE_MS = 8000;

type Undo = { message: string; undo: () => void };

const useUndo = create<{ current: Undo | null }>(() => ({ current: null }));

/** 확인 창 대신, 한 일을 알리고 되돌릴 수 있게 한다. */
export const showUndo = (message: string, undo: () => void) => useUndo.setState({ current: { message, undo } });

/** 되돌릴 기록이 없어졌을 때 되돌리기 줄을 치운다. */
export const dismissUndo = () => useUndo.setState({ current: null });

/** 화면을 덮지 않고 아래에 자리를 차지해 입력 버튼을 가리지 않는다. */
export function UndoBar() {
  const current = useUndo((s) => s.current);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(dismissUndo, VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [current]);
  if (!current) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      className="flex-row items-center justify-between border-t border-line bg-background pl-6 pr-3"
      style={{ paddingBottom: insets.bottom }}
    >
      <Txt className="flex-1 text-muted">{current.message}</Txt>
      <Button
        label="되돌리기"
        onPress={() => {
          dismissUndo();
          current.undo();
        }}
      />
    </View>
  );
}
