import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { CARDIO_KIND_LABELS, PACE_UNITS, type CardioKind } from '@/entities/cardio';
import { addDays, formatClock, formatKg1, formatVolume, useToday } from '@/shared/lib';
import { BigText, Header, Screen, Txt } from '@/shared/ui';
import { ProgressChart } from '@/widgets/progress-chart';

import { cardioProgressQuery, exerciseProgressQuery } from '../api/progress';
import { within, type PeriodDays, type Point } from '../model/series';
import { PeriodTabs } from './period-tabs';

type Chart = {
  label: string;
  points: readonly Point[];
  /** 숫자만. 단위는 큰 글자에서 작게 따로 보여준다. */
  show: (value: number) => string;
  unit: string;
};

/** 맨 위에 가장 최근 값을 크게 보여주고, 그 아래에 그래프를 놓는다. */
function DetailView({ title, charts }: { title: string; charts: Chart[] }) {
  const router = useRouter();
  const { today } = useToday();
  const [days, setDays] = useState<PeriodDays>(84);
  const from = addDays(today, 1 - days);
  const main = charts.find((c) => c.points.length > 0);
  return (
    <Screen>
      <Header title={title} onBack={() => router.back()} />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}>
        {main ? (
          <>
            <Txt className="text-muted">{main.label}</Txt>
            <View className="flex-row items-end">
              <BigText max={140} reservedWidth={120}>{main.show(main.points.at(-1)!.value)}</BigText>
              <Txt className="pb-3 pl-2 text-xl">{main.unit}</Txt>
            </View>
          </>
        ) : (
          <Txt className="py-4 text-3xl font-black">기록 없음</Txt>
        )}
        <View className="my-6">
          <PeriodTabs value={days} onChange={setDays} />
        </View>
        <View className="gap-10">
          {charts.map(({ label, points, show, unit }) => (
            <ProgressChart key={label} label={label} points={within(points, from)} from={from} to={today} format={(v) => `${show(v)}${unit}`} />
          ))}
        </View>
      </ScrollView>
    </Screen>
  );
}

export function ExerciseProgressPage({ id }: { id: string }) {
  const { data } = useQuery(exerciseProgressQuery(id));
  if (!data) return <Screen>{null}</Screen>;
  const { exercise, oneRepMax, volume } = data;
  const charts: Chart[] = [
    { label: '추정 1RM', points: oneRepMax, show: formatKg1, unit: 'kg' },
    { label: '볼륨', points: volume, show: formatVolume, unit: 'kg' },
  ];
  // 맨몸 복근 종목은 1RM 을 계산하지 않는다.
  const noOneRepMax = exercise.equipment === 'BODYWEIGHT' && exercise.bodyPart === 'ABS';
  return <DetailView title={exercise.name} charts={noOneRepMax ? charts.slice(1) : charts} />;
}

export function CardioProgressPage({ kind }: { kind: CardioKind }) {
  const { data } = useQuery(cardioProgressQuery(kind));
  if (!data) return <Screen>{null}</Screen>;
  const duration: Chart = { label: '시간', points: data.duration, show: formatClock, unit: '' };
  const byDistance: Chart[] = [
    { label: kind === 'CYCLE' ? '시속' : '페이스', points: data.pace, show: (v) => (kind === 'CYCLE' ? v.toFixed(1) : formatClock(Math.round(v))), unit: PACE_UNITS[kind] },
    { label: '거리', points: data.distance, show: (v) => String(Math.round(v * 100) / 100), unit: 'km' },
  ];
  const level = (label: string, points: Chart['points']): Chart => ({ label, points, show: String, unit: '' });
  // 거리를 적지 않은 기록뿐이면 목록과 같이 시간을 보여준다.
  const measured = data.pace.length > 0 ? byDistance : [];
  const charts: Chart[] =
    kind === 'STAIR_CLIMBER'
      ? [duration, level('속도', data.speedLevel)]
      : kind === 'CYCLE'
        ? [duration, level('저항', data.resistance), ...measured]
        : measured.length > 0
          ? measured
          : [duration];
  return <DetailView title={CARDIO_KIND_LABELS[kind]} charts={charts} />;
}
