import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { CARDIO_KIND_LABELS, formatPace } from '@/entities/cardio';
import { addDays, formatClock, formatKg1, formatVolume, useToday } from '@/shared/lib';
import { BigText, Header, Screen, Txt } from '@/shared/ui';
import { ProgressChart } from '@/widgets/progress-chart';

import { progressQuery } from '../api/progress';
import { changeOf, within, type PeriodDays, type Point } from '../model/series';
import { PeriodTabs } from './period-tabs';

const kg = (v: number) => `${formatKg1(v)}kg`;

/** '+2.5kg', '−1.0kg', '0.0kg' */
const signed = (delta: number, format: (v: number) => string) => {
  const text = format(Math.abs(delta));
  return text === format(0) ? text : `${delta < 0 ? '−' : '+'}${text}`;
};

export function ProgressPage() {
  const router = useRouter();
  const { today } = useToday();
  const [days, setDays] = useState<PeriodDays>(84);
  const { data } = useQuery(progressQuery);
  if (!data) return <Screen>{null}</Screen>;

  const from = addDays(today, 1 - days);
  const weight = changeOf(data.averages, today);
  const row = (key: string, name: string, points: readonly Point[], format: (v: number) => string, onPress: () => void) => {
    const change = changeOf(points, today);
    if (!change) return null;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        onPress={onPress}
        className="min-h-[64px] flex-row items-center justify-between border-b border-line active:opacity-60"
      >
        <Txt className="flex-1 text-lg">{name}</Txt>
        <View className="items-end">
          <Txt className="text-lg font-semibold">{format(change.latest.value)}</Txt>
          {change.delta === null ? null : <Txt className="text-sm text-muted">{signed(change.delta, format)}</Txt>}
        </View>
      </Pressable>
    );
  };

  return (
    <Screen>
      <Header title="성장" onBack={() => router.back()} />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>
        <Txt className="text-muted">체중 7일 평균</Txt>
        {weight ? (
          <>
            <View className="flex-row items-end">
              <BigText max={140} reservedWidth={110}>{formatKg1(weight.latest.value)}</BigText>
              <Txt className="pb-3 pl-2 text-xl">kg</Txt>
            </View>
            <Txt className="text-muted">
              {weight.delta === null ? '12주 전 기록 없음' : `12주 전보다 ${signed(weight.delta, kg)}`}
            </Txt>
          </>
        ) : (
          <Txt className="py-4 text-3xl font-black">기록 없음</Txt>
        )}
        <View className="my-6">
          <PeriodTabs value={days} onChange={setDays} />
        </View>
        <ProgressChart
          label="체중"
          points={within(data.averages, from)}
          // 1년치를 매일 찍으면 선이 보이지 않는다.
          dots={days > 84 ? [] : within(data.weights, from).map((w) => ({ date: w.date, value: w.weightKg }))}
          dotLabel="그날"
          from={from}
          to={today}
          format={kg}
        />

        {data.exercises.length > 0 ? (
          <View className="mt-8">
            <Txt className="border-b border-line pb-2 text-muted">추정 1RM, 12주 전과의 차이</Txt>
            {data.exercises.map(({ exercise, oneRepMax, volume }) => {
              const open = () => router.push({ pathname: '/progress/exercise/[id]', params: { id: exercise.id } });
              // 1RM 을 계산하지 않는 종목은 볼륨을 보여준다.
              return oneRepMax.length > 0
                ? row(exercise.id, exercise.name, oneRepMax, kg, open)
                : row(exercise.id, `${exercise.name} 볼륨`, volume, (v) => `${formatVolume(v)}kg`, open);
            })}
          </View>
        ) : null}

        {data.cardio.length > 0 ? (
          <View className="mt-8">
            <Txt className="border-b border-line pb-2 text-muted">유산소, 12주 전과의 차이</Txt>
            {data.cardio.map(({ kind, pace, duration }) => {
              const open = () => router.push({ pathname: '/progress/cardio/[kind]', params: { kind } });
              // 사이클은 거리를 적지 않아도 되므로 시간으로 견준다.
              return pace.length > 0 && kind !== 'CYCLE'
                ? row(kind, CARDIO_KIND_LABELS[kind], pace, (v) => formatPace(kind, v), open)
                : row(kind, CARDIO_KIND_LABELS[kind], duration, formatClock, open);
            })}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
