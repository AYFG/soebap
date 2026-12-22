import type { ReactNode } from 'react';
import { KeyboardAvoidingView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './button';
import { Txt } from './text';

/** 모든 화면의 바탕. 시스템 막대와 키보드를 피한다. */
export function Screen({ children, className = 'bg-background' }: { children: ReactNode; className?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <View className={`flex-1 ${className}`}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <View style={{ flex: 1, paddingTop: insets.top, paddingBottom: insets.bottom + 8 }}>{children}</View>
      </KeyboardAvoidingView>
    </View>
  );
}

type HeaderProps = { title?: string; onBack?: () => void; left?: ReactNode; right?: ReactNode };

export function Header({ title, onBack, left, right }: HeaderProps) {
  return (
    <View className="min-h-[56px] flex-row items-center justify-between px-3">
      {onBack ? <Button label="뒤로" onPress={onBack} /> : (left ?? <View className="min-w-touch" />)}
      {title ? <Txt className="font-semibold">{title}</Txt> : null}
      {right ?? <View className="min-w-touch" />}
    </View>
  );
}
