import { createContext, useCallback, useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

const GAP = 12;
/** 길이가 바뀌면 안드로이드가 스크롤을 한 번 되돌리므로, 그 뒤에 맞춘다. */
const SETTLE_MS = 100;

export type ViewRef = ComponentRef<typeof View>;

/** 펼친 줄이 화면 밖으로 나가면 보이는 데까지 밀어 올린다. */
export const RevealContext = createContext<(row: ViewRef, open: boolean) => void>(() => {});

/** 값을 고르는 줄이 든 화면의 스크롤 */
export function FormScroll({ children }: { children: ReactNode }) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const content = useRef<ViewRef>(null);
  const openedRef = useRef<ViewRef | null>(null);
  const offsetRef = useRef(0);
  const heightRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const settle = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (!openedRef.current || !content.current) return;
      openedRef.current.measureLayout(content.current, (_x, y, _w, h) => {
        const hidden = y + h + GAP - (offsetRef.current + heightRef.current);
        if (hidden > 0) scroll.current?.scrollTo({ y: Math.min(y, offsetRef.current + hidden) });
      });
    }, SETTLE_MS);
  }, []);
  useEffect(() => () => clearTimeout(timerRef.current), []);

  const reveal = useCallback(
    (row: ViewRef, open: boolean) => {
      if (open) openedRef.current = row;
      else if (openedRef.current === row) openedRef.current = null;
      settle();
    },
    [settle],
  );

  return (
    <RevealContext.Provider value={reveal}>
      <ScrollView
        ref={scroll}
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={(e) => void (offsetRef.current = e.nativeEvent.contentOffset.y)}
        // 키보드가 올라와 화면이 줄었을 때도 다시 맞춘다.
        onLayout={(e) => {
          heightRef.current = e.nativeEvent.layout.height;
          settle();
        }}
      >
        <View ref={content} style={{ paddingHorizontal: 24, paddingBottom: 24 }}>
          {children}
        </View>
      </ScrollView>
    </RevealContext.Provider>
  );
}
