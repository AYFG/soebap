import { useRouter } from 'expo-router';
import { Keyboard, View } from 'react-native';

import { describeFood, describeNutrition, MEAL_SLOT_LABELS, sumFoods } from '@/entities/meal';
import { updateSuggestion, type MealSuggestion } from '@/entities/question';
import { findAddedAt, findAddedElsewhere, logSuggestion, SlotPicker, type SuggestionRef } from '@/features/log-meal';
import { formatDate, useToday } from '@/shared/lib';
import { Button, showUndo, Txt } from '@/shared/ui';

import { describeEstimated } from '../model/estimated';

/** 답과 함께 온 식단 제안. 눌러야 기록하고, 기록한 뒤에는 다시 누를 수 없다. */
export function SuggestionCard({ target, suggestion }: { target: SuggestionRef; suggestion: MealSuggestion }) {
  const router = useRouter();
  const { today } = useToday();
  const { date, slot, foods, state } = suggestion;
  const estimated = describeEstimated(foods);
  const place = `${date === today ? '오늘' : formatDate(date)}${slot ? ` ${MEAL_SLOT_LABELS[slot]}` : ''}`;
  return (
    <View className="mt-4 border border-line px-4 py-3">
      <Txt className="font-semibold">{place}</Txt>
      {foods.map((f, i) => (
        <View key={i} className="mt-2">
          <Txt>{f.name}</Txt>
          <Txt className="text-sm text-muted">
            {describeFood(f)}
            {f.kcal === null ? ' · 칼로리 모름' : ''}
            {f.amountGuessed ? ' · 중량은 짐작' : ''}
            {estimated.noteOf(f)}
          </Txt>
        </View>
      ))}
      {foods.length > 1 ? <Txt className="mt-3 text-sm text-muted">{`합계 ${describeNutrition(sumFoods(foods)) || '모름'}`}</Txt> : null}
      {estimated.all ? <Txt className="mt-1 text-sm text-muted">칼로리와 영양소는 AI가 추정한 값입니다.</Txt> : null}
      {state === null ? (
        <>
          {slot === null ? (
            <View className="mt-3 gap-2">
              <Txt className="text-sm text-muted">어느 끼니에 먹었나요?</Txt>
              <SlotPicker value={null} onChange={(next) => updateSuggestion(target.questionId, target.index, { slot: next })} />
            </View>
          ) : null}
          <AddButtons target={target} suggestion={suggestion} place={place} />
          <Button
            label="고치기"
            className="mt-1"
            onPress={() => router.push({ pathname: '/ask/meal', params: { question: target.questionId, index: String(target.index) } })}
          />
        </>
      ) : (
        <Txt accessibilityLiveRegion="polite" className="mt-3 font-semibold">
          {state === 'ADDED' ? '기록에 넣었습니다' : '다른 제안으로 바꿨습니다'}
        </Txt>
      )}
    </View>
  );
}

type AddProps = { target: SuggestionRef; suggestion: MealSuggestion; place: string; onAdded?: () => void };

/** 기록에 넣는 단추. 이 대화에서 같은 끼니에 이미 넣었으면 바꿀지 더할지 고른다. */
export function AddButtons({ target, suggestion: { date, slot, foods }, place, onAdded }: AddProps) {
  const add = (replace: boolean) => {
    const undo = logSuggestion(target, { replace });
    if (!undo) return;
    // 되돌리기가 키보드에 가리지 않게 한다.
    Keyboard.dismiss();
    onAdded?.();
    showUndo(`${place}에 음식 ${foods.length}개 ${replace ? '바꿔 넣음' : '기록함'}`, undo);
  };
  if (slot !== null && foods.length > 0 && findAddedAt(target, date, slot).length > 0) {
    return (
      <View className="mt-3">
        <Txt className="text-sm text-muted">이 대화에서 같은 끼니에 이미 넣은 음식이 있습니다.</Txt>
        <View className="mt-2 flex-row gap-2">
          <Button label="그 음식과 바꾸기" variant="solid" className="flex-1" onPress={() => add(true)} />
          <Button label="더하기" variant="line" className="flex-1" onPress={() => add(false)} />
        </View>
      </View>
    );
  }
  const elsewhere = slot === null ? null : findAddedElsewhere(target, { date, slot, foods });
  return (
    <>
      {elsewhere ? (
        <Txt className="mt-3 text-sm text-muted">
          {`이 대화에서 ${elsewhere.date === date ? '' : `${formatDate(elsewhere.date)} `}${MEAL_SLOT_LABELS[elsewhere.slot]}에 같은 음식을 이미 넣었습니다. 고쳐 말한 것이면 식단에서 그 음식을 지우세요.`}
        </Txt>
      ) : null}
      <Button
        label={foods.length === 0 ? '음식을 추가하세요' : slot === null ? '끼니를 고르세요' : '기록에 넣기'}
        variant="solid"
        className="mt-3"
        disabled={slot === null || foods.length === 0}
        onPress={() => add(false)}
      />
    </>
  );
}
