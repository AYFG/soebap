import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { formatClock, useNow } from '@/shared/lib';
import { Txt } from '@/shared/ui';

type Props = {
  title: string;
  startedAt: number;
  onColor?: boolean;
  /** 종목 이름을 누르면 순서 화면을 연다. 빼면 눌리지 않는다. */
  onPressTitle?: () => void;
  /** 시간 왼쪽에 놓는 버튼 */
  action?: ReactNode;
};

/**
 * 지금 종목과 전체 운동 시간. 시간은 저장된 시작 시각으로 계산한다.
 * 한 줄에 들어가지 않으면 이름을 자르지 않고 버튼과 시간을 아래 줄로 내린다.
 */
export function WorkoutTimerBar({ title, startedAt, onColor, onPressTitle, action }: Props) {
  const now = useNow(1000);
  return (
    <View className="min-h-[56px] flex-row flex-wrap items-center px-6">
      <Pressable
        accessibilityRole={onPressTitle ? 'button' : 'text'}
        accessibilityHint={onPressTitle ? '종목의 순서를 바꾸고 끝낸 세트를 고칩니다' : undefined}
        disabled={!onPressTitle}
        onPress={onPressTitle}
        className="min-h-touch max-w-full justify-center active:opacity-60"
      >
        <Txt className="text-xl font-semibold">{title}</Txt>
      </Pressable>
      <View className="ml-auto flex-row items-center pl-2">
        {action}
        <Txt className={`pl-1 ${onColor ? 'text-rest-done-text' : 'text-muted'}`} accessibilityLabel="전체 운동 시간">
          {formatClock((now - startedAt) / 1000)}
        </Txt>
      </View>
    </View>
  );
}
