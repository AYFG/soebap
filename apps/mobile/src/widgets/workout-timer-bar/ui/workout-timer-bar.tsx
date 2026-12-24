import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { formatClock, useNow } from '@/shared/lib';
import { Txt } from '@/shared/ui';

type Props = {
  title: string;
  startedAt: number;
  onColor?: boolean;
  /** 종목 이름을 누르면 남은 종목의 순서를 바꾼다. 빼면 눌리지 않는다. */
  onPressTitle?: () => void;
  /** 시간 왼쪽에 놓는 버튼 */
  action?: ReactNode;
};

/** 지금 종목과 전체 운동 시간. 시간은 저장된 시작 시각으로 계산한다. */
export function WorkoutTimerBar({ title, startedAt, onColor, onPressTitle, action }: Props) {
  const now = useNow(1000);
  return (
    <View className="min-h-[56px] flex-row items-center justify-between px-6">
      <Pressable
        accessibilityRole={onPressTitle ? 'button' : 'text'}
        accessibilityHint={onPressTitle ? '남은 종목의 순서를 바꿉니다' : undefined}
        disabled={!onPressTitle}
        onPress={onPressTitle}
        className="min-h-touch flex-shrink justify-center active:opacity-60"
      >
        <Txt className="text-xl font-semibold" numberOfLines={1}>
          {title}
        </Txt>
      </Pressable>
      <View className="flex-row items-center pl-2">
        {action}
        <Txt className={`pl-1 ${onColor ? 'text-rest-done-text' : 'text-muted'}`} accessibilityLabel="전체 운동 시간">
          {formatClock((now - startedAt) / 1000)}
        </Txt>
      </View>
    </View>
  );
}
