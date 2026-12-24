import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, View } from 'react-native';

import { goalQuery } from '@/entities/goal';
import {
  blankNutrients,
  dayMealsQuery,
  describeMeal,
  describeNutrition,
  ESTIMATE_TEXTS,
  estimatesQuery,
  foodValues,
  lastMealQuery,
  MEAL_SLOT_LABELS,
  MEAL_SLOTS,
  missingSlots,
  slotAt,
  sumFoods,
  unknownNotes,
  wantEstimate,
  type DayMeal,
  type Food,
  type MealItem,
  type MealSlot,
} from '@/entities/meal';
import { pendingPhotosQuery, savedPhotosQuery, type MealPhoto } from '@/entities/meal-photo';
import { fillEstimates } from '@/features/estimate-food';
import { recordFoods } from '@/features/log-meal';
import { pickFromAlbum, queuePhotos } from '@/features/queue-meal-photo';
import { SavedFoodPicker } from '@/features/reuse-meal';
import { skipMeal, unskipMeal } from '@/features/skip-meal';
import { formatDate, formatVolume, useToday } from '@/shared/lib';
import { BigText, Button, Header, Screen, showUndo, Txt } from '@/shared/ui';
import { PhotoThumb } from '@/widgets/photo-thumb';

import { FoodRow } from './food-row';

type Props = {
  /** 빼면 오늘 */
  date?: string;
  /** 빼면 지금 시각에 맞는 끼니 */
  slot?: MealSlot;
};

export function MealsPage({ date, slot: initialSlot }: Props) {
  const router = useRouter();
  const { today, since } = useToday();
  const day = date ?? today;
  const isToday = day === today;
  /** 고른 끼니. 날짜가 바뀌면 버리고 지금 시각의 끼니로 연다. */
  const [picked, setPicked] = useState(initialSlot ? { day, slot: initialSlot } : null);
  // 화면을 열어 둔 채 나갔다가 다음 끼니에 돌아와도 그때의 끼니로 연다.
  const [resumed, setResumed] = useState(since);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && setResumed(Date.now()));
    return () => sub.remove();
  }, []);
  const slot = picked?.day === day ? picked.slot : slotAt(Math.max(since, resumed));
  const setSlot = (s: MealSlot) => setPicked({ day, slot: s });
  const [message, setMessage] = useState<string | null>(null);
  const { data: meals } = useQuery(dayMealsQuery(day));
  const { data: goal } = useQuery(goalQuery(day));
  const { data: pending = [] } = useQuery(pendingPhotosQuery);
  const { data: saved = [] } = useQuery(savedPhotosQuery(day));

  const { data: estimates = [] } = useQuery(estimatesQuery);
  const { data: last } = useQuery(lastMealQuery(day, slot));
  /** 방금 다시 기록한 끼니. 두 번 들어가지 않게 단추를 감추고, 감추기 전에 또 누른 것은 ref 로 막는다. */
  const [repeated, setRepeated] = useState<string | null>(null);
  const repeatedRef = useRef<string | null>(null);
  const place = `${day} ${slot}`;

  const meal = meals?.find((m) => m.slot === slot);
  if (!meals || !meal) return <Screen>{null}</Screen>;

  const name = MEAL_SLOT_LABELS[slot];
  const photoSlots = pending.filter((p) => p.date === day).map((p) => p.slot);
  const foods = meals.flatMap((m) => m.items);
  const total = sumFoods(foods);
  /** 먹은 음식은 있지만 값을 하나도 적지 않은 것. 0 으로 보이면 안 된다. */
  const unknown = { kcal: foods.length > 0 && total.kcal === null, proteinG: foods.length > 0 && total.proteinG === null };
  const slotTotal = describeNutrition(sumFoods(meal.items));
  const missing = missingSlots(meals, photoSlots);
  /** 지금 고른 끼니가 비어 있어도 등록한 식사가 보이게 한다. */
  const others = meals.filter((m) => m.slot !== slot && m.status === 'EATEN');

  const photos = saved.filter((p) => p.slot === slot);
  const foodsOf = (photo: MealPhoto) => meal.items.filter((i) => photo.itemIds?.includes(i.id));
  /** 사진 없이 적은 음식 */
  const unlinked = meal.items.filter((i) => !photos.some((p) => p.itemIds?.includes(i.id)));

  /** 값이 비었고 채우는 중이 아닌 음식 */
  const blank = meal.items.filter((i) => blankNutrients(i).length > 0 && !estimates.some((e) => e.itemId === i.id && e.wanted.length > 0 && e.error === null));
  const fillBlanks = () => {
    for (const i of blank) wantEstimate(i);
    void fillEstimates();
  };

  const record = (food: Food) =>
    showUndo(`${name}에 ${food.name} 기록함`, recordFoods({ date: day, slot, eatenAt: isToday ? Date.now() : null }, [food]));

  const mark = (value: string | null) => {
    repeatedRef.current = value;
    setRepeated(value);
  };
  const repeat = (foods: readonly MealItem[]) => {
    if (repeatedRef.current === place) return;
    mark(place);
    const undo = recordFoods({ date: day, slot, eatenAt: isToday ? Date.now() : null }, foods.map((f) => ({ ...foodValues(f), source: f.source })));
    showUndo(`${name}에 음식 ${foods.length}개 기록함`, () => {
      undo();
      mark(null);
    });
  };

  const fromAlbum = async () => {
    setMessage(null);
    try {
      const photos = await pickFromAlbum(isToday ? null : { date: day, slot });
      if (photos.length === 0) return;
      const undo = queuePhotos(photos);
      router.push('/meals/photos');
      showUndo(`사진 ${photos.length}장 올림`, undo);
    } catch {
      setMessage('사진을 가져오지 못했습니다.');
    }
  };

  return (
    <Screen>
      <Header
        title={isToday ? undefined : formatDate(day)}
        onBack={() => router.back()}
        right={pending.length > 0 ? <Button label={`확인할 사진 ${pending.length}`} onPress={() => router.push('/meals/photos')} /> : undefined}
      />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 16 }}>
        <BigText max={120}>{name}</BigText>
        <View className="-mx-3 mt-2 flex-row">
          {MEAL_SLOTS.map((s) => (
            <SlotTab
              key={s}
              slot={s}
              status={photoSlots.includes(s) ? 'PHOTO' : (meals.find((m) => m.slot === s)?.status ?? 'NONE')}
              selected={s === slot}
              onPress={() => setSlot(s)}
            />
          ))}
        </View>

        <View className="mt-4 border-t border-line">
          {photos.map((p) => (
            <View key={p.id} className="flex-row">
              <View className="border-b border-line pr-4">
                <PhotoThumb photo={p} />
              </View>
              <View className="flex-1">
                {foodsOf(p).map((item) => (
                  <FoodRow key={item.id} item={item} />
                ))}
                {foodsOf(p).length === 0 ? (
                  <View className="flex-1 justify-center border-b border-line">
                    <Txt className="text-sm text-muted">음식과 이어지지 않은 사진</Txt>
                  </View>
                ) : null}
              </View>
            </View>
          ))}
          {unlinked.map((item) => (
            <FoodRow key={item.id} item={item} />
          ))}
          {meal.items.length === 0 ? (
            <Txt className="py-5 text-lg text-muted">{meal.status === 'SKIPPED' ? '안 먹음' : '기록 없음'}</Txt>
          ) : null}
        </View>
        {meal.items.length > 1 && slotTotal ? <Txt className="pt-3 text-sm text-muted">{`${name} 합계 ${slotTotal}`}</Txt> : null}
        {blank.length > 0 ? (
          <Button label={ESTIMATE_TEXTS.fillBlanks} accessibilityLabel={`${name} 음식의 ${ESTIMATE_TEXTS.fillBlanks}`} variant="line" className="mt-3" onPress={fillBlanks} />
        ) : null}
        <Button
          label="음식 추가"
          accessibilityLabel={`${name}에 음식 추가`}
          variant="line"
          className="mt-3"
          onPress={() => router.push({ pathname: '/meals/food', params: { date: day, slot } })}
        />
        {meal.items.length > 0 ? (
          <Button
            label="끼니 바꾸기 · 지우기"
            accessibilityLabel={`${name} 식단의 끼니와 시각 바꾸기, 지우기`}
            variant="line"
            className="mt-3"
            onPress={() => router.push({ pathname: '/meals/edit', params: { date: day, slot } })}
          />
        ) : null}

        {last && repeated !== place ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${formatDate(last.date)} ${name} 다시 기록, ${describeMeal({ slot, status: 'EATEN', items: last.items })}`}
            onPress={() => repeat(last.items)}
            className="mt-3 min-h-[64px] justify-center border border-line px-4 py-2 active:opacity-60"
          >
            <Txt className="font-semibold">{`${formatDate(last.date)} ${name} 다시 기록`}</Txt>
            <Txt numberOfLines={2} className="text-sm text-muted">
              {describeMeal({ slot, status: 'EATEN', items: last.items })}
            </Txt>
          </Pressable>
        ) : null}

        <View className="mt-3">
          <SavedFoodPicker onPick={record} />
        </View>

        {others.length > 0 ? (
          <View className="mt-6">
            <Txt className="pb-2 text-muted">{isToday ? '오늘 다른 끼니' : '이날 다른 끼니'}</Txt>
            <View className="border-t border-line">
              {others.map((m) => (
                <Pressable
                  key={m.slot}
                  accessibilityRole="button"
                  accessibilityLabel={`${MEAL_SLOT_LABELS[m.slot]}, ${describeMeal(m)}, 보기`}
                  onPress={() => setSlot(m.slot)}
                  className="min-h-[56px] flex-row items-center border-b border-line py-2 active:opacity-60"
                >
                  <Txt className="text-muted">{MEAL_SLOT_LABELS[m.slot]}</Txt>
                  <Txt numberOfLines={2} className="ml-6 flex-1 text-right font-semibold">
                    {describeMeal(m)}
                  </Txt>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        <View className="mt-6 gap-1">
          <Txt className="text-muted">{isToday ? '오늘' : '이날'}</Txt>
          <Txt className="text-xl font-semibold">
            {`${unknown.kcal ? '모름' : formatVolume(total.kcal ?? 0)}${goal ? ` / ${formatVolume(goal.kcal)}` : ''}${unknown.kcal && !goal ? '' : 'kcal'}`}
          </Txt>
          <Txt className="text-xl font-semibold">{`단백질 ${unknown.proteinG ? '모름' : (total.proteinG ?? 0)}${goal?.proteinG != null ? ` / ${goal.proteinG}g` : unknown.proteinG ? '' : 'g'}`}</Txt>
          {total.carbsG !== null || total.fatG !== null ? (
            <Txt className="text-xl font-semibold">{describeNutrition({ ...total, kcal: null, proteinG: null })}</Txt>
          ) : null}
          {unknownNotes(foods).map((note) => (
            <Txt key={note} className="text-sm text-muted">
              {note}
            </Txt>
          ))}
          <Txt className="text-sm text-muted">
            {missing.length === 0 ? '세 끼가 모두 기록됨' : `기록 없는 끼니: ${missing.map((s) => MEAL_SLOT_LABELS[s]).join(', ')}`}
          </Txt>
        </View>
      </ScrollView>

      <View className="px-6 pt-2">
        {message ? <Txt className="mb-2 text-muted">{message}</Txt> : null}
        {isToday ? (
          <Button label="사진 찍기" variant="solid" onPress={() => router.push({ pathname: '/meals/camera', params: { slot } })} />
        ) : null}
        <View className="-mx-3 mt-1 flex-row justify-between">
          <Button label="앨범에서 올리기" onPress={() => void fromAlbum()} />
          {meal.status === 'SKIPPED' ? (
            <Button label="안 먹음 취소" onPress={() => showUndo(`${name} 안 먹음 취소함`, unskipMeal(day, slot))} />
          ) : (
            <Button label="안 먹음" disabled={meal.status !== 'NONE'} onPress={() => showUndo(`${name} 안 먹음`, skipMeal(day, slot))} />
          )}
        </View>
      </View>
    </Screen>
  );
}

type SlotStatus = DayMeal['status'] | 'PHOTO';
type SlotTabProps = { slot: MealSlot; status: SlotStatus; selected: boolean; onPress: () => void };

const STATUS_LABELS: Record<SlotStatus, string> = { EATEN: '기록함', SKIPPED: '안 먹음', NONE: '–', PHOTO: '확인 전' };

function SlotTab({ slot, status, selected, onPress }: SlotTabProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${MEAL_SLOT_LABELS[slot]}, ${status === 'NONE' ? '기록 없음' : STATUS_LABELS[status]}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      className={`min-h-[56px] flex-1 items-center justify-center active:opacity-60 ${selected ? 'bg-ink' : ''}`}
    >
      <Txt className={`font-semibold ${selected ? 'text-background' : ''}`}>{MEAL_SLOT_LABELS[slot]}</Txt>
      <Txt className={`text-sm ${selected ? 'text-background' : 'text-muted'}`}>{STATUS_LABELS[status]}</Txt>
    </Pressable>
  );
}
