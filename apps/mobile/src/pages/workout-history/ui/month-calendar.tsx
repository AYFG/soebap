import { useQuery } from '@tanstack/react-query';
import { Pressable, View } from 'react-native';

import { formatDate } from '@/shared/lib';
import { BigText, Button, Txt } from '@/shared/ui';

import { monthQuery } from '../api/history';
import { addMonths, monthWeeks } from '../model/month';

type Props = {
  month: string;
  selected: string;
  today: string;
  onChangeMonth: (month: string) => void;
  onSelect: (date: string) => void;
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 한 칸을 넘으면 자르지 않고 다음 줄로 넘긴다. */
const labelSize = (label = '') => (label.length > 3 ? 'text-xs' : label.length > 1 ? 'text-sm' : 'text-xl');

export function MonthCalendar({ month, selected, today, onChangeMonth, onSelect }: Props) {
  const { data: labels = {} } = useQuery(monthQuery(month));
  const [year, m] = month.split('-').map(Number);
  return (
    <View>
      <View className="flex-row items-end justify-between px-6">
        <View>
          <Txt className="text-muted">{year}년</Txt>
          <BigText max={96}>{`${m}월`}</BigText>
        </View>
        <View className="-mr-3 flex-row">
          <Button label="이전" accessibilityLabel="이전 달" onPress={() => onChangeMonth(addMonths(month, -1))} />
          <Button
            label="다음"
            accessibilityLabel="다음 달"
            disabled={month >= today.slice(0, 7)}
            onPress={() => onChangeMonth(addMonths(month, 1))}
          />
        </View>
      </View>
      <View className="mt-3 px-3">
        <View className="flex-row">
          {WEEKDAYS.map((d) => (
            <Txt key={d} className="flex-1 text-center text-sm text-muted">
              {d}
            </Txt>
          ))}
        </View>
        {monthWeeks(month).map((week, i) => (
          <View key={i} className="flex-row">
            {week.map((date, j) => {
              if (!date) return <View key={j} className="min-h-[56px] flex-1" />;
              const on = date === selected;
              const label = labels[date];
              return (
                <Pressable
                  key={j}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: date > today }}
                  accessibilityLabel={`${formatDate(date)}${label ? `, ${label}` : ''}`}
                  disabled={date > today}
                  onPress={() => onSelect(date)}
                  className={`min-h-[56px] flex-1 items-center justify-center active:opacity-60 ${on ? 'bg-ink' : ''}`}
                >
                  <Txt className={`text-sm ${on ? 'text-background' : date > today ? 'text-line' : 'text-muted'}`}>
                    {Number(date.slice(8))}
                  </Txt>
                  <Txt
                    className={`text-center ${labelSize(label)} font-black ${on ? 'text-background' : ''}`}
                  >
                    {label ?? ' '}
                  </Txt>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}
